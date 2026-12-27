import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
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

const priorities = ["low", "normal", "high", "urgent"] as const;
const statuses = [
  "open",
  "in_progress",
  "waiting_customer",
  "resolved",
  "closed",
] as const;
type Status = (typeof statuses)[number];
type PrincipalKey = { kind: "machine" | "user"; id: string };
const slaMinutes: Record<(typeof priorities)[number], number> = {
  low: 72 * 60,
  normal: 24 * 60,
  high: 4 * 60,
  urgent: 60,
};
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (x) => !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(x),
      "Unsupported control character",
    );
const key = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);
const ticketId = z.string().uuid();
const cursor = z
  .string()
  .regex(/^[1-9][0-9]{0,18}$/)
  .refine((x) => BigInt(x) <= 9223372036854775807n, "Invalid cursor");
const pagination = {
  limit: z
    .string()
    .regex(/^[1-9][0-9]?$/)
    .transform(Number)
    .optional(),
  after: cursor.optional(),
};
const filters = z
  .object({
    ...pagination,
    status: z.enum(statuses).optional(),
    priority: z.enum(priorities).optional(),
  })
  .strict();
const supportFilters = filters
  .extend({
    assignee: z.enum(["mine", "unassigned"]).optional(),
    overdue: z.enum(["true", "false"]).optional(),
  })
  .strict();
const historyFilters = z.object(pagination).strict();
const createBody = z
  .object({
    idempotencyKey: key,
    title: text(160),
    message: text(8000),
    category: text(80).optional(),
    priority: z.enum(priorities).default("normal"),
  })
  .strict();
const replyBody = z
  .object({ idempotencyKey: key, message: text(8000) })
  .strict();
const revisionBody = z
  .object({ version: z.number().int().positive().max(2147483646) })
  .strict();
const transitionBody = revisionBody
  .extend({ status: z.enum(["in_progress", "waiting_customer", "resolved"]) })
  .strict();

type TicketRow = {
  organization_id: string;
  id: string;
  seq: string | number;
  owner_kind: PrincipalKey["kind"];
  owner_id: string;
  owner_client_id: string;
  title: string;
  category: string | null;
  priority: (typeof priorities)[number];
  status: Status;
  assignee_kind: PrincipalKey["kind"] | null;
  assignee_id: string | null;
  version: number;
  due_at: Date | string;
  created_at: Date | string;
  updated_at: Date | string;
  request_hash: string;
  create_key: string;
};
type EventRow = {
  id: string;
  seq: string | number;
  ticket_id: string;
  event_type: string;
  actor_kind: PrincipalKey["kind"];
  actor_id: string;
  actor_client_id: string;
  data: Record<string, unknown>;
  created_at: Date | string;
};
const projection =
  "organization_id,id,seq::text,owner_kind,owner_id,owner_client_id,title,category,priority,status,assignee_kind,assignee_id,version,due_at,created_at,updated_at,request_hash,create_key";
const eventProjection =
  "id,seq::text,ticket_id,event_type,actor_kind,actor_id,actor_client_id,data,created_at";
const digest = (x: unknown) =>
  createHash("sha256").update(JSON.stringify(x)).digest("hex");
