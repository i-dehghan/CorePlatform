import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/web-frameworks',
  use: { channel: 'chrome' },
  webServer: [
    {
      command: 'npm exec -- next start --hostname 127.0.0.1 --port 6207',
      cwd: './examples/frontend/next',
      url: 'http://127.0.0.1:6207/',
    },
    {
      command: 'node tests/browser/serve-storybook.js examples/frontend/astro/dist 6208',
      url: 'http://127.0.0.1:6208/',
    },
    {
      command: 'node .output/server/index.mjs',
      cwd: './examples/frontend/nuxt',
      env: { NODE_ENV: 'production', NITRO_HOST: '127.0.0.1', NITRO_PORT: '6209' },
      url: 'http://127.0.0.1:6209/',
    },
  ],
})
