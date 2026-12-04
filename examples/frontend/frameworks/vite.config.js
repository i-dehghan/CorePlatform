import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { reactSsrPreview } from './react-ssr/preview.js'

const path = value => fileURLToPath(new URL(value, import.meta.url))

export default defineConfig({
  plugins: [reactSsrPreview(), svelte(), vue({ template: { compilerOptions: { isCustomElement: name => name.startsWith('wcp-') } } })],
  resolve: { alias: { '@webnegah/web-components': path('../../../dist/web-components') } },
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        ['angular', 'react', 'react-ssr', 'svelte', 'vue'].map(name => [name, path('./' + name + '/index.html')]),
      ),
    },
  },
})