const nowIso = (x: Date | string) => new Date(x).toISOString();
function principal(actor: Actor): PrincipalKey {
  const id = actor.kind === "user" ? actor.subject : actor.clientId;
  if (!id || id.length > 255)
    throw new ForbiddenException("Verified actor identity required");
  return { kind: actor.kind, id };
}
function isAssignee(t: TicketRow, actor: Actor) {
  const p = principal(actor);
  return t.assignee_kind === p.kind && t.assignee_id === p.id;
}
function view(t: TicketRow) {
  return {
    id: t.id,
    cursor: String(t.seq),
    title: t.title,
    category: t.category,
    priority: t.priority,
    status: t.status,
    owner: { kind: t.owner_kind, id: t.owner_id },
    assignee: t.assignee_id
      ? { kind: t.assignee_kind, id: t.assignee_id }
      : null,
    version: t.version,
    dueAt: nowIso(t.due_at),
    createdAt: nowIso(t.created_at),
    updatedAt: nowIso(t.updated_at),
  };
}
function eventView(e: EventRow) {
  return {
    id: e.id,
    cursor: String(e.seq),
    type: e.event_type,
    actor: { kind: e.actor_kind, id: e.actor_id, clientId: e.actor_client_id },
    data: e.data,
    createdAt: nowIso(e.created_at),
  };
}
function page<T extends { seq: string | number }, U>(
  rows: T[],
  limit: number,
  mapper: (r: T) => U,
) {
  const items = rows.slice(0, limit);
  return {
    items: items.map(mapper),
    nextCursor: rows.length > limit ? String(items.at(-1)!.seq) : null,
  };
}
interface QueryExecutor {
  query<T extends Record<string, any> = Record<string, any>>(
    sql: string,
    params?: any[],
  ): Promise<T[]>;
}

