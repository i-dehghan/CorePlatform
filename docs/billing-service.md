# Subscription & Billing — vertical slice

Independent NestJS REST service with its own PostgreSQL-compatible store.
Every action uses an Imbria-derived tenant and authorization; no payment-provider,
identity, or other service's tables are accessed. Customer references represent
opaque IDs held by an integrating product, not centrally stored user data.

## API contract

All paths relative to `/api/v1/billing`; send a bearer token and
`x-imbria-resource` for the operator-configured billing audience.

| Method | Path | Permission |
| --- | --- | --- |
| POST | `/plans` | `billing.write` |
| GET | `/plans`, `/plans/{id}` | `billing.read` |
| POST | `/subscriptions` | `billing.write` |
| GET | `/subscriptions`, `/subscriptions/{id}` | `billing.read` |
| GET | `/subscriptions/{id}/fulfillment` | `billing.read` |
| POST | `/subscriptions/{id}/usage` | `billing.usage.write` |
| GET | `/subscriptions/{id}/usage` | `billing.read` |
| GET | `/invoices`, `/invoices/{id}` | `billing.read` |

Example create plan:

```json
{"code":"starter","version":1,"name":"Starter","price":"120000","currency":"IRR","periodDays":30,"quotas":{"api.calls":"1000","uploads":"100"}}
```

Price uses integer minor-units as an exact decimal string (0–999999999999999).
IRR is rials, USD/EUR cents. Other currencies are rejected. Quotas are decimal
strings in the same integer range, independently defined for 1–16 named metrics;
usage units must be strictly positive. No floating-point numbers are used for
money or quota math. Plan revisions are immutable. `(tenant, code, version)` is
unique, exact creator retries return the existing plan, and a distinct revision
requires a new version. Existing subscriptions retain the exact plan snapshot.

Example create subscription, replacing `planId` with the returned UUID:

```json
{"idempotencyKey":"create-51","customerRef":"customer-51","planId":"2cd17257-5961-4234-9c70-74e64cf0d487","startsAt":"2026-12-27T00:00:00.000Z"}
```

Returns `{ subscription, invoice }`; one immutable invoice is allocated in the
same transaction, marked `issued`, `paymentVerified:false`. UTC periods of
1–366 days are half-open `[startsAt, endsAt)`, permitting adjacency but never
intersection for a given tenant/customer. A durable tenant/customer lock row
serializes competing schedule operations. The invoice keeps the exact subscription
price/currency snapshot. Idempotency keys are tenant-local; exact retry by the same
machine or user subject returns the same objects, mismatched requests return 409.
Invoice issuance does not mean payment collection. A zero-price subscription has
`entitlement:"free"`; nonzero-price subscriptions have
`entitlement:"payment_pending"`. Nonzero-price usage always fails closed until an
authenticated, provider-verified payment integration exists. There is deliberately
no `mark-paid` API.

Example consume quota on an active zero-price subscription:

```json
{"idempotencyKey":"call-999","metric":"api.calls","quantity":"1"}
```

The transaction locks the subscription, checks database time against the period,
checks the configured quota, and inserts an immutable usage event atomically.
Retries return the same ledger entry; conflicting keys and exhausted, inactive,
paid-pending or undefined quotas yield HTTP 409. GET usage returns quota, used
and remaining decimal strings per metric. List endpoints support bounded `limit`
(1–100, default 25) and UUID `after` cursor with `nextCursor` for pagination.
Foreign objects return 404. Billing neither silently interprets a caller's
tenant/price nor grants user-uploaded invoice payment assertions. Append-only is
an API invariant, not a DB-administrator tamper-evidence claim.

## Verification and follow-up

`npm run build && node --test tests/billing.test.mjs` exercises HTTP endpoints
using an isolated PGlite store and test identity. Assertions cover precision,
plan revisions, concurrent overlap prevention/idempotency and single invoice,
adjacent periods, exact quotas, concurrent quota contention and replay, denied
paid/expired/future usage, and cross-tenant access. Native PostgreSQL and real
identity checks require platform-level acceptance.

Future payment integration should consume only a signed/authenticated event from
the live Payment Hub after provider-side verification. The service needs a
transactional inbox with unique settlement ID, exact match of organization,
invoice ID, expected amount, currency and live environment; a separately
persisted immutable verified-settlement ledger must activate entitlement once.
Sandbox success must never satisfy these gates. Unknown outcomes, refund/credit
notes, taxes, proration, automated paid renewals, metered pricing and collections are out of scope today. Operate real charging only
after explicit approval and security/financial acceptance.

## Imbria plan fulfillment: no-charge slice (0.3)

Billing retains plan price, invoice and quota as the sole financial source.
Imbria owns the product license and user-level ACL. A successful fulfillment
receipt does not replace checking current product access and does not indicate
a verified payment. No new invoice payment state is introduced.

