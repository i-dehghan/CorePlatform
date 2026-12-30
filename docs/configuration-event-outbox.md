# Configuration revision change producer (nonproduction)

This slice records a cache-invalidation hint in Configuration's own database
as part of the revision/head transaction. It does **not** export the setting
key, value, flag definition, allowlist/denylist, actor identity, OAuth token,
idempotency key, rollback reason or other user input. An opt-in route can
publish to the independent Event Bus after local commit. Neither service
reads the other's database. No event is published before commit, and this
is at-least-once delivery with stable event IDs, not distributed exactly-once.

## Operator-owned routing

Use independently registered Imbria machine clients, each scoped to one
destination Event Bus resource with only `events.publish`. The resource
belongs to the same organization as the exact Configuration product and
environment. Configure matching metadata in both Configuration API and
worker. Example (all placeholders/synthetic):

```json
[
  {
    "organizationId":"b3f70001-1577-4a2d-b1ef-000000000001",
    "product":"erp",
    "environment":"sandbox",
    "sourceResource":"erp-config-sandbox",
    "eventResource":"erp-event-sandbox",
    "clientId":"erp-config-event-producer",
    "endpoint":"http://127.0.0.1:8092/"
  }
]
```

Set `WCP_CONFIG_EVENT_ROUTES` to that metadata JSON. The existing
`WCP_CONFIG_PRODUCTS` must include the same exact product binding.
The issuer is `IMBRIA_ISSUER` (canonical /oidc path); Event API base
must be root HTTPS, or explicit local 127.0.0.1 HTTP for a synthetic
nonproduction fixture. No user-supplied destination or redirects.
The source is distinct from the event resource and machine client;
product/environment routes cannot share either destination audience or
machine identity. The API has **no need for producer credentials**.

In the independently launched worker only, inject
`WCP_CONFIG_EVENT_SECRETS` as a JSON map from configured client ID to its
unique generated confidential client secret. Do not copy secrets into the
API's environment file, Git, the portal, or the configuration catalog. Use
a local protected process environment when testing. Explicit native
`DATABASE_URL` must be the same dedicated Configuration service database
(the Event Bus has its own separate DB). The worker refuses production;
routing may only be enabled for dev/sandbox environments and no external
service is configured by default.

```sh
npm run build
npm start -- configuration         # configured API process
npm run worker:configuration-events # separate worker process
```

Routes absent by default mean ordinary revision writes with no new
outbox entries. Existing revisions are never replayed/backfilled. Disabled
or removed routes leave existing committed rows visible but unavailable to
a worker without that exact scope. The persisted route fingerprint binds
issuer, organization, source resource, product, environment, event resource,
machine client and endpoint at **revision commit**. Changing route metadata
cannot move an already committed event to a new destination; a configured
worker with a changed fingerprint marks the old row dead without OAuth or
network delivery. A client secret may rotate for the same registered client
and exact route. No automatic dead-event replay/reassignment/delete is
provided.

## Event and consumer contract

Event type: `configuration.revision.changed`, with stable opaque UUID
`eventId` and immutable revision creation timestamp `occurredAt`. Data:

```json
{"product":"erp","environment":"sandbox","kind":"setting","action":"rollback","version":3}
```

Revision number is an item-local number; it is **not** a stream cursor.
Do not apply payload as a setting or assume chronological processing. The
consumer deduplicates by event ID, then refreshes relevant cache values from
Configuration using the exact product audience and its own live permissions.
Subscribe with normal authorized Event Bus pull inbox or separately approved
webhook policy. Event Bus visibility is tenant-scoped: within a tenant,
authorized Event Bus readers/consumers may see these minimal hints across
product environments. Do not put keys or sensitive data in event product
identifiers. The hint is non-security rollout metadata and cannot grant
authorization. Cross-tenant reads remain denied by the existing Event Bus.

## Delivery and status

Workers claim one ready row per explicit route using PostgreSQL row locks
and 30-second fenced leases. Lease recovery may send a duplicate, which
Event Bus atomically deduplicates on the same actor-bound stable UUID and
payload. Each try obtains a live OAuth token and verifies exact organization,
client and resource audience using Imbria `service/check`; Event Bus
verifies the token independently. Worker rebuilds only the immutable
revision's kind, action, version and created time; it does not select
definition, actor or reason. Receipts must match event ID, source, type,
time and metadata. Bounded response bodies and request deadlines prevent
unbounded pending operations. Transport/5xx errors and unavailable token
issuance retry with bounded exponential delay; terminal route/identity
mismatch or attempt limit (8) dead-letters the row. The terminal state is
local and does not cancel an on-wire request.

The manager-only (existing `configuration.read`) GET
`/api/v1/configuration/products/{product}/environments/{environment}/change-deliveries`
returns exact scope, whether a route is currently configured, and counts:

```json
{"product":"erp","environment":"sandbox","enabled":true,
 "counts":{"pending":1,"leased":0,"delivered":8,"dead":0}}
```

This reports committed outbox rows, not subscriber acknowledgements or live
worker health. The Persian operator portal exposes four localized counts and
route state. Optional typed `ConfigurationClient.changeStatus(product,env)`
and the feature-scoped server/React BFF client use the same validated response.
No token or credential is sent to the browser. Actual producer operation is
independent of the UI.

## Verification

- Focused configuration/event outbox PGlite 5/5, and native PostgreSQL
  17.12 5/5, including actual two-service HTTP, outbox atomic rollback,
  idempotent committed revisions, transient failures, lost acknowledgement,
  concurrent workers, exact route change and wrong tenant denied before send,
  expired leases, bounded terminal attempts, payload privacy, pull inbox and
  SDK exact scope. Final focused native regression across existing typed SDK
  capabilities completed 15/15.
- `npm run test:configuration-events` runs the real Imbria + independent
  Configuration API and Event Bus API + worker with three distinct disposable
  PostgreSQL DBs, synthetic OAuth clients and product SDK refresh. It requires
  `WCP_TEST_NATIVE_POSTGRES=1`, the guarded loopback test administrator URL
  and `IMBRIA_REPO_DIR` pointing to a compatible built checkout.
- A hosted native CI lane and the portal status view browser assertion were
  added. A focused browser status fixture is available with
  `WCP_PORTAL_CONFIGURATION_STATUS_ONLY=1 npm run test:portal` (same
  native database and browser prerequisites); it provisions only the login
  and Configuration resources and never starts the event worker. The full
  browser matrix remains the default. Local and hosted evidence is tracked
  separately in PROJECT_STATUS.md.

Separate protected KMS/vault, operator reconciliation and explicit replay,
worker heartbeat/alerts, retention, real product integration and independent
security/load/deployment acceptance remain separate work. There is no
production deployment or real provider/third-party traffic in this change.
