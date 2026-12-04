import { createTransport } from './transport.js'

export { ApiError, TransportError } from './transport.js'

export function createWcpClient({ getAccessToken, ...options }) {
  const get = createTransport(options)
  return {
    status: {
      getServiceStatus({ signal } = {}) {
        return get('/v1/status', { signal })
      },
    },
    tenants: {
      async getMyTenantMembership(tenantId, { signal } = {}) {
        if (typeof tenantId !== 'string' || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(tenantId)) {
          throw new TypeError('Invalid Tenant identifier')
        }
        const token = await getAccessToken?.()
        if (typeof token !== 'string' || !token || /[\s,]/.test(token)) {
          throw new TypeError('A valid access token is required')
        }
        return get('/v1/tenants/' + tenantId + '/membership', { signal, token })
      },
    },
  }
}
