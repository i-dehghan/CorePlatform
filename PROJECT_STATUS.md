# Project status — CorePlatform 0.1.0

Date: 2026-12-27. Repository: i-dehghan/CorePlatform, starting base `cd211928201bf080483e2bd89277d3b12bef2e13`. Eight incremental backend capability slices implemented, not production release. Imbria remains independent, pinned integration revision `e3a231081e1f2f82a02da6601f49ada351088a5e` (0.16.0).

- Notification Hub: versioned templates SMS/email/push, strict rendering, durable queue, idempotent request, sandbox inbox and sandbox PostgreSQL worker.
- API Gateway: versioned tenant route registry, exact operator-approved JSON upstream, safe proxy, timeout/response bounds/concurrency-safe rate window.
- File Service: bounded binary data, checksum, metadata, atomic tenant quotas, one-time scoped grants, deletion and cleanup.
- Audit: structured immutable append-only events, idempotent ingestion, actor attribution, correlation/request search, pagination and stats.
- Workflow: versioned graphs, instances, approvals/rejection, atomic optimistic transition, idempotent history and due work.
- Payment: exact currency minor units, sandbox intent and immutable one-time success/failure settlement. No real transaction or external gateway.
- Billing: immutable plan revisions, subscription windows, invoice snapshots, quota/usage ledger, paid status cannot be set by an unverified caller.
- Ticketing: scoped owner/support operations, queues, replies, assignment, SLA and audited lifecycle.
- Shared runtime: NestJS, tenant and audience checked online with opaque tokens via current Imbria; independent database owner marker; validation, health, request ID, problem response. Generated OpenAPI 3.1 route/scope inventory (body and query schema detail is in service docs; not full client generation). Optional JS/TS client, Dockerfile, CI.

Local evidence: Latest PGlite suite passed 10/10 applicable tests (the native-only worker skipped as intended). Native PostgreSQL 17.12 suite passed 11/11, including the separate worker process and optional SDK. All eight executable entry points started as independent processes and reported ready. Real Imbria integration against local 0.16.0 passed across all eight separately initialized HTTP service instances: OAuth client credentials, Code+PKCE user access, same-tenant login continuity with a separate token, same-tenant wrong-resource rejection, different-tenant fresh authentication, wrong-tenant/audience rejection, fake/ID-token denial, immediate user grant and machine scope revocation. No actual provider charges or real data. npm production audit reported zero vulnerabilities. Hosted CI pending push and check. Container build is CI-only until observed green.

Remaining: service-specific admin management UI and universal Web Components/Storybook; fully typed OpenAPI contracts/SDKs, production providers (real SMS/email/push/payment), S3/object storage/scanning, actual trace ingestion/metrics/alerting and event bus/outbox/webhooks, scheduler, confirmed payment-to-billing event, tenant configuration/quota management UI, gateway downstream service identity, deployment acceptance and independent security/load/HA/backup review. These are explicit next stages, not claimed complete.