@Injectable()
class Tickets {
  constructor(private readonly db: Database) {}
  private async get(
    q: QueryExecutor,
    actor: Actor,
    id: string,
    support: boolean,
    lock = false,
  ): Promise<TicketRow> {
    const p = principal(actor);
    const params = support
      ? [actor.organizationId, id]
      : [actor.organizationId, id, p.kind, p.id];
    const rows = await q.query<TicketRow>(
      `SELECT ${projection} FROM tickets WHERE organization_id=$1 AND id=$2${support ? "" : " AND owner_kind=$3 AND owner_id=$4"}${lock ? " FOR UPDATE" : ""}`,
      params,
    );
    if (!rows[0]) throw new NotFoundException("Ticket not found");
    return rows[0];
  }
  private async addEvent(
    q: QueryExecutor,
    actor: Actor,
    ticket: TicketRow,
    eventType: string,
    data: Record<string, unknown>,
    idempotencyKey?: string,
    requestHash?: string,
  ) {
    const p = principal(actor);
    const event = (
      await q.query<EventRow>(
        `INSERT INTO ticket_events
        (organization_id,id,ticket_id,event_type,actor_kind,actor_id,actor_client_id,data,idempotency_key,request_hash)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10) RETURNING ${eventProjection}`,
        [
          actor.organizationId,
          randomUUID(),
          ticket.id,
          eventType,
          p.kind,
          p.id,
          actor.clientId,
          JSON.stringify(data),
          idempotencyKey ?? null,
          requestHash ?? null,
        ],
      )
    )[0];
    // Minimal durable event per sink, in the same transaction as the ticket.
    // Message, title, recipient and authenticated actor details never enter the outbox.
    const sinks =
      eventType === "created" ||
      eventType === "reply" ||
      eventType === "status_changed"
        ? ["audit", "notification"]
        : ["audit"];
    for (const sink of sinks)
      await q.query(
        `INSERT INTO ticket_outbox(organization_id,event_id,ticket_id,event_type,sink,occurred_at) VALUES($1,$2,$3,$4,$5,$6)`,
        [
          actor.organizationId,
          event.id,
          ticket.id,
          eventType,
          sink,
          event.created_at,
        ],
      );
    return event;
  }
  async create(actor: Actor, input: z.infer<typeof createBody>) {
    const p = principal(actor);
    const { idempotencyKey, title, category, priority, message } = input;
    const hash = digest({
      title,
      category: category ?? null,
      priority,
      message,
    });
    return this.db.tx(async (q) => {
      const row = (
        await q.query<TicketRow>(
          `INSERT INTO tickets
           (organization_id,id,owner_kind,owner_id,owner_client_id,title,category,priority,status,due_at,create_key,request_hash)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'open',now() + ($9::integer * interval '1 minute'),$10,$11)
           ON CONFLICT (organization_id,owner_kind,owner_id,create_key) DO NOTHING RETURNING ${projection}`,
          [
            actor.organizationId,
            randomUUID(),
            p.kind,
            p.id,
            actor.clientId,
            title,
            category ?? null,
            priority,
            slaMinutes[priority],
            idempotencyKey,
            hash,
          ],
        )
      )[0];
      if (row) {
        await this.addEvent(q, actor, row, "created", {
          message,
          title,
          category: category ?? null,
          priority,
        });
        return { ticket: view(row), duplicate: false };
      }
      const existing = (
        await q.query<TicketRow>(
          `SELECT ${projection} FROM tickets WHERE organization_id=$1 AND owner_kind=$2 AND owner_id=$3 AND create_key=$4`,
          [actor.organizationId, p.kind, p.id, idempotencyKey],
        )
      )[0];
      if (!existing || existing.request_hash !== hash)
        throw new ConflictException(
          "Idempotency key already used with another request",
        );
      return { ticket: view(existing), duplicate: true };
    });
  }
  async detail(actor: Actor, id: string, support = false) {
    return view(await this.get(this.db, actor, id, support));
  }
  async list(
    actor: Actor,
    query: z.infer<typeof supportFilters>,
    support = false,
  ) {
    const p = principal(actor);
    const params: any[] = [actor.organizationId];
    const conditions = ["organization_id=$1"];
    function add(column: string, value: any, op = "=") {
      params.push(value);
      conditions.push(`${column}${op}$${params.length}`);
    }
    if (!support) {
      add("owner_kind", p.kind);
      add("owner_id", p.id);
    }
    if (query.status) add("status", query.status);
    if (query.priority) add("priority", query.priority);
    if (query.after) add("seq", query.after, "<");
    if (support && query.assignee === "mine") {
      add("assignee_kind", p.kind);
      add("assignee_id", p.id);
    }
    if (support && query.assignee === "unassigned")
      conditions.push("assignee_id IS NULL");
    if (support && query.overdue !== undefined) {
      const late = "(due_at < now() AND status NOT IN ('resolved','closed'))";
      conditions.push(query.overdue === "true" ? late : "NOT " + late);
    }
    const limit = query.limit ?? 30;
    params.push(limit + 1);
    const rows = await this.db.query<TicketRow>(
      `SELECT ${projection} FROM tickets WHERE ${conditions.join(" AND ")} ORDER BY tickets.seq DESC LIMIT $${params.length}`,
      params,
    );
    return page(rows, limit, view);
  }
  async history(
    actor: Actor,
    id: string,
    query: z.infer<typeof historyFilters>,
    support = false,
  ) {
    await this.get(this.db, actor, id, support);
    const params: any[] = [actor.organizationId, id];
    const limit = query.limit ?? 30;
    if (query.after) params.push(query.after);
    params.push(limit + 1);
    const rows = await this.db.query<EventRow>(
      `SELECT ${eventProjection} FROM ticket_events WHERE organization_id=$1 AND ticket_id=$2
        ${query.after ? "AND seq>$3" : ""} ORDER BY ticket_events.seq ASC LIMIT $${params.length}`,
      params,
    );
    return page(rows, limit, eventView);
  }
  private async update(
    q: QueryExecutor,
    t: TicketRow,
    status: Status,
    assignee: PrincipalKey | null,
  ) {
    return (
      await q.query<TicketRow>(
        `UPDATE tickets SET status=$3,assignee_kind=$4,assignee_id=$5,version=version+1,updated_at=now()
        WHERE organization_id=$1 AND id=$2 RETURNING ${projection}`,
        [
          t.organization_id,
          t.id,
          status,
          assignee?.kind ?? null,
          assignee?.id ?? null,
        ],
      )
    )[0];
  }
  private assignee(t: TicketRow): PrincipalKey | null {
    return t.assignee_kind && t.assignee_id
      ? { kind: t.assignee_kind, id: t.assignee_id }
      : null;
  }
  private version(t: TicketRow, expected: number) {
    if (expected !== t.version)
      throw new ConflictException(
        "Ticket version changed; reload before retrying",
      );
  }
  async reply(
    actor: Actor,
    id: string,
    input: z.infer<typeof replyBody>,
    support = false,
  ) {
    const p = principal(actor);
    const hash = digest({ message: input.message, support });
    return this.db.tx(async (q) => {
      const t = await this.get(q, actor, id, support, true);
      const old = (
        await q.query<EventRow & { request_hash: string }>(
          `SELECT ${eventProjection},request_hash FROM ticket_events
          WHERE organization_id=$1 AND ticket_id=$2 AND actor_kind=$3 AND actor_id=$4 AND idempotency_key=$5`,
          [actor.organizationId, id, p.kind, p.id, input.idempotencyKey],
        )
      )[0];
      if (old) {
        if (old.request_hash !== hash)
          throw new ConflictException(
            "Idempotency key already used with another reply",
          );
        return { ticket: view(t), event: eventView(old), duplicate: true };
      }
      if (t.status === "closed" || t.status === "resolved")
        throw new ConflictException("Reopen resolved tickets before replying");
      if (support && !isAssignee(t, actor))
        throw new ForbiddenException("Claim the ticket before replying");
      const status =
        !support && t.status === "waiting_customer" ? "in_progress" : t.status;
      const updated = await this.update(q, t, status, this.assignee(t));
      const e = await this.addEvent(
        q,
        actor,
        t,
        "reply",
        {
          message: input.message,
          author: support ? "support" : "owner",
          previousStatus: t.status,
          status,
        },
        input.idempotencyKey,
        hash,
      );
      return { ticket: view(updated), event: eventView(e), duplicate: false };
    });
  }
  async assign(
    actor: Actor,
    id: string,
    version: number,
    action: "claim" | "release" | "force_release",
  ) {
    return this.db.tx(async (q) => {
      const t = await this.get(q, actor, id, true, true);
      this.version(t, version);
      if (t.status === "closed" || t.status === "resolved")
        throw new ConflictException("Cannot assign an inactive ticket");
      const p = principal(actor);
      const oldAssignee = this.assignee(t);
      if (action === "claim") {
        if (isAssignee(t, actor)) return view(t);
        if (oldAssignee)
          throw new ConflictException("Ticket is already assigned");
        const updated = await this.update(q, t, "in_progress", p);
        await this.addEvent(q, actor, t, "assigned", {
          assignee: p,
          previousStatus: t.status,
          status: updated.status,
        });
        return view(updated);
      }
      if (!oldAssignee) return view(t);
      if (action === "release" && !isAssignee(t, actor))
        throw new ForbiddenException("Only the current assignee may release");
      const updated = await this.update(q, t, "open", null);
      await this.addEvent(q, actor, t, "released", {
        previousAssignee: oldAssignee,
        forced: action === "force_release",
        previousStatus: t.status,
        status: updated.status,
      });
      return view(updated);
    });
  }
  async transition(
    actor: Actor,
    id: string,
    version: number,
    desired: Status,
    support: boolean,
  ) {
    return this.db.tx(async (q) => {
      const t = await this.get(q, actor, id, support, true);
      this.version(t, version);
      let status = desired;
      let assignee = this.assignee(t);
      if (support) {
        if (!isAssignee(t, actor))
          throw new ForbiddenException(
            "Claim the ticket before changing status",
          );
        const transitions: Partial<Record<Status, Status[]>> = {
          in_progress: ["waiting_customer", "resolved"],
          waiting_customer: ["in_progress", "resolved"],
        };
        if (!transitions[t.status]?.includes(status))
          throw new ConflictException("Invalid status transition");
      } else {
        if (t.status !== "resolved")
          throw new ConflictException(
            "Only resolved tickets may be closed or reopened",
          );
        if (status === "open") {
          assignee = null;
        } else if (status !== "closed")
          throw new BadRequestException("Unsupported transition");
      }
      const updated = await this.update(q, t, status, assignee);
      await this.addEvent(q, actor, t, "status_changed", {
        previousStatus: t.status,
        status: updated.status,
        previousAssignee: this.assignee(t),
        assignee,
      });
      return view(updated);
    });
  }
}

