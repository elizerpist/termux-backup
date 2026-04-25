# MiniCalendar CustomPaint Migration

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the widget-based `_WorkerMiniCalendar` + 28× `_DayCell` (672+ RenderObjects) with a single `CustomPaint` + `GestureDetector` (~2 RenderObjects).

**Architecture:** One `CustomPainter` draws the entire month grid (day headers, cell backgrounds, today gradient circle, day numbers, column pills, card names, page indicators) onto a single canvas. A wrapper `StatefulWidget` handles state (page per cell, painting mode) and a single `GestureDetector` resolves tap position → (row, col) → day → action (assign/unassign, page cycle, paint toggle). Data is pre-computed into a flat `List<_CellData>` struct before paint.

**Tech Stack:** Flutter `CustomPainter`, `TextPainter`, `GestureDetector`, existing `AppDatabase`, `DayCardColors`, `resolveColumnPrimaryColor`, `isHungarianHoliday`.

**IMPORTANT:** Do NOT run `flutter` commands (analyze, build, run). Only edit files. The user runs Flutter in a separate terminal.

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `lib/presentation/widgets/mini_calendar_painter.dart` | `MiniCalendarPainter` (CustomPainter) — pure paint, no state |
| Create | `lib/presentation/widgets/mini_calendar_canvas.dart` | `MiniCalendarCanvas` (StatefulWidget) — state + gesture + data prep |
| Modify | `lib/presentation/screens/worker_schedule_section.dart` | Replace `_WorkerMiniCalendar` + `_DayCell` usage with `MiniCalendarCanvas` |

---

## Data Structures

The painter needs a pre-computed flat data structure (no DB access in paint):

```dart
// In mini_calendar_painter.dart
import 'package:flutter/foundation.dart'; // for listEquals

class CellData {
  final int day;
  final String dateKey;
  final bool isToday;
  final bool isRedDay;     // Sunday or holiday
  final bool hasCard;
  final Color? cardVeilColor;
  final Color? cardTextColor;
  final String cardName;   // empty string when no card
  final bool hasEligibleCols;
  final List<ChipData> chips; // current page chips (max 3)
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
  int get hashCode => Object.hash(day, isToday, isRedDay, hasCard, cardName, totalPages, currentPage);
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
```

---

## Tasks

### Task 1: Create CellData/ChipData models + MiniCalendarPainter skeleton

**Files:**
- Create: `lib/presentation/widgets/mini_calendar_painter.dart`

- [ ] **Step 1: Create data models + painter class with layout constants**

```dart
// mini_calendar_painter.dart
import 'dart:ui' as ui;
import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';

// -- CellData and ChipData classes (as shown above) --

class MiniCalendarPainter extends CustomPainter {
  final int year;
  final int month;
  final int daysInMonth;
  final int leadingEmpty;
  final int rowCount;
  final List<CellData> cells; // length == daysInMonth
  final bool isPainting; // activeCardId != null

  // Layout constants matching current widget design
  static const double kCellH = 84.0;
  static const double kCellSpacingH = 3.0; // horizontal gap between cells
  static const double kRowSpacing = 3.0;   // vertical gap between rows
  static const double kHeaderH = 18.0;     // day header row height
  static const double kHeaderGap = 5.0;    // gap below headers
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

  @override
  void paint(Canvas canvas, Size size) {
    final cellW = (size.width - kCellSpacingH * 6) / 7;
    _paintHeaders(canvas, size, cellW);
    _paintCells(canvas, size, cellW);
  }

  @override
  bool shouldRepaint(covariant MiniCalendarPainter old) {
    return old.year != year || old.month != month || old.cells != cells || old.isPainting != isPainting;
  }

  /// Total height needed for this calendar.
  static double totalHeight(int rowCount) {
    return kHeaderH + kHeaderGap + rowCount * (kCellH + kRowSpacing) - kRowSpacing;
  }
}
```

- [ ] **Step 2: Commit**
```
feat: add MiniCalendarPainter skeleton with CellData models
```

---

### Task 2: Implement _paintHeaders

