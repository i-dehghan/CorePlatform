# WebNegah Core Platform

Reusable product infrastructure, independent of the Imbria IAM repository. **0.5.0 is a functional Sandbox platform with administration portal**, not an approved production installation. Eleven independently runnable NestJS/TypeScript services; each owns its PostgreSQL database and delegates authorization to Imbria's existing OIDC/OAuth API. PGlite is available for local development without Docker.

| Service | API root | Implementation guide |
|---|---|---|
| Notification Hub | `/api/v1/notification` | [Templates, queue and sandbox worker](docs/notification-service.md) |
| API Gateway | `/api/v1/gateway` | [Versioned JSON proxy](docs/api-gateway.md) |
| File Service | `/api/v1/files` | [Files, quota and grants](docs/file-service.md) |
| Audit & Observability | `/api/v1/audit` | [Append-only events, traces and stats](docs/audit-service.md) |
| Workflow Engine | `/api/v1/workflow` | [Versioned workflow and approval](docs/workflow-service.md) |
| Payment Hub | `/api/v1/payment` | [Sandbox payment intents](docs/payment-service.md) |
| Subscription & Billing | `/api/v1/billing` | [Plans, invoices and quotas](docs/billing-service.md) |
| Ticketing | `/api/v1/ticketing` | [Tickets, ownership, assignment and SLA](docs/ticketing-service.md) |
| Event Bus & Webhooks | `/api/v1/events` | [Durable publish, inbox, signed delivery](docs/event-bus.md) |
| Feature Flags & Configuration | `/api/v1/configuration` | [Typed settings, versioned rollout, exact scopes](docs/configuration-service.md) |
| Secret Vault (nonproduction) | `/api/v1/vault` | [Scoped envelope encryption and server-only SDK](docs/vault-service.md) |

## Run locally

Requires Node.js 24 and an Imbria Sandbox instance (see [IAM](https://github.com/i-dehghan/IAM), latest pinned candidate 0.23.0 `df5bfda516a4f7d4399d712b296b0434530be73f`; previous compatibility lanes retained).

```sh
npm ci
npm run build
# Copy .env.example to .env and configure registered Imbria resource and organization UUID.
npm start -- notification
```

Each process listens on `127.0.0.1:8090` by default; configure a different `PORT`, **service-specific** `IMBRIA_RESOURCES` and `DATA_DIR`/`DATABASE_URL` for each process, or use a separate working environment file. Set `SERVICE_NAME` or pass the service name as argument. Later services use the names `gateway`, `files`, `audit`, `workflow`, `payment`, `billing`, `ticketing`, `events`, `configuration`, `vault`. `GET /health/live` and `/health/ready` do not require authentication; every domain operation requires the correct Imbria permission and access token. See [integration guide](docs/integration.md) and generated [OpenAPI route/scope inventory](docs/openapi/).

- Local PGlite is persisted in `.data/<name>`; it is **single-process** development storage. Native PostgreSQL is the deployment target; allocate a distinct database and service role for each service. Sharing a database or adopting an unowned nonempty schema is refused automatically. No cross-service SQL or IAM tables are accessed by these services.
- To run independent sandbox notification worker, set a dedicated **development** PostgreSQL connection and run `npm run worker:notification`. With embedded PGlite use the scoped sandbox dispatch API. No real SMS/email/push or payment is sent. Production mode refuses to start the sandbox-only notification/payment services.
- `Dockerfile` builds a reusable non-root image; launch independently with `SERVICE_NAME` and separate store/config. No registry publishing/deployment is automatic. Only local/CI startup is intended until target review.

## Verification

```sh
npm test                         # local HTTP + PGlite
npm run openapi                  # route/scope specs derived from controllers
npm audit --omit=dev
# A local checkout of the exact Imbria revision, built first:
npm run test:imbria              # IMBRIA_REPO_DIR defaults to ../iam-lifecycle
```

The native PostgreSQL tests require an isolated loopback test instance with administrator user `wcp_ci`, `/postgres` database, and create/delete uniquely named disposable `*_ci` test databases only. `WCP_TEST_NATIVE_POSTGRES=1 WCP_TEST_POSTGRES_ADMIN_URL=postgresql://wcp_ci@127.0.0.1:15433/postgres node --test --test-concurrency=1 tests/*.test.mjs`. Never set these variables against a real deployment.

See [architecture](ARCHITECTURE.md), [status](PROJECT_STATUS.md), [roadmap](ROADMAP.md), [backlog](BACKLOG.md), [compatibility](COMPATIBILITY_MATRIX.md), [estimates](ESTIMATES.md). Production is gated on independently reviewed security, real provider adapters, operations, data retention and real product pilot.

## Shared administration and service integration (0.2)

`npm run build:portal && npm run start:portal` starts the independent Persian RTL portal using configured Imbria resource clients; see [portal setup](docs/admin-portal.md). `npm run build:storybook` builds the framework-neutral Design System documentation. `npm run worker:ticket-outbox` dispatches ticket events to isolated Audit/Notification APIs using OAuth machine tokens and durable retries; see [outbox setup](docs/ticket-outbox.md). Both remain Sandbox capabilities; real provider and HA rollout are not authorized. The API v1 route inventory is unchanged, so existing clients do not need a breaking migration.

Free subscription fulfillment to Imbria: see [Billing integration](docs/billing-service.md#imbria-plan-fulfillment-no-charge-slice-03). The separate nonproduction worker is `npm run worker:billing-fulfillment`; existing financial and quota records remain authoritative in Billing. Paid activation requires a future verified live settlement.

The independent Event Bus API runs as `npm start -- events`. Its native nonproduction webhook worker is `npm run worker:events`; explicit endpoint aliases, protected signing keys and opt-in are required. See [Event Bus contract and operations](docs/event-bus.md). No network destination is inferred or contacted without explicit worker configuration.

The independent Feature Flags & Configuration API runs as `npm start -- configuration` with operator-owned exact product/environment resource mappings. Flags are never security authorization, and settings contain no secrets. See [scope, revisions and SDK](docs/configuration-service.md). The internal framework-independent SDK builds with `npm run build:sdk`; configuration has a typed wrapper and existing services remain accessible through the standard transport.

Optional nonproduction configuration change publication: [transactional producer outbox](docs/configuration-event-outbox.md). Run the explicitly configured independent worker with `npm run worker:configuration-events`; no automatic routing, no configuration values or credentials in emitted events, no production or backfill.

Independent [Secret Vault](docs/vault-service.md): `npm start -- vault` with its own PostgreSQL store, exact resource mappings and injected synthetic local key ring only. It refuses production, keeps secret values machine-only, and does not add a browser plaintext route. See the dedicated server SDK and isolated test procedure.

Vault metadata-only operator workspace: configure the exact confidential
Vault resource in the existing nonproduction tenant portal and open
`/#/vault`. Independent Imbria `vault.metadata` permission is required;
no browser value, key-material or mutation routes. Typed GET-only React/BFF
metadata adapter and synthetic integrated product pilot are documented in
[the Vault guide](docs/vault-service.md#metadata-only-react-portal-and-bff-sdk).