@Controller("api/v1/ticketing")
class TicketingController {
  constructor(private readonly tickets: Tickets) {}
  @Post("tickets")
  @Permission("ticketing.write")
  create(@Principal() actor: Actor, @Body() body: unknown) {
    return this.tickets.create(actor, parse(createBody, body));
  }
  @Get("tickets")
  @Permission("ticketing.read")
  list(@Principal() actor: Actor, @Query() query: unknown) {
    return this.tickets.list(actor, parse(filters, query));
  }
  @Get("tickets/:id")
  @Permission("ticketing.read")
  detail(@Principal() actor: Actor, @Param("id") id: string) {
    return this.tickets.detail(actor, parse(ticketId, id));
  }
  @Get("tickets/:id/history")
  @Permission("ticketing.read")
  history(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    return this.tickets.history(
      actor,
      parse(ticketId, id),
      parse(historyFilters, query),
    );
  }
  @Post("tickets/:id/replies")
  @Permission("ticketing.write")
  reply(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.reply(
      actor,
      parse(ticketId, id),
      parse(replyBody, body),
    );
  }
  @Post("tickets/:id/close")
  @HttpCode(200)
  @Permission("ticketing.write")
  close(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.transition(
      actor,
      parse(ticketId, id),
      parse(revisionBody, body).version,
      "closed",
      false,
    );
  }
  @Post("tickets/:id/reopen")
  @HttpCode(200)
  @Permission("ticketing.write")
  reopen(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.transition(
      actor,
      parse(ticketId, id),
      parse(revisionBody, body).version,
      "open",
      false,
    );
  }

