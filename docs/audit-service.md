# Audit & Observability service (vertical slice)

## Boundary and deployment

An independent NestJS process, named `audit`, owns its append-only audit event
store. It uses the common Core Platform runtime, a dedicated PostgreSQL
database for deployment, and PGlite for a local development/test environment.
The store may not be shared with another Core service or with Imbria IAM.
Health checks: `GET /health/live` and `GET /health/ready`.

The runtime verifies a current token and the configured Imbria resource
identity on each protected operation. The Tenant is determined by trusted
Imbria authorization, not a JSON body or an arbitrary Tenant header. Set
`X-Imbria-Resource` to the registered resource/client identifier of this Tenant
when the deployment serves multiple registered resources. The operator assigns
`audit.ingest` to event producers and `audit.read` to authorized audit viewers.
Read permission allows Tenant-wide audit access; scope it narrowly. Both user
and client-credentials tokens are supported by the common runtime.

## API v1

All paths below start with `/api/v1/audit`. Requests and responses are JSON;
errors use the common RFC 9457 problem details response. Clients should not put
bearer tokens, authorization headers, secrets, OTPs, payment data, personal
contact data, stack traces or arbitrary event bodies in audit events.

| Method | Path | Scope | Behavior |
|---|---|---|---|
| POST | `/events` | `audit.ingest` | Append event or idempotently replay, HTTP 200 |
| GET | `/events` | `audit.read` | Filtered keyset feed, newest received first |
| GET | `/events/{id}` | `audit.read` | Inspect an event; inaccessible ID gives 404 |
| GET | `/traces/{correlationId}` | `audit.read` | Tenant-local correlated events, same pagination |
| GET | `/requests/{requestId}` | `audit.read` | Tenant-local HTTP/request events, same pagination |
| GET | `/stats` | `audit.read` | Counts by category/severity/outcome, operational latency/failure aggregate |

### Event input example

```json
{
  "eventId": "c025c8d1-cd90-491d-b0d7-fa767a97708c",
  "source": "orders",
  "action": "request.completed",
  "category": "operation",
  "severity": "info",
  "outcome": "success",
  "occurredAt": "2026-01-03T11:24:00.000Z",
  "correlationId": "521fd666-0d33-4e31-bd49-dc83dca5c70a",
  "requestId": "6cea5730-2b9e-4ac7-a44e-874bc7f495f5",
  "subject": {"type": "order", "id": "9e92b7b1-7547-4b6a-9ddb-7ab4ed98757f"},
  "attributes": {"httpMethod": "POST", "httpStatus": 201, "durationMs": 25}
}
```

```sh
curl -sS -X POST "$AUDIT_URL/api/v1/audit/events" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "X-Imbria-Resource: $AUDIT_RESOURCE" \
  -H 'Content-Type: application/json' --data @event.json
```

Mandatory fields: `eventId` UUID, `source`, `action`, `category`, `severity`,
`outcome`, and RFC 3339/ISO timestamp `occurredAt`. Timestamp cannot exceed the
server clock by over 5 minutes. `source`/`action` and subject type are lowercase
code identifiers (up to 80 chars, lowercase letters, digits, dot, underscore,
hyphen; start with letter). Categories: `authentication`, `administration`,
`security`, `operation`, `business`. Severity: `info`, `warn`, `error`,
`critical`. Outcome: `success`, `failure`, `denied`, `unknown`.

Optional identifiers `correlationId`, `requestId`, `subject.id` and
`reportedActorId` must be UUIDs. Use an opaque local subject reference, never
personal data. Optional `attributes` is a closed object allowing only
`httpMethod` (standard method enum), `httpStatus` (100–599), `durationMs`
(0–86400000 integer), `retryCount` (0–1000 integer), `errorCode` (bounded code
identifier). Unknown keys, freeform payload, raw URLs and headers are rejected.
Do not encode sensitive values inside permitted identifiers. Operator-managed
PII policy is still required: a fixed schema cannot prove semantics of a code.

Response is `{event:{id,eventId,tenantId,submittedBy,source,action,category,severity,outcome,occurredAt,receivedAt,correlationId,requestId,subject,reportedActorId,attributes},replayed:false}`.
The API sets `tenantId`, `receivedAt` and `submittedBy` from trusted server
state. `submittedBy` contains `kind`, authenticated `id` (machine client ID or
user subject), `clientId`, and registered `resource`. `source`, `action`,
`occurredAt`, subject and `reportedActorId` are assertions of the event
producer, not verified claims of user action. The service never equates them
with the authenticated submitter. No update/delete endpoints are exposed; a database trigger rejects accidental UPDATE, DELETE and TRUNCATE statements.

Retry the same event using the same event UUID and identical semantic payload;
returns the original row with `replayed:true`. Reusing an event ID for a different
payload returns 409. This is scoped to Tenant, resource, client, actor kind and
authenticated actor, and enforced by a PostgreSQL unique constraint. A payload
hash is internal duplicate detection, not a cryptographic signature proving
that an event happened. Occurrence timestamps are normalized to millisecond precision. IDs can overlap across distinct authenticated producers.

### Read queries

Feed filters: `source`, `action`, `category`, `severity`, `outcome`,
`correlationId`, `requestId`, `from` (inclusive), `to` (exclusive), `limit`
(1–100, default 50), `cursor`. Time filters apply to server `receivedAt`.
Unknown parameters and malformed cursors return 400. A response is
`{ "items": [...], "nextCursor": "..." | null }`. Treat the cursor as opaque,
repeat identical filters, and continue until `nextCursor` is null. The cursor
is based on `(receivedAt,id)` rather than offset, so inserts at the head do
not create duplicated page entries; it is not an authorization credential.
A path-specific trace filter may not be overridden by a query parameter.

Statistics are computed over receive time (default preceding 7 days, maximum
31-day interval). `source` optionally filters to a producer label. Output
includes group counts, plus `operations` with count, failures (including
`denied`), measuredCount and averageDurationMs (`null` without measurements).
These aggregates describe **reported** events, not guaranteed infrastructure
telemetry. `/stats` does not expose global cross-Tenant metrics.

## Verification and remaining gates

`npm run build` then `node --test tests/audit.test.mjs` exercises the HTTP entry
point with actual NestJS guard and persistent SQL operations in a disposable
embedded PostgreSQL-compatible PGlite database. It covers concurrent replay,
conflicting payload, Tenant and audience isolation, scope revocation, strict
input rules, distinct user/producer identity, correlation and request trace,
keyset pages, counts and fail-closed identity outage. Actual Imbria and native
PostgreSQL integration are separately tracked at platform level; the local
fixture does not substitute for production acceptance.

The collector is independent and append-only at the API boundary with a database mutation-rejection trigger, not a WORM or
cryptographically tamper-proof store. Retention/archival and encryption policy,
dedicated database read/write privileges with operational controls, backup &
restore, independent tamper evidence, durable event bus ingestion, OpenTelemetry
exporters and dashboards/alerting, trace/span model, retention workload tests and
an independent security review remain future operational work. The initial
service receives explicit event submissions; it does not automatically extract
traffic from arbitrary applications or capture secrets. No outbound traffic or
production provider is configured.
