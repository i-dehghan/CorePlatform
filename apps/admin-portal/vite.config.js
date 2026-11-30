import { defineConfig } from 'vite'

export default defineConfig({
  cacheDir: process.env.PORTAL_CACHE_DIR ?? 'node_modules/.vite/admin-portal',
  optimizeDeps: { include: ['oidc-client-ts'] },
  server: {
    proxy: {
      '/v1/demo/': process.env.DEMO_OPERATIONS_ORIGIN ?? 'http://127.0.0.1:8183',
      '/v1/tenants/': process.env.TENANT_ACCESS_ORIGIN ?? 'http://127.0.0.1:8181',
      '/v1/status': process.env.STATUS_ORIGIN ?? 'http://127.0.0.1:8080',
    },
  },
})
