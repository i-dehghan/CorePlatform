export class ApiError extends Error {
  constructor(response, problem) {
    super(typeof problem?.title === 'string' ? problem.title : 'HTTP ' + response.status)
    this.name = 'ApiError'
    this.status = response.status
    this.problem = problem
    this.correlationId = response.headers.get('x-correlation-id')
  }
}

export class TransportError extends Error {
  constructor(message, cause) {
    super(message, { cause })
    this.name = 'TransportError'
  }
}

const retryable = new Set([502, 503, 504])

export function createTransport({
  baseUrl, fetch: request = globalThis.fetch, headers, timeoutMs = 5000, retries = 0,
}) {
  const origin = new URL(baseUrl)
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password ||
      origin.search || origin.hash) {
    throw new TypeError('Expected an HTTP(S) API base URL without credentials, query or fragment')
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120000 ||
      !Number.isInteger(retries) || retries < 0 || retries > 3) {
    throw new RangeError('Expected timeoutMs between 1 and 120000 and retries between 0 and 3')
  }

  const prefix = origin.href.replace(/\/$/, '')
  const defaults = new Headers(headers)
  defaults.delete('authorization')
  defaults.set('accept', 'application/json, application/problem+json')

  return async function get(path, { token, signal } = {}) {
    const requestHeaders = new Headers(defaults)
    if (token) requestHeaders.set('authorization', 'Bearer ' + token)
    const deadline = AbortSignal.timeout(timeoutMs)
    const requestSignal = signal ? AbortSignal.any([signal, deadline]) : deadline

    try {
      for (let attempt = 0; ; attempt += 1) {
        requestSignal.throwIfAborted()
        let response
        try {
          response = await request(new URL(prefix + path), {
            method: 'GET', headers: requestHeaders, signal: requestSignal, redirect: 'error',
          })
        } catch (error) {
          if (requestSignal.aborted || attempt === retries) throw error
          continue
        }
        if (attempt < retries && retryable.has(response.status)) {
          await response.body?.cancel()
          continue
        }
        if (!response.ok) {
          const problem = await response.json().catch(() => undefined)
          throw new ApiError(response, problem)
        }
        return await response.json()
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new TransportError(requestSignal.aborted ? 'Request aborted or timed out' : 'Request failed', error)
    }
  }
}
