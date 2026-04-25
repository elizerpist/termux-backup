# Calendar Grid Multi-Mode Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Calendar grid napcellái 4 nézeti módot támogatnak (dots+events, heatmap, unit pills, mini bars) pull-down gesztussal válthatók, cell ripple átmenettel, paginggel és double-tap fast card támogatással.

**Architecture:** A calendar_grid.dart CustomPaint rendszere kibővül 4 renderelési móddal. Új pull-down gesture handler + animált pill widget. A mode state a MainScreen-ben él, minden cella ugyanazt a módot mutatja. A cell ripple egy overlay AnimatedWidget ami a mode váltáskor a cellákon végighalad.

**Tech Stack:** Flutter/Dart, CustomPaint, AnimationController, ValueNotifier, existing calendar_grid.dart + month_carousel.dart

**Spec:** `docs/superpowers/specs/2026-03-14-calendar-grid-multimode-design.md`
**Roster ref:** `~/androidapps/roster/src/components/PullModeIndicator.js`, `CalendarCarousel.js`

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/presentation/widgets/pull_mode_indicator.dart` | Animált pill widget (CustomPaint path stroke + fill) |
| `lib/presentation/widgets/cell_ripple_overlay.dart` | Cell ripple átmenet overlay |
| `lib/core/utils/calendar_mode.dart` | CalendarMode enum + mode data calculator |

### Modified files
| File | Changes |
|------|---------|
| `lib/presentation/widgets/calendar_grid.dart` | 4 renderelési mód a CustomPaint-ben, paging state, double-tap handler |
| `lib/presentation/widgets/month_carousel.dart` | Pull gesture passthrough, mode prop |
| `lib/main.dart` | CalendarMode state, pull handler, mode cycle logic |

---

## Chunk 1: Mode Rendszer Alapok

### Task 1: CalendarMode enum + data calculator

**Files:**
- Create: `lib/core/utils/calendar_mode.dart`

- [ ] **Step 1:** CalendarMode enum és a módokhoz tartozó adat-számítás:

```dart
import '../database/app_database.dart';
import '../models/day_schedule.dart';
import 'column_color_resolver.dart';

enum CalendarMode { dotsEvents, heatmap, unitPills, miniBars }

extension CalendarModeExt on CalendarMode {
  CalendarMode get next => CalendarMode.values[(index + 1) % CalendarMode.values.length];

  String get displayName {
    switch (this) {
      case CalendarMode.dotsEvents: return 'Dots';
      case CalendarMode.heatmap: return 'Heatmap';
      case CalendarMode.unitPills: return 'Pills';
      case CalendarMode.miniBars: return 'Bars';
    }
  }
}

/// Heatmap data for a day
class HeatmapData {
  final int totalCols;
  final int filledCols;
  double get ratio => totalCols == 0 ? 0 : filledCols / totalCols;

  const HeatmapData(this.totalCols, this.filledCols);
}

/// Unit pill data
class UnitPillData {
  final String name;
  final int colorSlot;
  final int totalCols;
  final int filledCols;
  double get ratio => totalCols == 0 ? 0 : filledCols / totalCols;

  const UnitPillData(this.name, this.colorSlot, this.totalCols, this.filledCols);
}

/// Mini bar data per column
class MiniBarData {
  final int colorSlot;
  final int? customColorSlot;
  final bool filled;

  const MiniBarData(this.colorSlot, this.customColorSlot, this.filled);
}

/// Calculate mode data for a given day
class CalendarModeCalculator {
  static HeatmapData getHeatmap(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    final filled = cols.where((c) => c.assignedWorkerId != null).length;
    return HeatmapData(cols.length, filled);
  }

