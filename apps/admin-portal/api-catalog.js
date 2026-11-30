import { renderOperationsCatalog } from './demo-operations.js'
import statusContract from '../../packages/contracts/service-status.openapi.json'
import membershipContract from '../../packages/contracts/tenant-access.openapi.json'

const statusPath = Object.keys(statusContract.paths)[0]
const membershipPath = Object.keys(membershipContract.paths)[0]
const issuer = import.meta.env.VITE_OIDC_ISSUER ?? 'http://127.0.0.1:8182/realms/wcp-local'

document.querySelector('#discovery').href = issuer.replace(/\/$/, '') + '/.well-known/openid-configuration'
document.querySelector('#status-request').textContent = 'curl -i ' + new URL(statusPath, location.origin)
document.querySelector('#membership-request').textContent =
  'curl -i -H "Authorization: Bearer $ACCESS_TOKEN" \\\n  ' +
  new URL(membershipPath.replace('{tenantId}', 'demo-a'), location.origin)

const button = document.querySelector('#run-status')
const output = document.querySelector('#status-response')
button.addEventListener('click', async () => {
  button.disabled = true
  output.textContent = '…'
  try {
    const response = await fetch(statusPath, { signal: AbortSignal.timeout(5000) })
    const correlationId = response.headers.get('x-correlation-id')
    const body = await response.json()
    output.textContent = [
      'HTTP ' + response.status,
      ...(correlationId ? ['X-Correlation-ID: ' + correlationId] : []),
      '',
      JSON.stringify(body, null, 2),
    ].join('\n')
  } catch {
    output.textContent = 'دریافت پاسخ JSON از سرویس وضعیت ممکن نشد.'
  } finally {
    button.disabled = false
  }
})

renderOperationsCatalog(document.querySelector('#operations-endpoints'))
document.querySelector('#otp-request').textContent = [
  'curl -i -H "Authorization: Bearer $ACCESS_TOKEN"',
  "-H 'Content-Type: application/json'",
  "-d '" + JSON.stringify({ to: 'demo@example.test' }) + "'",
  new URL('/v1/demo/' + encodeURIComponent(import.meta.env.VITE_WCP_DEMO_TENANT ?? 'demo-a') + '/otp', location.origin).href,
].join(' ')
