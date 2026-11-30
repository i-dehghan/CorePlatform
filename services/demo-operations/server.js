import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { errors } from 'jose'
import { createAccessTokenVerifier } from '../tenant-access/server.js'

const keyPattern = /^[a-z0-9][a-z0-9-]{0,62}$/
const subjectPattern = /^[A-Za-z0-9_.:@-]{1,128}$/
const demoAddress = /^[a-z0-9][a-z0-9._+-]{0,62}@example\.test$/i
const otpLifetime = 300_000
const resendDelay = 30_000

class RequestError extends Error {
  constructor(status, title) {
    super(title)
    this.status = status
  }
}

function requireValue(valid, status, title) {
  if (!valid) throw new RequestError(status, title)
}

async function readJson(request) {
  requireValue(request.headers['content-type']?.split(';')[0] === 'application/json', 415, 'Expected JSON')
  const chunks = []
  let size = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length
    requireValue(size <= 8192, 413, 'Request body too large')
    chunks.push(chunk)
  }
  let body
  try { body = JSON.parse(Buffer.concat(chunks).toString()) } catch {}
  requireValue(body && typeof body === 'object' && !Array.isArray(body), 400, 'Invalid JSON object')
  return body
}

function text(value, limit) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit
}

function send(response, status, body) {
  response.writeHead(status, {
    'content-type': status >= 400 ? 'application/problem+json' : 'application/json',
    'cache-control': 'no-store',
    'x-correlation-id': randomUUID(),
  })
  response.end(JSON.stringify(body))
}

export function createDemoOperationsServer({ verifyToken, tenant, administrator, otpKey, database, clock = Date.now }) {
  if (!keyPattern.test(tenant ?? '') || !subjectPattern.test(administrator ?? '') ||
      typeof otpKey !== 'string' || !/^[a-f0-9]{64}$/i.test(otpKey) || !database) {
    throw new Error('Valid Tenant, administrator, OTP key and database are required')
  }
  const db = new DatabaseSync(database)
  db.exec(`
    PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS demo_state (
      tenant TEXT PRIMARY KEY,
      state TEXT NOT NULL
    ) STRICT;
  `)
  const load = db.prepare('SELECT state FROM demo_state WHERE tenant = ?')
  const save = db.prepare('INSERT INTO demo_state VALUES (?, ?) ON CONFLICT (tenant) DO UPDATE SET state = excluded.state')
  const digest = (id, code) => createHmac('sha256', Buffer.from(otpKey, 'hex')).update(id + ':' + code).digest('hex')
  const emptyState = () => ({ users: [], roles: [], grants: [], challenges: [], messages: [] })

  function run(action, method, id, data, subject) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const state = JSON.parse(load.get(tenant)?.state ?? JSON.stringify(emptyState()))
      const now = clock()
      const admin = subject === administrator

      if (action === 'resources' && method === 'GET' && keyPattern.test(id ?? '')) {
        requireValue(admin || canRead(state, subject, id), 403, 'Access denied')
        db.exec('COMMIT')
        return [200, { tenant, resource: id, allowed: true }]
      }

      requireValue(admin, 403, 'Administrator required')
      let result
      if (action === 'users' || action === 'roles' || action === 'grants') {
        result = manage(state, action, method, id, data, administrator)
      } else if (action === 'decisions' && method === 'POST' && !id) {
        requireValue(typeof data.subject === 'string' && subjectPattern.test(data.subject) &&
          typeof data.resource === 'string' && keyPattern.test(data.resource), 400, 'Invalid subject or resource')
        result = [200, { subject: data.subject, resource: data.resource, allowed: data.subject === administrator ||
          canRead(state, data.subject, data.resource) }]
      } else if (action === 'inbox' && method === 'GET' && !id) {
        result = [200, state.messages.filter(item => item.expiresAt > now).slice().reverse()]
      } else if (action === 'emails' && method === 'POST' && !id) {
        requireValue(typeof data.to === 'string' && demoAddress.test(data.to) && text(data.subject, 120) && text(data.body, 2000), 400, 'Invalid demo email')
        const item = { id: randomUUID(), kind: 'email', to: data.to, subject: data.subject, body: data.body,
          status: 'delivered_to_demo_inbox', expiresAt: now + 86_400_000 }
        requireValue(state.messages.filter(message => message.expiresAt > now).length < 100, 429, 'Inbox capacity reached')
        state.messages.push(item)
        result = [201, { id: item.id, status: item.status }]
      } else if (action === 'otp' && method === 'POST' && !id) {
        requireValue(typeof data.to === 'string' && demoAddress.test(data.to), 400, 'Use an example.test address')
        requireValue(!state.challenges.some(item => now - item.createdAt < resendDelay), 429, 'Retry after 30 seconds')
        state.challenges = []
        state.messages = state.messages.filter(item => item.kind !== 'otp')
        const challengeId = randomUUID()
        const code = String(randomInt(1_000_000)).padStart(6, '0')
        const expiresAt = now + otpLifetime
        state.challenges.push({ id: challengeId, hash: digest(challengeId, code), attempts: 0, createdAt: now, expiresAt })
        state.messages.push({ id: challengeId, kind: 'otp', to: data.to, subject: 'Verification code', body: code, expiresAt })
        result = [201, { challengeId, expiresAt: new Date(expiresAt).toISOString() }]
      } else if (action === 'otp' && method === 'POST' && id) {
        requireValue(typeof data.code === 'string' && /^[0-9]{6}$/.test(data.code), 400, 'Expected six digits')
        const challenge = state.challenges.find(item => item.id === id)
        requireValue(challenge && !challenge.used && challenge.expiresAt > now && challenge.attempts < 5, 409, 'Challenge unavailable')
        challenge.attempts++
        const verified = timingSafeEqual(Buffer.from(challenge.hash, 'hex'), Buffer.from(digest(id, data.code), 'hex'))
        challenge.used = verified
        if (verified || challenge.attempts === 5) {
          state.messages = state.messages.filter(item => item.id !== id)
        }
        result = verified ? [200, { verified: true }] : [422, { title: 'Incorrect code' }]
      } else {
        throw new RequestError(404, 'Not Found')
      }

      if (method !== 'GET') {
        state.messages = state.messages.filter(item => item.expiresAt > now)
        save.run(tenant, JSON.stringify(state))
      }
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url, 'http://localhost').pathname
      if (path === '/healthz' && request.method === 'GET') return send(response, 200, { status: 'healthy' })
      const [, requestedTenant, action, id] = /^\/v1\/demo\/([a-z0-9-]+)\/([a-z]+)(?:\/([A-Za-z0-9_.:@-]+))?$/.exec(path) ?? []
      requireValue(requestedTenant === tenant, 404, 'Not Found')
      const token = /^Bearer ([^\s,]+)$/i.exec(request.headers.authorization ?? '')?.[1]
      requireValue(token, 401, 'Bearer token required')
      let subject
      try {
        subject = await verifyToken(token)
      } catch (error) {
        if (error instanceof errors.JOSEError && !(error instanceof errors.JWKSTimeout) && error.code !== 'ERR_JOSE_GENERIC') {
          throw new RequestError(401, 'Invalid access token')
        }
        throw new RequestError(503, 'Identity provider unavailable')
      }
      requireValue(subjectPattern.test(subject ?? ''), 401, 'Invalid subject')
      const method = request.method
      requireValue(['GET', 'POST', 'PUT', 'DELETE'].includes(method), 405, 'Method Not Allowed')
      const data = method === 'POST' || method === 'PUT' ? await readJson(request) : {}
      const [status, body] = run(action, method, id, data, subject)
      send(response, status, status >= 400 ? { type: 'about:blank', status, ...body } : body)
    } catch (error) {
      const status = error instanceof RequestError ? error.status : 500
      if (status === 401) response.setHeader('www-authenticate', 'Bearer')
      send(response, status, { type: 'about:blank', status, title: status === 500 ? 'Internal Server Error' : error.message })
    }
  })
  server.on('close', () => db.close())
  return server
}

