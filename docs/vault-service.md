# Independent secret vault (nonproduction)

This is the bounded **synthetic Dev/Sandbox** secret-storage capability,
separate from Feature Flags & Configuration. Vault independently runs its own
NestJS process and dedicated PostgreSQL database and delegates authorization
to Imbria. It never writes secrets to Configuration, Event Bus, Audit,
Notification or another service. It has no production approval, external KMS
integration, provider connection or real customer credentials.

## Scope and permissions

Operator-owned `WCP_VAULT_SCOPES` is non-secret routing metadata:

```json
[
  {"organizationId":"b3f70001-1577-4a2d-b1ef-000000000001",
   "product":"erp","environment":"sandbox","resource":"erp-vault-sandbox"}
]
```

Register a distinct Imbria confidential resource per tenant/product/environment
in `IMBRIA_RESOURCES` with that exact organization. Only `dev` and `sandbox`
are accepted. The registry checks the actual HTTP runtime resource map.
Each first write persists the verified issuer, organization, product,
environment and resource binding; subsequent issuer/resource remaps fail
closed, including metadata. The issuer is part of authenticated envelope
context. A new approved scope needs its own resource. No caller-supplied
tenant ID, cross-environment inheritance, cross-tenant read or transfer.

| Permission | Principal and meaning |
|---|---|
| `vault.metadata` | User or machine, exact resource; list labels, versions and key IDs only |
| `vault.write` | Machine only, exact resource; create a new encrypted value version |
| `vault.read` | Machine only, exact resource; retrieve current value |
| `vault.rotate` | Machine only, exact resource; re-wrap a retained version under active key |

Use separately registered least-privilege machine clients. A human with an
erroneously assigned `vault.read`, `vault.write` or `vault.rotate` role is still
explicitly rejected. A metadata user is not automatically a reader or
writer. Live Imbria scope/revocation remains authoritative; token identity
and audience are verified on each call. There is no browser bearer token
flow for values, no generic portal BFF route and no value access through
React/BFF SDKs. Machine credentials must never be placed in a browser.

## Local KMS boundary (not production KMS)

Each immutable value version uses a fresh random 256-bit data encryption key
(DEK), independently generated random 96-bit AES-GCM nonces and 128-bit
authentication tags. The payload is AES-256-GCM encrypted with the DEK; a
separate AES-256-GCM operation wraps only the DEK with the active key
encryption key (KEK). Fixed associated-data tuples authenticate distinct
purposes, actual issuer, tenant, product, environment, resource, secret label
and version; the wrap authenticates the KEK ID too. Moving ciphertext or a
wrapped key between contexts, changing a version or substituting a key fails
authentication. The service never returns partial unauthenticated plaintext.

The `EnvelopeKeyManager` port provides wrap/unwrap/active-key selection.
The included local implementation accepts an explicitly injected versioned
test key ring, not an external provider or production-grade key custodian.
No key is generated automatically at service startup; loss of wrapping
material cannot be silently repaired. The key ring must contain the selected
active key, at most 16 distinct canonical base64url-encoded 32-byte KEKs.
Key IDs are non-secret stable lowercase aliases. All KEKs remain process
memory only, not database, Git, environment example, metadata, or SDK output.
The configured process environment is a local synthetic adapter, **not an
approved production secret store**.

For a fresh disposable lab database only (generate synthetic material in
the isolated shell, never put values in Git or a shared terminal log):

```sh
export WCP_VAULT_ACTIVE_KEY=local-v1
export WCP_VAULT_LOCAL_KEYS="$(node -e 'console.log(JSON.stringify({"local-v1":require("node:crypto").randomBytes(32).toString("base64url")}))')"
# Set WCP_VAULT_SCOPES, IMBRIA_RESOURCES, IMBRIA_ISSUER, PORT and the
# dedicated disposable native PostgreSQL DATABASE_URL.
npm run build
npm start -- vault
```

Do not regenerate the key ring if reopening an existing test store. Maintain
the same keys in a protected local environment for the duration of a fixture.
Do not place actual keys in these environment variables. CLI requires native
PostgreSQL unless the isolated synthetic test explicitly enables
`WCP_VAULT_ALLOW_PGLITE=1`; production Vault startup is rejected both by entry
point and shared runtime guard. PGlite is a single-process development
fixture, not an independently deployed Vault store. Use isolated loopback
HTTP in local tests only; operational HTTPS/mTLS remains separate review.
Never publish the Vault instance to a public network.

