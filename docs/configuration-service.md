# Feature Flags & Configuration (0.5)

A tenth independent NestJS/TypeScript service owns its PostgreSQL database,
configuration scope bindings, current-head pointers and immutable revision
history. Domain rules, application ports and infrastructure adapters are separate.
No Identity, Billing, Payment or other service's tables are accessed at runtime.
The service does not issue tokens, grant business permissions or store secret
material. Its decisions are for non-security feature rollout and non-secret
product settings. **Imbria remains authoritative for user ACL and tenant/license
policy; a true flag can never authorize a protected action.** The product
must check its own business authorization independently.

## Scope and permissions

Register confidential OAuth resource applications in Imbria per tenant and product
environment. Assign separate management permissions to the trusted operator
resource and narrowly scoped evaluation/consumption permissions to product
clients. Send the exact bearer access token and `X-Imbria-Resource` header.
The shared runtime checks live Imbria permissions, exact resource audience and
organization. The product cannot supply an organization ID or reuse its token
for a sibling product/environment. A single authorized management resource may
manage all configured products within its verified tenant; do not grant
management/read/rollback scopes to ordinary consuming clients.

Operator-managed runtime config `WCP_CONFIG_PRODUCTS` contains pure routing
metadata (no credentials), e.g.:

```json
[
  {"organizationId":"b3f70001-1577-4a2d-b1ef-000000000001","product":"erp","environment":"dev","resource":"erp-config-dev"},
  {"organizationId":"b3f70001-1577-4a2d-b1ef-000000000001","product":"erp","environment":"sandbox","resource":"erp-config-sandbox"},
  {"organizationId":"b3f70001-1577-4a2d-b1ef-000000000001","product":"erp","environment":"production","resource":"erp-config-production"}
]
```

Each tenant/product/environment mapping and resource ID must be unique;
different environments must use different OAuth resource audiences.
Product identifiers are lowercase slug values (3–63 chars); environments are
exactly `dev`, `sandbox`, and `production`. Only the platform operator
configures routing. The service persists that exact binding on first revision.
An accidental registry remap to a different resource cannot transfer existing
settings or flags: persisted binding mismatch fails closed. No rebind, copy,
inheritance, or fallback across product/environment/tenant is provided.
A new operator-approved scope is needed when a genuinely new product is
provisioned. The example production environment is only configuration metadata;
this release neither deploys nor connects to real production products.

Run:

```sh
npm run build
npm start -- configuration
```

Configure `IMBRIA_ISSUER`, `IMBRIA_RESOURCES`, `WCP_CONFIG_PRODUCTS`,
`DATABASE_URL` (dedicated store and separate PostgreSQL role), and a unique
`PORT`. PGlite is available for isolated local development. Health endpoints
refer only to this database and API. Do not copy real data to Dev/Sandbox.
An optional nonproduction change-event outbox worker is now available; routes
are disabled by default. See [the configuration event producer](configuration-event-outbox.md).
No actual external provider traffic or production rollout is approved.

## HTTP contract

All paths relative to `/api/v1/configuration`; `{scope}` denotes
`/products/{product}/environments/{environment}`.

| Method and path | Permission |
|---|---|
| GET /products | configuration.read |
| GET {scope}/change-deliveries | configuration.read (metadata-only outbox counts) |
| GET {scope}/flags, {scope}/settings | configuration.read |
| GET {scope}/flags/{key}/history, {scope}/settings/{key}/history | configuration.read |
| POST {scope}/flags/{key}/revisions, {scope}/settings/{key}/revisions | configuration.manage |
| POST {scope}/flags/{key}/rollback, {scope}/settings/{key}/rollback | configuration.rollback |
| POST {scope}/flags/{key}/evaluate | configuration.evaluate (matching product/environment audience) |
| POST {scope}/flags/{key}/preview | configuration.read (operator simulation only) |
| GET {scope}/settings/{key}/value | configuration.consume (matching product/environment audience) |