function canRead(state, subject, resource) {
  const user = state.users.find(item => item.subject === subject && item.active)
  return Boolean(user && state.grants.some(item => item.roleId === user.roleId && item.resource === resource))
}

function manage(state, action, method, id, data, administrator) {
  const items = state[action]
  if (method === 'GET' && !id) return [200, items]
  if (method === 'DELETE' && id) {
    requireValue(items.some(item => item.id === id), 404, 'Record not found')
    if (action === 'roles') {
      requireValue(!state.users.some(user => user.roleId === id) && !state.grants.some(grant => grant.roleId === id),
        409, 'Remove role assignments and ACL grants first')
    }
    state[action] = items.filter(item => item.id !== id)
    return [200, { deleted: true }]
  }
  requireValue(method === 'POST' && !id || method === 'PUT' && id && action !== 'grants', 405, 'Method Not Allowed')
  const existing = items.findIndex(item => item.id === id)
  requireValue(!id || existing >= 0, 404, 'Record not found')
  requireValue(id || items.length < 200, 409, 'Demo capacity reached')
  let item
  if (action === 'roles') {
    requireValue(text(data.name, 80), 400, 'Role name required')
    item = { id: id ?? randomUUID(), name: data.name.trim() }
  } else {
    requireValue(state.roles.some(role => role.id === data.roleId), 400, 'Unknown role')
    if (action === 'users') {
      requireValue(typeof data.subject === 'string' && subjectPattern.test(data.subject) && data.subject !== administrator &&
        text(data.name, 80) && typeof data.active === 'boolean', 400, 'Invalid user profile')
      requireValue(!items.some(user => user.subject === data.subject && user.id !== id), 409, 'Subject already registered')
      item = { id: id ?? randomUUID(), subject: data.subject, name: data.name.trim(), active: data.active, roleId: data.roleId }
    } else {
      requireValue(typeof data.resource === 'string' && keyPattern.test(data.resource), 400, 'Invalid resource')
      requireValue(!items.some(grant => grant.resource === data.resource && grant.roleId === data.roleId), 409, 'Grant already exists')
      item = { id: randomUUID(), resource: data.resource, roleId: data.roleId }
    }
  }
  if (id) items[existing] = item
  else items.push(item)
  return [id ? 200 : 201, item]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const issuer = new URL(process.env.OIDC_ISSUER)
  if (issuer.protocol !== 'https:' && issuer.origin !== 'http://127.0.0.1:8182') throw new Error('Invalid issuer')
  process.umask(0o077)
  const server = createDemoOperationsServer({
    verifyToken: createAccessTokenVerifier({ issuer: issuer.href, audience: 'wcp-tenant-access' }),
    tenant: process.env.WCP_DEMO_TENANT,
    administrator: process.env.WCP_DEMO_ADMIN_SUBJECT,
    otpKey: process.env.WCP_DEMO_OTP_KEY,
    database: process.env.WCP_DEMO_DATABASE,
  })
  server.listen(Number(process.env.WCP_DEMO_OPERATIONS_PORT ?? 8183), '127.0.0.1', () => {
    console.log('Demo Operations listening on ' + server.address().port)
  })
}
