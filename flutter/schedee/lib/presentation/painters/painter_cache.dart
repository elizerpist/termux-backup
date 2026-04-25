import 'dart:ui' as ui;
import 'package:flutter/material.dart';

/// Shared avatar data for collapsed card painters.
class AvatarData {
  final List<Color> gradient;
  final IconData iconData;
  const AvatarData({required this.gradient, required this.iconData});
}

/// Global cache for pre-built TextPainter instances.
/// Avoids layout() cost on every paint frame.
class PainterCache {
  static final Map<String, TextPainter> _textCache = {};
  static final Map<String, TextPainter> _iconCache = {};

  /// Get or create a cached TextPainter with layout already called.
  static TextPainter text(String content, TextStyle style, {double? maxWidth, int? maxLines}) {
    final key = '${content.hashCode}_${style.hashCode}_${maxWidth?.toInt()}_$maxLines';
    return _textCache.putIfAbsent(key, () {
      return TextPainter(
        text: TextSpan(text: content, style: style),
        maxLines: maxLines,
        ellipsis: maxLines != null ? '\u2026' : null,
        textDirection: ui.TextDirection.ltr,
      )..layout(maxWidth: maxWidth ?? double.infinity);
    });
  }

  /// Get or create a cached icon glyph painter.
  static TextPainter icon(IconData data, double size, Color color) {
    final key = '${data.codePoint}_${size.toInt()}_${color.value}';
    return _iconCache.putIfAbsent(key, () {
      return TextPainter(
        text: TextSpan(
          text: String.fromCharCode(data.codePoint),
          style: TextStyle(
            fontSize: size,
            fontFamily: data.fontFamily,
            package: data.fontPackage,
            color: color,
          ),
        ),
        textDirection: ui.TextDirection.ltr,
      )..layout();
    });
  }

  /// Clear all caches. Call when skill/role/shift data changes.
  static void invalidate() {
    _textCache.clear();
    _iconCache.clear();
  }
}
