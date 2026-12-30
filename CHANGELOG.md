# Changelog

## Protected Vault metadata workspace and synthetic product pilot (0.5 incremental)

- Separate responsive Persian RTL metadata-only Vault workspace, exact-scope version list/history, loading/empty/denied states, theme and responsive layout.
- Explicit BFF GET path/query allowlist, strict scope/audience DTO projection and generic errors, typed React metadata client. Full secret SDK remains server-only; no browser value/write/rewrap path.
- Integrated synthetic product pilot through native independent Configuration, Event Bus and Vault processes, actual OAuth scoped machine credentials, metadata-triggered configuration refresh and restart/tenant isolation.

## Independent nonproduction Vault (0.5 incremental)

- Separate NestJS DDD service and database, scope-authenticated AES-256-GCM envelope encryption, injected local synthetic KMS port, immutable versions and compare-and-set writes, wrap-only rotation and metadata audit.
- Exact issuer/tenant/product/environment/resource binding, live Imbria permissions, machine-only write/read/rotation, independent operator metadata permissions, server-only typed SDK. No plaintext browser, Event Bus or configuration path, external KMS, production or real credentials.

## Configuration change producer (0.5 incremental)

- Opt-in revision-transaction metadata-only outbox for exact dev/sandbox product/environment routes.
- Independent PostgreSQL event relay with route pinning, live machine permission check, bounded leases/retries, stable Event Bus IDs and verified receipts.
- Manager-only delivery counts, typed TypeScript/React BFF status method and Persian operator cards. No values/keys, credential vault, backfill, production, payments or real providers.

## [0.5.0] - 2026-12-28
- Correct browser CI matrix checkout/artifact environment on the actual portal step; retain all five pinned Imbria revisions and separate SDK browser regression.
- Tenth independent Feature Flags & Configuration service with DDD application ports, immutable tenant/product/environment resource binding, deterministic percentage cohort, allowlist/constraints and safe disabled defaults.
- Exact typed non-secret settings, optimistic revisions, idempotent audited rollback. No secret storage or security authorization via flags.
- Internal framework-independent SDK package and typed ConfigurationClient with runtime validation and safe fallback helpers. Ten capability feature modules, server-only token configuration, same-origin cookie BFF client, React 19 optional provider/hooks and sample, no public npm release.
- Responsive RTL product/environment controls, configuration history/preview and shared allowlisted theme/palette/density appearance preferences; no auth storage in browser.
- Exact Imbria 0.23 candidate added while preserving 0.16/0.20/0.21/0.22 compatibility lanes. No external provider/payment/production deployment.

## [0.4.0] - 2026-12-28
- Ninth independent Event Bus API/store: immutable tenant event records, idempotent transactional fanout, pull inbox receipts and sequence pagination.
- Independent opt-in nonproduction signed webhook worker with fixed operator aliases, HTTPS/public IPv4 DNS pinning, no redirect, bounded retries/dead-letter and explicit key rotation/replay.
- Permission-aware Persian RTL portal operations and audit history. Existing Billing/Ticketing bridges unchanged.
- Retain 0.16/0.20/0.21 pinned compatibility lanes and add exact 0.22 Event Bus native acceptance; no actual external webhook calls or deployment.

## [0.3.0] - 2026-12-28
- Product-scoped zero-price subscription fulfillment via durable Billing outbox and dedicated OAuth relay to operator-configured Imbria plan binding.
- Read-only fulfillment status endpoint and Persian operator portal action; duplicate retries and destination binding; no prior event backfill.
- Paid invoice and quota operations remain fail closed, including successful Payment Sandbox settlements. No production worker or real payment.
- Retain pinned Imbria 0.16 baseline, add pinned 0.20 candidate compatibility lanes and cross-repository fulfillment acceptance script for the newer receiver.

## [0.2.0] - 2026-12-27
- Fixed PostgreSQL runner health-command quoting; previous 0.1.0 CI 4/4 green.
- Independent RTL React admin portal, secure per-resource OIDC BFF sessions, actual administration of eight services, responsive UI and theme controls.
- Portable Lit Design System foundation and Storybook RTL/LTR.
- Ticket outbox connects Audit and Notification using dedicated machine identities, explicit tenant verification, idempotency, leases and retries. Native PostgreSQL worker tested.
- Added real Chromium portal and Storybook CI; extended Docker image and real integration CI. No production deployment or real provider sends.

## [0.1.0] - 2026-12-27
- First functional sandbox backend release of eight independent capability services aligned with the CEO roadmap.
- Imbria authorization runtime, separate PostgreSQL ownership guard, local PGlite, uniform API and versioned routes, optional HTTP client and generated route/scope OpenAPI inventories.
- Implemented notification templates/queue/inbox/worker; gateway routing/rate limiting; secure bounded files/grants; immutable audit; workflow approvals; sandbox payment; subscription/billing ledger; ticket management and SLA.
- Domain/API integration tests for each capability, real Imbria user/machine and tenant validation, PostgreSQL native suite, CI and non-root container build configuration.
- No production release, real SMS, charge, or deployed environment. See project status for actual evidence and outstanding acceptance.