  @Get("support/tickets")
  @Permission("ticketing.support.read")
  supportList(@Principal() actor: Actor, @Query() query: unknown) {
    return this.tickets.list(actor, parse(supportFilters, query), true);
  }
  @Get("support/tickets/:id")
  @Permission("ticketing.support.read")
  supportDetail(@Principal() actor: Actor, @Param("id") id: string) {
    return this.tickets.detail(actor, parse(ticketId, id), true);
  }
  @Get("support/tickets/:id/history")
  @Permission("ticketing.support.read")
  supportHistory(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Query() query: unknown,
  ) {
    return this.tickets.history(
      actor,
      parse(ticketId, id),
      parse(historyFilters, query),
      true,
    );
  }
  @Post("support/tickets/:id/replies")
  @Permission("ticketing.support.reply")
  supportReply(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.reply(
      actor,
      parse(ticketId, id),
      parse(replyBody, body),
      true,
    );
  }
  @Post("support/tickets/:id/claim")
  @HttpCode(200)
  @Permission("ticketing.support.assign")
  claim(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.assign(
      actor,
      parse(ticketId, id),
      parse(revisionBody, body).version,
      "claim",
    );
  }
  @Post("support/tickets/:id/release")
  @HttpCode(200)
  @Permission("ticketing.support.assign")
  release(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.assign(
      actor,
      parse(ticketId, id),
      parse(revisionBody, body).version,
      "release",
    );
  }
  @Post("support/tickets/:id/force-release")
  @HttpCode(200)
  @Permission("ticketing.support.manage")
  forceRelease(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.tickets.assign(
      actor,
      parse(ticketId, id),
      parse(revisionBody, body).version,
      "force_release",
    );
  }
  @Post("support/tickets/:id/status")
  @HttpCode(200)
  @Permission("ticketing.support.transition")
  status(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(transitionBody, body);
    return this.tickets.transition(
      actor,
      parse(ticketId, id),
      input.version,
      input.status,
      true,
    );
  }
}

