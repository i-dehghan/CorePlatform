# Payment Hub — sandbox vertical slice

The Payment Hub is an independently deployable NestJS REST service. It owns its
own database; it never queries Billing or Imbria tables. Imbria authenticates
and authorizes the caller at every operation; the server-derived organization ID
scopes all reads, writes, foreign keys and idempotency keys. Machine clients and
user subjects are distinguished in idempotency checks. The service accepts no
client-controlled tenant ID, card data, bank credentials or arbitrary provider
URLs. It has **no live payment provider or charge capability**.

## API contract

All paths relative to `/api/v1/payment`; bearer token and `x-imbria-resource`
select an operator-configured Imbria payment application. All responses explicitly
identify `mode: "sandbox"`, `provider: "sandbox"`.

| Method | Path | Permission | Body |
| --- | --- | --- | --- |
| POST | `/intents` | `payment.write` | `{ "idempotencyKey":"order-42", "amount":"120000", "currency":"IRR", "reference":"invoice-42" }` |
| GET | `/intents` | `payment.read` | Query `limit` (1–100, default 25), `after` UUID cursor |
| GET | `/intents/{id}` | `payment.read` | — |
| POST | `/intents/{id}/sandbox-settlement` | `payment.sandbox.settle` | `{ "idempotencyKey":"settlement-42", "outcome":"succeeded" }` or outcome `failed` |

Amount is a **decimal string encoding an exact positive integer of minor
currency units** (1–999999999999999), never a floating-point JSON number. IRR
means whole rials (not toman); USD and EUR mean cents. Only those currencies are
supported in this slice. IDs are UUIDs; references and idempotency keys are
opaque bounded identifiers. Do not put personal or financial information in
references. A new intent is `pending`; a settlement is final `succeeded` or
`failed`. A successful sandbox response does not constitute a real payment.
A same-client, byte-equivalent semantic retry returns the existing intent or
settlement. Different request, actor, or terminal outcome returns HTTP 409.
Foreign IDs return 404; missing/invalid identity/permission is rejected by the
shared runtime. `nextCursor` is null on the last page. POST returns 201 even on
an idempotent retry.

Settlement rows and intents are append-only through the API. A transaction locks
one intent before inserting the terminal row, with unique tenant-intent and
settlement-key constraints. There is no update or delete API and a tenant-local
idempotency collision cannot settle another intent. This is API-level immutability,
not a claim of tamper-evident storage against database administrators.
Sandbox settlement is disabled when `NODE_ENV=production` unless the operator
explicitly enables `PAYMENT_SANDBOX_ENABLED=true` for a dedicated sandbox. It
still cannot charge any money. Healthy service processes expose the runtime's
`/health/live` and `/health/ready`.

## Local verification and limitations

`npm run build && node --test tests/payment.test.mjs` exercises the HTTP entry
point with isolated PGlite and an explicit test identity fixture. It checks
precision, invalid amounts, concurrent idempotent creation and settlement,
contradictory terminal races, tenant isolation, separate user subjects,
permission denial and unavailable identity. Native PostgreSQL / real Imbria
checks depend on the platform acceptance pipeline. No live request is sent.

Before a real provider is implemented, use an operator-owned allowlist and
credentials from protected configuration, signed callback verification, a
server-side inquiry matching transaction reference/amount/currency, unique
provider transaction IDs, separate environment-specific intent and settlement
tables, idempotent callbacks and transactional outbox events with separate
consumer credentials. Unknown provider outcomes need inquiry/reconciliation, not
blind retries. Billing may recognize payment only after an authenticated,
server-verified live settlement; sandbox settlement must never activate paid
subscriptions. A future adapter must implement refund/reconciliation workflows,
redaction/retention, fraud controls and independently verified operational and
security gates. None is claimed implemented in this sandbox slice.