  static List<UnitPillData> getUnitPills(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    // Group by parentShiftId (null = standalone)
    final groups = <String?, List<ScheduleColumn>>{};
    for (final c in cols) {
      groups.putIfAbsent(c.parentShiftId ?? c.id, () => []).add(c);
    }

    final db = AppDatabase.instance;
    return groups.entries.map((e) {
      final unitCols = e.value;
      final filled = unitCols.where((c) => c.assignedWorkerId != null).length;
      // Determine name + color from first column's first block
      String name = '';
      int colorSlot = 0;
      if (e.key != null && db.shifts.any((s) => s.id == e.key)) {
        final shift = db.shifts.firstWhere((s) => s.id == e.key);
        name = shift.name;
        colorSlot = shift.colorSlot;
      } else if (unitCols.isNotEmpty && unitCols.first.blocks.isNotEmpty) {
        name = unitCols.first.blocks.first.name;
        colorSlot = unitCols.first.blocks.first.colorSlot;
      }
      return UnitPillData(name, colorSlot, unitCols.length, filled);
    }).toList();
  }

  static List<MiniBarData> getMiniBars(String dateKey) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    return cols.map((c) => MiniBarData(
      c.blocks.isNotEmpty ? c.blocks.first.colorSlot : 0,
      c.customColorSlot,
      c.assignedWorkerId != null,
    )).toList();
  }
}
```

- [ ] **Step 2:** Commit

---

### Task 2: calendar_grid.dart — mode prop + 4 renderelő

**Files:**
- Modify: `lib/presentation/widgets/calendar_grid.dart`

- [ ] **Step 1:** Import calendar_mode.dart: `import '../../core/utils/calendar_mode.dart';`

- [ ] **Step 2:** CalendarGrid widget-hez `calendarMode` parameter:

```dart
final CalendarMode calendarMode;
// Constructor: this.calendarMode = CalendarMode.dotsEvents,
```

- [ ] **Step 3:** A CustomPaint painter-ben (vagy az overlay builder-ben) mode-alapú renderelés. A jelenlegi dot-rajzolás a `_CalendarPainter.paint()`-ben van. A mode-ok egymást kizáróak:

READ a teljes calendar_grid.dart-ot, find the `_CalendarPainter` class, és a `paint()` method-ban a dot rendering részt. A jelenlegi kód a cellák alján rajzol pöttyöket.

**Megközelítés:** A `paint()` method-ban az aktuális mode alapján különböző rajzolás:

```dart
switch (calendarMode) {
  case CalendarMode.dotsEvents:
    _paintDots(canvas, ...);  // jelenlegi logika
    break;
  case CalendarMode.heatmap:
    _paintHeatmap(canvas, ...);
    break;
  case CalendarMode.unitPills:
    _paintUnitPills(canvas, ...);
    break;
  case CalendarMode.miniBars:
    _paintMiniBars(canvas, ...);
    break;
}
```

- [ ] **Step 4:** `_paintHeatmap()` — háttérszín + "3/5" badge:

```dart
void _paintHeatmap(Canvas canvas, ...) {
  for (each day cell) {
    final data = CalendarModeCalculator.getHeatmap(dateKey);
    if (data.totalCols == 0) continue;
    // Background color
    Color bgColor;
    if (data.ratio >= 0.8) bgColor = Color(0xFF50b060);
    else if (data.ratio >= 0.4) bgColor = Color(0xFFe8a040);
    else bgColor = Color(0xFFe06040);

    canvas.drawRRect(cellRect, Paint()..color = bgColor.withOpacity(0.2));
    // Badge text "3/5"
    _drawText(canvas, '${data.filledCols}/${data.totalCols}', badgePos, badgeColor);
  }
}
```

- [ ] **Step 5:** `_paintUnitPills()` — progress bar pillek:

```dart
void _paintUnitPills(Canvas canvas, ...) {
  for (each day cell) {
    final pills = CalendarModeCalculator.getUnitPills(dateKey);
    // Max pills per page based on cell height
    final maxPillsPerPage = ((cellH - 18) / 10).floor();  // 8px pill + 2px gap
    final page = _pagingState[dateKey] ?? 0;
    final totalPages = (pills.length / maxPillsPerPage).ceil();
    final visiblePills = pills.skip(page * maxPillsPerPage).take(maxPillsPerPage);

    for (final pill in visiblePills) {
      // Background (semi-transparent or grey)
      // Fill (progress bar width = ratio)
      // Name text
    }
    // Page indicator "1/2" if totalPages > 1
    if (totalPages > 1) {
      _drawText(canvas, '${page + 1}/$totalPages', ...);
    }
  }
}
```

- [ ] **Step 6:** `_paintMiniBars()` — oszlop barok:

```dart
void _paintMiniBars(Canvas canvas, ...) {
  for (each day cell) {
    final bars = CalendarModeCalculator.getMiniBars(dateKey);
    final barW = max((cellW - 8) / max(bars.length, 1), 3.0);
    for (int i = 0; i < bars.length; i++) {
      final bar = bars[i];
      final color = bar.customColorSlot != null
          ? getColumnGradient(bar.customColorSlot!)[0]
          : getSkillGradient(bar.colorSlot)[0];
      final barH = bar.filled ? (cellH - 18) : 3.0;
      // Draw bar (bottom-aligned)
      // If !filled: dashed border
    }
  }
}
```

- [ ] **Step 7:** A `shouldRepaint()` bővítés: ha `calendarMode` változik → repaint.

- [ ] **Step 8:** Commit

---

### Task 3: Paging state + tap = page cycle

**Files:**
- Modify: `lib/presentation/widgets/calendar_grid.dart`

- [ ] **Step 1:** Paging state a CalendarGrid-ben:

```dart
final Map<String, int> _pagingState = {};
```

- [ ] **Step 2:** A meglévő tap handler-ben (pointer up, ami jelenleg `onDayTap`-et hív) cserélni:
- **Single tap** → page cycle (ha van több oldal)
- **Double tap** → fast card

A double-tap detection:
```dart
String? _lastTapDateKey;
DateTime? _lastTapTime;

