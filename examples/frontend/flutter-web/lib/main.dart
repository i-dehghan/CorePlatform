import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

void main() => runApp(const MaterialApp(home: ComponentExample()));

class ComponentExample extends StatelessWidget {
  const ComponentExample({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Upload')),
      body: SizedBox(
        width: double.infinity,
        height: 96,
        child: HtmlElementView.fromTagName(
          tagName: 'wcp-progress-bar',
          onElementCreated: (element) {
            final progress = element as web.HTMLElement;
            progress
              ..textContent = 'Upload progress'
              ..setAttribute('value', '45')
              ..setAttribute('max', '100');
            progress.style
              ..width = '100%'
              ..height = '100%';
          },
        ),
      ),
    );
  }
}
