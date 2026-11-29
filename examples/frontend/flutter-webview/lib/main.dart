import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const configured = String.fromEnvironment('WCP_COMPONENT_PAGE');
  final page = Uri.tryParse(configured);
  if (page == null || page.scheme != 'https' || page.host.isEmpty ||
      page.userInfo.isNotEmpty) {
    throw ArgumentError('Set WCP_COMPONENT_PAGE to the HTTPS component page');
  }
  final controller = WebViewController();
  await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
  await controller.setNavigationDelegate(NavigationDelegate(
    onNavigationRequest: (request) {
      final target = Uri.tryParse(request.url);
      return target != null && target.scheme == 'https' &&
              target.origin == page.origin && target.path == page.path
          ? NavigationDecision.navigate
          : NavigationDecision.prevent;
    },
  ));
  await controller.loadRequest(page);
  runApp(MaterialApp(home: Scaffold(body: SafeArea(
    child: WebViewWidget(controller: controller),
  ))));
}
