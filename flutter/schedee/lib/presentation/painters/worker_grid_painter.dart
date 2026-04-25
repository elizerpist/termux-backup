import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import 'painter_cache.dart';
import '../../core/theme/app_colors.dart';

/// Data for a single worker card in the grid.
class WorkerCardData {
  final String id;
  final String name;
  final List<Color> gradient;
  final IconData iconData;
  final bool hasPhoto;
  final int currentPage;
  final int totalPages;

  const WorkerCardData({
    required this.id,
    required this.name,
    required this.gradient,
    required this.iconData,
    this.hasPhoto = false,
    this.currentPage = 0,
    this.totalPages = 1,
  });
}

/// Single CustomPaint that draws ALL collapsed worker cards in a 3-column grid.
/// Eliminates per-card widget rebuild on drag swap — only one repaint.
class WorkerGridPainter extends CustomPainter {
  final List<WorkerCardData> cards;
  final int columns;
  final double cellWidth;
  final double cellHeight;
  final double spacing;
  final String? draggedId;        // card being dragged (draw dimmed)
  final String? hoveredId;        // card being hovered (teal border)
  final int? ghostSlot;           // insert position for drag ghost
  /// Visible viewport rect in grid-local coordinates for lazy rendering.
  final Rect? visibleRect;

  const WorkerGridPainter({
    required this.cards,
    this.columns = 3,
    required this.cellWidth,
    required this.cellHeight,
    this.spacing = 6,
    this.draggedId,
    this.hoveredId,
    this.ghostSlot,
    this.visibleRect,
  });

  static const _nameStyle = TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.text);
  static const _shadowColor = Color(0x14000000);
  static final _whitePaint = Paint()..color = Colors.white;

  /// Returns the visible row range [startRow, endRow) for the given viewport.
  /// Falls back to all rows if culling produces an empty range — guards against
  /// stale/incorrect visibleRect (e.g. first frame, BottomCard context where
  /// localToGlobal may return wrong values during layout).
  static (int, int) visibleRowRange(Rect? vr, int totalRows, double cellHeight, double spacing) {
    if (vr == null) return (0, totalRows);
    final startRow = ((vr.top) / (cellHeight + spacing)).floor().clamp(0, totalRows);
    final endRow = ((vr.bottom) / (cellHeight + spacing)).ceil().clamp(0, totalRows);
    if (startRow >= endRow && totalRows > 0) return (0, totalRows);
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
        // Draw dimmed placeholder
        canvas.saveLayer(rect, Paint()..color = const Color.fromRGBO(255, 255, 255, 0));
        _paintCard(canvas, rect, card);
        canvas.restore();
        continue;
      }

      _paintCard(canvas, rect, card);

      // Hover highlight
      if (card.id == hoveredId) {
        canvas.drawRRect(
          RRect.fromRectAndRadius(rect.deflate(1), const Radius.circular(12)),
          Paint()
            ..color = const Color(0xFF2ECDC4)
            ..style = PaintingStyle.stroke
            ..strokeWidth = 2,
        );
      }
      }
    }
  }

  void _paintCard(Canvas canvas, Rect rect, WorkerCardData card) {
    final rrect = RRect.fromRectAndRadius(rect.deflate(0.5), const Radius.circular(10));

    // 1. Shadow + white bg
    canvas.drawShadow(Path()..addRRect(rrect), _shadowColor, 3.0, false);
    canvas.drawRRect(rrect, _whitePaint);

    // 2. Drag handle (top-left)
    final dragIcon = PainterCache.icon(Icons.drag_indicator, 16, const Color(0xFFD0D0D0));
    dragIcon.paint(canvas, Offset(rect.left + 6, rect.top + 6));

    // 3. Edit icon (top-right)
    final editIcon = PainterCache.icon(Icons.edit_outlined, 14, const Color(0xFFBBBBBB));
    editIcon.paint(canvas, Offset(rect.right - 19, rect.top + 5));

    // 4. Avatar circle (gradient + icon) — only page 0 without photo
    if (card.currentPage == 0 && !card.hasPhoto) {
      const avatarSize = 64.0;
      final avatarCenter = Offset(rect.center.dx, rect.top + 10 + avatarSize / 2);
      canvas.drawCircle(avatarCenter, avatarSize / 2, Paint()
        ..shader = ui.Gradient.linear(
          Offset(avatarCenter.dx - avatarSize / 2, avatarCenter.dy - avatarSize / 2),
          Offset(avatarCenter.dx + avatarSize / 2, avatarCenter.dy + avatarSize / 2),
          card.gradient,
        ));
      final iconPainter = PainterCache.icon(card.iconData, 26, Colors.white);
      iconPainter.paint(canvas, Offset(
        avatarCenter.dx - iconPainter.width / 2,
        avatarCenter.dy - iconPainter.height / 2,
      ));
    }

    // 5. Worker name (bottom area)
    final namePainter = PainterCache.text(card.name, _nameStyle, maxWidth: rect.width - 20, maxLines: 1);
    namePainter.paint(canvas, Offset(
      rect.left + (rect.width - namePainter.width) / 2,
      rect.bottom - 30,
    ));

    // 6. Page dots
    if (card.totalPages > 1) {
      final dotY = rect.bottom - 12;
      final tp = card.totalPages;
      final totalW = tp * 5.0 + (tp - 1) * 4.0;
      var x = rect.left + (rect.width - totalW) / 2;
      for (int d = 0; d < tp; d++) {
        canvas.drawCircle(Offset(x + 2.5, dotY), 2.5,
          Paint()..color = d == card.currentPage ? const Color(0xFF2ECDC4) : const Color(0xFFCCCCCC));
        x += 9;
      }
    }
  }

  /// Returns card index at position, or -1 if no hit.
  static int cardHitTest(Offset pos, int cardCount, int columns, double cellWidth, double cellHeight, double spacing) {
    final col = (pos.dx / (cellWidth + spacing)).floor();
    final row = (pos.dy / (cellHeight + spacing)).floor();
    if (col < 0 || col >= columns || row < 0) return -1;
    final idx = row * columns + col;
    if (idx >= cardCount) return -1;
    // Check if actually within the cell (not in spacing)
    final cellLeft = col * (cellWidth + spacing);
    final cellTop = row * (cellHeight + spacing);
    if (pos.dx < cellLeft || pos.dx > cellLeft + cellWidth) return -1;
    if (pos.dy < cellTop || pos.dy > cellTop + cellHeight) return -1;
    return idx;
  }

  @override
  bool shouldRepaint(WorkerGridPainter old) =>
    cards.length != old.cards.length ||
    draggedId != old.draggedId ||
    hoveredId != old.hoveredId ||
    ghostSlot != old.ghostSlot ||
    cellWidth != old.cellWidth ||
    visibleRect != old.visibleRect ||
    !_cardsEqual(cards, old.cards);

  static bool _cardsEqual(List<WorkerCardData> a, List<WorkerCardData> b) {
    if (a.length != b.length) return false;
    for (int i = 0; i < a.length; i++) {
      if (a[i].id != b[i].id || a[i].name != b[i].name || a[i].currentPage != b[i].currentPage) return false;
    }
    return true;
  }
}