Lists use `limit` (1–100) and `after` (key cursor); history uses revision
number cursor. `nextCursor` is null at the end. Each product/environment
has up to 200 flag keys and 200 setting keys, each with a bounded 1000 revisions.
Keys are lowercase letters/digits/dot/underscore/hyphen, length 1–80, no
consecutive dots or dangerous prototype names. Revision output includes key,
kind, version, actor, action (`set` or `rollback`), definition, createdAt,
sourceVersion, reason and summary enabled/rollout or setting type/value.
Actor identifiers are derived from validated tokens, never request bodies.
Only management readers can inspect full revision history.

### Feature flag revisions

POST `{scope}/flags/new-checkout-ui/revisions`:

```json
{
 "expectedVersion":0,
 "idempotencyKey":"create-new-checkout",
 "enabled":true,
 "rolloutPercent":25,
 "allowlist":[],
 "denylist":[],
 "channels":["web","mobile"],
 "minClientVersion":"2.1.0"
}
```

Explicit enabled boolean and integer rollout percent 0–100 are required.
Allowlist/denylist are opaque subject IDs (max 100 entries each; no email,
phone, credentials or sensitive data); default to empty. Optional channel
constraint accepts exact values `web`, `mobile`, `service`; client version
is numeric three-component `major.minor.patch`. Missing a required constraint
means disabled. These are rollout hints using client context, not security
claims. Do not model authentication, permission or paid entitlements as flags.

Product evaluate POST body:

```json
{"subjectRef":"opaque-product-user-id","channel":"web","clientVersion":"2.1.0"}
```

A user access token always uses its verified Imbria subject. A supplied
different subject is rejected; omit subjectRef for the user token. A machine
access token must provide a stable bounded opaque identifier for its own
product user or workload (not a credential/email). An authorized operator's
preview endpoint requires explicit test subjectRef and is only a simulation.
Neither product evaluation nor preview writes a revision or persists evaluated
subject context.

The decision order is explicit disable, denylist (wins), nonempty allowlist,
required channel/version constraints, then percentage cohort. Empty allowlist
means unrestricted eligible subjects, not "none". All allowlists still respect
percentage and other restrictions. The SHA-256 cohort hashes a canonical
tuple (org, product, environment, key, stable subject) into 0–9999 basis-point
buckets. No revision number or random seed/time is in the hash; a percentage
increase includes the previous cohort and rollback restores its decisions.
Different products/environments/tenants have independent cohorts. Changing
rules intentionally changes decisions, not the stable subject bucket.

Example result `{"product":"erp","environment":"sandbox","key":"new-checkout-ui","version":1,"enabled":false,"reason":"outside_cohort","bucket":9251}`.
A missing flag returns `enabled:false,version:null,reason:"missing"`; a
disabled/denied/constraint-mismatched flag is explicitly false. No cross-scope
fallback. API denial, invalid input or unavailable identity is an error, not
an enablement. Consumers must default false on fetch/validation failure.
The optional SDK helper `isEnabled` handles this for non-security features.

### Typed non-secret settings

POST `{scope}/settings/ui.page-size/revisions`:

```json
{"expectedVersion":0,"idempotencyKey":"page-size-first","enabled":true,"type":"integer","value":25}
```

Accepted exact value types:
- `boolean`: JSON boolean, never coerced from strings;
- `integer`: signed 32-bit JSON integer, no floats/coercion/NaN;
- `string`: bounded 256-character non-secret text/label, whole ordinary
  HTTP(S) URL only without credentials/query/fragment;
- `string_list`: at most 32 unique bounded non-secret strings.

The type is immutable once the key is created; use a new key for a new type.
Every revision has explicit enabled boolean. The strict input and conservative
secret guards reject credential-like keys (e.g. API key, password, token,
private key, connection string) and common secret-shaped values, URL credentials
and high-entropy token forms. The API is **not a secrets vault**, and automated
pattern checks cannot discover every possible secret in arbitrary business
text. Operators must never submit passwords, authentication tokens, API
credentials, personal data or actual secret configuration here. Use protected
runtime secret injection and a dedicated secrets-vault capability separately.

GET `{scope}/settings/ui.page-size/value` returns
`{"product":"erp","environment":"sandbox","key":"ui.page-size","version":1,"found":true,"type":"integer","value":25}`.
Disabled or missing returns `found:false` and reason, **no value**. Consumers
must choose an explicit typed fallback appropriate to their non-secret setting.
No default from Dev/Production/another product is ever loaded. There is no
secret resolution, rollout authorization, payment processing or external
provider operation.

