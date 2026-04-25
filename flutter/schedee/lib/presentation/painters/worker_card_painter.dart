import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import '../../core/theme/app_colors.dart';

/// CustomPaint painter for worker card — avatar page only.
/// Draws: white card bg + shadow, gradient circle avatar, icon, worker name, page dots.
/// Skill pill pages and card stats pages are NOT painted here (too dynamic, stay as widgets).
class WorkerCardAvatarPainter extends CustomPainter {
  final List<Color> avatarGrad;
  final IconData iconData;
  final String name;
  final int currentPage;
  final int totalPages;
  final bool highlighted;
  final String? photoUrl; // if set, avatar is photo (skip gradient circle)

  const WorkerCardAvatarPainter({
    required this.avatarGrad,
    required this.iconData,
    required this.name,
    required this.currentPage,
    required this.totalPages,
    this.highlighted = false,
    this.photoUrl,
  });

  static const _nameStyle = TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text);
  static const _shadowColor = Color(0x14000000);
  static final _whitePaint = Paint()..color = Colors.white;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect.deflate(0.5), const Radius.circular(10));

    // 1. Shadow + white bg
    canvas.drawShadow(Path()..addRRect(rrect), _shadowColor, 3.0, false);
    canvas.drawRRect(rrect, _whitePaint);

    // 2. Drag handle (top-left)
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 16, const Color(0xFFD0D0D0));
    dragIcon.paint(canvas, const Offset(6, 6));

    // 3. Edit icon (top-right)
    final editIcon = PainterCache.icon(Icons.edit_outlined, 14, const Color(0xFFBBBBBB));
    editIcon.paint(canvas, Offset(size.width - 19, 5));

    // 4. Avatar circle (gradient + icon) — only on page 0
    if (currentPage == 0 && photoUrl == null) {
      const avatarSize = 64.0;
      final avatarCenter = Offset(size.width / 2, 10 + avatarSize / 2);
      canvas.drawCircle(avatarCenter, avatarSize / 2, Paint()
        ..shader = ui.Gradient.linear(
          Offset(avatarCenter.dx - avatarSize / 2, avatarCenter.dy - avatarSize / 2),
          Offset(avatarCenter.dx + avatarSize / 2, avatarCenter.dy + avatarSize / 2),
          avatarGrad,
        ));
      final iconPainter = PainterCache.icon(iconData, 26, Colors.white);
      iconPainter.paint(canvas, Offset(
        avatarCenter.dx - iconPainter.width / 2,
        avatarCenter.dy - iconPainter.height / 2,
      ));
    }

    // 5. Worker name (bottom area)
    final namePainter = PainterCache.text(name, _nameStyle, maxWidth: size.width - 20, maxLines: 1);
    namePainter.paint(canvas, Offset(
      (size.width - namePainter.width) / 2,
      size.height - 30,
    ));

    // 6. Page dots
    if (totalPages > 1) {
      final dotY = size.height - 12;
      final totalW = totalPages * 5.0 + (totalPages - 1) * 4.0;
      var x = (size.width - totalW) / 2;
      for (int i = 0; i < totalPages; i++) {
        canvas.drawCircle(Offset(x + 2.5, dotY), 2.5,
          Paint()..color = i == currentPage ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC));
        x += 9;
      }
    }

    // 7. Highlighted border
    if (highlighted) {
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect.deflate(1), const Radius.circular(12)),
        Paint()
          ..color = const Color(0xFF2ECDC4)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2,
      );
    }
  }

  @override
  bool shouldRepaint(WorkerCardAvatarPainter old) =>
    currentPage != old.currentPage ||
    totalPages != old.totalPages ||
    highlighted != old.highlighted ||
    name != old.name ||
    iconData != old.iconData;
}
