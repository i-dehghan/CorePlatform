import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Injectable,
  Module,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from "@nestjs/common";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import {
  Database,
  Permission,
  Principal,
  parse,
  type Actor,
} from "../../../packages/runtime/src/index.js";
const schema = `
CREATE TABLE IF NOT EXISTS notification_templates (
 organization_id uuid NOT NULL, code text NOT NULL, version integer NOT NULL CHECK(version>0), channel text NOT NULL CHECK(channel IN ('sms','email','push')), subject text, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(organization_id,code,version)
);
CREATE TABLE IF NOT EXISTS notification_jobs (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, client_id text NOT NULL, idempotency_key text NOT NULL, request_digest text NOT NULL, template_code text NOT NULL, template_version integer NOT NULL, channel text NOT NULL, recipient text NOT NULL, subject text, content text NOT NULL, status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sandbox_delivered','sandbox_failed')), created_at timestamptz NOT NULL DEFAULT now(), available_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz, FOREIGN KEY(organization_id,template_code,template_version) REFERENCES notification_templates(organization_id,code,version), UNIQUE(organization_id,client_id,idempotency_key)
);
CREATE INDEX IF NOT EXISTS notification_dispatch_idx ON notification_jobs(organization_id,available_at,id) WHERE status='queued';
CREATE INDEX IF NOT EXISTS notification_history_idx ON notification_jobs(organization_id,created_at DESC,id DESC);
`;
const code = z.string().regex(/^[a-z][a-z0-9._-]{0,63}$/),
  key = z.string().regex(/^[a-zA-Z0-9._:-]{1,128}$/),
  uuid = z.string().uuid();
const templateInput = z
  .object({
    code,
    channel: z.enum(["sms", "email", "push"]),
    subject: z.string().min(1).max(200).optional(),
    body: z.string().min(1).max(4000),
  })
  .strict();
const enqueueInput = z
  .object({
    template: code,
    version: z.number().int().positive(),
    recipient: z.string().min(1).max(254),
    variables: z.record(
      z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/),
      z.string().max(512),
    ),
    idempotencyKey: key,
    delaySeconds: z.number().int().min(0).max(86400).default(0),
  })
  .strict();
