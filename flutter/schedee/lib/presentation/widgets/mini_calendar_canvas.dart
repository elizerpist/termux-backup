import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/day_card.dart';
import '../../core/utils/column_color_resolver.dart';
import '../../core/utils/hungarian_holidays.dart';
import '../../core/utils/debug_console.dart';
import 'mini_calendar_painter.dart';

// ── MiniCalendarCanvas ──────────────────────────────────────────────────────
//
// CustomPaint replacement for the old widget-based _WorkerMiniCalendar + _DayCell.
// Reduces ~672 RenderObjects → 2 (CustomPaint + GestureDetector).
// All DB access happens in _buildCells() (build phase), never in paint().

class MiniCalendarCanvas extends StatefulWidget {
  final Worker worker;
  final int year;
  final int month;
  final String? activeCardId;

  const MiniCalendarCanvas({
    super.key,
    required this.worker,
    required this.year,
    required this.month,
    required this.activeCardId,
  });

  @override
  State<MiniCalendarCanvas> createState() => _MiniCalendarCanvasState();
}

class _MiniCalendarCanvasState extends State<MiniCalendarCanvas> {
  final Map<int, int> _pages = {}; // day → current page

  // Store eligible columns per day for tap handling (parallel to cells list)
  List<List<(ScheduleColumn, bool)>> _eligibleColsPerDay = [];

  String _dk(int d) =>
      '${widget.year.toString().padLeft(4, '0')}-'
      '${widget.month.toString().padLeft(2, '0')}-'
      '${d.toString().padLeft(2, '0')}';

  // ── Data preparation ────────────────────────────────────────────────────

  List<CellData> _buildCells() {
    final sw = Stopwatch()..start();
    final db = AppDatabase.instance;
    final daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;
    final now = DateTime.now();
    final todayKey = '${now.year.toString().padLeft(4, '0')}-'
        '${now.month.toString().padLeft(2, '0')}-'
        '${now.day.toString().padLeft(2, '0')}';
    final wId = widget.worker.id;
    final cells = <CellData>[];
    _eligibleColsPerDay = [];

    for (int d = 1; d <= daysInMonth; d++) {
      final dk = _dk(d);
      final date = DateTime(widget.year, widget.month, d);
      final isSunday = date.weekday == DateTime.sunday;
      final isHoliday = isHungarianHoliday(widget.year, widget.month, d);
      final isRedDay = isSunday || isHoliday;
      final isToday = dk == todayKey;

      final dayCard = db.getWorkerDayCard(wId, dk);
      final hasCard = dayCard != null;
      final isRedCard = hasCard && dayCard.type == DayCardType.red;

      // Eligible columns (same logic as old _DayCellState)
      final cols = db.getDayColumns(dk);
      final eligible = <(ScheduleColumn, bool)>[];
      if (!isRedCard) {
        for (final col in cols) {
          final isAssignedToMe = col.assignedWorkerId == wId;
          if (!isAssignedToMe) {
            if (col.parentShiftId == null && col.blocks.isEmpty) continue;
            if (!_isCompatible(col)) continue;
            if (col.assignedWorkerId != null) continue;
          }
          eligible.add((col, isAssignedToMe));
        }
      }
      // If worker is assigned to any column, show only assigned
      if (eligible.any((e) => e.$2)) {
        eligible.removeWhere((e) => !e.$2);
      }
      _eligibleColsPerDay.add(eligible);

      // Paging
      final totalPages = eligible.isEmpty ? 1 : ((eligible.length + 2) ~/ 3);
      final page = (_pages[d] ?? 0).clamp(0, totalPages - 1);
      final pageStart = page * 3;
      final pageEnd = (pageStart + 3).clamp(0, eligible.length);
      final pageItems = eligible.sublist(pageStart, pageEnd);

      final chips = <ChipData>[];
      for (int ci = 0; ci < pageItems.length; ci++) {
        final (col, assigned) = pageItems[ci];
        chips.add(ChipData(
          columnId: col.id,
          name: resolveColumnName(col, index: pageStart + ci),
          color: resolveColumnPrimaryColor(col),
          isAssigned: assigned,
        ));
      }

      cells.add(CellData(
        day: d,
        dateKey: dk,
        isToday: isToday,
        isRedDay: isRedDay,
        hasCard: hasCard,
        cardVeilColor: hasCard ? DayCardColors.veil(dayCard.type, dayCard.colorSlot) : null,
        cardTextColor: hasCard ? DayCardColors.text(dayCard.type, dayCard.colorSlot) : null,
        cardName: hasCard ? dayCard.name : '',
        hasEligibleCols: eligible.isNotEmpty,
        chips: chips,
        totalPages: totalPages,
        currentPage: page,
      ));
    }
    DebugConsole.log('[MiniCalCanvas] _buildCells ${sw.elapsedMicroseconds}us ($daysInMonth days)');
    return cells;
  }

