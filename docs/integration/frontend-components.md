# Frontend integration

## HTML and web frameworks

Run `npm run build:web-components` and serve the repository through a local HTTP server. The [plain HTML example](../../examples/frontend/web-components/index.html) uses only the distribution's browser modules and CSS. The generated package can also be installed from a tarball:

```sh
npm pack ./dist/web-components
npm install /absolute/path/webnegah-web-components-0.4.0.tgz
```

The browser entry registers the full catalog. Component subpaths are also available, for example `@webnegah/web-components/tree-table`. New component subpaths register the related group.

In a browser-side entry of React, Angular, Vue, Svelte, or an equivalent browser framework:

```js
import '@webnegah/web-components'
import '@webnegah/web-components/theme.css'
```

Use the HTML tags in the view. In Angular enable `CUSTOM_ELEMENTS_SCHEMA` in the consuming scope. In compiled Vue templates configure `isCustomElement` for the `wcp-` prefix. In SSR frameworks register the modules on the client. For an integration without a bundler, serve `dist/web-components/` and load `index.js` with a module script. Use native DOM listeners for custom events where framework bindings differ. Plain HTML and built examples for React 19.3.1, Vue 3.5.46, Svelte 5.59.2 and Angular 21.2.26 were verified with Chrome on Linux. Angular has JIT and AOT examples. React also has a server-rendered example that registers the custom element in the browser after hydration begins. See the [four framework examples](../../examples/frontend/frameworks/README.md). Next.js App Router, Astro, Nuxt and Blazor Interactive Server have their own examples below.

## Flutter Web

Use `HtmlElementView` to host a registered custom element. The sample renders a progress bar with Dart's `package:web`. [Flutter Web platform views](https://docs.flutter.dev/platform-integration/web/web-content-in-flutter)

Run from the repository root with Flutter installed and use a fresh directory:

```sh
npm run build:web-components
wcp_repo="$PWD"
flutter create --platforms=web /tmp/wcp_flutter_web
cd /tmp/wcp_flutter_web
flutter pub add web
cp "$wcp_repo/examples/frontend/flutter-web/lib/main.dart" lib/main.dart
cp "$wcp_repo/examples/frontend/flutter-web/web/index.html" web/index.html
cp -R "$wcp_repo/dist/web-components" web/wcp-components
flutter run -d chrome
```

For a smoke test, run `flutter build web`, serve `build/web` over HTTP and run
`node scripts/check-flutter-web.js http://127.0.0.1:6199/` from the CorePlatform repository.
Flutter 3.50.1 built this example. Chrome on Linux rendered the custom element with value 45 using the 0.4.0 browser bundle. This test checks the visible platform view and its shadow DOM.

## Flutter on Android, iOS and macOS

Use the `webview_flutter` sample to load a trusted HTTPS copy of the plain HTML page together with the staged distribution files at the relative paths used by the example. The sample enables JavaScript to register elements and limits navigation to the configured page. The official plugin lists Android, iOS and macOS support. [webview_flutter platform support](https://pub.dev/packages/webview_flutter)

```sh
wcp_repo="$PWD"
flutter create --platforms=android,ios,macos /tmp/wcp_flutter_webview
cd /tmp/wcp_flutter_webview
flutter pub add webview_flutter
cp "$wcp_repo/examples/frontend/flutter-webview/lib/main.dart" lib/main.dart
flutter run --dart-define=WCP_COMPONENT_PAGE=https://your-host.example/examples/frontend/web-components/
```

Replace the example URL with your deployed page. On Android add the `android.permission.INTERNET` permission to the main application manifest. For macOS enable the network client entitlement. The native Flutter example still requires target build and device verification. Native Dart widget equivalents and a Windows/Linux WebView integration are outside the current implementation.

## Next.js App Router, Astro and Nuxt

From the repository root, build the browser package before installing these examples. The examples use the distribution as a local file dependency:

```sh
npm ci
npm run build:web-components
npm ci --prefix examples/frontend/next
npm ci --prefix examples/frontend/astro
npm ci --prefix examples/frontend/nuxt
npm run test:web-frameworks
```

Next.js renders the route on demand and registers AutoComplete from a client effect. Astro renders static HTML and registers the element from a bundled browser script. Nuxt renders the host with Nitro and imports the browser module from Vue’s mounted hook. Each example passes data via the `items` property and reads the `wcp-select` event. The test checks the initial HTML without JavaScript and then verifies that the original element becomes interactive in the browser.

After running the builds, use `npm run --prefix examples/frontend/next preview` on port 6197 or `npm run --prefix examples/frontend/astro preview` on port 6198. Use `npm run --prefix examples/frontend/nuxt preview` on port 6200. See the [Nuxt example](../../examples/frontend/nuxt/README.md).

The Astro example selects WASI compiler artifacts through its local `.npmrc`. The native compiler stopped with an illegal instruction on the Linux test machine. Node.js reports a WASI experimental warning during this fixture build.

## Blazor Interactive Server

The [Blazor example](../../examples/frontend/blazor/README.md) builds with the .NET 10 SDK. Run `npm run test:blazor` from the repository root to build the Web Components distribution, publish the sample and run the Chrome tests. Razor prerenders the Custom Element. `OnAfterRenderAsync` then imports the browser module, passes component data as a DOM property and subscribes to `wcp-select`. The event updates a Razor-rendered output through JS interop.

## Blazor WebAssembly

The [standalone Blazor WebAssembly example](../../examples/frontend/blazor-wasm/README.md)
runs C# in the browser and uses the same AutoComplete event binding as the
Interactive Server example. Run `npm run build:blazor-wasm` to publish the
static files and `npm run preview:blazor-wasm` to serve them on port 6201.
The host must serve `.wasm` files as `application/wasm`.
