import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { Example } from './Example.js'

export function reactSsrPreview() {
  return {
    name: 'wcp-react-ssr-preview',
    async configurePreviewServer(server) {
      const entry = join(server.config.root, server.config.build.outDir, 'react-ssr/index.html')
      const template = await readFile(entry, 'utf8')
      const marker = '<!--WCP_SSR-->'
      if (!template.includes(marker)) throw new Error('SSR marker is missing from the built HTML')
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0]
        if (!['GET', 'HEAD'].includes(request.method) || !['/react-ssr/', '/react-ssr/index.html'].includes(path)) {
          next()
          return
        }
        try {
          const markup = renderToString(createElement(Example))
          response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
          response.end(request.method === 'HEAD' ? undefined : template.replace(marker, () => markup))
        } catch (error) {
          next(error)
        }
      })
    },
  }
}