void _handleTap(String dateKey) {
  final now = DateTime.now();
  if (_lastTapDateKey == dateKey &&
      _lastTapTime != null &&
      now.difference(_lastTapTime!).inMilliseconds < 250) {
    // DOUBLE TAP → fast card
    _lastTapDateKey = null;
    _lastTapTime = null;
    widget.onDayDoubleTap?.call(dateKey);
  } else {
    // SINGLE TAP (delayed) → page cycle
    _lastTapDateKey = dateKey;
    _lastTapTime = now;
    Future.delayed(const Duration(milliseconds: 260), () {
      if (_lastTapDateKey == dateKey) {
        _cyclePage(dateKey);
        _lastTapDateKey = null;
      }
    });
  }
}

void _cyclePage(String dateKey) {
  final current = _pagingState[dateKey] ?? 0;
  // Calculate max pages for current mode
  setState(() {
    _pagingState[dateKey] = current + 1;  // wraps in paint
  });
}
```

- [ ] **Step 3:** `onDayDoubleTap` callback hozzáadása a CalendarGrid-hez (a meglévő `onDayTap` mellett/helyett)

- [ ] **Step 4:** month_carousel.dart — passthrough `onDayDoubleTap`

- [ ] **Step 5:** main.dart — a korábbi `onDayTap` átnevezése `onDayDoubleTap`-ra (mert a fast card double-tap-re nyílik):

```dart
onDayDoubleTap: (dateKey) {
  setState(() {
    _fastCardDateKey = _fastCardDateKey == dateKey ? null : dateKey;
  });
},
```

- [ ] **Step 6:** Commit

---

## Chunk 2: Pull-Down Gesture + Pill Animáció

### Task 4: Pull mode indicator widget

**Files:**
- Create: `lib/presentation/widgets/pull_mode_indicator.dart`

- [ ] **Step 1:** Animált pill CustomPaint widget:

```dart
import 'package:flutter/material.dart';
import 'dart:math';
import '../../core/utils/calendar_mode.dart';

class PullModeIndicator extends StatelessWidget {
  final double pullProgress;  // 0.0 → 1.0 (normalized to PULL_TRIGGER)
  final double extraPhase;    // 0.0 → 1.0 (beyond trigger to max)
  final CalendarMode nextMode;

  const PullModeIndicator({
    super.key,
    required this.pullProgress,
    required this.extraPhase,
    required this.nextMode,
  });

