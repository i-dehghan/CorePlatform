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
notes, taxes, proration, renewals, metered pricing, multi-product subscription
schedules and collections are out of scope today. Operate real charging only
after explicit approval and security/financial acceptance.