**Files:**
- Modify: `lib/presentation/widgets/mini_calendar_painter.dart`

- [ ] **Step 1: Add header painting with cached TextPainters**

```dart
  // Cached TextPainters for headers (created once, reused)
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

  void _paintHeaders(Canvas canvas, Size size, double cellW) {
    for (int col = 0; col < 7; col++) {
      final x = col * (cellW + kCellSpacingH);
      final tp = _headerPainters[col];
      tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, (kHeaderH - tp.height) / 2));
    }
  }
```

- [ ] **Step 2: Commit**
```
feat: paint day headers (H K Sz Cs P Szo V)
```

---

### Task 3: Implement _paintCells — backgrounds + day numbers

**Files:**
- Modify: `lib/presentation/widgets/mini_calendar_painter.dart`

- [ ] **Step 1: Add cell background + day number painting**

```dart
  final _cellPaint = Paint();
  final _todayPaint = Paint();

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

      // Day number — centered at top
      final dayStr = '${cell.day}';
      if (cell.isToday) {
        _paintTodayCircle(canvas, x, y, cellW, cell.isRedDay);
        _paintDayText(canvas, dayStr, x, y, cellW, Colors.white, FontWeight.w800, isToday: true);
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
        _paintDayText(canvas, dayStr, x, y, cellW, textColor, weight);
      }

      // Chips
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
    final center = Offset(x + cellW / 2, y + 4 + 11);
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

  void _paintDayText(Canvas canvas, String text, double x, double y, double cellW, Color color, FontWeight weight, {bool isToday = false}) {
    final tp = TextPainter(
      text: TextSpan(
        text: text,
        style: TextStyle(fontSize: 10, fontWeight: weight, color: color, height: isToday ? 1.0 : 1.1),
      ),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, y + 4 + (22 - tp.height) / 2));
  }
```

- [ ] **Step 2: Commit**
```
feat: paint cell backgrounds, today gradient circle, day numbers
```

---

### Task 4: Implement _paintChips + _paintCardName + _paintPageIndicator

**Files:**
- Modify: `lib/presentation/widgets/mini_calendar_painter.dart`

- [ ] **Step 1: Add chip, card name, and page indicator painting**

```dart
  void _paintChips(Canvas canvas, double x, double y, double cellW, CellData cell) {
    if (cell.hasCard || cell.chips.isEmpty) return;
    final chipAreaTop = y + 4 + 22 + kChipGap; // below day number + initial gap (matches widget margin-top)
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
      final tp = TextPainter(
        text: TextSpan(
          text: chip.name,
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: chip.isAssigned ? Colors.white : chip.color,
            height: 1.0,
          ),
        ),
        textDirection: ui.TextDirection.ltr,
        maxLines: 1,
        ellipsis: '\u2026',
      )..layout(maxWidth: chipW - 8);
      tp.paint(canvas, Offset(
        x + chipInset + (chipW - tp.width) / 2,
        chipY + (kChipH - tp.height) / 2,
      ));
    }
  }

  void _paintCardName(Canvas canvas, double x, double y, double cellW, CellData cell) {
    final tp = TextPainter(
      text: TextSpan(
        text: cell.cardName,
        style: TextStyle(
          fontSize: 7, fontWeight: FontWeight.w700,
          color: cell.cardTextColor ?? const Color(0xFF212529),
          height: 1.1,
        ),
      ),
      textDirection: ui.TextDirection.ltr,
      maxLines: 1,
      ellipsis: '\u2026',
    )..layout(maxWidth: cellW - 6);
    tp.paint(canvas, Offset(x + 3, y + kCellH - tp.height - 3));
  }

  void _paintPageIndicator(Canvas canvas, double x, double y, double cellW, CellData cell) {
    final text = '${cell.currentPage + 1}/${cell.totalPages}';
    final tp = TextPainter(
      text: TextSpan(
        text: text,
        style: const TextStyle(
          fontSize: 7, fontWeight: FontWeight.w600, color: AppColors.textSecondary, height: 1.0,
        ),
      ),
      textDirection: ui.TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, y + kCellH - tp.height - 2));
  }
```

