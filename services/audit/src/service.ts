import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { Database, type Actor } from "../../../packages/runtime/src/index.js";
import {
  cursorSchema,
  type AuditInput,
  type ListQuery,
  type StatsQuery,
} from "./schema.js";

// The event's asserted source/action/subject are not authorization claims.
// Authorization always comes from the authenticated actor and validated Tenant.
type Row = Record<string, any>;
const toIso = (value: string | Date) => new Date(value).toISOString();
function view(row: Row) {
  return {
    id: row.id,
    eventId: row.event_id,
    tenantId: row.organization_id,
    submittedBy: {
      kind: row.submitter_kind,
      id: row.submitted_by,
      clientId: row.client_id,
      resource: row.resource,
    },
    source: row.source,
    action: row.action,
    category: row.category,
    severity: row.severity,
    outcome: row.outcome,
    occurredAt: toIso(row.occurred_at),
    receivedAt: toIso(row.received_at),
    correlationId: row.correlation_id ?? null,
    requestId: row.request_id ?? null,
    subject: row.subject_id
      ? { type: row.subject_type, id: row.subject_id }
      : null,
    reportedActorId: row.reported_actor_id ?? null,
    attributes:
      typeof row.attributes === "string"
        ? JSON.parse(row.attributes)
        : row.attributes,
  };
}
function stableJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  return (
    "{" +
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => JSON.stringify(k) + ":" + stableJson(v))
      .join(",") +
    "}"
  );
}
function normalize(input: AuditInput) {
  return {
    ...input,
    eventId: input.eventId.toLowerCase(),
    occurredAt: toIso(input.occurredAt),
    correlationId: input.correlationId?.toLowerCase() ?? null,
    requestId: input.requestId?.toLowerCase() ?? null,
    subject: input.subject
      ? { type: input.subject.type, id: input.subject.id.toLowerCase() }
      : null,
    reportedActorId: input.reportedActorId?.toLowerCase() ?? null,
    attributes: input.attributes ?? {},
  };
}
function decodeCursor(cursor: string): [string, string] {
  try {
    const bytes = Buffer.from(cursor, "base64url");
    if (bytes.toString("base64url") !== cursor)
      throw new Error("Noncanonical cursor");
    const pair = cursorSchema.parse(JSON.parse(bytes.toString("utf8")));
    // Cursor values are constrained and used exclusively as SQL parameters, and
    // never select an organization. Valid for this Tenant's query only.
    return [toIso(pair[0]), pair[1]];
  } catch {
    throw new BadRequestException("Invalid audit cursor");
  }
}
function encodeCursor(row: Row) {
  return Buffer.from(JSON.stringify([toIso(row.received_at), row.id])).toString(
    "base64url",
  );
}
function timeRange(from: string | undefined, to: string | undefined) {
  const start = from ? toIso(from) : undefined;
  const end = to ? toIso(to) : undefined;
  if (start && end && start >= end)
    throw new BadRequestException("from must precede to");
  return { start, end };
}
@Injectable()
export class AuditService {
  constructor(private readonly db: Database) {}

  async ingest(actor: Actor, input: AuditInput) {
    const data = normalize(input);
    if (new Date(data.occurredAt).getTime() > Date.now() + 300_000)
      throw new BadRequestException(
        "occurredAt cannot exceed 5 minutes into the future",
      );
    // A user token is not allowed to assert a different authenticated subject.
    // The reported actor field remains a separate untrusted business context.
    const submittedBy = actor.kind === "user" ? actor.subject : actor.clientId;
    if (!submittedBy)
      throw new ForbiddenException("Missing authenticated subject");
    const digest = createHash("sha256").update(stableJson(data)).digest("hex");
    return this.db.tx(async (q) => {
      const params = [
        randomUUID(),
        actor.organizationId,
        actor.resource,
        actor.clientId,
        submittedBy,
        actor.kind,
        data.eventId,
        digest,
        data.source,
        data.action,
        data.category,
        data.severity,
        data.outcome,
        data.occurredAt,
        data.correlationId,
        data.requestId,
        data.subject?.type ?? null,
        data.subject?.id ?? null,
        data.reportedActorId,
        JSON.stringify(data.attributes),
      ];
      const inserted = await q.query(
        `INSERT INTO audit_events(id,organization_id,resource,client_id,submitted_by,submitter_kind,event_id,payload_digest,source,action,category,severity,outcome,occurred_at,correlation_id,request_id,subject_type,subject_id,reported_actor_id,attributes)
        VALUES(${params.map((_, i) => "$" + (i + 1)).join(",")}) ON CONFLICT(organization_id,resource,client_id,submitter_kind,submitted_by,event_id) DO NOTHING RETURNING *`,
        params,
      );
      if (inserted.length) return { event: view(inserted[0]), replayed: false };
      const prior = (
        await q.query(
          `SELECT * FROM audit_events WHERE organization_id=$1 AND resource=$2 AND client_id=$3 AND submitted_by=$4 AND submitter_kind=$5 AND event_id=$6`,
          [
            actor.organizationId,
            actor.resource,
            actor.clientId,
            submittedBy,
            actor.kind,
            data.eventId,
          ],
        )
      )[0];
      if (!prior || prior.payload_digest !== digest)
        throw new ConflictException(
          "eventId already used for a different payload",
        );
      return { event: view(prior), replayed: true };
    });
  }

