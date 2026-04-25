import 'dart:ui' as ui;
import 'dart:math' show min;
import 'package:flutter/material.dart';
import 'package:lucide_icons/lucide_icons.dart';
import 'painter_cache.dart';

/// CustomPaint painter for a collapsed role card.
/// Draws: gradient header (30px), folder+workspaces icons, role name,
/// avatar grid (max 9 per page), pagination dots, border.
class CollapsedRoleCardPainter extends CustomPainter {
  final String roleName;
  final List<Color> headerGrad;
  final List<AvatarData> avatars;
  final int currentPage;
  final int totalPages;
  final bool hoverHighlight;

  const CollapsedRoleCardPainter({
    required this.roleName,
    required this.headerGrad,
    required this.avatars,
    required this.currentPage,
    required this.totalPages,
    this.hoverHighlight = false,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect, const Radius.circular(12));

    // 1. Shadow + white bg (clip for header gradient)
    canvas.save();
    canvas.clipRRect(rrect);
    canvas.drawShadow(Path()..addRRect(rrect), const Color(0x14000000), 3.0, false);
    canvas.drawRRect(rrect, Paint()..color = Colors.white);

    // 2. Header gradient bar (30px)
    final headerRect = Rect.fromLTWH(0, 0, size.width, 30);
    canvas.drawRect(headerRect, Paint()
      ..shader = ui.Gradient.linear(headerRect.topLeft, headerRect.bottomRight, headerGrad));

    // 3. Header icons + name
    double hx = 5;
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 13, Colors.white54);
    dragIcon.paint(canvas, Offset(hx, 8));
    hx += dragIcon.width + 3;

    final folderIcon = PainterCache.icon(LucideIcons.folder, 10, Colors.white54);
    folderIcon.paint(canvas, Offset(hx, 10));
    hx += folderIcon.width + 3;

    final wsIcon = PainterCache.icon(Icons.workspaces_outlined, 11, Colors.white70);
    wsIcon.paint(canvas, Offset(hx, 9));
    hx += wsIcon.width + 4;

    final namePainter = PainterCache.text(roleName,
      const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Colors.white),
      maxWidth: size.width - hx - 4, maxLines: 1);
    namePainter.paint(canvas, Offset(hx, 9));

    canvas.restore();

    // 4. Avatar grid
    _paintAvatarGrid(canvas, size);

    // 5. Pagination dots
    if (totalPages > 1) _paintDots(canvas, size);

    // 6. Border
    final borderColor = hoverHighlight ? const Color(0xFF2ECDC4) : const Color(0xFFEEEEEE);
    final borderWidth = hoverHighlight ? 2.0 : 1.0;
    canvas.drawRRect(rrect, Paint()
      ..color = borderColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = borderWidth);
  }

  void _paintAvatarGrid(Canvas canvas, Size size) {
    if (avatars.isEmpty) return;
    final dotsH = totalPages > 1 ? 14.0 : 4.0;
    final gridArea = Rect.fromLTWH(6, 36, size.width - 12, size.height - 36 - dotsH);
    final count = avatars.length;
    final cols = count <= 2 ? count.clamp(1, 2) : count == 3 ? 3 : count == 4 ? 2 : 3;
    final rowCount = (count / cols).ceil();
    const cap = 60.0;
    final mw = ((gridArea.width - 4) / cols - 4).clamp(10.0, cap);
    final mh = rowCount > 0 ? ((gridArea.height - 4) / rowCount - 4).clamp(10.0, cap) : 30.0;
    final sz = min(mw, mh);
    final totalW = cols * (sz + 4) - 4;
    final totalH = rowCount * (sz + 4) - 4;
    final startX = gridArea.left + (gridArea.width - totalW) / 2;
    final startY = gridArea.top + (gridArea.height - totalH) / 2;

    for (int i = 0; i < count; i++) {
      final col = i % cols;
      final row = i ~/ cols;
      final x = startX + col * (sz + 4);
      final y = startY + row * (sz + 4);
      final avatar = avatars[i];
      final aRect = Rect.fromLTWH(x, y, sz, sz);
      final aRRect = RRect.fromRectAndRadius(aRect, Radius.circular(sz * 0.25));
      canvas.drawRRect(aRRect, Paint()
        ..shader = ui.Gradient.linear(aRect.topLeft, aRect.bottomRight, avatar.gradient));
      final aIcon = PainterCache.icon(avatar.iconData, sz * 0.4, Colors.white);
      aIcon.paint(canvas, Offset(aRect.center.dx - aIcon.width / 2, aRect.center.dy - aIcon.height / 2));
    }
  }

  void _paintDots(Canvas canvas, Size size) {
    final dotY = size.height - 9;
    final totalW = totalPages * 5.0 + (totalPages - 1) * 4.0;
    var x = (size.width - totalW) / 2;
    for (int i = 0; i < totalPages; i++) {
      canvas.drawCircle(Offset(x + 2.5, dotY), 2.5,
        Paint()..color = i == currentPage ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC));
      x += 9;
    }
  }

  @override
  bool shouldRepaint(CollapsedRoleCardPainter old) =>
    currentPage != old.currentPage ||
    hoverHighlight != old.hoverHighlight ||
    roleName != old.roleName ||
    avatars.length != old.avatars.length ||
    totalPages != old.totalPages;
}
