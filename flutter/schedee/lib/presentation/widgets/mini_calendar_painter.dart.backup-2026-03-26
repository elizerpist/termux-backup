import 'dart:ui' as ui;
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

// ── Data models ─────────────────────────────────────────────────────────────

class CellData {
  final int day;
  final String dateKey;
  final bool isToday;
  final bool isRedDay;
  final bool hasCard;
  final Color? cardVeilColor;
  final Color? cardTextColor;
  final String cardName;
  final bool hasEligibleCols;
  final List<ChipData> chips;
  final int totalPages;
  final int currentPage;

  const CellData({
    required this.day,
    required this.dateKey,
    this.isToday = false,
    this.isRedDay = false,
    this.hasCard = false,
    this.cardVeilColor,
    this.cardTextColor,
    this.cardName = '',
    this.hasEligibleCols = false,
    this.chips = const [],
    this.totalPages = 1,
    this.currentPage = 0,
  });

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is CellData &&
          day == other.day &&
          isToday == other.isToday &&
          isRedDay == other.isRedDay &&
          hasCard == other.hasCard &&
          cardVeilColor == other.cardVeilColor &&
          cardName == other.cardName &&
          hasEligibleCols == other.hasEligibleCols &&
          totalPages == other.totalPages &&
          currentPage == other.currentPage &&
          listEquals(chips, other.chips);

  @override
  int get hashCode => Object.hash(
      day, isToday, isRedDay, hasCard, cardName, totalPages, currentPage);
}

class ChipData {
  final String columnId;
  final String name;
  final Color color;
  final bool isAssigned;

  const ChipData({
    required this.columnId,
    required this.name,
    required this.color,
    required this.isAssigned,
  });

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is ChipData &&
          columnId == other.columnId &&
          name == other.name &&
          color == other.color &&
          isAssigned == other.isAssigned;

  @override
  int get hashCode => Object.hash(columnId, name, color, isAssigned);
}

// ── Painter ─────────────────────────────────────────────────────────────────

class MiniCalendarPainter extends CustomPainter {
  final int year;
  final int month;
  final int daysInMonth;
  final int leadingEmpty;
  final int rowCount;
  final List<CellData> cells;
  final bool isPainting;

  // Layout constants matching current widget design
  static const double kCellH = 84.0;
  static const double kCellSpacingH = 3.0;
  static const double kRowSpacing = 3.0;
  static const double kHeaderH = 18.0;
  static const double kHeaderGap = 5.0;
  static const double kChipH = 16.0;
  static const double kChipGap = 2.0;
  static const double kChipRadius = 99.0;
  static const double kCellRadius = 6.0;
  static const double kTodayCircleR = 11.0;
  static const List<String> kDayHeaders = ['H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

  MiniCalendarPainter({
    required this.year,
    required this.month,
    required this.daysInMonth,
    required this.leadingEmpty,
    required this.rowCount,
    required this.cells,
    required this.isPainting,
  });

  // Reusable paints
  final _cellPaint = Paint();
  final _todayPaint = Paint();

  // Cached header TextPainters (static — created once for the lifetime of the app)
  static final List<TextPainter> _headerPainters = kDayHeaders.map((d) {
    final tp = TextPainter(
      text: TextSpan(
        text: d,
        style: const TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w700,
          color: AppColors.textSecondary,
          letterSpacing: 0.5,
        ),
      ),
      textDirection: ui.TextDirection.ltr,
      textAlign: TextAlign.center,
    )..layout();
    return tp;
  }).toList();

  // Reusable TextPainter for cell text (avoid allocating new ones per cell)
  static final _tp = TextPainter(textDirection: ui.TextDirection.ltr);

  @override
  void paint(Canvas canvas, Size size) {
    final sw = Stopwatch()..start();
    final cellW = (size.width - kCellSpacingH * 6) / 7;
    _paintHeaders(canvas, size, cellW);
    _paintCells(canvas, size, cellW);
    final us = sw.elapsedMicroseconds;
    debugPrint('[MiniCalPaint] paint ${us}us size=${size.width.round()}x${size.height.round()} cells=${cells.length}');
  }

  @override
  bool shouldRepaint(covariant MiniCalendarPainter old) {
    if (identical(old.cells, cells) && old.isPainting == isPainting) {
      debugPrint('[MiniCalPaint] shouldRepaint=false (identical)');
      return false;
    }
    final result = old.year != year ||
        old.month != month ||
        old.isPainting != isPainting ||
        !listEquals(old.cells, cells);
    debugPrint('[MiniCalPaint] shouldRepaint=$result');
    return result;
  }

  static double totalHeight(int rowCount) {
    return kHeaderH + kHeaderGap + rowCount * (kCellH + kRowSpacing) - kRowSpacing;
  }

  // ── Headers ───────────────────────────────────────────────────────────────