  static const double pillW = 80;
  static const double pillH = 30;
  static const double pillR = 15;
  static const double strokeW = 3;

  @override
  Widget build(BuildContext context) {
    final opacity = (pullProgress * 1.6).clamp(0.0, 1.0);
    final scale = 1.0 + extraPhase * 0.35;
    final activated = pullProgress > 0.95;
    final textColor = activated ? Colors.white : const Color(0xFF29ABE2);

    return Opacity(
      opacity: opacity,
      child: Transform.scale(
        scale: scale,
        child: SizedBox(
          width: pillW,
          height: pillH,
          child: Stack(
            children: [
              // Stroke path drawing
              CustomPaint(
                size: Size(pillW, pillH),
                painter: _PillStrokePainter(
                  progress: pullProgress,
                  activated: activated,
                ),
              ),
              // Fill (activated)
              if (activated)
                Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(pillR),
                    gradient: const LinearGradient(
                      colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                    ),
                  ),
                ),
              // Text
              Center(
                child: Text(
                  nextMode.displayName,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: textColor,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PillStrokePainter extends CustomPainter {
  final double progress;
  final bool activated;

  _PillStrokePainter({required this.progress, required this.activated});

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0 || activated) return;

    final path = Path();
    final r = PullModeIndicator.pillR;
    final w = size.width;
    final h = size.height;

    // Full pill path
    path.moveTo(w / 2, h);
    path.lineTo(w - r, h);
    path.arcToPoint(Offset(w, h - r), radius: Radius.circular(r));
    path.lineTo(w, r);
    path.arcToPoint(Offset(w - r, 0), radius: Radius.circular(r));
    path.lineTo(r, 0);
    path.arcToPoint(Offset(0, r), radius: Radius.circular(r));
    path.lineTo(0, h - r);
    path.arcToPoint(Offset(r, h), radius: Radius.circular(r));
    path.lineTo(w / 2, h);

    // Draw partial path based on progress
    final metrics = path.computeMetrics().first;
    final drawLength = metrics.length * progress;
    final extractedPath = metrics.extractPath(0, drawLength);

    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = PullModeIndicator.strokeW
      ..strokeCap = StrokeCap.round
      ..shader = const LinearGradient(
        colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
      ).createShader(Rect.fromLTWH(0, 0, w, h));

    canvas.drawPath(extractedPath, paint);
  }

  @override
  bool shouldRepaint(covariant _PillStrokePainter old) =>
      progress != old.progress || activated != old.activated;
}
```

- [ ] **Step 2:** Commit

---

### Task 5: Pull gesture handler a month_carousel.dart-ban

**Files:**
- Modify: `lib/presentation/widgets/month_carousel.dart`
- Modify: `lib/main.dart`

- [ ] **Step 1:** month_carousel.dart — pull state + gesture:

A MonthCarousel-ban a vertical pull kezelés. Hozzáadni:

```dart
// Props:
final ValueChanged<double>? onPullUpdate;  // 0.0 → PULL_VISUAL_MAX
final VoidCallback? onPullTriggered;
final VoidCallback? onPullCancelled;
```

A meglévő PageView köré egy GestureDetector/Listener ami a vertical pan-t kezeli:
- `onVerticalDragUpdate`: ha lefelé húzza és <20px horizontálisan → pullDistance növelés
- `onVerticalDragEnd`: ha pullDistance ≥ 54 → onPullTriggered, egyébként onPullCancelled
- A horizontal swipe (>20px) nem interferál (a PageView kezeli)

- [ ] **Step 2:** main.dart — pull state:

```dart
double _pullDistance = 0.0;
bool _isPulling = false;

// MonthCarousel props:
onPullUpdate: (distance) => setState(() => _pullDistance = distance),
onPullTriggered: () {
  setState(() {
    _calendarMode = _calendarMode.next;
    _pullDistance = 0;
    _isPulling = false;
    _triggerCellRipple();
  });
},
onPullCancelled: () => setState(() { _pullDistance = 0; _isPulling = false; }),
```

- [ ] **Step 3:** main.dart — PullModeIndicator a Stack-ben:

```dart
// Between HeaderCard and calendar content:
if (_pullDistance > 0)
  Positioned(
    top: /* headerCard bottom */ + 10,
    left: 0, right: 0,
    child: Center(
      child: PullModeIndicator(
        pullProgress: (_pullDistance / 54.0).clamp(0.0, 1.0),
        extraPhase: ((_pullDistance - 54.0) / 27.0).clamp(0.0, 1.0),
        nextMode: _calendarMode.next,
      ),
    ),
  ),
```

- [ ] **Step 4:** A calendar grid translateY a pull közben:

```dart
Transform.translate(
  offset: Offset(0, _pullDistance),
  child: MonthCarousel(...),
)
```

- [ ] **Step 5:** CalendarMode state + passthrough to CalendarGrid:

```dart
CalendarMode _calendarMode = CalendarMode.dotsEvents;

// MonthCarousel → CalendarGrid → calendarMode: _calendarMode
```

- [ ] **Step 6:** Commit

---

## Chunk 3: Cell Ripple Átmenet

### Task 6: Cell ripple overlay

**Files:**
- Create: `lib/presentation/widgets/cell_ripple_overlay.dart`

- [ ] **Step 1:** Ripple overlay widget:

```dart
import 'package:flutter/material.dart';

class CellRippleOverlay extends StatefulWidget {
  final int rows;
  final int cols;
  final VoidCallback onComplete;

  const CellRippleOverlay({
    super.key,
    this.rows = 6,
    this.cols = 7,
    required this.onComplete,
  });

  @override
  State<CellRippleOverlay> createState() => _CellRippleOverlayState();
}

class _CellRippleOverlayState extends State<CellRippleOverlay>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 400),
    )..forward().then((_) => widget.onComplete());
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (context, _) {
        return CustomPaint(
          size: Size.infinite,
          painter: _RipplePainter(
            progress: _ctrl.value,
            rows: widget.rows,
            cols: widget.cols,
          ),
        );
      },
    );
  }
}

