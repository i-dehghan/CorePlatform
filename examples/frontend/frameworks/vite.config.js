import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

const path = value => fileURLToPath(new URL(value, import.meta.url))

export default defineConfig({
  plugins: [svelte(), vue({ template: { compilerOptions: { isCustomElement: name => name.startsWith('wcp-') } } })],
  resolve: { alias: { '@webnegah/web-components': path('../../../dist/web-components') } },
  build: {
    rollupOptions: {
      input: Object.fromEntries(
        ['angular', 'react', 'svelte', 'vue'].map(name => [name, path('./' + name + '/index.html')]),
      ),
    },
  },
})
