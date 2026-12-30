# Delivery roadmap

0.1 — Working backend slices (eight services), shared identity boundary and portable API. Validate local PostgreSQL, API and actual Imbria. No provider traffic.

0.2 — Delivered initial portal, Web Components/tokens and Storybook, with actual eight-resource browser SSO and ticketing-to-audit/notification integration. Full OpenAPI body/response contracts and broader component catalog remain next enhancements.

0.3 — First delivered business interoperability slice: product-scoped, zero-price Billing-to-Imbria fulfillment and status; broader work remains: durable event contracts, outbox/inbox, background scheduler, Notification providers (sandbox first), object storage scanning, telemetry, safe downstream service identity, ticket notifications. Real provider credentials and sends require approval.

0.4 — Independent Event Bus & Webhooks: tenant-scoped durable publish, pull inbox, signed alias-controlled delivery, lease/retry/dead-letter, audited replay, RTL operator views. Broader producer integration, scheduler, broker scaling and retention remain pending.

0.5 — Independent Feature Flags and non-secret Configuration: product/environment scopes, deterministic rollout, typed immutable revisions and audited rollback, internal SDK and flexible RTL portal. Opt-in authenticated change publication is implemented as a durable metadata-only Configuration-to-Event Bus producer; separate nonproduction Secret Vault now supports scoped encrypted versions, local injected synthetic KMS, wrap-only rotation, audit and server-only SDK; external audited KMS and operations/pilot remain.

0.6 — Commercial readiness: real payment provider under explicit approval, signed webhook verification and reconciliation, billing event consumption/activation only verified settlement. Tax/pricing and subscription policy reviewed.

0.9 — Controlled Sandbox on target infrastructure, independent deployment/HA, real consuming product, retention/backup/restore, security & load acceptance. 1.0 only after formal operator acceptance; no deployment automatically.

SDK delivery: typed server adapters across eleven capability areas; ten general browser BFF/React adapters plus a separate strict read-only Vault metadata adapter; complete endpoint schemas, wider language SDKs and further endpoint coverage remain incremental.
