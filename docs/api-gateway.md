# API Gateway (independent service)

The gateway is an authenticated JSON reverse-proxy and route registry, not a second identity provider. Every endpoint delegates the named permission and audience validation to the shared Imbria runtime. The tenant comes from the authenticated principal, never from a body or query field.

## Operator setup

Run this service with the shared runtime's own datastore and `SERVICE_NAME=gateway` or `npm start -- gateway` (see root setup instructions for the remaining variables). Configure `GATEWAY_UPSTREAMS` in its environment (an empty or omitted dictionary denies every upstream). Example for local acceptance only:

```json
{
  "catalog": {
    "url": "http://127.0.0.1:8081/products",
    "organizations": ["00000000-0000-4000-8000-000000000001"],
    "methods": ["GET", "POST"],
    "queryKeys": ["page"],
    "timeoutMs": 3000
  }
}
```

Production requires HTTPS upstreams; plain HTTP is accepted only for literal loopback outside production. Each alias is an **exact URL**, operator-provisioned tenant grant, method allowlist, optional named query parameters (duplicates refused), and bounded response timeout. A tenant can register a versioned route pointing at a granted alias, not supply an arbitrary URL, hostname, port, path, credential, or wildcard grant. URLs with credentials, fragments or embedded queries are rejected. Changes to operator configuration apply on service restart; removed grants fail closed on every invocation. Use network egress controls and carefully review each configured endpoint, especially any endpoint taking URL-like parameters.

## HTTP API

Prefix: `/api/v1/gateway`. JSON only. Request authentication/tenant selection is the shared runtime's contract. Grant only the needed Imbria permissions.

| Method/relative path | Permission | Purpose |
| --- | --- | --- |
| `GET /routes?offset=0&limit=25` | `gateway.read` | List this tenant's versions; bounded pagination with `nextOffset`. |
| `GET /routes/:key/:version` | `gateway.read` | Read one version. |
| `POST /routes` | `gateway.write` | Register a new route/version; returns 201. |
| `PATCH /routes/:key/:version` | `gateway.write` | Update alias, method, enabled flag and/or rate with optimistic `revision`. |
| `DELETE /routes/:key/:version?revision=1` | `gateway.write` | Deactivate version without deleting historical configuration. |
| `GET/POST/PUT/PATCH/DELETE /proxy/:key/:version` | `gateway.invoke` | Forward only the configured method, enabled version and approved query keys. |

Create example: `{"key":"products","version":1,"upstream":"catalog","method":"GET","requestsPerMinute":60,"enabled":true}`. Version is a positive integer; a route can have multiple independent versions. Duplicate versions and stale revisions return 409. Change example: `{"revision":1,"requestsPerMinute":120}`. A successful modification increments `revision`; deactivation increments it too. Existing disabled versions can be enabled by an explicit PATCH only while the matching operator grant exists.

## Security and operations

- Separate primary keys per authenticated tenant, route and version; no unscoped lookup. Cross-tenant lookups return 404. The route and rate decision is transactional; one database row per route/version tracks a fixed UTC-minute window using an atomic conditional upsert. Limits are aggregate across replicas, not caller-overridable; boundary bursts are inherent in fixed windows. Requests admitted before deactivation may finish, and failed upstream calls still consume their slot.
- Authenticated proxy never forwards incoming cookies, bearer tokens, arbitrary headers, or spoofable client identity metadata to another audience. It creates a fresh `X-Request-ID` for upstream correlation and echoes it to the caller. Responses are JSON reserialized, without upstream cookies, redirects or arbitrary headers, and no caching. Upstream redirects, invalid JSON, non-JSON, compressed/streamed oversized bodies and network failures return 502. Timeout returns 504. Wrong method 405; disabled/unregistered route 404; exhausted quota 429 (`Retry-After: 60`); unknown/forbidden upstream 403. Requests and responses are bounded to 256 KiB serialized JSON (the platform's body parser may independently reject larger payloads). No automatic replay of requests: a timeout does not imply the downstream action failed.
- A gateway-audience access token is not a downstream-audience access token. This initial implementation is suitable for explicitly provisioned internal JSON endpoints. Gateway-to-service identity, token exchange/mTLS, edge TLS termination, advanced per-client quotas, breaker policies and production HA/load validation remain independent deployment work. Only share an alias across tenants for an endpoint whose data may legitimately be shared (or whose independent authorization is configured). Do not expose a trusted upstream to the public Internet solely because it sits behind this gateway. No actual provider or public upstream contacted in acceptance.

## Acceptance

`npm run build && node --test tests/gateway.test.mjs` exercises real HTTP through the gateway with a loopback upstream and deterministic shared-runtime auth fixture: version creation/edit/deactivation, optimistic concurrency, tenant collision isolation, scope denial, URL and method grant checks, query/header stripping, no redirects, timeout/non-JSON/oversize handling, and concurrent rate-window admission/reset. Production infrastructure and OAuth provider verification are separate from this fixture.