class _RipplePainter extends CustomPainter {
  final double progress;
  final int rows, cols;

  _RipplePainter({required this.progress, required this.rows, required this.cols});

  @override
  void paint(Canvas canvas, Size size) {
    final cellW = size.width / cols;
    final cellH = size.height / rows;
    final maxDist = (rows - 1 + cols - 1).toDouble();

    for (int r = 0; r < rows; r++) {
      for (int c = 0; c < cols; c++) {
        final dist = (r + c) / maxDist;  // Manhattan distance normalized
        final cellProgress = ((progress - dist) * 3.0).clamp(0.0, 1.0);

        if (cellProgress > 0 && cellProgress < 1) {
          // Flash highlight
          final opacity = (1.0 - (cellProgress - 0.5).abs() * 2.0).clamp(0.0, 0.3);
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(c * cellW + 1.5, r * cellH + 1.5, cellW - 3, cellH - 3),
              const Radius.circular(8),
            ),
            Paint()..color = const Color(0xFF2ECDC4).withOpacity(opacity),
          );
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _RipplePainter old) => progress != old.progress;
}
```

- [ ] **Step 2:** main.dart — ripple trigger:

```dart
bool _showRipple = false;

void _triggerCellRipple() {
  setState(() => _showRipple = true);
}

// In Stack:
if (_showRipple)
  Positioned.fill(
    child: CellRippleOverlay(
      onComplete: () => setState(() => _showRipple = false),
    ),
  ),
```

- [ ] **Step 3:** Commit

---

## Összefoglaló

| Task | Chunk | Leírás | Függőség |
|------|-------|--------|----------|
| 1 | Alapok | CalendarMode enum + data calculators | — |
| 2 | Alapok | calendar_grid.dart 4 renderelő mód | 1 |
| 3 | Alapok | Paging + double-tap (tap=page, doubletap=fast card) | 2 |
| 4 | Pull | PullModeIndicator pill widget (CustomPaint) | 1 |
| 5 | Pull | Pull gesture handler + main.dart integration | 4, 2 |
| 6 | Ripple | Cell ripple overlay + trigger | 5 |
