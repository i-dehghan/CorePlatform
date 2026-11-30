# Blazor WebAssembly example

The standalone Blazor application serves static files and runs .NET in the
browser. Its Razor component loads the standard Web Components distribution
through JS interop, sets the AutoComplete data and handles `wcp-select` in C#.
The staging script shares the JS event binding with the Interactive Server sample.

From the repository root with Node.js 24, npm and the .NET 10 SDK:

```sh
npm ci
npm run build:blazor-wasm
npm run preview:blazor-wasm
```

Open http://127.0.0.1:6201, enter `da`, and press Arrow Down and Enter. The
page shows Dana. The static publish root is
`examples/frontend/blazor-wasm/bin/Release/net10.0/publish/wwwroot`.

Run `npm run test:blazor-wasm` with Google Chrome installed. Playwright tests the
published files on port 6211. This example covers standalone WebAssembly.
Interactive Auto remains a separate verification target.
