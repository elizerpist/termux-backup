import 'package:flutter/services.dart';

/// Native platform clipboard (Android/iOS/desktop).
Future<bool> copyToClipboard(String text) async {
  await Clipboard.setData(ClipboardData(text: text));
  return true;
}
