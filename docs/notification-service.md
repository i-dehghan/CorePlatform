# Notification Hub (sandbox acceptance)
Versioned immutable SMS/email/push templates; validated variables and recipients; durable scoped queue with idempotent enqueue and optional delay. Content is rendered once and historical template version retained. The sandbox transport atomically marks jobs delivered/failed, exposes a separately permissioned inbox, never calls a real provider, and does not implement identity OTP generation. Do not send real customer data to sandbox. The notification table stores message content in its service database: configure disk encryption and access/retention before production.

| Method | Path (`/api/v1/notification`) | Scope |
|---|---|---|
| POST | `/templates` | `notification.templates.write` |
| GET | `/templates` | `notification.templates.read` |
| POST | `/messages` | `notification.send` |
| GET | `/messages` | `notification.read` |
| POST | `/sandbox/dispatch` | `notification.sandbox.dispatch` |
| GET | `/sandbox/inbox/:id` | `notification.sandbox.read` |

Example template: `{"code":"welcome","channel":"email","subject":"Welcome {{name}}","body":"Hello {{name}}"}`. For SMS a recipient uses E.164; push uses an opaque device identifier. Queue: `{"template":"welcome","version":1,"recipient":"person@example.invalid","variables":{"name":"Example"},"idempotencyKey":"welcome-123"}`. Repeat identical payload returns same ID; reused key with different values yields 409. `delaySeconds` 0..86400. Only sandbox inbox reveals full message; notification list masks recipient. The worker `npm run worker:notification` polls a dedicated PostgreSQL database atomically across tenants; in embedded local database use the explicitly permissioned dispatch route, not a simultaneous separate writer. Both have only sandbox outcomes. Real adapters (Kavenegar, SMTP, push) and retention/unknown-outcome reconciliation remain required before production. No live traffic or charges are authorized by this release.

History is ordered by `(createdAt,id)` descending. For the next page, send `before=<last.createdAt>&beforeId=<last.id>` together; optionally filter by `status` and `limit` (1–100). The history timestamp preserves PostgreSQL microseconds to avoid skipped rows.
