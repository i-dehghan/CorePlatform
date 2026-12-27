# Consume CorePlatform from any framework

## Registration in Imbria
1. Register a confidential resource application per service and organization (e.g. `notification-acme`), using the existing Imbria console. Assign only the needed permissions from `docs/openapi/<service>.json` (`x-imbria-permissions`). For human access assign the appropriate roles/membership; for service access create a *machine client* targeting this resource, with a restricted subset of scopes. Never use a platform admin token or copy a token issued for another product.
2. The operator sets `IMBRIA_RESOURCES={"notification-acme":"<actual-organization-uuid>"}` on the service. Add other tenants only when explicitly onboarded. The runtime verifies both the returned organization and audience against this mapping on every request. `X-Imbria-Resource` selects a configured application; it grants no access. There is no client-supplied tenant ID in domain payloads.
3. Obtain a machine access token using Imbria's OAuth `client_credentials` flow. Use `Authorization: Basic base64(client_id:client_secret)` to the token endpoint, request the explicit audience and scope. For human access, use standard Authorization Code + PKCE, validate the ID token for login and use only the **access token** for API calls.

```sh
# Example placeholders; use secret storage in real deployment.
curl --fail --user "$CLIENT_ID:$CLIENT_SECRET" \
  -d 'grant_type=client_credentials' \
  --data-urlencode 'resource=urn:imbria:api:notification-acme' \
  --data-urlencode 'scope=notification.read' \
  "$IMBRIA_ISSUER/token"

curl --fail -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H 'X-Imbria-Resource: notification-acme' \
  "$NOTIFICATION_BASE/api/v1/notification/messages"
```

The API endpoints are HTTP/JSON and documented per service. The optional TypeScript/JavaScript client `packages/sdk/src/index.ts` is not required for PHP, .NET, Python, Java or Go callers. It expects a server-side token provider; it does not mint tokens, log bearer values or follow redirects. Build, then import from `dist/packages/sdk/src/index.js`:

```ts
const client = new CorePlatformClient({
  baseUrl: 'https://notification.company.example/',
  resource: 'notification-acme',
  token: async () => await obtainScopedImbriaToken()
});
const messages = await client.json('GET', '/api/v1/notification/messages');
```

Use a new OIDC flow for the next product. For the same tenant the central browser session can skip another password prompt, but the access token itself is always resource-specific. A foreign tenant requires fresh authentication; raw token copying is denied. Rights are checked online on every protected request. If Imbria is unavailable, the service fails closed (503); clients must not silently bypass authorization. Do not retry non-idempotent operations unless the endpoint supports a persisted idempotency key and the same payload. For 409 examine the domain conflict; for 429 apply backoff. Correlation is returned as `X-Request-Id` and problem responses do not leak SQL errors.
