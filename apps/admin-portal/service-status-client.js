export async function fetchServiceStatus(baseUrl, { request = fetch, timeoutMs = 3000 } = {}) {
  try {
    const response = await request(new URL('/v1/status', baseUrl), {
      headers: { Accept: 'application/json, application/problem+json' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.status !== 200) return 'unavailable'

    const body = await response.json()
    return body?.status === 'healthy' ? 'healthy' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}
