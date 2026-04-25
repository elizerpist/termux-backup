import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import 'skill_card_painter.dart';
import '../../core/theme/app_colors.dart';

/// Data for a single skill card in the grid.
class SkillCardData {
  final String id;
  final String name;
  final String timeRange;
  final Color gradA;
  final Color gradB;
  final IconData iconData;
  final List<Color>? tagGradient;

  const SkillCardData({
    required this.id,
    required this.name,
    required this.timeRange,
    required this.gradA,
    required this.gradB,
    required this.iconData,
    this.tagGradient,
  });
}

/// Single CustomPaint that draws ALL collapsed skill cards in a 3-column grid.
/// Eliminates per-card widget rebuild on drag swap — only one repaint.
class SkillGridPainter extends CustomPainter {
  final List<SkillCardData> cards;
  final int columns;
  final double cellWidth;
  final double cellHeight;
  final double spacing;
  final String? draggedId;
  final String? hoveredId;
  final Color? hoverColor;
  /// Visible viewport rect in grid-local coordinates for lazy rendering.
  /// Only cards intersecting this rect are painted. Null = paint all.
  final Rect? visibleRect;

  const SkillGridPainter({
    required this.cards,
    this.columns = 3,
    required this.cellWidth,
    required this.cellHeight,
    this.spacing = 6,
    this.draggedId,
    this.hoveredId,
    this.hoverColor,
    this.visibleRect,
  });

  static const _nameStyle = TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.text);
  static const _timeStyle = TextStyle(fontSize: 9, color: AppColors.textSecondary);
  static const _shadowColor = Color(0x14000000);
  static final _whitePaint = Paint()..color = Colors.white;

  /// Returns the visible row range [startRow, endRow) for the given viewport.
  static (int, int) visibleRowRange(Rect? vr, int totalRows, double cellHeight, double spacing) {
    if (vr == null) return (0, totalRows);
    final startRow = ((vr.top) / (cellHeight + spacing)).floor().clamp(0, totalRows);
    final endRow = ((vr.bottom) / (cellHeight + spacing)).ceil().clamp(0, totalRows);
    return (startRow, endRow);
  }

  @override
  void paint(Canvas canvas, Size size) {
    final totalRows = (cards.length / columns).ceil();
    final (startRow, endRow) = visibleRowRange(visibleRect, totalRows, cellHeight, spacing);

    for (int row = startRow; row < endRow; row++) {
      for (int col = 0; col < columns; col++) {
        final i = row * columns + col;
        if (i >= cards.length) break;
        final card = cards[i];
        final left = col * (cellWidth + spacing);
        final top = row * (cellHeight + spacing);
        final rect = Rect.fromLTWH(left, top, cellWidth, cellHeight);

      final isDragged = card.id == draggedId;
      if (isDragged) {
        // Invisible placeholder
        continue;
      }

      _paintSkillCard(canvas, rect, card);

      if (card.id == hoveredId) {
        canvas.drawRRect(
          RRect.fromRectAndRadius(rect.deflate(1), const Radius.circular(12)),
          Paint()
            ..color = hoverColor ?? const Color(0xFF2ECDC4)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2,
        );
      }
      }
    }
  }

  void _paintSkillCard(Canvas canvas, Rect rect, SkillCardData card) {
    final rrect = RRect.fromRectAndRadius(rect.deflate(0.5), const Radius.circular(10));

    // 1. Shadow + white bg
    canvas.drawShadow(Path()..addRRect(rrect), _shadowColor, 3.0, false);
    canvas.drawRRect(rrect, _whitePaint);

    // 2. Gradient icon container (64x64)
    const iconSize = 64.0;
    final iconRect = Rect.fromCenter(
      center: Offset(rect.center.dx, rect.top + 10 + iconSize / 2),
      width: iconSize, height: iconSize,
    );
    final iconRRect = RRect.fromRectAndRadius(iconRect, const Radius.circular(16));
    canvas.drawRRect(iconRRect, Paint()
      ..shader = ui.Gradient.linear(iconRect.topLeft, iconRect.bottomRight, [card.gradA, card.gradB]));

    // 3. Icon glyph
    final iconPainter = PainterCache.icon(card.iconData, 26, Colors.white);
    iconPainter.paint(canvas, Offset(
      iconRect.center.dx - iconPainter.width / 2,
      iconRect.center.dy - iconPainter.height / 2,
    ));

    // 4. Tag badge
    if (card.tagGradient != null) {
      const badgeR = 10.0;
      final badgeCenter = Offset(iconRect.right - 3, iconRect.bottom - 3);
      canvas.drawCircle(badgeCenter, badgeR, Paint()
        ..shader = ui.Gradient.linear(
          Offset(badgeCenter.dx - badgeR, badgeCenter.dy - badgeR),
          Offset(badgeCenter.dx + badgeR, badgeCenter.dy + badgeR),
          card.tagGradient!,
        ));
      canvas.drawCircle(badgeCenter, badgeR, Paint()
        ..color = Colors.white..style = PaintingStyle.stroke..strokeWidth = 1.5);
      final tagIcon = PainterCache.icon(Icons.local_offer, 9, Colors.white);
      tagIcon.paint(canvas, Offset(badgeCenter.dx - tagIcon.width / 2, badgeCenter.dy - tagIcon.height / 2));
    }

    // 5. Skill name
    final namePainter = PainterCache.text(card.name, _nameStyle, maxWidth: rect.width - 12, maxLines: 1);
    namePainter.paint(canvas, Offset(
      rect.left + (rect.width - namePainter.width) / 2,
      rect.top + 10 + iconSize + 5,
    ));

    // 6. Time range
    final timePainter = PainterCache.text(card.timeRange, _timeStyle);
    timePainter.paint(canvas, Offset(
      rect.left + (rect.width - timePainter.width) / 2,
      rect.top + 10 + iconSize + 5 + namePainter.height + 2,
    ));

    // 7. Drag handle
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 16, const Color(0xFFD0D0D0));
    dragIcon.paint(canvas, Offset(rect.left + 6, rect.top + 6));

    // 8. Edit icon
    final editIcon = PainterCache.icon(Icons.edit_outlined, 14, const Color(0xFFBBBBBB));
    editIcon.paint(canvas, Offset(rect.right - 19, rect.top + 5));
  }

  @override
  bool shouldRepaint(SkillGridPainter old) =>
    cards.length != old.cards.length ||
    draggedId != old.draggedId ||
    hoveredId != old.hoveredId ||
    hoverColor != old.hoverColor ||
    cellWidth != old.cellWidth ||
    visibleRect != old.visibleRect ||
    !_cardsEqual(cards, old.cards);

  static bool _cardsEqual(List<SkillCardData> a, List<SkillCardData> b) {
    if (a.length != b.length) return false;
    for (int i = 0; i < a.length; i++) {
      if (a[i].id != b[i].id || a[i].name != b[i].name) return false;
    }
    return true;
  }
}
