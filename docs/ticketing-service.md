# Ticketing Service — API v1

Independent NestJS service with its own PostgreSQL database and Imbria authorization.
The API is versioned and framework-agnostic. No shared tables with Identity,
Billing, Notification or other services. Local PGlite is available through the
common runtime; production requires a separate PostgreSQL database.

## Authentication and ownership

- Supply an Imbria access token in `Authorization: Bearer <token>` and the
  configured ticketing application ID in `X-Imbria-Resource` (when required
  by the runtime).
- The runtime obtains verified organization, application and permissions from
  Imbria on every request. Tenant IDs are not accepted as request input.
- Ticket ownership is the verified `(organizationId, actor.kind, actor.id)`.
  For a user, the actor ID is the central subject; for a machine, it is the
  authenticated OAuth client ID. A machine cannot claim to be a user. An
  ordinary requester cannot read another requester's ticket, even within the
  same tenant. A separate support permission is required for the support queue.
- Assignments can only be claimed by the current authenticated support actor.
  Releasing another support actor's assignment needs
  `ticketing.support.manage`; this never authenticates an arbitrary user.
  The service doesn't query another service's user table.
- All ticket lookups constrain organization, and owner endpoints additionally
  constrain the actor. Missing/unowned/foreign-tenant tickets return 404;
  insufficient route permission returns 403.

## Endpoints

Base path: `/api/v1/ticketing`.

| Method and path | Permission | Input / response |
| --- | --- | --- |
| POST /tickets | ticketing.write | Create body, returns 201 `{ ticket, duplicate }` |
| GET /tickets | ticketing.read | Own ticket list; query filters below |
| GET /tickets/:id | ticketing.read | Ticket details |
| GET /tickets/:id/history | ticketing.read | Own ticket event history |
| POST /tickets/:id/replies | ticketing.write | Reply body, returns 201 `{ ticket, event, duplicate }` |
| POST /tickets/:id/reopen | ticketing.write | `{ version }`, resolved → open |
| POST /tickets/:id/close | ticketing.write | `{ version }`, resolved → closed |
| GET /support/tickets | ticketing.support.read | Tenant support queue; additional filters below |
| GET /support/tickets/:id | ticketing.support.read | Tenant ticket details |
| GET /support/tickets/:id/history | ticketing.support.read | Tenant ticket event history |
| POST /support/tickets/:id/claim | ticketing.support.assign | `{ version }`, claim unassigned active ticket |
| POST /support/tickets/:id/release | ticketing.support.assign | `{ version }`, release own active assignment |
| POST /support/tickets/:id/force-release | ticketing.support.manage | `{ version }`, release any active assignment in tenant |
| POST /support/tickets/:id/replies | ticketing.support.reply | Reply body; assigned support agent only |
| POST /support/tickets/:id/status | ticketing.support.transition | `{ version, status }`, assigned support agent only |

GET endpoints and state changes return 200. Service liveness/readiness are provided
by `/health/live` and `/health/ready` from the common runtime.

Create body:

```json
{
  "idempotencyKey": "my-product-req-1234",
  "title": "مشکل نمایش صورتحساب",
  "message": "بعد از ورود صورتحساب نمایش داده نمی‌شود.",
  "category": "billing",
  "priority": "high"
}
```

Required fields: idempotencyKey (8–128 ASCII characters from A-Z, a-z,
0-9, period, underscore, colon and hyphen), title (1–160 characters after
trimming), message (1–8,000 characters). Category is optional (1–80 characters),
and priority defaults to normal. UTC timestamps are ISO 8601 strings.

Reply body:

```json
{
  "idempotencyKey": "customer-reply-1234",
  "message": "اطلاعات درخواستی ارسال شد."
}
```

A ticket contains `id` (UUID), `cursor` (decimal string), title, category,
priority, status, owner ({kind,id}), nullable assignee ({kind,id}), version
(positive integer), dueAt, createdAt, updatedAt. Messages are returned in
history, not in list results. History items contain id, cursor, type,
verified actor ({kind,id,clientId}), event-specific data, and createdAt.

### Pagination and filters

Ticket lists return `{ items, nextCursor }`; default limit 30, valid range
1–99. Use `?after=<nextCursor>&limit=30` to retrieve older tickets. Cursor is a
decimal sequence string, not a timestamp or a user ID. Filters: `status`,
`priority`, with support-only `assignee=mine|unassigned` and
`overdue=true|false`. History uses the same pagination shape but traverses
events in ascending insertion order. Do not mix cursors from separate lists.

### Lifecycle and SLA

New ticket: open/unassigned/version 1. Support claim sets in_progress. The
assigned agent can transition between in_progress and waiting_customer or mark
resolved from either; an owner reply in waiting_customer resumes in_progress.
The owner can reopen a resolved ticket (new unassigned open state) or close it.
Resolved/closed tickets cannot receive replies until a resolved ticket is
reopened; closed tickets are terminal. Releasing an active assignment returns
it to open. No arbitrary status overwrite or arbitrary assignee ID.

Deadline is fixed when the ticket is created: urgent 1 hour, high 4 hours,
normal 24 hours, low 72 hours (calendar hours, UTC; no pauses on waiting or
reopening). Open/in-progress/waiting tickets past dueAt are considered overdue.
These are baseline product defaults, not a promised operational SLA. No
automated escalation or business-hours calendar is implemented.

### Transactions, idempotency and history

Create keys are unique per organization/actor; repeats of the same normalized
request return the same ticket with duplicate=true, even if it has changed
since creation. Reusing the key with a different payload yields 409.
Reply keys are scoped to organization/ticket/actor; a successful replay
returns the existing event, not another message or a second version increment.

Ticket mutations lock the tenant-scoped ticket row within one transaction.
Assignment/status operations require the last observed version; stale versions
return 409 and the caller must reload. Each mutation appends its historical
event in the same transaction. The database foreign key includes organization
and ticket ID. There is no history edit or delete API.

Events: created, assigned, released, reply, status_changed. The service records
central actor identity and client; it never accepts arbitrary event actor fields.
Messages are plain text; clients must render them as text rather than HTML.

Validation errors return 400, invalid authentication 401, denied permissions
403, invisible ticket 404, stale or invalid transitions and conflicting
idempotency keys 409, central authorization unavailability 503. Common runtime
provides problem+json responses.

## Verified acceptance

`npm run build` and `node --test tests/ticketing.test.mjs` passed against
the running local Nest HTTP service using the PGlite database and a
deterministic central-identity contract fixture. The test verifies repeated
concurrent create/reply, conflicting keys, owner vs support permissions,
different users in a single tenant and cross-tenant resource denial,
two concurrent agents competing for assignment, stale revisions, support
release/force-release, full lifecycle, SLA filtering, history pagination and
authorization failure/recovery. The fixture is not a real Imbria production
server. Native PostgreSQL / deployment / integration with live Imbria should
be separately verified.

Remaining production considerations: notification integration via events,
permissions provisioning and support staff role configuration, adjustable
SLA policy and escalation, content retention/export and deletion policy,
attachments, abuse control, operational backup/restore and performance tests.
No external notification or SMS is sent by this service.
