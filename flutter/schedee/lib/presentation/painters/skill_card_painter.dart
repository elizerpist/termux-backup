import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import '../../core/theme/app_colors.dart';

/// CustomPaint painter for a collapsed skill card.
/// Replaces the Container/Stack/Column/Icon/Text widget tree with direct canvas calls.
class SkillCardPainter extends CustomPainter {
  final Color gradA;
  final Color gradB;
  final IconData iconData;
  final String name;
  final String timeRange;
  final bool highlighted;
  final Color? highlightColor;
  final double opacity;
  final List<Color>? tagGradient;

  const SkillCardPainter({
    required this.gradA,
    required this.gradB,
    required this.iconData,
    required this.name,
    required this.timeRange,
    this.highlighted = false,
    this.highlightColor,
    this.opacity = 1.0,
    this.tagGradient,
  });

  static const _nameStyle = TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text);
  static const _timeStyle = TextStyle(fontSize: 9, color: AppColors.textSecondary);
  static const _shadowColor = Color(0x14000000);
  static final _whitePaint = Paint()..color = Colors.white;

  @override
  void paint(Canvas canvas, Size size) {
    if (opacity < 1.0) {
      canvas.saveLayer(Offset.zero & size, Paint()..color = Color.fromRGBO(255, 255, 255, opacity));
    }

    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect.deflate(0.5), const Radius.circular(10));

    // 1. Shadow
    canvas.drawShadow(Path()..addRRect(rrect), _shadowColor, 3.0, false);

    // 2. White background
    canvas.drawRRect(rrect, _whitePaint);

    // 3. Icon container (gradient rounded rect) — 64x64, centered, radius 16
    const iconSize = 64.0;
    final iconRect = Rect.fromCenter(
      center: Offset(size.width / 2, 10 + iconSize / 2),
      width: iconSize, height: iconSize,
    );
    final iconRRect = RRect.fromRectAndRadius(iconRect, const Radius.circular(16));
    final gradPaint = Paint()
      ..shader = ui.Gradient.linear(iconRect.topLeft, iconRect.bottomRight, [gradA, gradB]);
    canvas.drawRRect(iconRRect, gradPaint);

    // 4. Icon glyph (white, centered in icon rect)
    final iconPainter = PainterCache.icon(iconData, 26, Colors.white);
    iconPainter.paint(canvas, Offset(
      iconRect.center.dx - iconPainter.width / 2,
      iconRect.center.dy - iconPainter.height / 2,
    ));

    // 5. Tag badge (bottom-right of icon rect)
    if (tagGradient != null) {
      const badgeR = 10.0;
      final badgeCenter = Offset(iconRect.right - 3, iconRect.bottom - 3);
      canvas.drawCircle(badgeCenter, badgeR, Paint()
        ..shader = ui.Gradient.linear(
          Offset(badgeCenter.dx - badgeR, badgeCenter.dy - badgeR),
          Offset(badgeCenter.dx + badgeR, badgeCenter.dy + badgeR),
          tagGradient!,
        ));
      canvas.drawCircle(badgeCenter, badgeR, Paint()
        ..color = Colors.white
        ..style = PaintingStyle.stroke
        ..strokeWidth = 1.5);
      final tagIcon = PainterCache.icon(Icons.local_offer, 9, Colors.white);
      tagIcon.paint(canvas, Offset(badgeCenter.dx - tagIcon.width / 2, badgeCenter.dy - tagIcon.height / 2));
    }

    // 6. Skill name (centered, below icon)
    final namePainter = PainterCache.text(name, _nameStyle, maxWidth: size.width - 12, maxLines: 1);
    namePainter.paint(canvas, Offset((size.width - namePainter.width) / 2, 10 + iconSize + 5));

    // 7. Time range (centered, below name)
    final timePainter = PainterCache.text(timeRange, _timeStyle);
    timePainter.paint(canvas, Offset(
      (size.width - timePainter.width) / 2,
      10 + iconSize + 5 + namePainter.height + 2,
    ));

    // 8. Drag handle (top-left)
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 16, const Color(0xFFD0D0D0));
    dragIcon.paint(canvas, const Offset(6, 6));

    // 9. Edit icon (top-right)
    final editIcon = PainterCache.icon(Icons.edit_outlined, 14, const Color(0xFFBBBBBB));
    editIcon.paint(canvas, Offset(size.width - 19, 5));

    if (opacity < 1.0) canvas.restore();

    // 10. Highlighted border (drag hover)
    if (highlighted) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect.deflate(1), const Radius.circular(12)),
        Paint()
          ..color = highlightColor ?? const Color(0xFF2ECDC4)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }
  }

  @override
  bool shouldRepaint(SkillCardPainter old) =>
    highlighted != old.highlighted ||
    highlightColor != old.highlightColor ||
    opacity != old.opacity ||
    name != old.name ||
    timeRange != old.timeRange ||
    gradA != old.gradA ||
    iconData != old.iconData ||
    tagGradient != old.tagGradient;
}
