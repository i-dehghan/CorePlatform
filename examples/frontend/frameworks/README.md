# Web Components framework consumers

The examples consume the staged `@webnegah/web-components` browser distribution. Each app supplies an array through the AutoComplete element's `items` property, then receives the `wcp-select` DOM event and updates its own state.

From the repository root:

```sh
npm ci
npm ci --prefix examples/frontend/frameworks
npm run test:frameworks
```

For manual testing after a build:

```sh
npm run --prefix examples/frontend/frameworks preview
```

Open `/angular/`, `/react/`, `/svelte/`, `/vue/`, `/angular-aot/` or `/react-ssr/` on port 6195. Type `da`, press Arrow Down, and press Enter. The app displays `Dana`.

The Angular example uses browser JIT with `CUSTOM_ELEMENTS_SCHEMA`. The Vue example uses a compiled single-file component with `isCustomElement`. React and Svelte use DOM refs to pass the array and add and remove the listener. The sample dependency lock is separate from the CorePlatform runtime and the distributed component has no framework dependency.

## Ahead-of-time compilation and hydration

`/angular-aot/` builds through the Angular application builder with AOT and strict Angular templates. The JIT example is also available for comparison.

`/react-ssr/` uses a local Vite preview middleware to render HTML with React on the server and `hydrateRoot` in the browser. The server renders the light DOM. Custom Element registration happens after hydration begins and stays client-side. The browser test checks initial markup with JavaScript disabled and verifies that hydration upgrades the original element.

The preview build is intended for local integration testing.
