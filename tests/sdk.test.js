import assert from 'node:assert/strict'
import test from 'node:test'
import { ApiError, TransportError, createWcpClient } from '../packages/sdk/index.js'

test('SDK calls each operation and only sends tokens to authenticated endpoints', async () => {
  const calls = []
  const client = createWcpClient({
    baseUrl: 'https://example.invalid/api/',
    getAccessToken: () => 'sample-token',
    headers: { authorization: 'Bearer ignored', 'x-client': 'test' },
    fetch: async (url, options) => {
      calls.push([url.pathname, options.headers.get('authorization'), options.headers.get('x-client')])
      return url.pathname.endsWith('status')
        ? Response.json({ status: 'healthy' })
        : Response.json({ tenantId: 'demo-a', role: 'member' })
    },
  })

  assert.deepEqual(await client.status.getServiceStatus(), { status: 'healthy' })
  assert.deepEqual(await client.tenants.getMyTenantMembership('demo-a'), {
    tenantId: 'demo-a', role: 'member',
  })
  await assert.rejects(client.tenants.getMyTenantMembership('../demo-a'), TypeError)
  assert.deepEqual(calls, [
    ['/api/v1/status', null, 'test'],
    ['/api/v1/tenants/demo-a/membership', 'Bearer sample-token', 'test'],
  ])
})

test('SDK retries temporary failures and exposes structured forbidden errors', async () => {
  let attempts = 0
  const client = createWcpClient({
    baseUrl: 'https://example.invalid',
    getAccessToken: () => 'sample-token',
    retries: 1,
    fetch: async () => {
      attempts += 1
      if (attempts === 1) return Response.json({}, { status: 503 })
      return Response.json({ title: 'Forbidden', status: 403 }, {
        status: 403, headers: { 'x-correlation-id': 'req-1' },
      })
    },
  })

  await assert.rejects(client.tenants.getMyTenantMembership('demo-b'), error =>
    error instanceof ApiError && error.status === 403 && error.correlationId === 'req-1' &&
    error.problem.title === 'Forbidden')
  assert.equal(attempts, 2)
})

test('SDK respects cancellation without issuing a request', async () => {
  let requested = false
  const client = createWcpClient({
    baseUrl: 'https://example.invalid',
    fetch: async () => {
      requested = true
      return Response.json({ status: 'healthy' })
    },
  })
  await assert.rejects(client.status.getServiceStatus({ signal: AbortSignal.abort() }), TransportError)
  assert.equal(requested, false)
})
