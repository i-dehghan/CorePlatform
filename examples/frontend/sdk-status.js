import { createWcpClient } from '../../packages/sdk/index.js'

const client = createWcpClient({
  baseUrl: process.env.WCP_API_URL ?? 'http://127.0.0.1:8180',
  timeoutMs: 3000,
})
console.log(await client.status.getServiceStatus())