- [ ] **Step 2: Commit**
```
feat: paint column chips, card names, page indicators
```

---

### Task 5: Create MiniCalendarCanvas wrapper widget

**Files:**
- Create: `lib/presentation/widgets/mini_calendar_canvas.dart`

- [ ] **Step 1: Create the StatefulWidget that prepares data + handles gestures**

This widget replaces `_WorkerMiniCalendar` + `_DayCell`. It:
1. Pre-computes `List<CellData>` from DB (same logic as old `_DayCell.build`)
2. Tracks per-cell page state (`Map<int, int>`)
3. Resolves tap → (day, chipIndex) → action
4. Wraps `CustomPaint` in `GestureDetector`

```dart
// mini_calendar_canvas.dart
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/day_card.dart';
import '../../core/utils/column_color_resolver.dart';
import '../../core/utils/hungarian_holidays.dart';
import '../../core/utils/debug_console.dart';
import 'mini_calendar_painter.dart';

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
```

Full state class with `_buildCells()`, `_handleTap()`, and `build()` — see Step 2.

- [ ] **Step 2: Implement _MiniCalendarCanvasState**

Key methods:
- `_buildCells()`: iterates 1..daysInMonth, computes CellData for each (same filtering logic as old `_DayCellState.build`)
- `_handleTap(Offset localPosition)`: resolves position → row/col → day → chipIndex or cell tap → calls DB methods
- `build()`: returns `SizedBox(height: computed) > GestureDetector > CustomPaint`

```dart
class _MiniCalendarCanvasState extends State<MiniCalendarCanvas> {
  final Map<int, int> _pages = {}; // day → current page

  // Cached today key
  String get _todayKey {
    final now = DateTime.now();
    return '${now.year.toString().padLeft(4, '0')}-'
        '${now.month.toString().padLeft(2, '0')}-'
        '${now.day.toString().padLeft(2, '0')}';
  }

  String _dk(int d) =>
      '${widget.year.toString().padLeft(4, '0')}-'
      '${widget.month.toString().padLeft(2, '0')}-'
      '${d.toString().padLeft(2, '0')}';

  // Store eligible columns per day for tap handling
  List<List<(ScheduleColumn, bool)>> _eligibleColsPerDay = [];

  List<CellData> _buildCells() {
    final sw = Stopwatch()..start();
    final db = AppDatabase.instance;
    final daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;
    final todayKey = _todayKey;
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
    DebugConsole.log('[MiniCalCanvas] _buildCells ${sw.elapsedMicroseconds}µs ($daysInMonth days)');
    return cells;
  }

  bool _isCompatible(ScheduleColumn col) {
    final req = <String>{};
    for (final b in col.blocks) {
      if (b.skillId != null) req.add(b.skillId!);
    }
    return req.isEmpty || req.every((id) => widget.worker.competencyIds.contains(id));
  }

  Future<void> _handleTap(Offset local) async {
    final daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;
    final leadingEmpty = DateTime(widget.year, widget.month, 1).weekday - 1;
    final cellW = (local.dx < 0) ? 0.0 : local.dx; // safety
    // Compute cell width from parent constraints (will be set in build)
    // For now, use stored width
    if (_lastSize == null) return;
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

    final chipAreaTop = topOffset + row * (MiniCalendarPainter.kCellH + MiniCalendarPainter.kRowSpacing) + 4 + 22 + MiniCalendarPainter.kChipGap;
    final chipInset = 3.0;
    final chipLeft = col * (cW + MiniCalendarPainter.kCellSpacingH) + chipInset;
    final chipRight = chipLeft + cW - chipInset * 2;
    final localY = local.dy;

    for (int ci = 0; ci < (pageEnd - pageStart); ci++) {
      final chipTop = chipAreaTop + ci * (MiniCalendarPainter.kChipH + MiniCalendarPainter.kChipGap);
      final chipBottom = chipTop + MiniCalendarPainter.kChipH;
      if (localY >= chipTop && localY <= chipBottom && local.dx >= chipLeft && local.dx <= chipRight) {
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

  Size? _lastSize;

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
```

