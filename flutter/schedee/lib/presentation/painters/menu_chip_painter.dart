import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import '../../core/theme/app_colors.dart';

/// CustomPaint painter for a closed bottom card menu chip (skill/role/shift).
/// Draws: 52x52 gradient rounded rect + icon + name text below.
class MenuChipPainter extends CustomPainter {
  final List<Color> gradient;
  final IconData iconData;
  final String name;

  const MenuChipPainter({
    required this.gradient,
    required this.iconData,
    required this.name,
  });

  static const _nameStyle = TextStyle(fontSize: 9, color: AppColors.textSecondary);

  @override
  void paint(Canvas canvas, Size size) {
    // 1. Gradient rounded rect (52x52, centered horizontally)
    const avatarSize = 52.0;
    final avatarRect = Rect.fromLTWH((size.width - avatarSize) / 2, 0, avatarSize, avatarSize);
    final avatarRRect = RRect.fromRectAndRadius(avatarRect, const Radius.circular(14));

    // Shadow
    canvas.drawShadow(Path()..addRRect(avatarRRect), const Color(0x1A000000), 3.0, false);

    // Gradient fill
    canvas.drawRRect(avatarRRect, Paint()
      ..shader = ui.Gradient.linear(avatarRect.topLeft, avatarRect.bottomRight, gradient));

    // 2. Icon (white, centered)
    final iconPainter = PainterCache.icon(iconData, 22, Colors.white);
    iconPainter.paint(canvas, Offset(
      avatarRect.center.dx - iconPainter.width / 2,
      avatarRect.center.dy - iconPainter.height / 2,
    ));

    // 3. Name (below avatar)
    final namePainter = PainterCache.text(name, _nameStyle, maxWidth: size.width, maxLines: 1);
    namePainter.paint(canvas, Offset(
      (size.width - namePainter.width) / 2,
      avatarSize + 3,
    ));
  }

  @override
  bool shouldRepaint(MenuChipPainter old) =>
    name != old.name || iconData != old.iconData || gradient != old.gradient;
}

/// CustomPaint painter for a closed bottom card worker chip.
/// Draws: 52x52 gradient circle + icon + name text below.
class WorkerChipPainter extends CustomPainter {
  final List<Color> gradient;
  final IconData iconData;
  final String name;
  final bool hasPhoto; // if true, skip painting circle (photo overlay handles it)

  const WorkerChipPainter({
    required this.gradient,
    required this.iconData,
    required this.name,
    this.hasPhoto = false,
  });

  static const _nameStyle = TextStyle(fontSize: 9, color: AppColors.textSecondary);

  @override
  void paint(Canvas canvas, Size size) {
    const avatarSize = 52.0;
    final center = Offset(size.width / 2, avatarSize / 2);

    if (!hasPhoto) {
      // 1. Shadow
      canvas.drawShadow(
        Path()..addOval(Rect.fromCircle(center: center, radius: avatarSize / 2)),
        const Color(0x1A000000), 3.0, false);

      // 2. Gradient circle
      canvas.drawCircle(center, avatarSize / 2, Paint()
        ..shader = ui.Gradient.linear(
          Offset(center.dx - avatarSize / 2, center.dy - avatarSize / 2),
          Offset(center.dx + avatarSize / 2, center.dy + avatarSize / 2),
          gradient,
        ));

      // 3. Icon
      final iconPainter = PainterCache.icon(iconData, 24, Colors.white);
      iconPainter.paint(canvas, Offset(
        center.dx - iconPainter.width / 2,
        center.dy - iconPainter.height / 2,
      ));
    }

    // 4. Name
    final namePainter = PainterCache.text(name, _nameStyle, maxWidth: size.width, maxLines: 1);
    namePainter.paint(canvas, Offset(
      (size.width - namePainter.width) / 2,
      avatarSize + 3,
    ));
  }

  @override
  bool shouldRepaint(WorkerChipPainter old) =>
    name != old.name || iconData != old.iconData || hasPhoto != old.hasPhoto;
}
