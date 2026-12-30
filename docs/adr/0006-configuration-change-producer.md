# ADR 0006 — opt-in Configuration-to-Event Bus invalidation

Deliver the producer planned by ADR 0005, not a credential store. Use an
additive local outbox in the same transaction as the immutable revision
and current-head CAS. Bind explicit operator-only exact route metadata at
commit; old rows cannot follow a remapped endpoint or OAuth identity. No
historical backfill. No producer route or credential is writable through
the configuration API. Separate machine secret injection for the worker;
only independent Event Bus HTTPS/OAuth APIs at runtime.

The event contract contains product/environment, kind, action and version
only, plus stable opaque UUID and timestamp. Never read or transmit values,
keys, actor identifiers, subject lists or rollback reason from the revision.
A cache invalidation hint does not represent an ACL, plan or feature decision.
Existing Event Bus tenant reader permissions can see these hints within that
tenant; product resolution still uses exact Configuration product audience.

Bound the worker to native PostgreSQL, explicit dev/sandbox routes,
live Imbria machine permission, fenced claim/retry and actor-bound Event Bus
idempotency. Retry unknown receipt outcomes with the same event; no
distributed exactly-once promise. The manager status view is local counts,
not downstream delivery or worker liveness. No production/provider work,
secrets vault or automatic dead replay. See the runbook.