  bool _isCompatible(ScheduleColumn col) {
    final req = <String>{};
    for (final b in col.blocks) {
      if (b.skillId != null) req.add(b.skillId!);
    }
    return req.isEmpty || req.every((id) => widget.worker.competencyIds.contains(id));
  }

  // ── Tap handling ──────────────────────────────────────────────────────────

  Size? _lastSize;

  Future<void> _handleTap(Offset local) async {
    if (_lastSize == null) return;
    final daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;
    final leadingEmpty = DateTime(widget.year, widget.month, 1).weekday - 1;
    final w = _lastSize!.width;
    final cW = (w - MiniCalendarPainter.kCellSpacingH * 6) / 7;
    final topOffset = MiniCalendarPainter.kHeaderH + MiniCalendarPainter.kHeaderGap;

    final col = (local.dx / (cW + MiniCalendarPainter.kCellSpacingH)).floor().clamp(0, 6);
    final row = ((local.dy - topOffset) / (MiniCalendarPainter.kCellH + MiniCalendarPainter.kRowSpacing)).floor();
    if (row < 0) return; // tapped on headers

    final cellIdx = row * 7 + col;
    final day = cellIdx - leadingEmpty + 1;
    if (day < 1 || day > daysInMonth) return;

    final db = AppDatabase.instance;
    final dk = _dk(day);
    final isPainting = widget.activeCardId != null;

    // Painting mode: toggle day card
    if (isPainting) {
      await db.toggleWorkerDayCard(widget.worker.id, dk, widget.activeCardId!);
      return;
    }

    // Check if tapped on a chip
    final eligible = _eligibleColsPerDay[day - 1];
    final totalPages = eligible.isEmpty ? 1 : ((eligible.length + 2) ~/ 3);
    final page = (_pages[day] ?? 0).clamp(0, totalPages - 1);
    final pageStart = page * 3;
    final pageEnd = (pageStart + 3).clamp(0, eligible.length);

    final cellY = topOffset + row * (MiniCalendarPainter.kCellH + MiniCalendarPainter.kRowSpacing);
    final chipAreaTop = cellY + 4 + 22 + MiniCalendarPainter.kChipGap;
    final chipInset = 3.0;
    final chipLeft = col * (cW + MiniCalendarPainter.kCellSpacingH) + chipInset;
    final chipRight = chipLeft + cW - chipInset * 2;

    for (int ci = 0; ci < (pageEnd - pageStart); ci++) {
      final chipTop = chipAreaTop + ci * (MiniCalendarPainter.kChipH + MiniCalendarPainter.kChipGap);
      final chipBottom = chipTop + MiniCalendarPainter.kChipH;
      if (local.dy >= chipTop && local.dy <= chipBottom &&
          local.dx >= chipLeft && local.dx <= chipRight) {
        final (colObj, isAssigned) = eligible[pageStart + ci];
        if (isAssigned) {
          db.unassignWorkerFromScheduleColumn(dk, colObj.id);
        } else {
          db.assignWorkerToScheduleColumn(dk, colObj.id, widget.worker.id);
        }
        return;
      }
    }

    // No chip hit — page cycle
    if (totalPages > 1) {
      setState(() => _pages[day] = (page + 1) % totalPages);
    }
  }

  // ── Build ─────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;
    final leadingEmpty = DateTime(widget.year, widget.month, 1).weekday - 1;
    final rowCount = ((leadingEmpty + daysInMonth + 6) ~/ 7);
    final cells = _buildCells();
    final height = MiniCalendarPainter.totalHeight(rowCount);

    return Padding(
      padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
      child: LayoutBuilder(builder: (context, constraints) {
        _lastSize = Size(constraints.maxWidth, height);
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapUp: (details) async => _handleTap(details.localPosition),
          child: CustomPaint(
            size: Size(constraints.maxWidth, height),
            painter: MiniCalendarPainter(
              year: widget.year,
              month: widget.month,
              daysInMonth: daysInMonth,
              leadingEmpty: leadingEmpty,
              rowCount: rowCount,
              cells: cells,
              isPainting: widget.activeCardId != null,
            ),
          ),
        );
      }),
    );
  }
}
