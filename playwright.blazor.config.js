import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/blazor',
  testMatch: 'interactive-server.spec.js',
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:6210/' },
  webServer: {
    command: 'dotnet WebNegah.BlazorExample.dll --urls http://127.0.0.1:6210',
    cwd: './examples/frontend/blazor/bin/Release/net10.0/publish',
    url: 'http://127.0.0.1:6210/',
  },
})
