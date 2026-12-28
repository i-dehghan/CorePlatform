# CorePlatform administration portal

The React/Vite Persian RTL portal is an independent BFF application, not the Imbria identity console. It presents all ten service management areas, read lists, keyset/offset pagination where the API supports it, search in loaded records, detail views, typed forms, file upload/download, sandbox actions, permission-filtered navigation, responsive sidebar, dark/light themes, Vazirmatn fonts and loading/error states. Each backend remains independently deployable and its API is still the authoritative permission boundary. Complex workflow definitions and quotas use validated JSON fields. The initial Design System includes tokens and six standards-based Web Components (`wcp-card`, `wcp-badge`, `wcp-button`, `wcp-empty`, `wcp-alert`, `wcp-skeleton`) implemented with Lit; Storybook has RTL/LTR examples and theme control. This is a foundation, not a complete catalog of every design component or independent accessibility certification.

## Setup

Register one confidential Imbria application per organization/service, setting the exact callback `http://127.0.0.1:8089/bff/callback` (HTTPS on a real Sandbox). Grant only required roles and permissions documented per service. The same application ID must be in that service's `IMBRIA_RESOURCES` map, mapped to the same organization UUID. Run the independent service processes and Imbria first.

In a protected, ignored `.env` (do not put actual secret values in Git), set:

```dotenv
IMBRIA_ISSUER=http://127.0.0.1:8080/oidc
PORTAL_ORIGIN=http://127.0.0.1:8089
PORT=8089
PORTAL_TENANTS=[{"id":"00000000-0000-4000-8000-000000000001","label":"Sandbox organization","services":{"notification":{"clientId":"notification-sandbox","clientSecret":"<replace-with-real-confidential-client-secret>","baseUrl":"http://127.0.0.1:8090/"}}}]
```

Substitute actual organization and resource IDs. The server config supports a subset or all ten distinct services per tenant and up to 50 explicit organizations. Tenant labels are public on the sign-in selector; use approved non-sensitive labels. `PORTAL_ORIGIN` is a fixed trusted origin, not request Host. Production-like HTTPS config is validated, but the BFF session store is bounded single-process memory for Sandbox; shared session storage and independent security validation are required for HA/production.

```sh
npm ci
npm run build
npm run build:portal
npm run start:portal
npm run storybook
npm run build:storybook
```

The portal uses OIDC Authorization Code + S256 PKCE, one-use state/nonce, signed ID-token validation, confidential client credentials kept in the BFF, and live profile validation of issuer, subject, tenant, exact resource, permission and expiry. A separate access token is obtained per service, never copied across audiences. Same-tenant SSO avoids entering credentials again; explicit different-tenant switch deletes the old local session and requires fresh authentication. Access tokens and client secrets never appear in browser JS, localStorage or cookies; a rotating opaque HttpOnly SameSite=Lax cookie references server-side session data. Mutations check exact Origin; request paths are restricted to generated route inventory, target service origins are configured server-side, redirects are refused, body/response sizes bounded. Permission is re-evaluated by the backend on every request. Session access expires within 180 seconds; reconnect through SSO to renew. Logout is local and clears all resource tokens; it does not globally sign out other Imbria products. No real SMS or payment functionality is enabled.

Acceptance: `npm run test:portal` uses actual built Imbria and real Chromium, synthetic local accounts only. It tests SSO across ten applications, real mutations, tenant switch, wrong-origin denial, live ACL removal, logout and responsive UI with Storybook keyboard/native-disabled-control checks. `WCP_BROWSER_EXECUTABLE` optionally points to Chromium. `IMBRIA_REPO_DIR` points to a built checkout of pinned IAM revision. CI browser job uploads synthetic screenshots.

The Event Bus area provides publish, event detail, pull and webhook subscriptions, endpoint aliases, inbox/ack, dead-letter review, delivery replay and audit history. Each action is permission-filtered and the backend rechecks its scope. The footer displays the package version rather than a hard-coded release. No external webhook target is contacted by this portal test. To run real Chromium against independent native stores, set `WCP_TEST_NATIVE_POSTGRES=1` and the isolated loopback `WCP_TEST_POSTGRES_ADMIN_URL` documented in README; the fixture allocates and drops only its own Identity and per-service `*_ci` databases. By default the browser matrix uses local isolated PGlite.

The Configuration area manages exact product/environment scoped non-secret settings and feature rollout. Explicit enabled controls, percentage/allowlist/constraint form, preview, history and confirmed rollback reuse the shared RTL form and feedback components. Product tokens cannot reuse another environment's scope. Appearance settings offer three allowlisted palettes (indigo, teal, slate), dark/light and compact/comfortable table density across the whole portal; the only browser-local preference is `wcp-ui-appearance` with these enum values. No bearer token, credential, tenant or auth information is stored there. The modal is keyboard accessible and maintains responsive touch controls.
