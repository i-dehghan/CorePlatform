# Event Bus & Webhooks (0.4)

An independent NestJS/TypeScript service with a dedicated PostgreSQL database,
its own HTTP process, migrations, and optional webhook dispatch worker. It is
not an in-memory queue or a shared database with Imbria. All API access is checked
online against Imbria; tenant is taken only from the verified resource token.
The existing Billing and Ticketing outboxes are unchanged. This is a general
HTTP event publishing/fanout slice, not a distributed message broker or a claim
of cross-service atomicity.

## Run and provision

Register a confidential resource application in Imbria for the organization,
with only the permissions needed by the producer, operator, or consumer.
A product can use standard OAuth client credentials or a user authorization-code
session. Configure the normal `IMBRIA_ISSUER`, `IMBRIA_RESOURCES`,
`DATABASE_URL` (dedicated Event database and PostgreSQL role), and a unique
`PORT`. Run `npm run build && npm start -- events`. The PGlite API can also
be used locally for pull subscriptions. The actual separate webhook worker
requires native PostgreSQL. `GET /health/live` and `/health/ready` refer
only to the Event API process and its own database.

All paths below are relative to `/api/v1/events`; send a bearer token with the
exact `x-imbria-resource`. The following scopes are intentionally separate:

| Method | Path | Imbria permission |
|---|---|---|
| POST | /publish | events.publish |
| GET | /records, /records/{id} | events.read |
| GET | /subscriptions | events.read |
| GET | /endpoints | events.manage |
| POST | /subscriptions, /subscriptions/{id}/disable | events.manage |
| GET | /subscriptions/{id}/inbox | events.consume |
| POST | /subscriptions/{id}/inbox/{delivery}/ack | events.consume |
| GET | /deliveries, /deliveries/{id}, /audit | events.read |
| POST | /deliveries/{id}/replay | events.replay |

Within a tenant, the permission grants the documented capability across its
event subscriptions; provision only trusted service clients for these scopes.
This is tenant-wide ACL, not a per-event ACL or per-user queue. A resource token
for another audience or tenant is rejected. Foreign record IDs return 404.

## Publish and subscribe

Create an exact-type subscription before publishing an event; no old event is
backfilled. A tenant can register up to 50 active subscriptions, with unique
names; two simultaneous active webhook subscriptions cannot use the same event
type and endpoint alias. A disabled subscription cannot be re-enabled; use
a new named subscription after review. Examples:

```json
{"name":"ERP inbox","eventType":"order.created","mode":"pull"}
{"name":"ERP webhook","eventType":"order.created","mode":"webhook","endpointKey":"erp-orders"}
```

POST `/publish` with producer-generated stable UUID, bounded type, optional
opaque subject reference (no PII), UTC ISO occurrence time and JSON-object payload:

```json
{"eventId":"b3f70001-1577-4a2d-b1ef-000000000001","type":"order.created","subjectRef":"order-1","occurredAt":"2026-12-28T00:00:00.000Z","data":{"orderRef":"order-1","amount":42}}
```

Payloads have canonical JSON serialization, maximum 16 KiB, depth 8, 64 keys
per object (80 characters each), 100 array entries, and prohibited prototype
keys. Type is lowercase and at most 80 characters. Do not put credentials,
tokens, customer details or payment-card data in events; this generic transport
cannot infer all sensitive business fields. Use exact decimal strings for financial quantities; event payloads are not authority for verified payments. Source is the verified resource,
not a caller-supplied tenant/source. The API returns the original event and
`deliveryCount`, including on a semantically identical same-actor replay.
Reusing the same tenant/event UUID with a different payload, type, timestamp
or actor yields 409. Object key order does not change the digest.

One PostgreSQL transaction under the tenant schedule lock persists the immutable
event and one unique delivery record for each matching active subscription.
If any insert fails, neither event nor deliveries commit. Different tenants
are independent. Subscribe and publish serialize per tenant, so the accepted
order of operations defines which subscriptions receive the event. Delivery
positions are monotonically increasing database cursors; use `limit` (1–100)
and `after` (decimal-string `nextCursor`) for browsing. Delivery listing accepts
`subscriptionId` and `state` filters. Record listing returns metadata only;
individual record and permitted pull inbox return bounded payloads.

