export default defineNuxtConfig({
  css: ['@webnegah/web-components/theme.css'],
  devtools: { enabled: false },
  nitro: { preset: 'node-server' },
  vue: {
    compilerOptions: {
      isCustomElement: tag => tag.startsWith('wcp-'),
    },
  },
})
