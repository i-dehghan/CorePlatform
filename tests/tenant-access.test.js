import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createMembershipLookup } from '../services/tenant-access/memberships.js'
import { createAccessTokenVerifier, createTenantAccessServer } from '../services/tenant-access/server.js'

const issuer = 'https://identity.example/realms/test'
const audience = 'wcp-tenant-access'

test('validates signed tokens and isolates Tenant membership over HTTP', async t => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const jwks = createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
  const verifyToken = createAccessTokenVerifier({ issuer, audience, jwks })
  const lookupMembership = createMembershipLookup([
    { subject: 'alice', tenantId: 'tenant-a', role: 'member' },
    { subject: 'bob', tenantId: 'tenant-b', role: 'admin' },
  ])
  const server = createTenantAccessServer({ verifyToken, lookupMembership })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise(resolve => server.close(resolve)))

  const base = 'http://127.0.0.1:' + server.address().port
  function request(tenant, token) {
    return fetch(base + '/v1/tenants/' + tenant + '/membership', {
      headers: token ? { Authorization: 'Bearer ' + token } : undefined,
    })
  }
  function issue({
    sub = 'alice', iss = issuer, aud = audience, typ = 'Bearer',
    exp = '5m', signingKey = privateKey,
  } = {}) {
    return new SignJWT({ typ }).setProtectedHeader({ alg: 'RS256' })
      .setSubject(sub).setIssuer(iss).setAudience(aud).setExpirationTime(exp).sign(signingKey)
  }

  const alice = await issue()
  const bob = await issue({ sub: 'bob' })
  const allowed = await request('tenant-a', alice)
  assert.equal(allowed.status, 200)
  assert.equal(allowed.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await allowed.json(), { tenantId: 'tenant-a', role: 'member' })
  assert.equal((await request('tenant-b', alice)).status, 403)
  assert.equal((await request('tenant-a', bob)).status, 403)
  assert.equal((await request('tenant-b', bob)).status, 200)
  assert.equal((await request('nonexistent', alice)).status, 403)
  const anonymous = await request('tenant-a')
  assert.equal(anonymous.status, 401)
  assert.equal(anonymous.headers.get('www-authenticate'), 'Bearer')

  for (const options of [
    { iss: 'https://wrong.example' },
    { aud: 'wrong-audience' },
    { typ: 'ID' },
    { exp: 1 },
    { signingKey: other.privateKey },
  ]) {
    assert.equal((await request('tenant-a', await issue(options))).status, 401)
  }
})

test('rejects duplicate or malformed memberships before starting', () => {
  const record = { subject: 'alice', tenantId: 'tenant-a', role: 'member' }
  assert.throws(() => createMembershipLookup([record, record]), /Duplicate/)
  assert.throws(() => createMembershipLookup([{ ...record, tenantId: '../tenant-a' }]), /Invalid/)
})