  void _paintHeaders(Canvas canvas, Size size, double cellW) {
    for (int col = 0; col < 7; col++) {
      final x = col * (cellW + kCellSpacingH);
      final tp = _headerPainters[col];
      tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, (kHeaderH - tp.height) / 2));
    }
  }

  // ── Cells ─────────────────────────────────────────────────────────────────

  void _paintCells(Canvas canvas, Size size, double cellW) {
    final topOffset = kHeaderH + kHeaderGap;
    for (int i = 0; i < daysInMonth; i++) {
      final cell = cells[i];
      final cellIdx = leadingEmpty + i;
      final row = cellIdx ~/ 7;
      final col = cellIdx % 7;
      final x = col * (cellW + kCellSpacingH);
      final y = topOffset + row * (kCellH + kRowSpacing);
      final rect = RRect.fromRectAndRadius(
        Rect.fromLTWH(x, y, cellW, kCellH),
        const Radius.circular(kCellRadius),
      );

      // Cell background
      _cellPaint.color = cell.hasCard
          ? (cell.cardVeilColor ?? const Color(0xFFF2F3F4))
          : (cell.hasEligibleCols ? const Color(0xFFF8F9FA) : const Color(0xFFF2F3F4));
      canvas.drawRRect(rect, _cellPaint);

      // Day number
      final dayStr = '${cell.day}';
      if (cell.isToday) {
        _paintTodayCircle(canvas, x, y, cellW, cell.isRedDay);
        _paintDayText(canvas, dayStr, x, y, cellW, Colors.white, FontWeight.w800, 1.0);
      } else {
        final Color textColor;
        if (cell.hasCard) {
          textColor = cell.cardTextColor ?? const Color(0xFF212529);
        } else if (cell.isRedDay) {
          textColor = const Color(0xFFFF6B6B);
        } else {
          textColor = const Color(0xFF212529);
        }
        final weight = (cell.hasCard || cell.isRedDay) ? FontWeight.w700 : FontWeight.w500;
        _paintDayText(canvas, dayStr, x, y, cellW, textColor, weight, 1.1);
      }

      // Chips (column pills)
      _paintChips(canvas, x, y, cellW, cell);

      // Card name at bottom
      if (cell.hasCard && cell.cardName.isNotEmpty) {
        _paintCardName(canvas, x, y, cellW, cell);
      }

      // Page indicator at bottom center
      if (cell.totalPages > 1) {
        _paintPageIndicator(canvas, x, y, cellW, cell);
      }
    }
  }

  void _paintTodayCircle(Canvas canvas, double x, double y, double cellW, bool isRedDay) {
    final center = Offset(x + cellW / 2, y + 4 + kTodayCircleR);
    _todayPaint.shader = ui.Gradient.linear(
      Offset(center.dx - kTodayCircleR, center.dy - kTodayCircleR),
      Offset(center.dx + kTodayCircleR, center.dy + kTodayCircleR),
      isRedDay
          ? const [Color(0xFFFF9500), Color(0xFFFF3B30)]
          : const [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
    );
    canvas.drawCircle(center, kTodayCircleR, _todayPaint);
    _todayPaint.shader = null;
  }

  void _paintDayText(Canvas canvas, String text, double x, double y,
      double cellW, Color color, FontWeight weight, double lineHeight) {
    _tp
      ..text = TextSpan(
        text: text,
        style: TextStyle(fontSize: 10, fontWeight: weight, color: color, height: lineHeight),
      )
      ..layout();
    _tp.paint(canvas, Offset(x + (cellW - _tp.width) / 2, y + 4 + (22 - _tp.height) / 2));
  }

  // ── Chips ─────────────────────────────────────────────────────────────────

  void _paintChips(Canvas canvas, double x, double y, double cellW, CellData cell) {
    if (cell.hasCard || cell.chips.isEmpty) return;
    final chipAreaTop = y + 4 + 22 + kChipGap; // below day number + initial gap
    final chipInset = 3.0;
    final chipW = cellW - chipInset * 2;
    for (int ci = 0; ci < cell.chips.length; ci++) {
      final chip = cell.chips[ci];
      final chipY = chipAreaTop + ci * (kChipH + kChipGap);
      final chipRect = RRect.fromRectAndRadius(
        Rect.fromLTWH(x + chipInset, chipY, chipW, kChipH),
        const Radius.circular(kChipRadius),
      );
      // Background
      _cellPaint.color = chip.isAssigned
          ? chip.color
          : Color.fromRGBO(chip.color.red, chip.color.green, chip.color.blue, 0.22);
      canvas.drawRRect(chipRect, _cellPaint);
      // Text
      _tp
        ..text = TextSpan(
          text: chip.name,
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: chip.isAssigned ? Colors.white : chip.color,
            height: 1.0,
          ),
        )
        ..ellipsis = '\u2026'
        ..layout(maxWidth: chipW - 8);
      _tp.paint(canvas, Offset(
        x + chipInset + (chipW - _tp.width) / 2,
        chipY + (kChipH - _tp.height) / 2,
      ));
      _tp.ellipsis = null; // reset for next use
    }
  }

  // ── Card name ─────────────────────────────────────────────────────────────

  void _paintCardName(Canvas canvas, double x, double y, double cellW, CellData cell) {
    _tp
      ..text = TextSpan(
        text: cell.cardName,
        style: TextStyle(
          fontSize: 7,
          fontWeight: FontWeight.w700,
          color: cell.cardTextColor ?? const Color(0xFF212529),
          height: 1.1,
        ),
      )
      ..ellipsis = '\u2026'
      ..layout(maxWidth: cellW - 6);
    _tp.paint(canvas, Offset(x + 3, y + kCellH - _tp.height - 3));
    _tp.ellipsis = null;
  }

  // ── Page indicator ────────────────────────────────────────────────────────

  void _paintPageIndicator(Canvas canvas, double x, double y, double cellW, CellData cell) {
    final text = '${cell.currentPage + 1}/${cell.totalPages}';
    _tp
      ..text = TextSpan(
        text: text,
        style: const TextStyle(
          fontSize: 7,
          fontWeight: FontWeight.w600,
          color: AppColors.textSecondary,
          height: 1.0,
        ),
      )
      ..layout();
    _tp.paint(canvas, Offset(x + (cellW - _tp.width) / 2, y + kCellH - _tp.height - 2));
  }
}
