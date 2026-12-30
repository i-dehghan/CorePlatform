# ADR 0007 — separate nonproduction secret vault and KMS port

Configuration remains a non-secret product setting/rollout service. Add
an independent Vault NestJS process and data store with strict issuer,
tenant/product/environment/resource binding and live Imbria authorization.
Only exact-resource machine principals can read/write/rotate values, even
if user roles accidentally include the same permission. Metadata is a
distinct read permission and never selects ciphertext or plaintext.
No generic portal/BFF/React capability for Vault values.

Persist only authenticated AES-256-GCM envelopes: fresh per-version random
DEK, random nonce/tag, and separately authenticated key wrap. Bind canonical
purpose/version/scope including issuer in associated data. A versioned
local key-ring implementation of the KMS port is synthetic-only; explicitly
exclude production and never auto-generate/replace missing material. Re-wrap
one retained version under the active key with exact key-ID CAS while
verifying existing wrap and data authentication. Keep the payload and
version immutable. No public historical value access, destructive deletes,
automatic old key retirement or provider secret rotation.

New writes use optimistic revision CAS and actor/request UUID idempotency
verified against authenticated stored bytes, no low-entropy plaintext
fingerprint. Atomically record local metadata audit for writes/reads/rewrap;
a failed audit denies the operation. no-store HTTP and generic error
responses; no secret values in any event, user interface or shared SDK
transport. Provide typed explicit Node/server client only. Real external
KMS/HSM and production lifecycle require independent approval and review.


### Metadata-only operator workspace (follow-up)

The separate Vault confidential resource may be connected to the
nonproduction operator portal solely for authorized metadata. An explicit,
GET-only path/query allowlist replaces generated Vault OpenAPI proxy
routes. Upstream scope and exact resource are checked, strict response
schemas reject unexpected fields, and only the authorized product and
environment labels plus version metadata pass to the browser. The Node
server SDK retains exclusive machine-only value/write/rewrap functionality.
The separate browser BFF metadata adapter does not weaken the existing
Vault service authorization or expose key material. No production portal.