### Pull inbox

GET `/subscriptions/{id}/inbox` lists pending rows for an enabled pull
subscription, with stable delivery ID, event ID and event body. Read is not an
acknowledgment. POST `/subscriptions/{id}/inbox/{delivery}/ack` with `{}`
atomically inserts a durable receipt and marks that delivery delivered. A
same-consumer retry returns the original acknowledgment timestamp; a different
consumer cannot claim a second receipt. Multiple consumers may read the same
pending delivery before acknowledgment. Protect processing against duplicates
by storing the delivery ID and consumer-side business mutation atomically,
then ack. Delivery/ack are not a distributed transaction.

## Webhook configuration (operator-controlled)

The subscription client can select only an endpoint alias; it cannot provide
or edit an outbound URL. On the Event API and worker, configure
`WCP_EVENT_ENDPOINTS` as a JSON list (maximum 100), each entry an explicit
tenant UUID, alias and complete canonical URL. Example with a placeholder
(non-operational) example domain:

```json
[{"organizationId":"b3f70001-1577-4a2d-b1ef-000000000001","key":"erp-orders","url":"https://receiver.example.com/orders/events"}]
```

Actual use requires operator-owned approved destinations. The validated
canonical HTTPS URL must use a public DNS hostname and port 443, no credentials,
query, fragment, encoded path, local/internal DNS suffix or redirects. On each
attempt the DNS resolver must return exclusively public IPv4 addresses;
one already validated IPv4 address is pinned to the socket, while preserving
the configured hostname for Host/TLS SNI and normal certificate verification.
IP literals, loopback, RFC1918, link-local, carrier NAT, benchmark/documentation,
reserved/multicast and mixed unsafe address answers are rejected. There is
no generic URL fetcher, proxy forwarding, caller headers, URL parameter
expansion or redirect follow. IPv6 is intentionally not supported for outbound
webhooks in this slice. Enforce an egress firewall/proxy allowlist in a future
deployment as defense in depth.

For **isolated synthetic tests only**, `WCP_EVENT_ALLOW_LOOPBACK=1` permits
canonical HTTP `127.0.0.1:<port>/<path>` in nonproduction. It does not permit
arbitrary local names, private-LAN addresses, public HTTP or production
loopback. There is no live webhook target configured in CI.

Supply signing material only in protected **worker** environment configuration:

```text
WCP_EVENT_SIGNING_KEYS=[{"organizationId":"<tenant UUID>","endpointKey":"erp-orders","keyId":"release-2026-12","secretHex":"<64 lowercase hex characters from a secure random generator>"}]
```

Generate each independent 256-bit secret in the operator secret store
(e.g. `openssl rand -hex 32` without writing it into Git or logs). There must
be one current signing key per registered endpoint, with distinct secrets
across aliases/tenants. The API does not need the signing keys. Endpoint list
queries expose only the allowed aliases for the verified tenant. The database
stores the alias and destination digest, not key material. At subscription
creation the digest binds tenant, alias and canonical URL; a changed or removed
destination does not receive existing queued messages. Restore the exact
approved mapping and review/dead-letter replay; do not silently redirect.

Start the separate worker with the same dedicated PostgreSQL Event database,
endpoint list, keys and explicit nonproduction opt-in
`WCP_EVENT_WEBHOOK_ENABLED=1`, using `npm run worker:events`. No inbound
listener runs in the worker. The worker refuses production mode. The service
itself remains available for authorized durable pull/inbox operations; a
production webhook deployment, external egress, retention and security review
are separate approvals. Deploy the full mapping for that database, not a
partial alias shard; missing keys are rejected at startup, and claimed
messages with removed destination fail closed.

### Receiver contract and signing

The POST uses structured CloudEvents-style JSON (`application/cloudevents+json`)
with stable `id`, `type`, `source` (`urn:imbria:api:<resource>`),
`specversion:"1.0"`, optional `subject`, `time`, `tenantid`,
`subscriptionid`, `deliveryid` and `data`. No access token or original
producer credentials are forwarded. The method is POST; response body is
ignored and never logged or stored. Headers:

