import { z } from "zod";

// Closed, deliberately small vocabulary: no arbitrary payloads, headers, raw URLs,
// message bodies, stack traces or credentials are accepted by the collector.
export const uuid = z.uuid();
const code = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z][a-z0-9._-]*$/);
export const severity = z.enum(["info", "warn", "error", "critical"]);
export const outcome = z.enum(["success", "failure", "denied", "unknown"]);
export const category = z.enum([
  "authentication",
  "administration",
  "security",
  "operation",
  "business",
]);
export const timestamp = z.iso.datetime({ offset: true });
const attributes = z
  .object({
    httpMethod: z
      .enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"])
      .optional(),
    httpStatus: z.number().int().min(100).max(599).optional(),
    durationMs: z.number().int().min(0).max(86_400_000).optional(),
    retryCount: z.number().int().min(0).max(1000).optional(),
    errorCode: code.optional(),
  })
  .strict();
export const eventInput = z
  .object({
    eventId: uuid,
    source: code,
    action: code,
    category,
    severity,
    outcome,
    occurredAt: timestamp,
    correlationId: uuid.optional(),
    requestId: uuid.optional(),
    subject: z.object({ type: code, id: uuid }).strict().optional(),
    reportedActorId: uuid.optional(),
    attributes: attributes.optional(),
  })
  .strict();
export type AuditInput = z.infer<typeof eventInput>;
const limit = z
  .string()
  .regex(/^(?:[1-9]\d?|100)$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(100))
  .optional();
export const listQuery = z
  .object({
    source: code.optional(),
    action: code.optional(),
    category: category.optional(),
    severity: severity.optional(),
    outcome: outcome.optional(),
    correlationId: uuid.optional(),
    requestId: uuid.optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
    limit,
    cursor: z
      .string()
      .max(256)
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
  })
  .strict();
export const statsQuery = z
  .object({
    source: code.optional(),
    from: timestamp.optional(),
    to: timestamp.optional(),
  })
  .strict();
export const cursorSchema = z.tuple([timestamp, uuid]);
export type ListQuery = z.infer<typeof listQuery>;
export type StatsQuery = z.infer<typeof statsQuery>;
export const migration = `
CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  resource text NOT NULL,
  client_id text NOT NULL,
  submitted_by text NOT NULL,
  submitter_kind text NOT NULL CHECK(submitter_kind IN ('machine','user')),
  event_id uuid NOT NULL,
  payload_digest text NOT NULL,
  source text NOT NULL,
  action text NOT NULL,
  category text NOT NULL CHECK(category IN ('authentication','administration','security','operation','business')),
  severity text NOT NULL CHECK(severity IN ('info','warn','error','critical')),
  outcome text NOT NULL CHECK(outcome IN ('success','failure','denied','unknown')),
  occurred_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT date_trunc('milliseconds',clock_timestamp()),
  correlation_id uuid,
  request_id uuid,
  subject_type text,
  subject_id uuid,
  reported_actor_id uuid,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE(organization_id,resource,client_id,submitter_kind,submitted_by,event_id),
  CHECK((subject_type IS NULL) = (subject_id IS NULL))
);
-- Prevent accidental mutation even outside the HTTP API. This is not a WORM
-- implementation; a database owner can still remove a trigger or the table.
CREATE OR REPLACE FUNCTION audit_reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Audit events are append-only' USING ERRCODE='55000';
END;
$$;
CREATE OR REPLACE TRIGGER audit_events_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON audit_events FOR EACH STATEMENT EXECUTE FUNCTION audit_reject_mutation();
CREATE INDEX IF NOT EXISTS audit_events_feed_idx ON audit_events(organization_id,received_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS audit_events_corr_idx ON audit_events(organization_id,correlation_id,received_at DESC,id DESC) WHERE correlation_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_events_req_idx ON audit_events(organization_id,request_id,received_at DESC,id DESC) WHERE request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS audit_events_source_idx ON audit_events(organization_id,source,received_at DESC,id DESC);
`;