## API contract

All paths below are under `/api/v1/vault`, with `{scope}` equal to
`/products/{product}/environments/{environment}`. Use the exact trusted
bearer and `X-Imbria-Resource` header.

| Method and path | Permission |
|---|---|
| GET /products | vault.metadata |
| GET {scope}/secrets | vault.metadata |
| GET {scope}/secrets/{key}/versions | vault.metadata |
| POST {scope}/secrets/{key}/revisions | vault.write (machine) |
| GET {scope}/secrets/{key}/value | vault.read (machine) |
| POST {scope}/secrets/{key}/versions/{version}/rewrap | vault.rotate (machine) |

List pages are bounded (1–100) using key cursor `after`; history uses
integer version cursor. Responses contain metadata only (product,
environment, key, version, keyId, createdAt, rewrappedAt). Names are
metadata labels, visible to authorized operators and request paths: never
include a secret value, PII or provider credential in a label. At most 200
secret names per scope, 1000 revisions per name, 1–4096 bytes per value.

Write body:

```json
{"expectedVersion":0,"idempotencyKey":"c647ab96-ad77-476e-b3b2-54194f2f5150","valueBase64":"Zml4dHVyZQ"}
```

This literal encodes synthetic text `fixture`; real values are not
permitted in this stage. Base64url is only a transport encoding. The server
validates canonical UUID (caller-generated) and exact canonical base64url,
encrypts before SQL insertion, and returns metadata with the new version.
Concurrent writes require exact compare-and-swap expectedVersion (0 for a
new name); one succeeds and competing versions conflict. A repeated request
UUID can replay only the same writer, same previous version and exact value;
the service compares against the authenticated decrypted prior value
internally rather than persisting a password-guessable plaintext hash.
Replay returns that version's current metadata, which may have changed due
to KEK re-wrap. A historical value is never returned by the replay.

Read returns current metadata plus `valueBase64` only to a currently
authorized exact-resource machine. The API sets no-store on all responses.
There is no public history-value retrieval endpoint and no value in error
responses, logs, status views, audit events or SDK browser path. Missing
keys return 404, stale CAS 409, unknown/tampered encryption or key material
503 with generic errors. Input errors expose only field validation codes.

Every successful new value, current read and changed key wrap atomically
records local metadata-only audit (scope, key label, version, verified
machine ID, action, KEK ID and previous KEK ID for rotation). Failed audit
insertion means the operation fails before returning any value; no
credential, ciphertext or plaintext digest is audited. Audit is application
append-only, not an externally attested tamperproof log. Detailed operator
audit UI, retention and policy-based limits are still separate work.

## KEK rotation and value rotation

1. Stop the local vault service. Securely add a second **synthetic** KEK
   to the ring while keeping the old one; choose the new active key.
   Restart with the exact same database, issuer and scope mappings.
2. New value revisions now use new random DEKs wrapped under the new key.
   An authorized rotator can use version metadata and issue:
   `POST {scope}/secrets/{key}/versions/{version}/rewrap`
   with `{"expectedKeyId":"local-v1"}`. Re-wrap each retained revision.
   The server authenticates the old wrap and payload, re-wraps only the
   DEK under the active key and leaves value ciphertext, nonce/tag and
   immutable version unchanged. No value is returned. Exact key-ID CAS
   fences competing re-wraps; a matching already-active key is a verified
   no-op. Metadata contains the new key ID and wrap time.
3. Before removing old material, verify every retained revision (not just
   current heads) is wrapped under accessible keys, and account for backup
   retention/recovery. The service does not retire/delete keys automatically.
   Missing or wrong old key means fail closed, not fallback or data loss
   recovery. The lab test retires its own synthetic old key only after
   all retained versions have been individually re-wrapped.

Value rotation is a new revision with new bytes through `vault.write`.
KEK re-wrap is not provider credential rotation or revoke of an upstream
secret. Older encrypted versions remain retained; delete/disable, archival,
mass rotation orchestration, key retirement workflow and backup/restore
require separate operator policy. The process uses best-effort clearing of
temporary Buffers/DEKs; JavaScript HTTP and string memory are not a secure
HSM or guaranteed zero-copy/zeroized memory. DB metadata and ciphertext
length are observable.

## SDK

