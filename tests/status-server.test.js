import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { createStatusServer } from '../services/status/server.js'
import { fetchServiceStatus } from '../apps/admin-portal/service-status-client.js'

const contract = JSON.parse(readFileSync(
  new URL('../packages/contracts/service-status.openapi.json', import.meta.url),
))
const path = '/v1/status'
const responses = contract.paths[path].get.responses

async function start(t, options) {
  const server = createStatusServer(options)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))
  return 'http://127.0.0.1:' + server.address().port
}

test('status service returns the contracted response over HTTP', async t => {
  const origin = await start(t)
  const response = await fetch(origin + path)
  const expected = responses['200'].content['application/json'].schema.properties.status.const
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/json')
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.match(response.headers.get('x-correlation-id'), /^[a-f0-9-]{36}$/)
  assert.deepEqual(await response.json(), { status: expected })
  assert.equal(await fetchServiceStatus(origin), 'healthy')
})

test('readiness failure uses the contracted problem response', async t => {
  const origin = await start(t, { isReady: async () => { throw new Error('Internal failure') } })
  const response = await fetch(origin + path)
  const body = await response.json()
  const type = Object.keys(responses['503'].content)[0]
  assert.equal(response.status, 503)
  assert.equal(response.headers.get('content-type'), type)
  assert.deepEqual(body, { type: 'about:blank', title: 'Service Unavailable', status: 503 })
  assert.equal(await fetchServiceStatus(origin), 'unavailable')
})

test('unknown routes and unsupported methods return HTTP problems', async t => {
  const origin = await start(t)
  const missing = await fetch(origin + '/missing')
  const unsupported = await fetch(origin + path, { method: 'POST' })
  assert.equal(missing.status, 404)
  assert.equal(unsupported.status, 405)
  assert.equal(unsupported.headers.get('allow'), 'GET')
  assert.equal((await missing.json()).status, 404)
  assert.equal((await unsupported.json()).status, 405)
})
