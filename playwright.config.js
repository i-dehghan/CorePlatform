import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  use: {
    baseURL: 'http://127.0.0.1:6106',
    channel: 'chrome',
  },
  webServer: {
    command: 'node tests/browser/serve-storybook.js',
    url: 'http://127.0.0.1:6106',
  },
})