```ts
import { VaultClient } from "@webnegah/coreplatform-sdk/server";

const vault = new VaultClient({
  baseUrl: "https://your-approved-vault.invalid/",
  resource: "erp-vault-sandbox",
  token: getAuthorizedMachineToken
});
// On a server only, keep returned bytes out of logs, browser/BFF or caches.
const latest = await vault.read("erp", "sandbox", "fixture.credential");
const bytes = Buffer.from(latest.valueBase64, "base64url");
// Use synthetic fixture bytes only; clear temporary buffers when finished.
bytes.fill(0);
```

This typed module is exported only on the Node/server SDK subpath; no
secret method in shared capability feature transport, React hooks or BFF
exports. It validates metadata, exact scope/version and canonical value
encoding, fails closed on malformed responses with generic validation errors,
and does not substitute a fallback value or provider credential. A separately
permitted metadata user can use list/versions from a trusted server; the
generic portal intentionally does **not** proxy Vault value routes.

## Checks and boundaries

`npm test` exercises real HTTP with synthetic identity guard and PGlite,
pure crypto/authentication and database transaction invariants. Native suite
uses guarded loopback disposable `wcp_ci/postgres` as in README.
`npm run test:vault` provisions a temporary local Imbria identity store and
separate Vault native PostgreSQL store, actual user/machine OAuth, independent
Vault API restarts with a rotated key ring, latest-value isolation, CAS,
tamper/wrong-key refusal, key retirement and live revocation. Set
`IMBRIA_REPO_DIR` to an exact built checkout and the existing disposable native
test environment. CI adds that integration to the pinned 0.23 lane, plus
separate generated-key container boot. Exact local evidence and hosted
status are in PROJECT_STATUS.md.

A real audited KMS/HSM implementation, operator-protected credential
injection, separate per-tenant KEK ownership policy, recovery/retention,
security threat modelling, tests under load, independent security review
and actual target deployment remain unverified and explicitly blocked.


## Metadata-only React portal and BFF SDK

The separate operator workspace `/#/vault` uses its own Imbria OIDC
resource session and live `vault.metadata` permission. Configure `vault`
in the appropriate tenant's `PORTAL_TENANTS.services` with its exact
registered confidential Vault resource, trusted base URL and existing
server-side credentials. Unlike other generic portal operations, Vault is
**not** imported into the generated OpenAPI BFF route list. Its BFF accepts
only GET products, secret metadata list and version history, with strict
scope/query validation. The products response contains only authorized
product/environment labels (the exact resource is verified and removed).
Successful metadata DTOs are strictly validated and scope checked; extra
fields, a wrong resource or scope, and unexpected upstream bodies fail
closed. Upstream error bodies are never returned for Vault.

```tsx
import { CorePlatformProvider, useCoreQuery, useVaultMetadataScopes } from "@webnegah/coreplatform-sdk/react";
// Render only inside a trusted same-origin operator BFF session.
function ScopeList() {
  const {data, loading} = useVaultMetadataScopes();
  const scope = data?.items[0];
  const result = useCoreQuery((sdk, signal) =>
    scope ? sdk.vaultMetadata.list(scope.product, scope.environment, {limit:25}, signal)
          : Promise.resolve({items:[], nextCursor:null}),
    scope ? scope.product + "/" + scope.environment : "none", !!scope);
  return loading ? null : <span>{result.data?.items.length ?? 0}</span>;
}
```

The `./bff` client exposes only `vaultMetadata.products/list/versions`;
the full `VaultClient` remains server-only. Browser scope changes cancel
and discard stale queries, and the portal clears previous metadata on
refresh, permission denial or organization switch. Page controls never
accept secret values, issue keys, mutate versions or expose raw JSON.
Labels and wrapping-key IDs are operational metadata, not key bytes;
operators must never put credentials or sensitive personal data into
labels. No global secret count or credential-health claim is inferred
from a paginated page.

Synthetic product integration: set `WCP_PRODUCT_PILOT=1` for the
existing native `npm run test:configuration-events` fixture, which adds
an independently spawned Vault with a fourth disposable PostgreSQL
database alongside Imbria/Configuration/Event Bus. Real scoped OAuth,
metadata-only refresh, restart and cross-tenant access denial are
verified without any provider calls. Dedicated browser fixture:
`WCP_PORTAL_VAULT_ONLY=1 npm run test:portal` with an exact built local
Imbria checkout and the existing disposable native test variables
(or PGlite for hosted browser regression). No production portal allowed.
