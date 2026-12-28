# ADR 0005 — product/environment configuration separate from ACL

Introduce independent Feature Flags and non-secret Configuration as the tenth
CorePlatform capability, with pure domain decision policies, application
ports, PostgreSQL and operator registry adapters. Imbria owns authorization,
sessions and tenant/product licensing; a feature flag is never an ACL check.
A product can evaluate only the exact tenant/product/environment audience
approved in the operator registry, persisted binding cannot be reassigned.
Management scopes are separate; an operator preview is not a consumer token.

Require optimistic revision expectation and actor-bound exact idempotency.
Persist immutable revisions with current-head pointer, typed values and
append-only rollback history. Serialize scope writes transactionally, cap
item/revision counts, retain immutable setting type. Explicit off/missing
states and constraint mismatch fail closed. Deterministic SHA-256 cohort is
based on tenant/product/environment/flag/opaque subject, independent of
revision, with denylist taking precedence. Product user tokens use verified
subject; consuming machine tokens provide a stable product-local reference.
No role/entitlement information is part of feature exposure decisions.

Keep configuration non-secret; accept a narrow typed catalog and common
credential-shaped input guards, never store real API secrets or rely on
pattern scanning as a vault. Use separate protected secret management.
A production-named environment is metadata, not permission to deploy.
Cross-environment default inheritance, arbitrary product-resource remapping,
provider credentials and external change delivery are out of scope.
Operator history is audited in the same local transaction; future durable
Event Bus publication should use a separate transactional outbox, not a
false distributed transaction.

Expose optional typed TypeScript SDK wrapper on the existing standard OAuth
transport and coherent shared React/RTL portal. All existing capabilities
and pinned IAM compatibility lanes remain independent and supported.
