import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/frameworks',
  use: { baseURL: 'http://127.0.0.1:6196', channel: 'chrome' },
  webServer: {
    command: 'npm run --prefix examples/frontend/frameworks preview -- --port 6196 --bypass-lock',
    url: 'http://127.0.0.1:6196/react/',
  },
})
