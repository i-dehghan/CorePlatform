# Ordered backlog

| ID | Priority | Status | Deliverable/dependencies |
|---|---|---|---|
| WCP-001 | P1 | Implemented | Shared runtime, independent DBs, Imbria tokens; identity integration validated lab |
| WCP-002 | P1 | MVP implemented | Notification Hub sandbox; replace mock with separately approved real transport + retention and retry/reconciliation |
| WCP-003 | P1 | MVP implemented | Gateway JSON registry; downstream service identity + mTLS/circuit breaker and edge routing |
| WCP-004 | P1 | MVP implemented | Files bounded; object storage, malware scanner, secure retention |
| WCP-005 | P1 | MVP implemented | Audit ingest/query; durable event producers, tracing, metrics and alerts |
| WCP-006 | P2 | MVP implemented | Workflow graph/approval; durable scheduler/outbox, task assignment and SoD |
| WCP-007 | P2 | MVP implemented | Payment sandbox; authorized real provider and secure webhook/settlement reconciliation |
| WCP-008 | P2 | MVP + free fulfillment | Billing ledger, product-scoped subscriptions, durable Imbria fulfillment; confirmed live payment lifecycle and tax/pricing policy approval still pending |
| WCP-009 | P2 | MVP + outbox implemented | Ticketing; Audit + sandbox notification delivered, escalation and attachments remain |
| WCP-010 | P1 | Foundation implemented | Universal Web Components and design tokens, Storybook RTL/a11y, reusable frameworks |
| WCP-011 | P1 | MVP operator portal implemented | Admin portal & tenant developer management; integrate Imbria separate client sessions |
| WCP-012 | P1 | Partial | Typed JS/TS feature adapters for ten services, React BFF hooks and actual HTTP/browser checks delivered; remaining full OpenAPI schemas, unwrapped endpoint methods, other language SDK verification |
| WCP-013 | P1 | Planned | Independent Sandbox deployment, per-service secrets/roles, backup/restore, capacity/security verification |
| WCP-014 | P2 | Planned | First product integration, formal rollout and release |
| WCP-015 | P1 | Event Bus slice implemented | Atomic publish/fanout, pull inbox, signed webhook worker, dead-letter and replay; producer adapters, retention, production security and broker/load verification remain |
| WCP-016 | P1 | Feature Flags/Configuration slice implemented | Exact tenant/product/environment binding, cohort, typed non-secret revisions/rollback, SDK and portal; configuration producer outbox implemented; operator reconciliation, real product pilot and security review remain |
| WCP-017 | P1 | Nonproduction vault implemented | Separate Vault store/process, envelope encryption, local KMS port, immutable revisions, metadata audit, server-only secret SDK, metadata-only React portal and synthetic product pilot; audited external KMS, lifecycle/retention, review and deployment pending |
