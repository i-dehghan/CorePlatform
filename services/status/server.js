import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

export function createStatusServer({ isReady = () => true } = {}) {
  return createServer(async (request, response) => {
    response.setHeader('cache-control', 'no-store')
    response.setHeader('x-correlation-id', randomUUID())
    const path = request.url.split('?')[0]
    if (path !== '/v1/status') {
      sendProblem(response, 404, 'Not Found')
      return
    }
    if (request.method !== 'GET') {
      response.setHeader('allow', 'GET')
      sendProblem(response, 405, 'Method Not Allowed')
      return
    }

    let ready
    try {
      ready = await isReady()
    } catch {
      ready = false
    }
    if (!ready) {
      sendProblem(response, 503, 'Service Unavailable')
      return
    }
    response.writeHead(200, { 'content-type': 'application/json' })
    response.end(JSON.stringify({ status: 'healthy' }))
  })
}

function sendProblem(response, status, title) {
  response.writeHead(status, { 'content-type': 'application/problem+json' })
  response.end(JSON.stringify({ type: 'about:blank', status, title }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.STATUS_HOST ?? '127.0.0.1'
  const port = Number(process.env.STATUS_PORT ?? '8080')
  const server = createStatusServer()
  server.listen(port, host, () => {
    console.log(JSON.stringify({ event: 'status_service_listening', host, port: server.address().port }))
  })
  process.once('SIGTERM', () => server.close())
  process.once('SIGINT', () => server.close())
}
