import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/frameworks',
  use: { baseURL: 'http://127.0.0.1:6195', channel: 'chrome' },
  webServer: {
    command: 'npm run --prefix examples/frontend/frameworks preview',
    url: 'http://127.0.0.1:6195/react/',
  },
})
