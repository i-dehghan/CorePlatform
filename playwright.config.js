import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: 'http://127.0.0.1:6106',
    channel: 'chrome',
  },
  webServer: [
    {
      command: 'node tests/browser/serve-storybook.js',
      url: 'http://127.0.0.1:6106',
    },
    {
      command: 'npm run status',
      env: { STATUS_HOST: '127.0.0.1', STATUS_PORT: '6180' },
      url: 'http://127.0.0.1:6180/v1/status',
    },
    {
      command: 'npm run portal -- --port 6175 --bypass-lock',
      env: { STATUS_ORIGIN: 'http://127.0.0.1:6180' },
      url: 'http://127.0.0.1:6175/apps/admin-portal/',
    },
  ],
})
