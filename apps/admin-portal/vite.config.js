import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    proxy: {
      '/v1/status': process.env.STATUS_ORIGIN ?? 'http://127.0.0.1:8080',
    },
  },
})