### Revisions, concurrency, rollback

Every write requires `expectedVersion` (0 for first write, otherwise the
current revision), and a bounded opaque `idempotencyKey` per item. One
transaction locks the persisted product/environment binding, checks current
head and caps, inserts immutable revision and updates head. Concurrent
different writes at the same expected version give one success, one 409.
Same tenant/scope/kind/key idempotency key and same verified actor and exact
semantic request returns the original revision, even after later revisions;
different actor/body/action with the same key returns 409. No mutation of an
already accepted immutable revision.

Rollback is separately permissioned and explicit; it copies a prior version
into a new revision without deleting history or reusing an old revision ID.
POST `{scope}/flags/new-checkout-ui/rollback`:

```json
{"expectedVersion":3,"targetVersion":1,"idempotencyKey":"release-recovery","reason":"release_rollback"}
```

The same endpoint shape applies to settings. Target must be earlier than
the current version, and expectedVersion must still be current. Allowed
reasons are `configuration_error`, `release_rollback`, `operator_reviewed`.
Audit metadata records actor, time, source revision, reason, and action.
No deletion/backfill or destructive migration. This local immutable history
does not claim cross-system atomic Audit/Event Bus/Imbria publication;
a future separate producer outbox would deliver version events explicitly.

## Typed internal SDK and portal

`npm run build:sdk` produces standalone JS and TypeScript declarations from
`packages/sdk` for the private internal package
`@webnegah/coreplatform-sdk` (no registry publication). Generic
`CorePlatformClient` still supports all Core routes; `ConfigurationClient`
adds typed methods for product list, flags/settings list/history, creation/
revision, rollback, preview, evaluation and typed values, with strict
response contracts and context checks. Example:

```ts
const config = new ConfigurationClient(new CorePlatformClient({
  baseUrl: "https://sandbox.example.com/",
  resource: "erp-config-sandbox",
  token: getOAuthAccessToken,
}));
const available = await config.isEnabled("erp","sandbox","new-checkout-ui",{
  subjectRef: stableOpaqueUserId, channel:"web", clientVersion:"2.1.0",
});
const pageSize = await config.valueOrDefault("erp","sandbox","ui.page-size","integer",20);
```

Keep authorization separately enforced by Imbria; this helper is never a
security guard. Typed API methods throw on errors; the convenience helpers
fail false or return a caller-supplied same-type validated default, not stale
or cross-environment values. Compile-only contract tests demonstrate that
incorrect types/environments cannot compile. The HTTP contract remains
framework-neutral and directly consumable by other stacks.

The Persian RTL React portal shows scoped product/environment lists, current
revisions, typed flag controls, percentage/list constraints, simulation,
typed settings, history and confirmed audited rollback. Permission-filtered
controls use a separate Imbria resource session. Its bounded UI-only
appearance presets (indigo/teal/slate, dark/light, comfortable/compact)
apply across all Core views with shared CSS tokens and accessible controls;
only the allowlisted appearance record is stored in browser preferences.
No user/token/tenant/authentication information is stored there.

## Verification and future work

`npm test` exercises the feature domain, actual HTTP/PGlite service, typed
SDK response handling, idempotency/CAS, rollback, exact types, non-secret
guards and tenant/product/environment isolation. Native PostgreSQL fixture
suite uses `WCP_TEST_NATIVE_POSTGRES=1` with isolated loopback
`wcp_ci/postgres` as documented in README. With matching built Imbria
checkout and `IMBRIA_REPO_DIR=../IAM`, `npm run test:configuration`
provisions independent disposable Identity and Configuration databases,
starts the actual API process, and tests scoped OAuth and SDK, exact live
permissions, cohort/constraints, typed settings, rollback and resource
rebinding denial. The actual checkout candidate is pinned to Imbria 0.23.
No real providers, secrets, customer data or deployed infrastructure.
Future work: independent security review, real product pilot, external
change event outbox, retention and operational quotas, separate vault.