  async list(actor: Actor, query: ListQuery) {
    const { start, end } = timeRange(query.from, query.to);
    const values: unknown[] = [actor.organizationId];
    const where = ["organization_id=$1"];
    function filter(sql: string, value: unknown) {
      if (value !== undefined) {
        values.push(value);
        where.push(sql + "$" + values.length);
      }
    }
    // All fragments are static and all user inputs are parameterized.
    filter("source=", query.source);
    filter("action=", query.action);
    filter("category=", query.category);
    filter("severity=", query.severity);
    filter("outcome=", query.outcome);
    filter("correlation_id=", query.correlationId);
    filter("request_id=", query.requestId);
    filter("received_at>=", start);
    filter("received_at<", end);
    if (query.cursor) {
      const [receivedAt, id] = decodeCursor(query.cursor);
      values.push(receivedAt, id);
      where.push(
        `(received_at,id)<($${values.length - 1}::timestamptz,$${values.length}::uuid)`,
      );
    }
    const limit = query.limit ?? 50;
    values.push(limit + 1);
    const rows = await this.db.query(
      `SELECT * FROM audit_events WHERE ${where.join(" AND ")} ORDER BY received_at DESC,id DESC LIMIT $${values.length}`,
      values,
    );
    const page = rows.slice(0, limit);
    return {
      items: page.map(view),
      nextCursor:
        rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
    };
  }

  async get(actor: Actor, id: string) {
    const row = (
      await this.db.query(
        `SELECT * FROM audit_events WHERE organization_id=$1 AND id=$2`,
        [actor.organizationId, id],
      )
    )[0];
    if (!row) throw new NotFoundException("Audit event not found");
    return view(row);
  }

  async stats(actor: Actor, query: StatsQuery) {
    const now = new Date().toISOString();
    const to = query.to ?? now;
    const from =
      query.from ??
      new Date(new Date(to).getTime() - 7 * 86400_000).toISOString();
    const { start, end } = timeRange(from, to);
    if (new Date(end!).getTime() - new Date(start!).getTime() > 31 * 86400_000)
      throw new BadRequestException("Maximum statistics window is 31 days");
    const params: unknown[] = [actor.organizationId, start, end];
    if (query.source) params.push(query.source);
    const where = `organization_id=$1 AND received_at>=$2 AND received_at<$3 ${query.source ? "AND source=$4" : ""}`;
    const rows = await this.db.query(
      `SELECT category,severity,outcome,count(*)::text AS count FROM audit_events WHERE ${where} GROUP BY category,severity,outcome ORDER BY category,severity,outcome`,
      params,
    );
    const operations = (
      await this.db.query(
        `SELECT count(*)::text AS count,
      count(*) FILTER(WHERE outcome='failure' OR outcome='denied')::text AS failures,
      count(*) FILTER(WHERE attributes ? 'durationMs')::text AS measured_count,
      avg((attributes->>'durationMs')::numeric) FILTER(WHERE attributes ? 'durationMs')::text AS average_duration_ms
      FROM audit_events WHERE ${where} AND category='operation'`,
        params,
      )
    )[0];
    const count = (value: string | number) => Number(value);
    return {
      from: start,
      to: end,
      groups: rows.map((r) => ({
        category: r.category,
        severity: r.severity,
        outcome: r.outcome,
        count: count(r.count),
      })),
      operations: {
        count: count(operations.count),
        failures: count(operations.failures),
        measuredCount: count(operations.measured_count),
        averageDurationMs:
          operations.average_duration_ms == null
            ? null
            : Number(operations.average_duration_ms),
      },
    };
  }
}
