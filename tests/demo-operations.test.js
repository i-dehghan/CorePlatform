import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import { generateKeyPair, SignJWT } from 'jose'
import { createDemoOperationsServer } from '../services/demo-operations/server.js'
import { createAccessTokenVerifier } from '../services/tenant-access/server.js'

test('enforces Tenant, role and resource access, persists data and delivers local messages', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'wcp-test-operations-'))
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const issuer = 'https://issuer.example.test'
  const audience = 'wcp-tenant-access'
  const verifyToken = createAccessTokenVerifier({ issuer, audience, jwks: publicKey })
  const sign = sub => new SignJWT({ typ: 'Bearer' }).setProtectedHeader({ alg: 'RS256' })
    .setIssuer(issuer).setAudience(audience).setSubject(sub).setExpirationTime('5m').sign(privateKey)
  const adminToken = await sign('operator')
  const readerToken = await sign('reader')
  let now = Date.now()
  const options = {
    verifyToken, tenant: 'demo-a', administrator: 'operator',
    otpKey: randomBytes(32).toString('hex'), database: join(dir, 'data.sqlite'), clock: () => now,
  }
  let server
  let origin
  async function start() {
    server = createDemoOperationsServer(options)
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    origin = 'http://127.0.0.1:' + server.address().port
  }
  async function stop() {
    if (server?.listening) await new Promise((resolve, reject) =>
      server.close(error => error ? reject(error) : resolve()))
  }
  t.after(async () => {
    await stop()
    await rm(dir, { recursive: true, force: true })
  })
  await start()

  async function call(path, status, { method = 'GET', data, token = adminToken, tenant = 'demo-a' } = {}) {
    const response = await fetch(origin + '/v1/demo/' + tenant + '/' + path, {
      method,
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(data ? { 'content-type': 'application/json' } : {}) },
      body: data && JSON.stringify(data),
    })
    const body = await response.json()
    assert.equal(response.status, status, JSON.stringify(body))
    assert.match(response.headers.get('x-correlation-id'), /^[\da-f-]{36}$/)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    return body
  }
  const role = await call('roles', 201, { method: 'POST', data: { name: 'Report reader' } })
  const profile = { subject: 'reader', name: 'Demo reader', active: true, roleId: role.id }
  const reader = await call('users', 201, { method: 'POST', data: profile })
  await call('roles/' + role.id, 200, { method: 'PUT', data: { name: 'Reporting' } })
  await call('resources/reports', 403, { token: readerToken })
  const grant = await call('grants', 201, { method: 'POST', data: { roleId: role.id, resource: 'reports' } })
  await call('resources/reports', 200, { token: readerToken })
  await call('resources/payroll', 403, { token: readerToken })
  await call('resources/reports', 404, { token: readerToken, tenant: 'demo-b' })
  await call('users', 403, { token: readerToken })
  await call('inbox', 403, { token: readerToken })
  await call('users', 401, { token: null })
  await call('users', 401, { token: 'invalid' })
  await call('roles/' + role.id, 409, { method: 'DELETE' })

  await stop()
  await start()
  await call('resources/reports', 200, { token: readerToken })
  await call('users/' + reader.id, 200, { method: 'PUT', data: { ...profile, active: false } })
  await call('resources/reports', 403, { token: readerToken })
  await call('grants/' + grant.id, 200, { method: 'DELETE' })
  await call('users/' + reader.id, 200, { method: 'DELETE' })
  await call('roles/' + role.id, 200, { method: 'DELETE' })

  const to = 'customer@example.test'
  const issue = () => ({ method: 'POST', data: { to } })
  const verify = code => ({ method: 'POST', data: { code } })
  const first = await call('otp', 201, issue())
  assert.equal('code' in first, false)
  const [message] = await call('inbox', 200)
  assert.match(message.body, /^[0-9]{6}$/)
  await call('otp', 429, issue())
  const attempts = await Promise.all([0, 1].map(async () =>
    fetch(origin + '/v1/demo/demo-a/otp/' + first.challengeId, {
      method: 'POST', headers: { Authorization: 'Bearer ' + adminToken, 'content-type': 'application/json' },
      body: JSON.stringify({ code: message.body }),
    })))
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409])
  assert.deepEqual(await call('inbox', 200), [])

  now += 31_000
  const second = await call('otp', 201, issue())
  const [secondMessage] = await call('inbox', 200)
  const wrong = secondMessage.body === '999999' ? '111111' : '999999'
  for (let attempt = 0; attempt < 5; attempt++) {
    await call('otp/' + second.challengeId, 422, verify(wrong))
  }
  await call('otp/' + second.challengeId, 409, verify(secondMessage.body))

  now += 31_000
  const third = await call('otp', 201, issue())
  const [thirdMessage] = await call('inbox', 200)
  now += 300_001
  await call('otp/' + third.challengeId, 409, verify(thirdMessage.body))
  assert.deepEqual(await call('inbox', 200), [])

  await call('emails', 400, { method: 'POST', data: { to: 'external@example.org', subject: 'Hi', body: 'Demo' } })
  const sent = await call('emails', 201, { method: 'POST', data: { to, subject: 'Hi', body: 'Demo' } })
  assert.equal(sent.status, 'delivered_to_demo_inbox')
  const [mail] = await call('inbox', 200)
  assert.deepEqual([mail.id, mail.kind, mail.to, mail.body], [sent.id, 'email', to, 'Demo'])
})
