# Optional typed capability clients and React hooks

These portable TypeScript modules wrap explicit existing REST operations, do not import service domain or database code and do not mint credentials. All operations remain protected by live Imbria resource/tenant/permission decisions. The SDK is optional; the route/scope inventory and service documentation remain authoritative. It does not imply a full OpenAPI-generated client or runtime response schema for every operation.

## Security and integration
- `createCapabilityClient` is a server-only factory taking an independently configured `CorePlatformClient` resource/base URL/token callback per capability. Never reuse arbitrary tokens across resources; same tenant doesn't mean same audience. No auto retry of unsafe mutations, no redirects; optional AbortSignal and timeout.
- `createCoreBffClient` uses same-origin /bff/api/:service paths operated by the existing Admin Portal BFF, not direct service endpoints. Cookie credentials only; never forwards browser bearer, resource, tenant, client or API key headers. BFF's authenticated per-resource session and exact Origin + explicit method/path allowlist are required; if a consuming product hosts a different BFF, implement the same contract with its own local session and CSRF policy. No privileged token must enter the browser. Type information is not central authorization or server validation.
- `CorePlatformProvider` and `useCoreQuery`/`useCoreMutation` (React 19) accept configurable origin/timeout/transport and theme metadata. Resource dependencyKey and scopeKey cover all resource and account/tenant/session changes; loading/error/refresh, stale-result suppression, abort and mutation in-progress protection. Local cancellation is not a transaction rollback.
- Explicitly sandbox Payment methods and Notification enqueue only; no real providers or charges from fixtures. Money amounts are decimal minor-unit strings. Billing plans/entitlement status are not payment confirmation.

## Current method coverage

| Service | Wrapped methods (typed input/result) | Capability route |
|---|---|---|
| Notification | templates/createTemplate/history/queue | /api/v1/notification/templates, messages |
| Gateway | routes/route/createRoute | /api/v1/gateway/routes |
| Files | list/info/quota/upload/remove | /api/v1/files |
| Audit | list/event/ingest | /api/v1/audit/events |
| Workflow | definitions/define/instances/instance/start/transition (manual/approve/reject) | /api/v1/workflow/definitions, instances |
| Payment | intents/intent/createSandboxIntent/settleSandbox | /api/v1/payment/intents |
| Billing | plans/createPlan/subscriptions/subscribe/subscription | /api/v1/billing/plans, subscriptions |
| Ticketing | tickets/createTicket/ticket/supportQueue | /api/v1/ticketing/tickets, support/tickets |
| Feature Flags / Configuration | products/flags/flagHistory/setFlag/rollbackFlag/evaluate/preview/isEnabled/settings/settingHistory/setSetting/rollbackSetting/value/valueOrDefault | /api/v1/configuration/products and product/environment scopes |
| Event Bus | records/record/publish/subscriptions/subscribe | /api/v1/events |

Additional operations not wrapped include binary file downloads/grant redemption, sandbox inbox/dispatch, gateway invoke and revisions, full audit trace/stats, work scheduler/history, billing usage/fulfillment/invoices, ticket reply/assignment/history/status, and event inbox/ack/delivery/manual replay/admin. These retain exact existing REST operations and scoped portal controls. No SDK assertion is made for .NET/PHP/Python/Java/Go clients; independent language clients can use standard HTTPS/JSON/OpenAPI with Imbria.

## Example and verification
`examples/react-sdk` is a responsive Persian RTL application with configurable root theme and resource hooks; serve built assets from the trusted product/portal BFF origin. The sample intentionally does not implement a new token service. It expects existing same-origin BFF sessions; use actual portal SSO for deployed operators. The browser test uses a synthetic HTTP BFF; actual REST tests use running Nest services and the existing synthetic identity harness (not a live external provider). ConfigurationClient validates responses, exact product/environment and safe typed fallback in the ten-area factory as well. Typed React example includes Configuration scope listing, Ticketing and Events. Native PostgreSQL combined focused suite passed 13/13; standalone SDK JS/declarations and independent recipient tarball install/import passed. Other methods/permissions require explicit product BFF route and authorization. Existing independent OAuth integration tests verify real Imbria authority separately.

```ts
const sdk = createCapabilityClient({
  ticketing: {baseUrl: "https://tickets.internal", resource:"your-tickets-resource",
    token: () => serverSession.validatedTicketingAccessToken()}
});
const myTickets = await sdk.ticketing.tickets({limit:20});
```

```tsx
<CorePlatformProvider scopeKey={sessionVersion} theme={{direction:"rtl",locale:"fa-IR"}}>
  <Product />
</CorePlatformProvider>
// In Product:
const tickets = useCoreQuery((sdk, signal)=>sdk.ticketing.tickets({limit:20},signal),"tickets-20");
```

Verify `npm run build`, `node --test --test-concurrency=1 tests/sdk-features.test.mjs tests/configuration.test.mjs`, `npx tsc -p examples/react-sdk/tsconfig.json`, `node scripts/sdk-react-browser.mjs`.

Configuration producer status: `ConfigurationClient.changeStatus(product, environment)` and the same feature-scoped server/React BFF adapter expose route enablement and pending/leased/delivered/dead counts, validated to the exact requested scope. The independent worker is an operator process rather than a browser capability; no secret or target configuration is part of the SDK.

The separate nonproduction Vault exposes a typed `VaultClient` exclusively from the `./server` SDK entry. Secret read/write/rotation is confidential machine-only; metadata is separately permission-scoped; audit remains internal. No browser BFF, React hooks or generic feature adapter can disclose plaintext or wrapped keys. See [Vault SDK and scope contract](vault-service.md).


Vault metadata is now the eleventh **read-only** BFF/React capability,
`sdk.vaultMetadata.products/list/versions`, and `useVaultMetadataScopes`
uses the same abort/session invalidation pattern. The browser never
receives the upstream resource identifier, bearer, key bytes, secret
value, writes or rotation API. Server `VaultClient` remains a separate
Node-only module. See [Vault guide](vault-service.md#metadata-only-react-portal-and-bff-sdk).
