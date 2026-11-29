import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createRemoteJWKSet, errors, jwtVerify } from 'jose'
import { createMembershipLookup, isTenantId } from './memberships.js'

export function createAccessTokenVerifier({ issuer, audience, jwks }) {
  const keys = jwks ?? createRemoteJWKSet(new URL(issuer + '/protocol/openid-connect/certs'))
  return async token => {
    const { payload } = await jwtVerify(token, keys, {
      issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp', 'sub'],
    })
    if (payload.typ !== 'Bearer' || typeof payload.sub !== 'string' || !payload.sub) {
      throw new errors.JWTInvalid('Expected an access token with a subject')
    }
    return payload.sub
  }
}

function send(response, status, body, contentType = 'application/json') {
  response.writeHead(status, { 'content-type': contentType })
  response.end(JSON.stringify(body))
}

function problem(response, status, title) {
  send(response, status, { type: 'about:blank', status, title }, 'application/problem+json')
}

export function createTenantAccessServer({ verifyToken, lookupMembership }) {
  return createServer(async (request, response) => {
    response.setHeader('cache-control', 'no-store')
    response.setHeader('x-correlation-id', randomUUID())
    const [, tenantId] = /^\/v1\/tenants\/([^/]+)\/membership$/.exec(request.url.split('?')[0]) ?? []
    if (!isTenantId(tenantId)) return problem(response, 404, 'Not Found')
    if (request.method !== 'GET') {
      response.setHeader('allow', 'GET')
      return problem(response, 405, 'Method Not Allowed')
    }

    const token = /^Bearer ([^\s,]+)$/i.exec(request.headers.authorization ?? '')?.[1]
    let subject
    if (token) {
      try {
        subject = await verifyToken(token)
      } catch (error) {
        if (!(error instanceof errors.JOSEError) ||
            error instanceof errors.JWKSTimeout || error.code === 'ERR_JOSE_GENERIC') {
          return problem(response, 503, 'Identity provider unavailable')
        }
      }
    }
    if (!subject) {
      response.setHeader('www-authenticate', 'Bearer')
      return problem(response, 401, 'Unauthorized')
    }

    const role = lookupMembership(subject, tenantId)
    if (!role) return problem(response, 403, 'Forbidden')
    send(response, 200, { tenantId, role })
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { OIDC_ISSUER, TENANT_MEMBERSHIPS_FILE, TENANT_ACCESS_PORT = '8181' } = process.env
  if (!OIDC_ISSUER || !TENANT_MEMBERSHIPS_FILE) {
    throw new Error('OIDC_ISSUER and TENANT_MEMBERSHIPS_FILE are required')
  }
  const issuer = new URL(OIDC_ISSUER)
  if (issuer.protocol !== 'https:' && !(issuer.protocol === 'http:' && issuer.hostname === '127.0.0.1')) {
    throw new Error('OIDC issuer must use HTTPS or local loopback HTTP')
  }
  const records = JSON.parse(await readFile(TENANT_MEMBERSHIPS_FILE, 'utf8'))
  const server = createTenantAccessServer({
    verifyToken: createAccessTokenVerifier({ issuer: issuer.href, audience: 'wcp-tenant-access' }),
    lookupMembership: createMembershipLookup(records),
  })
  server.listen(Number(TENANT_ACCESS_PORT), '127.0.0.1', () => {
    console.log(JSON.stringify({ event: 'tenant_access_listening', port: server.address().port }))
  })
  process.once('SIGTERM', () => server.close())
  process.once('SIGINT', () => server.close())
}