To opt in while creating a new subscription, use the canonical account key
`buyer:<lowercase buyer organization UUID>:<Imbria application slug>` as
`customerRef`. Example: `buyer:b3f70001-1577-4a2d-b1ef-000000000001:erp-core`.
Only the reserved prefix and valid UUID/slug (letters, digits, hyphens, 3–63
characters, starts with a letter) are recognized. Malformed reserved references
are rejected for new subscriptions rather than silently granting nothing. Exact
retries of pre-upgrade opaque references still work and do not enqueue a license.

The schedule uniqueness boundary becomes seller tenant + this product-scoped
account key. Two apps from the same buyer may subscribe concurrently; the same
product cannot have overlapping periods. Adjacent renewals use a fresh Billing
idempotency key and start exactly at the prior end. There is no automatic
renewal charge. Existing subscriptions/invoices are untouched (no backfill).

For each new product-scoped zero-price subscription, the same local transaction
creates its immutable invoice and one durable outbox record. The relay rebuilds
a minimal command by joining persisted subscription, plan and invoice; **all
three amounts must equal zero**, currencies/account must agree, and dates must
match the plan's fixed UTC duration. Positive-priced subscriptions remain
`payment_pending`, even if a separate Payment Hub sandbox intent succeeds.

An Imbria platform operator must first configure the buyer app's entitlement
policy/catalog and the precise versioned binding (seller organization,
confidential machine resource/client, immutable Billing plan UUID, authorized
buyer organization/app, zero-price catalog plan UUID/revision, period days).
Verify the exact corresponding Billing plan and currency when setting up the
binding. A dedicated machine client belongs to the seller tenant but is platform-managed;
only the platform operator may create or rotate its credential. It uses the
`entitlement.fulfill` permission. Buyer API users cannot issue contracts or
redirect a delivery. The receiver applies the binding and confirms the
idempotency receipt; public user access still requires a valid membership,
licensed module and, where enabled, user ACL.

On the dedicated Billing worker (nonproduction only) use protected environment
configuration, never a secret committed in code. The required settings are:

- `DATABASE_URL`: the same dedicated Billing database URL as the Billing API;
- `IMBRIA_ISSUER`: exact Imbria issuer URL (HTTPS or HTTP exact loopback in
  nonproduction), path `/oidc`, no query/userinfo/fragment;
- `WCP_BILLING_FULFILLMENT_TARGETS`: JSON array of 1–100 explicit seller targets
  `{organizationId,resource,clientId,clientSecret}`. Organization is the
  **seller's** Imbria UUID, resource/client are the dedicated seller-owned
  fulfillment OAuth IDs, not the buyer product. Keep client secrets only in
  protected runtime configuration; rotation within the same client is allowed.

Run `npm run build && npm run worker:billing-fulfillment`. This opens no inbound
network listener. The worker obtains client_credentials at the configured issuer,
checks `/api/v1/service/check` for exactly the expected seller/client/audience and
permission, then posts to the same origin `/api/v1/billing-fulfillment` with
`x-imbria-resource`. The JSON command is strictly:

```json
{"subscriptionId":"b3f70001-1577-4a2d-b1ef-000000000002","billingPlanId":"b3f70001-1577-4a2d-b1ef-000000000003","customerRef":"buyer:b3f70001-1577-4a2d-b1ef-000000000001:erp-core","startsAt":"2026-12-28T00:00:00.000Z","endsAt":"2026-12-29T00:00:00.000Z","amount":"0","currency":"IRR"}
```

The expected receipt is exactly `{"id":"<entitlement UUID>"}`. Persist it only
after success. PostgreSQL row leases (`FOR UPDATE SKIP LOCKED`) support parallel
workers, retry lost acknowledgments and recover leases after a process crash.
Each event binds to a digest of issuer, seller, client and audience on first
claim, so changed routing fails closed. Transient errors retry exponentially,
at most 8 attempts; validation, tenant mismatch, conflicts and changed
destinations are terminal. Delivery is at-least-once, with the original immutable
subscription ID as the receiver's idempotency key; no distributed transaction.
Do not manually requeue a dead event blindly: inspect the billing and Imbria
binding/receipt before reconciling; an operator recovery UI is future work.

The tenant-authorized GET fulfillment route returns `subscriptionId`, `state`
(`not_requested`, `payment_pending`, `pending`, `leased`, `delivered`, `dead`),
`attempts`, `entitlementId`, `deliveredAt`, `lastError` (bounded code only).
The Admin Portal exposes it as «وضعیت تخصیص در Imbria». A delivered receipt may
belong to an expired or revoked license; it is **not** a positive access check.

Test commands: `npm test`; native isolated PostgreSQL tests as in CI;
`IMBRIA_REPO_DIR=../IAM npm run test:billing-fulfillment` after building both
repos and selecting a checkout with the new receiver contract. The latter is a
real HTTP/OAuth test; `WCP_TEST_NATIVE_POSTGRES=1` with the disposable loopback
`wcp_ci/postgres` fixture creates separate Identity/Billing/Payment databases
and starts the independent worker process. Never use a real database.
