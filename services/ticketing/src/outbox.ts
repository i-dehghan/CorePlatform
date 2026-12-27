import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { Database } from "../../../packages/runtime/src/index.js";
const endpoint = z
  .object({
    baseUrl: z.string().url(),
    resource: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    clientId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    clientSecret: z.string().min(24),
  })
  .strict();
const notification = endpoint.extend({
  template: z.string().regex(/^[a-z][a-z0-9._-]{0,63}$/),
  version: z.number().int().positive(),
  recipient: z
    .string()
    .email()
    .refine((x) => x.endsWith(".invalid")),
});
const configSchema = z
  .object({
    issuer: z.string().url(),
    tenants: z
      .array(
        z
          .object({
            organizationId: z.string().uuid(),
            audit: endpoint.optional(),
            notification: notification.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export type OutboxConfig = z.input<typeof configSchema>;
type Endpoint = z.infer<typeof endpoint>;
type Sink = "audit" | "notification";
function validateUrl(value: string, pathname: string) {
  const u = new URL(value);
  if (
    u.username ||
    u.password ||
    u.search ||
    u.hash ||
    u.pathname !== pathname ||
    !(
      u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname))
    )
  )
    throw Error("Invalid configured outbox destination");
  return u;
}
export function createDispatcher(db: Database, input: OutboxConfig) {
  if (process.env.NODE_ENV === "production")
    throw Error("Sandbox outbox is only enabled in nonproduction");
  const config = configSchema.parse(input);
  const issuer = validateUrl(config.issuer, "/oidc");
  const seen = new Set<string>();
  for (const t of config.tenants) {
    if (seen.has(t.organizationId)) throw Error("Duplicate tenant target");
    seen.add(t.organizationId);
    for (const r of [t.audit, t.notification])
      if (r) validateUrl(r.baseUrl, "/");
  }
  type Row = {
    event_id: string;
    ticket_id: string;
    event_type: string;
    occurred_at: Date | string;
    attempts: number;
    target_digest: string;
  };
  async function deliver(
    organizationId: string,
    sink: Sink,
    r: Endpoint,
    row: Row,
    notice?: z.infer<typeof notification>,
  ) {
    const permission = sink === "audit" ? "audit.ingest" : "notification.send";
    const tokenResp = await fetch(new URL(issuer.href + "/token"), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        authorization:
          "Basic " +
          Buffer.from(r.clientId + ":" + r.clientSecret).toString("base64"),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        resource: "urn:imbria:api:" + r.resource,
        scope: permission,
      }),
    });
    if (!tokenResp.ok) throw Error("token_denied");
    const token = (await tokenResp.json()) as any;
    if (
      token.token_type?.toLowerCase() !== "bearer" ||
      !/^[-A-Za-z0-9._~]{1,2048}$/.test(token.access_token ?? "")
    )
      throw Error("token_invalid");
    const verified = await fetch(new URL("/api/v1/service/check", issuer), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        authorization: "Bearer " + token.access_token,
        "content-type": "application/json",
      },
      body: JSON.stringify({ resource: r.resource, permission }),
    });
    if (!verified.ok) throw Error("tenant_denied");
    const context = (await verified.json()) as any;
    if (
      context.allowed !== true ||
      context.organizationId !== organizationId ||
      context.clientId !== r.clientId ||
      context.audience !== "urn:imbria:api:" + r.resource
    )
      throw Error("tenant_denied");
    const body =
      sink === "audit"
        ? {
            eventId: row.event_id,
            source: "ticketing",
            action: "ticket." + row.event_type,
            category: "business",
            severity: "info",
            outcome: "success",
            occurredAt: new Date(row.occurred_at).toISOString(),
            subject: { type: "ticket", id: row.ticket_id },
          }
        : {
            template: notice!.template,
            version: notice!.version,
            recipient: notice!.recipient,
            variables: { ticketId: row.ticket_id, eventType: row.event_type },
            idempotencyKey: "ticket:" + row.event_id,
          };
    const response = await fetch(
      new URL(
        sink === "audit"
          ? "/api/v1/audit/events"
          : "/api/v1/notification/messages",
        r.baseUrl,
      ),
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(6000),
        headers: {
          authorization: "Bearer " + token.access_token,
          "x-imbria-resource": r.resource,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    await response.body?.cancel();
    if (!response.ok) throw Error("downstream_" + response.status);
  }
  async function tick() {
    let processed = 0;
    for (const t of config.tenants) {
      for (const sink of ["audit", "notification"] as const) {
        const r = t[sink];
        if (!r) continue;
        const { clientSecret, ...binding } = r;
        const digest = createHash("sha256")
          .update(JSON.stringify(binding))
          .digest("hex");
        const lease = randomUUID();
        const row = await db.tx(async (q) => {
          await q.query(
            "UPDATE ticket_outbox SET state='dead',last_error='attempt_limit' WHERE organization_id=$1 AND sink=$2 AND state IN ('pending','leased') AND attempts>=8 AND (lease_until IS NULL OR lease_until<=now())",
            [t.organizationId, sink],
          );
          const [claimed] = await q.query<Row>(
            `WITH next AS (SELECT organization_id,event_id,sink FROM ticket_outbox WHERE organization_id=$1 AND sink=$2 AND attempts<8 AND ((state='pending' AND available_at<=now()) OR (state='leased' AND lease_until<=now())) ORDER BY occurred_at,event_id LIMIT 1 FOR UPDATE SKIP LOCKED) UPDATE ticket_outbox o SET state='leased',lease_id=$3,lease_until=now()+interval '30 seconds',attempts=o.attempts+1,target_digest=coalesce(o.target_digest,$4) FROM next n WHERE o.organization_id=n.organization_id AND o.event_id=n.event_id AND o.sink=n.sink RETURNING o.event_id,o.ticket_id,o.event_type,o.occurred_at,o.attempts,o.target_digest`,
            [t.organizationId, sink, lease, digest],
          );
          return claimed;
        });
        if (!row) continue;
        processed++;
        let error: string | undefined;
        try {
          if (row.target_digest !== digest) throw Error("target_changed");
          await deliver(t.organizationId, sink, r, row, t.notification);
        } catch (e) {
          const code = e instanceof Error ? e.message : "";
          error =
            /^(token_denied|token_invalid|tenant_denied|downstream_\d{3}|target_changed)$/.test(
              code,
            )
              ? code
              : "transport_error";
        }
        if (!error) {
          await db.query(
            "UPDATE ticket_outbox SET state='delivered',delivered_at=now(),lease_id=NULL,lease_until=NULL,last_error=NULL WHERE organization_id=$1 AND event_id=$2 AND sink=$3 AND lease_id=$4",
            [t.organizationId, row.event_id, sink, lease],
          );
        } else {
          const dead =
            row.attempts >= 8 ||
            error === "target_changed" ||
            error === "tenant_denied" ||
            error === "downstream_409" ||
            error === "downstream_400";
          await db.query(
            "UPDATE ticket_outbox SET state=$5,last_error=$6,lease_id=NULL,lease_until=NULL,available_at=now()+($7::integer*interval '1 second') WHERE organization_id=$1 AND event_id=$2 AND sink=$3 AND lease_id=$4",
            [
              t.organizationId,
              row.event_id,
              sink,
              lease,
              dead ? "dead" : "pending",
              error,
              Math.min(300, 2 ** row.attempts),
            ],
          );
        }
      }
    }
    return processed;
  }
  return { tick };
}
