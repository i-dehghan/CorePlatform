# WebNegah Core SDK

Use the framework-independent ES module from a browser bundler or Node.js with Fetch support. The package can be built locally with `npm pack ./packages/sdk` from the repository root. A registry release has not been made.

```js
import { createWcpClient } from './packages/sdk/index.js'

const client = createWcpClient({
  baseUrl: 'http://127.0.0.1:5175',
  getAccessToken: () => session.accessToken,
})
const status = await client.status.getServiceStatus()
const membership = await client.tenants.getMyTenantMembership('demo-a')
```

Provide the current access token from your OAuth2/OIDC integration. Configure an API gateway or same-origin proxy for browser clients. The demo Admin Portal development proxy routes both supported endpoints.

Use separate SDK instances when calling the services directly on different ports. The optional `headers`, `timeoutMs`, `retries` and per-request `signal` options apply to both clients. Retries default to zero and apply to GET requests on transport errors and HTTP 502, 503 or 504 within the shared deadline. `ApiError` exposes the HTTP status, correlation ID and problem payload. `TransportError` covers request cancellation, timeouts and invalid JSON responses.

Direct HTTP remains available through the OpenAPI contracts in `packages/contracts/`.
