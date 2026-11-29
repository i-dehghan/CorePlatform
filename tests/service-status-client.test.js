import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { fetchServiceStatus } from '../apps/admin-portal/service-status-client.js'

const baseUrl = 'https://service.example'
const contract = JSON.parse(readFileSync(
  new URL('../packages/contracts/service-status.openapi.json', import.meta.url),
))

test('requests the contracted path and accepts the contracted healthy response', async () => {
  const path = Object.keys(contract.paths)[0]
  const response = contract.paths[path].get.responses['200']
  const status = response.content['application/json'].schema.properties.status.const
  const request = async (url, options) => {
    assert.equal(url.href, baseUrl + path)
    assert.ok(options.signal instanceof AbortSignal)
    return Response.json({ status })
  }
  assert.equal(await fetchServiceStatus(baseUrl, { request }), 'healthy')
})

test('reports non-success responses, invalid bodies and network errors as unavailable', async () => {
  const requests = [
    async () => Response.json({ status: 'healthy' }, { status: 503 }),
    async () => Response.json(null),
    async () => new Response('invalid JSON'),
    async () => { throw new TypeError('Network failure') },
  ]
  for (const request of requests) {
    assert.equal(await fetchServiceStatus(baseUrl, { request }), 'unavailable')
  }
})
