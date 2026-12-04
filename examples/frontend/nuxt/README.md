# Nuxt SSR example

Nuxt renders the AutoComplete host and label on the server. Vue recognizes the
`wcp-` prefix as native Custom Elements. After mounting, the browser loads the
AutoComplete module and sets its `items` property. Vue handles the native
`wcp-select` event and renders the selected user.

From the repository root with Node.js 24 and npm:

```sh
npm ci
npm run build:web-components
npm ci --prefix examples/frontend/nuxt
npm run --prefix examples/frontend/nuxt build
npm run --prefix examples/frontend/nuxt preview
```

Open http://127.0.0.1:6200, type `da`, and press Arrow Down and Enter. The page
displays Dana. The build uses Nitro's Node server preset.

[Nuxt deployment documentation](https://nuxt.com/docs/4.x/getting-started/deployment)
[Vue Web Components guide](https://vuejs.org/guide/extras/web-components.html)
