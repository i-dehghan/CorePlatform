# CorePlatform SDK (internal)

Framework-independent OAuth HTTP transport for all service routes.
`ConfigurationClient` adds fully typed product/env flag evaluation, settings values,
admin history/revisions/rollback and strict runtime response validation. Flags are
not permissions; a product must always enforce separate Imbria ACL and plan policies.

From the repository root, `npm ci && npm run build:sdk` produces standalone JS and
TypeScript declarations in this package's `dist`. Internal source package is
private; no package registry publication has occurred.

```ts
import { CorePlatformClient, ConfigurationClient } from "@webnegah/coreplatform-sdk";
const sdk = new ConfigurationClient(new CorePlatformClient({
  baseUrl: "https://sandbox.example.com/",
  resource: "erp-sandbox-config",
  token: getOAuthAccessToken,
}));
const showNewLayout = await sdk.isEnabled("erp", "sandbox", "new-layout", {
  subjectRef: stableOpaqueUserId,
  channel: "web",
  clientVersion: "1.2.0",
});
const limit = await sdk.valueOrDefault("erp", "sandbox", "ui.page-size", "integer", 20);
```

The token callback must return an access token for the exact configured resource;
never a password, ID token, or secret in a browser. `evaluate` and `value` return
explicit typed results or throw on invalid responses, while `isEnabled` defaults
false and `valueOrDefault` returns the supplied typed fallback on missing,
disabled, wrong type, denied auth, malformed response or transport outage.
Never fall back to another tenant, product or environment.

## Feature modules and React (optional)

`@webnegah/coreplatform-sdk/server` exposes the explicit per-resource server factory. Keep OAuth token callbacks/credentials in server-only code. `/bff` and `/react` use the trusted same-origin cookie BFF without bearer or tenant headers; never point them directly at a service. React 19 is an optional peer. `/features` contains transport-neutral DTOs and typed functions for ten capability areas, including ConfigurationClient's validated flag/settings operations. Browser feature results are not permission or entitlement grants. See repository docs/sdk-feature-adapters.md for scoped methods, sample and exclusions.