@Module({ controllers: [TicketingController], providers: [Tickets] })
class TicketingModule {}

export const service = {
  name: "ticketing",
  module: TicketingModule,
  schema: `
CREATE TABLE IF NOT EXISTS tickets (
  organization_id uuid NOT NULL,
  id uuid NOT NULL,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE NOT NULL,
  owner_kind text NOT NULL CHECK (owner_kind IN ('machine','user')),
  owner_id text NOT NULL,
  owner_client_id text NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 160),
  category text,
  priority text NOT NULL CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL CHECK (status IN ('open','in_progress','waiting_customer','resolved','closed')),
  assignee_kind text CHECK (assignee_kind IN ('machine','user')),
  assignee_id text,
  version int NOT NULL DEFAULT 1 CHECK (version > 0),
  due_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  create_key text NOT NULL,
  request_hash text NOT NULL,
  PRIMARY KEY (organization_id,id),
  UNIQUE (organization_id,owner_kind,owner_id,create_key),
  CHECK ((assignee_id IS NULL) = (assignee_kind IS NULL)),
  CHECK (status NOT IN ('in_progress','waiting_customer') OR assignee_id IS NOT NULL),
  CHECK (status <> 'open' OR assignee_id IS NULL)
);
CREATE INDEX IF NOT EXISTS tickets_owner_idx ON tickets(organization_id,owner_kind,owner_id,seq DESC);
CREATE INDEX IF NOT EXISTS tickets_queue_idx ON tickets(organization_id,status,priority,seq DESC);
CREATE INDEX IF NOT EXISTS tickets_assignee_idx ON tickets(organization_id,assignee_kind,assignee_id,seq DESC);
CREATE INDEX IF NOT EXISTS tickets_sla_idx ON tickets(organization_id,due_at) WHERE status NOT IN ('resolved','closed');
CREATE TABLE IF NOT EXISTS ticket_events (
  organization_id uuid NOT NULL,
  id uuid NOT NULL,
  seq bigint GENERATED ALWAYS AS IDENTITY UNIQUE NOT NULL,
  ticket_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','reply','assigned','released','status_changed')),
  actor_kind text NOT NULL CHECK (actor_kind IN ('machine','user')),
  actor_id text NOT NULL,
  actor_client_id text NOT NULL,
  data jsonb NOT NULL,
  idempotency_key text,
  request_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id,id),
  FOREIGN KEY (organization_id,ticket_id) REFERENCES tickets(organization_id,id),
  UNIQUE (organization_id,ticket_id,actor_kind,actor_id,idempotency_key),
  CHECK ((idempotency_key IS NULL) = (request_hash IS NULL))
);
CREATE INDEX IF NOT EXISTS ticket_events_ticket_idx ON ticket_events(organization_id,ticket_id,seq);
CREATE TABLE IF NOT EXISTS ticket_outbox(
 organization_id uuid NOT NULL,event_id uuid NOT NULL,ticket_id uuid NOT NULL,event_type text NOT NULL,
 sink text NOT NULL CHECK(sink IN ('audit','notification')),occurred_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','leased','delivered','dead')),
 attempts integer NOT NULL DEFAULT 0,target_digest text,last_error text,available_at timestamptz NOT NULL DEFAULT now(),lease_id uuid,lease_until timestamptz,delivered_at timestamptz,
 PRIMARY KEY(organization_id,event_id,sink),FOREIGN KEY(organization_id,event_id) REFERENCES ticket_events(organization_id,id)
);
CREATE INDEX IF NOT EXISTS ticket_outbox_pending_idx ON ticket_outbox(organization_id,sink,available_at) WHERE state IN ('pending','leased');
`,
};