function placeholders(s: string) {
  const tokens = [...s.matchAll(/\{\{([a-zA-Z][a-zA-Z0-9_]{0,39})\}\}/g)].map(
    (m) => m[1],
  );
  const rest = s.replace(/\{\{[a-zA-Z][a-zA-Z0-9_]{0,39}\}\}/g, "");
  if (/[{}]/.test(rest))
    throw new BadRequestException("Invalid template syntax");
  return tokens;
}
function render(s: string, vars: Record<string, string>) {
  return s.replace(
    /\{\{([a-zA-Z][a-zA-Z0-9_]{0,39})\}\}/g,
    (_, name) => vars[name],
  );
}
function recipientValid(channel: string, recipient: string) {
  return channel === "sms"
    ? /^\+[1-9]\d{7,14}$/.test(recipient)
    : channel === "email"
      ? z.string().email().safeParse(recipient).success
      : /^[A-Za-z0-9._:-]{8,254}$/.test(recipient);
}
function mask(recipient: string) {
  return recipient.slice(0, 2) + "***" + recipient.slice(-2);
}
const summary = (r: any) => ({
  id: r.id,
  template: r.template_code,
  version: r.template_version,
  channel: r.channel,
  recipient: mask(r.recipient),
  status: r.status,
  createdAt: r.cursor_time ?? r.created_at,
  availableAt: r.available_at,
  deliveredAt: r.delivered_at,
});
@Injectable()
class NotificationService {
  constructor(private db: Database) {}
  async template(actor: Actor, input: unknown) {
    const t = parse(templateInput, input);
    if (t.channel === "email" && !t.subject)
      throw new BadRequestException("Email subject required");
    if (t.channel !== "email" && t.subject)
      throw new BadRequestException("Subject is for email only");
    const names = new Set([
      ...placeholders(t.body),
      ...placeholders(t.subject ?? ""),
    ]);
    if (names.size > 20) throw new BadRequestException("Too many placeholders");
    return this.db.tx(async (q) => {
      await q.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        actor.organizationId + ":notification-template:" + t.code,
      ]);
      const [{ version }] = await q.query(
        "SELECT coalesce(max(version),0)+1 AS version FROM notification_templates WHERE organization_id=$1 AND code=$2",
        [actor.organizationId, t.code],
      );
      const [r] = await q.query(
        "INSERT INTO notification_templates(organization_id,code,version,channel,subject,body) VALUES($1,$2,$3,$4,$5,$6) RETURNING code,version,channel,subject,body,created_at",
        [
          actor.organizationId,
          t.code,
          version,
          t.channel,
          t.subject ?? null,
          t.body,
        ],
      );
      return r;
    });
  }
  async listTemplates(actor: Actor) {
    return this.db.query(
      "SELECT code,version,channel,subject,body,created_at FROM notification_templates WHERE organization_id=$1 ORDER BY code,version DESC LIMIT 200",
      [actor.organizationId],
    );
  }
  async queue(actor: Actor, input: unknown) {
    const x = parse(enqueueInput, input);
    if (Object.keys(x.variables).length > 20)
      throw new BadRequestException("Too many variables");
    const hash = createHash("sha256")
      .update(
        JSON.stringify({
          ...x,
          variables: Object.fromEntries(
            Object.entries(x.variables).sort(([a], [b]) => a.localeCompare(b)),
          ),
        }),
      )
      .digest("hex");
    const client =
      actor.kind === "user"
        ? `user:${actor.subject}`
        : `machine:${actor.clientId}`;
    return this.db.tx(async (q) => {
      const [t] = await q.query(
        "SELECT * FROM notification_templates WHERE organization_id=$1 AND code=$2 AND version=$3",
        [actor.organizationId, x.template, x.version],
      );
      if (!t) throw new NotFoundException("Template not found");
      if (!recipientValid(t.channel, x.recipient))
        throw new BadRequestException("Invalid channel recipient");
      const required = new Set([
        ...placeholders(t.body),
        ...placeholders(t.subject ?? ""),
      ]);
      if (
        required.size !== Object.keys(x.variables).length ||
        [...required].some((n) => !Object.hasOwn(x.variables, n))
      )
        throw new BadRequestException("Template variables must match exactly");
      const content = render(t.body, x.variables),
        subject = t.subject ? render(t.subject, x.variables) : null;
      if (
        content.length > 4000 ||
        (subject && (/[\r\n]/.test(subject) || subject.length > 200))
      )
        throw new BadRequestException("Rendered message exceeds limits");
      const params = [
        randomUUID(),
        actor.organizationId,
        client,
        x.idempotencyKey,
        hash,
        x.template,
        x.version,
        t.channel,
        x.recipient,
        subject,
        content,
        x.delaySeconds,
      ];
      const [created] = await q.query(
        "INSERT INTO notification_jobs(id,organization_id,client_id,idempotency_key,request_digest,template_code,template_version,channel,recipient,subject,content,available_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,now()+($12::integer*interval '1 second')) ON CONFLICT(organization_id,client_id,idempotency_key) DO NOTHING RETURNING *",
        params,
      );
      const [existing] = created
        ? [created]
        : await q.query(
            "SELECT * FROM notification_jobs WHERE organization_id=$1 AND client_id=$2 AND idempotency_key=$3",
            [actor.organizationId, client, x.idempotencyKey],
          );
      if (!existing || existing.request_digest !== hash)
        throw new ConflictException(
          "Idempotency key already used with different request",
        );
      return summary(existing);
    });
  }
  async history(actor: Actor, query: unknown) {
    const x = parse(
      z
        .object({
          limit: z.coerce.number().int().min(1).max(100).default(30),
          status: z
            .enum(["queued", "sandbox_delivered", "sandbox_failed"])
            .optional(),
          before: z.string().datetime({ offset: true }).optional(),
          beforeId: uuid.optional(),
        })
        .strict(),
      query,
    );
    if (Boolean(x.before) !== Boolean(x.beforeId))
      throw new BadRequestException(
        "before and beforeId must be supplied together",
      );
    const rows = await this.db.query(
      `SELECT *,to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_time FROM notification_jobs WHERE organization_id=$1 AND ($2::text IS NULL OR status=$2) AND ($3::timestamptz IS NULL OR (created_at,id)<($3::timestamptz,$4::uuid)) ORDER BY created_at DESC,id DESC LIMIT $5`,
      [
        actor.organizationId,
        x.status ?? null,
        x.before ?? null,
        x.beforeId ?? null,
        x.limit,
      ],
    );
    return rows.map(summary);
  }
  async inbox(actor: Actor, id: unknown) {
    const [r] = await this.db.query(
      "SELECT * FROM notification_jobs WHERE organization_id=$1 AND id=$2 AND status='sandbox_delivered'",
      [actor.organizationId, parse(uuid, id)],
    );
    if (!r) throw new NotFoundException();
    return {
      ...summary(r),
      recipient: r.recipient,
      subject: r.subject,
      body: r.content,
      transport: "sandbox",
    };
  }
  async dispatch(actor: Actor, body: unknown) {
    const x = parse(
      z
        .object({
          limit: z.number().int().min(1).max(50).default(20),
          outcome: z.enum(["delivered", "failed"]).default("delivered"),
        })
        .strict(),
      body,
    );
    return dispatchSandbox(this.db, actor.organizationId, x.limit, x.outcome);
  }
}
// Atomic sandbox delivery: no network request, no SMS/email/push is sent. A
// separate PostgreSQL worker may call the same transaction across tenants.
export async function dispatchSandbox(
  db: Database,
  org: string | null,
  limit: number,
  outcome: "delivered" | "failed" = "delivered",
) {
  const status =
    outcome === "delivered" ? "sandbox_delivered" : "sandbox_failed";
  return db.tx(async (q) => {
    const rows = await q.query(
      "WITH batch AS (SELECT id FROM notification_jobs WHERE status='queued' AND available_at<=now() AND ($1::uuid IS NULL OR organization_id=$1) ORDER BY available_at,id LIMIT $2 FOR UPDATE SKIP LOCKED) UPDATE notification_jobs n SET status=$3,delivered_at=CASE WHEN $3='sandbox_delivered' THEN now() ELSE NULL END FROM batch WHERE n.id=batch.id RETURNING n.id,n.status",
      [org, limit, status],
    );
    return { processed: rows.length, jobs: rows };
  });
}
@Controller("api/v1/notification")
class NotificationController {
  constructor(private service: NotificationService) {}
  @Post("templates") @Permission("notification.templates.write") template(
    @Principal() actor: Actor,
    @Body() body: unknown,
  ) {
    return this.service.template(actor, body);
  }
  @Get("templates") @Permission("notification.templates.read") templates(
    @Principal() actor: Actor,
  ) {
    return this.service.listTemplates(actor);
  }
  @Post("messages") @Permission("notification.send") queue(
    @Principal() actor: Actor,
    @Body() body: unknown,
  ) {
    return this.service.queue(actor, body);
  }
  @Get("messages") @Permission("notification.read") history(
    @Principal() actor: Actor,
    @Query() query: unknown,
  ) {
    return this.service.history(actor, query);
  }
  @Get("sandbox/inbox/:id") @Permission("notification.sandbox.read") inbox(
    @Principal() actor: Actor,
    @Param("id") id: string,
  ) {
    return this.service.inbox(actor, id);
  }
  @Post("sandbox/dispatch")
  @Permission("notification.sandbox.dispatch")
  dispatch(@Principal() actor: Actor, @Body() body: unknown) {
    return this.service.dispatch(actor, body);
  }
}
@Module({
  controllers: [NotificationController],
  providers: [NotificationService],
})
class NotificationModule {}
export const service = {
  name: "notification",
  module: NotificationModule,
  schema,
};
