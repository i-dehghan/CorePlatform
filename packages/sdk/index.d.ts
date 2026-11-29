export interface ClientOptions {
  baseUrl: string | URL
  fetch?: typeof fetch
  headers?: HeadersInit
  timeoutMs?: number
  retries?: number
  getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>
}

export interface RequestOptions {
  signal?: AbortSignal
}

export interface ServiceStatus {
  status: 'healthy'
}

export interface TenantMembership {
  tenantId: string
  role: 'member' | 'admin'
}

export class ApiError extends Error {
  readonly status: number
  readonly correlationId: string | null
  readonly problem: unknown
}

export class TransportError extends Error {}

export function createWcpClient(options: ClientOptions): {
  status: {
    getServiceStatus(options?: RequestOptions): Promise<ServiceStatus>
  }
  tenants: {
    getMyTenantMembership(tenantId: string, options?: RequestOptions): Promise<TenantMembership>
  }
}
