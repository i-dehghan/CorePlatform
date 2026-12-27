# Planning estimates (not commitments)

Actual time for this first MVP is tracked by implementation/acceptance rather than fictional team hours. Remaining indicative engineering effort, assuming one full-time developer and access to provider test accounts/infrastructure; revise after technical discovery:

| Area | Rough effort | Key dependency |
|---|---:|---|
| Full contract schemas + SDK | 3–6 days | stable domain APIs |
| Universal Design System + Storybook + admin portal | 12–20 days | approved UI and portal SSO |
| Event bus/outbox, worker scheduling and observability | 6–12 days | operational broker/telemetry |
| Real notification and object storage/scanning | 5–10 days | approved provider accounts |
| Payment/billing provider reconciliation | 6–12 days | approved gateway and business policy |
| Gateway, HA, security/load, backup and pilot | 8–15 days | target infrastructure and security reviewer |

Ranges can overlap across independent teams. Real integration credentials, provider onboarding, penetration testing or organizational approval are external dependencies, not schedule guarantees. No pricing implied.
