# Blazor Interactive Server example

This .NET 10 example uses ASP.NET Core's shared framework and two assets from the built Web Components package. AutoComplete is prerendered with a light DOM label. After the interactive circuit starts, the JS module sets the `items` property and relays the native `wcp-select` event to the Razor component over JS interop.

From the repository root with Node.js 24, npm, and the .NET 10 SDK:

```sh
npm ci
npm run build:blazor
cd examples/frontend/blazor/bin/Release/net10.0/publish
dotnet WebNegah.BlazorExample.dll --urls http://127.0.0.1:6199
```

Open http://127.0.0.1:6199, type `da`, then press Arrow Down and Enter. The C# component displays Dana. Run `npm run test:blazor` from the repository root with Google Chrome installed. The tests use port 6210.

The verified render mode is Interactive Server with prerendering. See the [standalone WebAssembly example](../blazor-wasm/README.md) for its verified browser build. Interactive Auto remains a separate verification target.

[ASP.NET Core Blazor lifecycle](https://learn.microsoft.com/aspnet/core/blazor/components/lifecycle?view=aspnetcore-10.0)