- `X-WCP-Delivery-Id`: same UUID in every retry and manual replay.
- `X-WCP-Key-Id`: key identifier from worker configuration.
- `X-WCP-Timestamp`: current Unix time seconds, decimal string.
- `X-WCP-Signature`: `v1=<lowercase hex HMAC-SHA256>` of
  UTF-8 bytes `timestamp + "." + raw_request_body`, using the hex-decoded secret.

Verify the expected key ID, timestamp freshness (±5 minutes), raw-body signature
with constant-time comparison, and expected tenant/source. Verify the header
delivery ID equals the body; deduplicate in the receiving database on stable
delivery ID under the tenant key, in the same transaction as the business
mutation. Return a 2xx only after durable processing, including an exact
duplicate. A timestamp/signature alone is not protection against retry/replay
within the freshness window. The optional Node receiver helper
`verifySignature` illustrates the raw-body verification, not durable
business deduplication. Never JSON-reencode before verifying.
Rotate keys by first provisioning the new key on the receiver (accept old and
new IDs for a controlled transition), restart the worker with the new key
ID/secret but **same alias and URL**, verify delivery, and retire the old key
after the outstanding transition window. A retry/replay uses the current key and
fresh timestamp, without changing its stable delivery ID or body.

## Retry, dead-letter and operator recovery

Native workers claim rows with short PostgreSQL leases and `FOR UPDATE SKIP LOCKED`;
one bounded HTTP request per claim, 2 seconds DNS and 6 seconds request timeout.
2xx records receipt; redirect and ordinary 4xx are terminal. 408, 425, 429, 5xx,
transient DNS/network/timeout retry with exponential delay capped at 300 seconds.
No automatic follow redirects or blind alternate destination. Failed/unknown
acknowledgment uses the same delivery ID; receiver deduplication is mandatory.
After 8 attempts a cycle terminates as `dead`. Expired leases recover; stale
workers cannot acknowledge a new lease. Invalid destination/unsafe DNS/TLS
fails closed. Responses and raw errors are not persisted; only bounded codes.

`GET /deliveries/{id}` returns state, attempts in current cycle, total
attempts, replay count, timestamps and last error. Disabled subscriptions stop
new fanout and pending deliveries; an already-on-the-wire request may still
finish. An authorized operator can explicitly replay a dead webhook on an
enabled subscription with the same delivery ID, after fixing the receiver:

```json
{"idempotencyKey":"recovery-31","reason":"receiver_recovered"}
```

Allowed reasons: `receiver_recovered`, `configuration_restored`,
`operator_reviewed`. Each replay atomically records an immutable audit row
and advances generation, resetting only per-cycle attempts. Same replay key
and actor returns the original receipt; conflicting use, active/delivered
row, disabled subscription or fourth replay returns 409. Maximum four
cycles / 32 attempts, with no silent infinite replay. Audit also records
subscription creation and disable actor/timestamp. This is a durable local
operator audit, not an external audit certification. User permission
revocation blocks later HTTP operations; already accepted durable events
remain queued until an operator disables the subscription or stops the worker.

## Verification

`npm test`: mocked identity boundary and actual signed synthetic HTTP receiver
on PGlite. Native fixture suite uses `WCP_TEST_NATIVE_POSTGRES=1` and isolated
loopback `wcp_ci/postgres` as documented in README. With both repositories
built and `IMBRIA_REPO_DIR=../IAM`, `npm run test:event-bus` starts the
independent Event API and worker with native isolated databases and actual
Imbria OAuth, synthetic receiver, retry/unknown-ack replay, key rotation,
pull inbox, tenant/permission checks and explicit dead-letter replay. No
external webhook target, production deployment, real customer data or
provider sends. Tenant-aware retention, DLQ monitoring/alerts, arbitrary
cross-service producer adapters, broker scaling/load and production egress
security review remain separate future work.

The [Configuration change producer](configuration-event-outbox.md) now uses the same standard publish endpoint, exact OAuth audience and actor-bound stable UUID. Its opt-in cache-invalidation events are metadata only; no revision keys or values are published. Other arbitrary producer adapters remain future work.
