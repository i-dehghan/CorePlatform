# WebNegah Web Components

Import `@webnegah/web-components` in the browser entry or import a single element such as `@webnegah/web-components/select`. Load `@webnegah/web-components/theme.css` for theme tokens and optionally `@webnegah/web-components/status.css` for Service Status tokens.

```html
<wcp-progress-bar value="45" max="100">Upload progress</wcp-progress-bar>
```

Use custom elements in HTML templates. Set standard attributes in markup, native control values with DOM properties, and custom events via `addEventListener`. For server rendering, register the elements from the browser entry.

Build with `npm run build:web-components` from the repository root. The staged directory `dist/web-components/` can be served by a static HTTP server or packaged with `npm pack ./dist/web-components`.
