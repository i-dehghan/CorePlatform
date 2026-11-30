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

Use the HTML tags in the view. In Angular enable `CUSTOM_ELEMENTS_SCHEMA` in the consuming scope. In compiled Vue templates configure `isCustomElement` for the `wcp-` prefix. In SSR frameworks register the modules on the client. For an integration without a bundler, serve `dist/web-components/` and load `index.js` with a module script. Use native DOM listeners for custom events where framework bindings differ. Plain HTML and built examples for React 19.3.1, Vue 3.5.46, Svelte 5.59.2 and Angular 21.2.26 were verified with Chrome on Linux. Angular has JIT and AOT examples. React also has a server-rendered example that registers the custom element in the browser after hydration begins. See the [four framework examples](../../examples/frontend/frameworks/README.md). Next.js, Nuxt, Astro and other SSR builds remain open.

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