- [ ] **Step 3: Commit**
```
feat: add MiniCalendarCanvas wrapper with data prep + tap handling
```

---

### Task 6: Wire up — replace _WorkerMiniCalendar with MiniCalendarCanvas

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

- [ ] **Step 1: Add import**

At top of file, add:
```dart
import '../widgets/mini_calendar_canvas.dart';
```

- [ ] **Step 2: Replace _WorkerMiniCalendar usage in _getExpandedContent()**

In `_getExpandedContent()` (~line 590), change:
```dart
_WorkerMiniCalendar(
  worker: widget.worker,
  year: widget.year,
  month: widget.month,
  activeCardId: _activeCardId,
),
```
to:
```dart
MiniCalendarCanvas(
  worker: widget.worker,
  year: widget.year,
  month: widget.month,
  activeCardId: _activeCardId,
),
```

- [ ] **Step 3: Delete old _WorkerMiniCalendar and _DayCell classes**

Remove the entire `_WorkerMiniCalendar` class (starts at `class _WorkerMiniCalendar extends StatelessWidget`) and the entire `_DayCell` + `_DayCellState` classes (starts at `class _DayCell extends StatefulWidget`) from `worker_schedule_section.dart`.

Also remove the `_todayKeyGlobal()` helper if no longer used elsewhere in the file.

- [ ] **Step 4: Clean up unused imports**

Remove these imports from `worker_schedule_section.dart` if they are no longer used:
- `day_schedule.dart` (if only used by _DayCell)
- `hungarian_holidays.dart` (moved to mini_calendar_canvas.dart)
- `column_color_resolver.dart` (moved to mini_calendar_canvas.dart)

Check each import — some may still be used by `_WorkerScheduleCard`.

- [ ] **Step 5: Commit**
```
feat: replace widget-based MiniCalendar with CustomPaint (672 RO → 2)
```

---

### Task 7: Performance verification + debug logs

**Files:**
- Modify: `lib/presentation/widgets/mini_calendar_canvas.dart`
- Modify: `lib/presentation/widgets/mini_calendar_painter.dart`

- [ ] **Step 1: Add paint timing to painter**

In `MiniCalendarPainter.paint()`:
```dart
@override
void paint(Canvas canvas, Size size) {
  final sw = Stopwatch()..start();
  final cellW = (size.width - kCellSpacingH * 6) / 7;
  _paintHeaders(canvas, size, cellW);
  _paintCells(canvas, size, cellW);
  // Log only if > 1ms (avoid spam)
  final us = sw.elapsedMicroseconds;
  if (us > 1000) {
    // Can't call DebugConsole from paint (not on UI thread for CanvasKit)
    // Use assert or debugPrint instead
    debugPrint('[MiniCalPaint] ${us}µs ($daysInMonth cells)');
  }
}
```

- [ ] **Step 2: Add shouldRepaint optimization**

```dart
@override
bool shouldRepaint(covariant MiniCalendarPainter old) {
  // Identity check first (fast path for cached widget)
  if (identical(old.cells, cells) && old.isPainting == isPainting) return false;
  return old.year != year || old.month != month
      || old.isPainting != isPainting
      || !listEquals(old.cells, cells);
}
```

Note: `listEquals` from `package:flutter/foundation.dart`. Works because `CellData` and `ChipData` have `==`/`hashCode` overrides (defined in Task 1).

- [ ] **Step 3: Commit**
```
feat: add paint timing + shouldRepaint optimization
```

---

## Summary

| Metric | Before | After |
|--------|--------|-------|
| RenderObjects (expanded) | ~672 (mini cal) | 2 (CustomPaint + GestureDetector) |
| Widget rebuilds per scroll | 28 DayCell.build() | 0 (shouldRepaint: false) |
| Tap resolution | 28 GestureDetectors | 1 GestureDetector + math |
| DB queries (build) | 28× getWorkerDayCard + column filter | Same queries, pre-computed once |
| Paint cost | N/A (widget layout) | ~200-500µs canvas draw |
