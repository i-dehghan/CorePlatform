import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { Database } from "../../../packages/runtime/src/index.js";
import {
  applicationSlug,
  fulfillmentCommand,
  type FulfillmentCommand,
} from "./domain/fulfillment.js";

const targetSchema = z.object({
  organizationId: z.uuid().refine((value) => value === value.toLowerCase()),
  resource: applicationSlug,
  clientId: applicationSlug,
  // Imbria generates URL-safe secrets; reject ambiguous HTTP Basic delimiters.
  clientSecret: z.string().min(24).max(256).regex(/^[A-Za-z0-9_-]+$/),
}).strict();
const configSchema = z.object({
  issuer: z.url(),
  tenants: z.array(targetSchema).min(1).max(100),
}).strict();
export type FulfillmentConfig = z.input<typeof configSchema>;
type Target = z.infer<typeof targetSchema>;
const receiptSchema = z.object({ id: z.uuid() }).strict();
const tokenSchema = z.object({
  access_token: z.string().regex(/^[-A-Za-z0-9._~]{1,2048}$/),
  token_type: z.string().refine((value) => value.toLowerCase() === "bearer"),
});
const contextSchema = z.object({
  organizationId: z.uuid(),
  clientId: applicationSlug,
  audience: z.string().max(128),
  allowed: z.literal(true),
});
type Claim = {
  subscription_id: string;
  attempts: number;
  target_digest: string;
};
type Snapshot = {
  id: string;
  plan_id: string;
  customer_ref: string;
  starts_at: Date | string;
  ends_at: Date | string;
  period_days: number;
  currency: string;
};

function configuredIssuer(value: string) {
  const u = new URL(value);
  if (
    u.username || u.password || u.search || u.hash || u.pathname !== "/oidc" ||
    !(u.protocol === "https:" || (
      u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname)
    ))
  ) throw Error("Invalid configured fulfillment issuer");
  return u;
}

