# ADR 0004 — Durable tenant Event Bus and webhook relay

Add a ninth independent service with domain policy, application ports and
PostgreSQL/endpoint-policy adapters, not a broker dependency or cross-database
transaction. Event producer identity and tenant derive from the existing
Imbria authorization guard. The Event service owns event records, immutable
subscription destinations, per-subscription delivery outbox/inbox, pull
acknowledgment receipts and operator audit. A per-tenant lock serializes
subscription changes and publish, with one atomic transaction to fan out
event deliveries and no automatic historical backfill. Tenant/event UUID plus
same-actor semantic digest is idempotency; per-delivery UUID is stable on all
retry/replay. Consumers must deduplicate beside their own business transaction.

Webhook destinations are operator-configured aliases bound to tenant and
canonical URL digest; callers cannot supply network destinations. Separate
worker HMAC secrets are protected configuration, unique per endpoint. Explicit
nonproduction loopback fixture mode is isolated; public HTTPS uses a strict
allowlist, public IPv4 DNS pinning, certificate validation, no redirect, bounded
timeouts and bounded authenticated metadata. Retain one signature key ID per
current worker destination; rotate receiver trust first then worker key, never
change destination to recover a prior queued event. Acknowledgment can be lost:
lease recovery and retries are at-least-once, not exactly-once. Manual replay
of dead records is separately permissioned, bounded, and audited locally.

Keep Billing and Ticketing's already verified outbox bridges untouched. Future
producer-specific transactional outboxes can publish to this service using
the stable event contract and immutable producer IDs. They remain responsible
for their own business records and cross-store delivery/reconciliation.
No real webhook call, production rollout or provider account action is part of
this release. Full broker scaling, retention, alerting and production network
security acceptance are later work.
