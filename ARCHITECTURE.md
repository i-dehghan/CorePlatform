# Architecture

This monorepo contains independently deployable capability services. Reusing the Nest runtime and build image is source/build sharing, not a distributed monolith or shared runtime. Each service starts in its own process/container with a separate store and credentials. Existing `i-dehghan/IAM` remains the identity, directory, SSO and authorization system. No service imports IAM code or accesses its database at runtime; only the acceptance fixture provisions isolated synthetic IAM records.

```
Products (.NET / NestJS / Laravel / etc.)
    | OIDC Code+PKCE / OAuth Client Credentials
    v
Imbria — trusted issuer, membership, ACL, scoped token
    | online profile or service/check (fail closed)
    v
Gateway | Notification | Files | Audit | Workflow | Payment | Billing | Ticketing
  db G       db N         db F    db A    db W       db P     db B      db T
```

Tenant isolation: `organizationId` is obtained from Imbria, never the request body. Each configured resource maps to its own organization. The runtime verifies active machine scope and exact `urn:imbria:api:<resource>` audience, or active user profile issuer/application/organization/expiry/effective permission. The token must be issued for the requested resource even when two products share an organization. User actor subject comes from verified central profile; machine actor is a distinct client identity. No security-sensitive cache. Identity outage fails closed. HTTPS required for non-loopback environments. Service-level authorization and data queries use the authoritative actor's tenant.

Routes are explicit Nest controllers with permission metadata, validation and RFC 9457-style error envelope. Runtime denies unannotated routes; health endpoints are intentionally public and disclose minimal status. Every service uses versioned paths, bounded request body, parameters, correlation IDs, no-store responses, explicit scopes, transactional concurrency and idempotency where appropriate. Database migrations are additive and owner-guarded. Separate stores mean no cross-service distributed transactions; payment and billing are not connected by an unverified writable status. Notification sandbox worker uses PostgreSQL SKIP LOCKED transactional dispatch and avoids fake real delivery claims.

## Service boundaries

Each capability owns its business tables, controllers and repository/application implementation. Domain/service separation varies with complexity; the initial slice is not yet a full hexagonal refactor. Gateway forwards only registered JSON calls to operator-approved upstreams and never forwards incoming tokens. It is not yet a transparent universal edge or service mesh. Audit accepts structured append-only events; integration of producers via transactional outbox and OpenTelemetry remains planned. Workflow uses validated graph/state transitions, not arbitrary scripts. Payment is sandbox only; paid subscriptions fail closed pending real provider verification. File storage is bounded database bytes for the first slice; object storage, malware scanning and retention are future. Ticketing now records safe outbound events atomically and dispatches to Audit and Sandbox Notification with separate OAuth machine identities, validated tenant, leases and idempotent receivers. Other cross-service workflows remain future. An independent React/BFF operator portal obtains an individual user access token for every service, keeping tokens server-side; explicit tenant switch removes old access sessions. See portal and outbox docs.

See ADRs for decisions and service docs for exact scope and assumptions.

### Billing → Imbria fulfillment (zero price only)

Billing allocates a product-scoped buyer account and writes subscription, invoice and local outbox atomically. A separate worker uses an explicit seller-specific OAuth machine identity, validated online, to relay only the zero-price subscription snapshot to Imbria's versioned machine endpoint. Imbria retains exact operator-authorized catalog bindings and current product/ACL decisions; CorePlatform never reads its database at runtime. Both stores remain independent. Delayed or failed fulfillment leaves access denied, and replay cannot reissue an existing receipt. Receipts and settlement are separate; Payment Hub Sandbox success can never enable a positive-priced license. See ADR 0003 and `docs/billing-service.md` for the worker and contract.

### Event Bus & Webhooks

The independent Event API publishes immutable events and atomically fans them out into local subscription delivery rows. Pull consumers read and acknowledge through scoped tenant API; the external webhook worker uses operator-bound aliases, isolated signing keys, strict destination validation and durable leased retries. Stable delivery IDs support receiver-side deduplication; manual replay is independently permissioned and audited. See ADR 0004 and `docs/event-bus.md`. This introduces no shared store, existing bridge migration or real delivery.

### Feature Flags & non-secret Configuration

Independent product/environment resource bindings, versioned current heads, append-only revisions, exact typed settings and deterministic cohort policy. Live Imbria user/machine permissions apply to every protected request; product evaluation additionally binds the exact product/environment audience. These non-security rollout decisions do not alter central ACL or business plan policy. No credentials/secret vault. The additive independent change producer transactionally enqueues metadata-only cache-invalidation events per explicit tenant/product/environment route; a separate nonproduction PostgreSQL worker binds the exact OAuth machine audience and publishes idempotently to Event Bus. No shared store or production provider/delivery. See ADRs 0005–0006 and `docs/configuration-event-outbox.md`.

## Independent nonproduction Secret Vault

A separate bounded context owns its PostgreSQL database and DDD domain/application ports/infrastructure. Verified issuer, tenant, product, environment, resource, secret name and version authenticate AES-256-GCM envelopes. Dedicated local synthetic key-manager implements KMS port; envelope data keys are individually wrapped and key rotation changes only wrapping under transactional compare-and-set. Machine-only exact-resource reads/writes/rotation and separate operator metadata permissions are validated online. No generic Configuration, Event Bus, browser BFF or logs receive plaintext/ciphertext. Production and external KMS remain blocked. See [ADR](docs/adr/0007-independent-nonproduction-vault.md).

Vault metadata UI uses a distinct nonproduction per-resource OIDC user
session and live metadata permission. The BFF is explicitly GET-only for
authorized scopes, metadata list and history; the generated full Vault
OpenAPI is excluded from generic routing. Strict output scope/resource
validation rejects extra fields, and only authorized labels and metadata
are forwarded. Errors do not relay upstream bodies. Machine-only secret
SDK and key operations remain separate; no schema or domain permission
changes were needed.