async function boundedJSON(response: Response) {
  if (!response.body) throw Error("invalid_response");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.length;
      if (size > 16384) throw Error("invalid_response");
      chunks.push(part.value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

async function postJSON(url: URL, authorization: string, value: unknown, extra: Record<string,string> = {}) {
  return fetch(url, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
    headers: {
      authorization,
      "content-type": "application/json",
      ...extra,
    },
    body: JSON.stringify(value),
  });
}

export function createFulfillmentDispatcher(db: Database, input: FulfillmentConfig) {
  // Explicitly nonproduction for this free/contract-backed slice.
  if (process.env.NODE_ENV === "production")
    throw Error("Billing entitlement relay is enabled only in nonproduction");
  const config = configSchema.parse(input);
  const issuer = configuredIssuer(config.issuer);
  const seen = new Set<string>();
  for (const t of config.tenants) {
    if (seen.has(t.organizationId)) throw Error("Duplicate seller target");
    seen.add(t.organizationId);
  }
  const permission = "entitlement.fulfill";
  async function deliver(t: Target, command: FulfillmentCommand) {
    const resp = await fetch(new URL(issuer.href + "/token"), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(6000),
      headers: {
        authorization: "Basic " + Buffer.from(t.clientId + ":" + t.clientSecret).toString("base64"),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        resource: "urn:imbria:api:" + t.resource,
        scope: permission,
      }),
    });
    if (!resp.ok) {
      await resp.body?.cancel();
      throw Error("token_" + resp.status);
    }
    const token = tokenSchema.safeParse(await boundedJSON(resp));
    if (!token.success) throw Error("token_invalid");
    const authorization = "Bearer " + token.data.access_token;
    const verified = await postJSON(new URL("/api/v1/service/check", issuer), authorization, {
      resource: t.resource, permission,
    });
    if (!verified.ok) {
      await verified.body?.cancel();
      throw Error("check_" + verified.status);
    }
    const context = contextSchema.safeParse(await boundedJSON(verified));
    if (
      !context.success || context.data.organizationId !== t.organizationId ||
      context.data.clientId !== t.clientId ||
      context.data.audience !== "urn:imbria:api:" + t.resource
    ) throw Error("tenant_denied");
    const fulfilled = await postJSON(new URL("/api/v1/billing-fulfillment", issuer), authorization, command, {
      "x-imbria-resource": t.resource,
    });
    if (!fulfilled.ok) {
      await fulfilled.body?.cancel();
      throw Error("fulfillment_" + fulfilled.status);
    }
    const receipt = receiptSchema.safeParse(await boundedJSON(fulfilled));
    if (!receipt.success) throw Error("invalid_receipt");
    return receipt.data.id;
  }

  async function snapshot(organizationId: string, id: string) {
    // Rebuild the command from the three local immutable snapshots. A forged/
    // accidental payable outbox row cannot carry a positive-price license.
    const [row] = await db.query<Snapshot>(`
      SELECT s.id,s.plan_id,s.customer_ref,s.starts_at,s.ends_at,p.period_days,s.currency
      FROM billing_subscriptions s
      JOIN billing_plans p ON p.organization_id=s.organization_id AND p.id=s.plan_id
      JOIN billing_invoices i ON i.organization_id=s.organization_id AND i.subscription_id=s.id
      WHERE s.organization_id=$1 AND s.id=$2 AND p.price=0 AND s.price=0 AND i.amount=0
        AND p.currency=s.currency AND i.currency=s.currency AND i.customer_ref=s.customer_ref
    `, [organizationId,id]);
    if (!row) throw Error("snapshot_ineligible");
    const starts = new Date(row.starts_at), ends = new Date(row.ends_at);
    if (+ends - +starts !== row.period_days * 86400000) throw Error("snapshot_ineligible");
    const command = fulfillmentCommand.safeParse({
      subscriptionId: row.id, billingPlanId: row.plan_id, customerRef: row.customer_ref,
      startsAt: starts.toISOString(), endsAt: ends.toISOString(),
      amount: "0", currency: row.currency,
    });
    if (!command.success) throw Error("snapshot_ineligible");
    return command.data;
  }

  async function tick() {
    let processed = 0;
    for (const t of config.tenants) {
      // Bind retries to the exact issuer, tenant, client and audience. The
      // secret may rotate for the same client without changing routing.
      const digest = createHash("sha256").update(JSON.stringify([
        issuer.href, t.organizationId, t.resource, t.clientId,
      ])).digest("hex");
      const lease = randomUUID();
      const row = await db.tx(async (q) => {
        await q.query(`
          UPDATE billing_fulfillment_outbox SET state='dead',last_error='attempt_limit',
            lease_id=NULL,lease_until=NULL
          WHERE organization_id=$1 AND state IN ('pending','leased') AND attempts>=8
            AND (lease_until IS NULL OR lease_until<=now())
        `, [t.organizationId]);
        const [claimed] = await q.query<Claim>(`
          WITH next AS (
            SELECT organization_id,subscription_id FROM billing_fulfillment_outbox
            WHERE organization_id=$1 AND attempts<8 AND
              ((state='pending' AND available_at<=now()) OR (state='leased' AND lease_until<=now()))
            ORDER BY created_at,subscription_id LIMIT 1 FOR UPDATE SKIP LOCKED
          )
          UPDATE billing_fulfillment_outbox o SET state='leased',lease_id=$2,
            lease_until=now()+interval '30 seconds',attempts=o.attempts+1,
            target_digest=coalesce(o.target_digest,$3)
          FROM next n WHERE o.organization_id=n.organization_id AND o.subscription_id=n.subscription_id
          RETURNING o.subscription_id,o.attempts,o.target_digest
        `, [t.organizationId,lease,digest]);
        return claimed;
      });
      if (!row) continue;
      processed++;
      let entitlementId: string | undefined, failure: string | undefined;
      try {
        if (row.target_digest !== digest) throw Error("target_changed");
        entitlementId = await deliver(t, await snapshot(t.organizationId,row.subscription_id));
      } catch (e) {
        const code = e instanceof Error ? e.message : "";
        failure = /^(target_changed|snapshot_ineligible|tenant_denied|token_invalid|invalid_response|invalid_receipt|(token|check|fulfillment)_\d{3})$/.test(code)
          ? code : "transport_error";
      }
      if (entitlementId) {
        await db.query(`
          UPDATE billing_fulfillment_outbox SET state='delivered',entitlement_id=$4,
            delivered_at=now(),lease_id=NULL,lease_until=NULL,last_error=NULL
          WHERE organization_id=$1 AND subscription_id=$2 AND lease_id=$3
        `, [t.organizationId,row.subscription_id,lease,entitlementId]);
      } else {
        const dead = row.attempts>=8 || /^(target_changed|snapshot_ineligible|tenant_denied|token_invalid|fulfillment_(400|403|404|409)|check_(400|403|404))$/.test(failure!);
        await db.query(`
          UPDATE billing_fulfillment_outbox SET state=$4,last_error=$5,
            lease_id=NULL,lease_until=NULL,available_at=now()+($6::integer*interval '1 second')
          WHERE organization_id=$1 AND subscription_id=$2 AND lease_id=$3
        `, [t.organizationId,row.subscription_id,lease,dead?"dead":"pending",failure,Math.min(300,2**row.attempts)]);
      }
    }
    return processed;
  }
  return { tick };
}
