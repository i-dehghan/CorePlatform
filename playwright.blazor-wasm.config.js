import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/blazor',
  testMatch: 'webassembly.spec.js',
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:6211/' },
  webServer: {
    command: 'node tests/browser/serve-storybook.js examples/frontend/blazor-wasm/bin/Release/net10.0/publish/wwwroot 6211',
    url: 'http://127.0.0.1:6211/',
  },
})
