import 'dart:html' as html;

/// Web clipboard using execCommand('copy') — works on non-secure contexts
/// (e.g. http://0.0.0.0:8080) where navigator.clipboard API is unavailable.
Future<bool> copyToClipboard(String text) async {
  final ta = html.TextAreaElement()
    ..value = text
    ..style.position = 'fixed'
    ..style.left = '-9999px'
    ..style.opacity = '0';
  html.document.body!.append(ta);
  ta.select();
  final ok = html.document.execCommand('copy');
  ta.remove();
  return ok;
}
