# Planning estimates (not commitments)

Actual time for this first MVP is tracked by implementation/acceptance rather than fictional team hours. Remaining indicative engineering effort, assuming one full-time developer and access to provider test accounts/infrastructure; revise after technical discovery:

| Area | Rough effort | Key dependency |
|---|---:|---|
| Remaining full contract schemas + SDK | 3–6 days | stable domain APIs; configuration typed wrapper and internal package build implemented |
| Remaining Design System components + operator experience | 8–14 days | approved UI and portal SSO |
| Producer connectors, event retention, scheduling and observability | 5–10 days | initial durable Event Bus, inbox, signed worker, replay and Configuration metadata-only producer implemented; other producer adapters, operational broker/telemetry and security review remain |
| Real notification and object storage/scanning | 5–10 days | approved provider accounts |
| Payment/billing provider reconciliation | 6–12 days | approved real gateway and business policy; zero-price Imbria fulfillment delivered, paid activation not enabled |
| Gateway, HA, security/load, backup and pilot | 8–15 days | target infrastructure and security reviewer |

Ranges can overlap across independent teams. Real integration credentials, provider onboarding, penetration testing or organizational approval are external dependencies, not schedule guarantees. No pricing implied.

Feature Flags and non-secret configuration MVP are implemented. Independent synthetic-only Vault, wrap rotation and metadata-only operator experience are implemented. Estimate external KMS integration and production lifecycle after selecting an independently audited provider and deployment policy. No secret infrastructure has been deployed.
