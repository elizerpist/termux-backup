# Fast Column Assignment Card Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Naptár cellára tap → gyors oszlop-hozzárendelő kártya jelenik meg (shift-enként lapozható, progress bar oszlopokkal, worker drag target slotokkal).

**Architecture:** Új widget (`FastColumnCard`) ami a calendar grid-re overlay-ként jelenik meg. Pozíció dinamikus (felső cella → alulra, alsó cella → felülre). Shift-ek oldalazhatók chevronokkal. Oszlopok fix szélességű progress barok skill sub-barokkal. Worker slotok drag targetek a bottom card-ról.

**Tech Stack:** Flutter/Dart, existing DaySchedule model, slot_manager colors, column_color_resolver

**Ref screenshot:** A "Nappal" kártya a naptárban (Screenshot_20260314-071609.png)

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/presentation/widgets/fast_column_card.dart` | Fast assignment kártya widget (teljes implementáció) |

### Modified files
| File | Changes |
|------|---------|
| `lib/main.dart` | Tap handler hozzáadása (jelenleg csak long-press van) |
| `lib/presentation/widgets/calendar_grid.dart` | onDayTap callback propagálás |

---

## Chunk 1: Fast Column Card Widget

### Task 1: FastColumnCard — alap struktúra és pozícionálás

**Files:**
- Create: `lib/presentation/widgets/fast_column_card.dart`

- [ ] **Step 1:** Alap widget létrehozása:

```dart
import 'package:flutter/material.dart';
import 'dart:math';
import '../../core/database/app_database.dart';
import '../../core/models/day_schedule.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/column_color_resolver.dart';

const int _kMaxVisibleCols = 7;
const double _kColBarWidth = 36.0;
const double _kColBarGap = 4.0;
const double _kCardPadding = 12.0;
const double _kWorkerSlotSize = 32.0;
const double _kBarAreaHeight = 120.0;

class FastColumnCard extends StatefulWidget {
  final String dateKey;
  final bool showAbove; // true = card above tap point, false = below
  final VoidCallback onClose;
  final VoidCallback onChanged;

  const FastColumnCard({
    super.key,
    required this.dateKey,
    required this.showAbove,
    required this.onClose,
    required this.onChanged,
  });

  @override
  State<FastColumnCard> createState() => _FastColumnCardState();
}

class _FastColumnCardState extends State<FastColumnCard> {
  int _currentPageIndex = 0;

  /// Group columns into pages: each shift = 1 page, standalone = "Egyéb" page
  List<_CardPage> _buildPages() {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null || schedule.columns.isEmpty) return [];

    final groups = <String?, List<ScheduleColumn>>{};
    for (final col in schedule.columns) {
      groups.putIfAbsent(col.parentShiftId, () => []).add(col);
    }

    final pages = <_CardPage>[];
    final db = AppDatabase.instance;

    for (final entry in groups.entries) {
      final shiftId = entry.key;
      final cols = entry.value;
      final name = shiftId != null
          ? db.shifts.where((s) => s.id == shiftId).firstOrNull?.name ?? 'Shift'
          : 'Egyéb';
      pages.add(_CardPage(name: name, shiftId: shiftId, columns: cols));
    }

    return pages;
  }

  @override
  Widget build(BuildContext context) {
    final pages = _buildPages();
    if (pages.isEmpty) return const SizedBox();

    if (_currentPageIndex >= pages.length) _currentPageIndex = 0;
    final page = pages[_currentPageIndex];

    return Material(
      color: Colors.transparent,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 8),
        decoration: BoxDecoration(
          color: AppColors.surface,
          borderRadius: BorderRadius.circular(14),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.15),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Header with chevrons + shift name
            _CardHeader(
              title: page.name,
              canGoLeft: _currentPageIndex > 0,
              canGoRight: _currentPageIndex < pages.length - 1,
              onLeft: () => setState(() => _currentPageIndex--),
              onRight: () => setState(() => _currentPageIndex++),
              pageIndicator: '${_currentPageIndex + 1}/${pages.length}',
            ),
            // Column bars area
            _ColumnBarsArea(
              columns: page.columns,
              dateKey: widget.dateKey,
            ),
            // Worker slots row
            _WorkerSlotsRow(
              columns: page.columns,
              dateKey: widget.dateKey,
              onChanged: () {
                widget.onChanged();
                setState(() {});
              },
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }
}

class _CardPage {
  final String name;
  final String? shiftId;
  final List<ScheduleColumn> columns;
  const _CardPage({required this.name, this.shiftId, required this.columns});
}
```

- [ ] **Step 2:** Commit

---

### Task 2: _CardHeader — shift név + chevron navigáció

**Files:**
- Modify: `lib/presentation/widgets/fast_column_card.dart`

- [ ] **Step 1:** Header widget:

```dart
class _CardHeader extends StatelessWidget {
  final String title;
  final bool canGoLeft;
  final bool canGoRight;
  final VoidCallback onLeft;
  final VoidCallback onRight;
  final String pageIndicator;

  const _CardHeader({
    required this.title,
    required this.canGoLeft,
    required this.canGoRight,
    required this.onLeft,
    required this.onRight,
    required this.pageIndicator,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 36,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(color: AppColors.border, width: 0.5),
        ),
      ),
      child: Row(
        children: [
          // Left chevron
          GestureDetector(
            onTap: canGoLeft ? onLeft : null,
            child: Icon(Icons.chevron_left, size: 20,
              color: canGoLeft ? AppColors.text : AppColors.textSecondary.withValues(alpha: 0.3)),
          ),
          // Title
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Text(title,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.text),
                  textAlign: TextAlign.center,
                ),
                Text(pageIndicator,
                  style: TextStyle(fontSize: 9, color: AppColors.textSecondary),
                  textAlign: TextAlign.center,
                ),
              ],
            ),
          ),
          // Right chevron
          GestureDetector(
            onTap: canGoRight ? onRight : null,
            child: Icon(Icons.chevron_right, size: 20,
              color: canGoRight ? AppColors.text : AppColors.textSecondary.withValues(alpha: 0.3)),
          ),
        ],
      ),
    );
  }
}
```

- [ ] **Step 2:** Commit

---

### Task 3: _ColumnBarsArea — progress bar oszlopok skill sub-barokkal

**Files:**
- Modify: `lib/presentation/widgets/fast_column_card.dart`

- [ ] **Step 1:** Progress bar logika:
- 100% = az összes oszlop közül a legkorábbi start-tól a legkésőbbi end-ig terjedő tartomány
- Minden oszlop skill blokkjai arányosan helyezkednek el ezen belül
- Kitöltött rész = skill szín, üres rész = szürke háttér

```dart
class _ColumnBarsArea extends StatelessWidget {
  final List<ScheduleColumn> columns;
  final String dateKey;

  const _ColumnBarsArea({required this.columns, required this.dateKey});

  @override
  Widget build(BuildContext context) {
    if (columns.isEmpty) return const SizedBox(height: _kBarAreaHeight);

    // Calculate global time range (100% = full range)
    int globalMin = 24 * 60, globalMax = 0;
    for (final col in columns) {
      for (final b in col.blocks) {
        if (b.startMins < globalMin) globalMin = b.startMins;
        if (b.endMins > globalMax) globalMax = b.endMins;
      }
    }
    if (globalMin >= globalMax) return const SizedBox(height: _kBarAreaHeight);

    final totalMins = globalMax - globalMin;

    return Container(
      height: _kBarAreaHeight,
      padding: const EdgeInsets.symmetric(horizontal: _kCardPadding, vertical: 6),
      child: columns.length <= _kMaxVisibleCols
          ? Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: columns.map((col) =>
                _ColumnBar(col: col, globalMin: globalMin, totalMins: totalMins)
              ).toList(),
            )
          : SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: columns.map((col) =>
                  _ColumnBar(col: col, globalMin: globalMin, totalMins: totalMins)
                ).toList(),
              ),
            ),
    );
  }
}

class _ColumnBar extends StatelessWidget {
  final ScheduleColumn col;
  final int globalMin;
  final int totalMins;

  const _ColumnBar({required this.col, required this.globalMin, required this.totalMins});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: _kColBarWidth,
      margin: const EdgeInsets.symmetric(horizontal: _kColBarGap / 2),
      decoration: BoxDecoration(
        color: Colors.grey.withValues(alpha: 0.15),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Stack(
        children: [
          // Skill sub-bars (colored portions)
          ...col.blocks.map((block) {
            final topFraction = (block.startMins - globalMin) / totalMins;
            final heightFraction = (block.endMins - block.startMins) / totalMins;
            final colors = getSkillGradient(block.colorSlot);

            return Positioned(
              top: topFraction * _kBarAreaHeight * 0.85,  // 85% of area for bars
              height: max(heightFraction * _kBarAreaHeight * 0.85, 4.0),
              left: 1,
              right: 1,
              child: Container(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: colors,
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                  ),
                  borderRadius: BorderRadius.circular(4),
                ),
                alignment: Alignment.bottomLeft,
                padding: const EdgeInsets.all(2),
                child: Text(
                  block.name,
                  style: const TextStyle(fontSize: 6, color: Colors.white, fontWeight: FontWeight.w600),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            );
          }),
          // Column name at top (if custom)
          if (col.name.isNotEmpty)
            Positioned(
              top: 0, left: 0, right: 0,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 1),
                child: Text(col.name,
                  style: const TextStyle(fontSize: 5, color: AppColors.textSecondary, fontWeight: FontWeight.w600),
                  textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis,
                ),
              ),
            ),
        ],
      ),
    );
  }
}
```

- [ ] **Step 2:** Commit

---

### Task 4: _WorkerSlotsRow — drag target slotok

**Files:**
- Modify: `lib/presentation/widgets/fast_column_card.dart`

- [ ] **Step 1:** Worker slot sor alul, minden oszlophoz egy DragTarget<String>:

```dart
class _WorkerSlotsRow extends StatelessWidget {
  final List<ScheduleColumn> columns;
  final String dateKey;
  final VoidCallback onChanged;

  const _WorkerSlotsRow({
    required this.columns,
    required this.dateKey,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    return Container(
      height: _kWorkerSlotSize + 4,
      padding: const EdgeInsets.symmetric(horizontal: _kCardPadding),
      child: columns.length <= _kMaxVisibleCols
          ? Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: columns.map((col) =>
                _WorkerSlot(col: col, dateKey: dateKey, db: db, onChanged: onChanged)
              ).toList(),
            )
          : SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: columns.map((col) =>
                  _WorkerSlot(col: col, dateKey: dateKey, db: db, onChanged: onChanged)
                ).toList(),
              ),
            ),
    );
  }
}

class _WorkerSlot extends StatelessWidget {
  final ScheduleColumn col;
  final String dateKey;
  final AppDatabase db;
  final VoidCallback onChanged;

  const _WorkerSlot({
    required this.col,
    required this.dateKey,
    required this.db,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final worker = col.assignedWorkerId != null
        ? db.getWorkerById(col.assignedWorkerId!)
        : null;

    return DragTarget<String>(
      onWillAcceptWithDetails: (d) => col.assignedWorkerId == null,
      onAcceptWithDetails: (d) {
        db.assignWorkerToScheduleColumn(dateKey, col.id, d.data)
            .then((_) => onChanged());
      },
      builder: (_, candidates, rejected) {
        final hovering = candidates.isNotEmpty;

        return Container(
          width: _kColBarWidth,
          height: _kWorkerSlotSize,
          margin: const EdgeInsets.symmetric(horizontal: _kColBarGap / 2),
          child: worker != null
              ? _buildAssignedWorker(worker)
              : _buildEmptySlot(hovering),
        );
      },
    );
  }

  Widget _buildAssignedWorker(dynamic worker) {
    final gradient = getWorkerGradient(worker.colorSlot);
    final icon = getIconData(worker.iconSlot);
    return GestureDetector(
      onTap: () {
        db.unassignWorkerFromScheduleColumn(dateKey, col.id)
            .then((_) => onChanged());
      },
      child: Container(
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(colors: gradient),
        ),
        child: Icon(icon, size: 14, color: Colors.white),
      ),
    );
  }

  Widget _buildEmptySlot(bool hovering) {
    return Container(
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: hovering
            ? AppColors.primary.withValues(alpha: 0.15)
            : Colors.grey.withValues(alpha: 0.1),
        border: Border.all(
          color: hovering ? AppColors.primary : Colors.grey.withValues(alpha: 0.3),
          width: hovering ? 1.5 : 0.5,
        ),
      ),
      child: Icon(
        Icons.person_add_outlined,
        size: 12,
        color: hovering ? AppColors.primary : AppColors.textSecondary,
      ),
    );
  }
}
```

- [ ] **Step 2:** Commit

---

## Chunk 2: Calendar Grid Integration

### Task 5: Calendar tap handler — main.dart + calendar_grid.dart

**Files:**
- Modify: `lib/main.dart`
- Modify: `lib/presentation/widgets/calendar_grid.dart`

- [ ] **Step 1:** READ `lib/main.dart` és `lib/presentation/widgets/calendar_grid.dart` hogy megértsd a jelenlegi tap/long-press kezelést. Jelenleg long-press → `_breakdownDateKey` setState. Tap-re hozzá kell adni egy `_fastCardDateKey` state-et.

- [ ] **Step 2:** `calendar_grid.dart` — `onDayTap` callback hozzáadása (ha még nincs). A CalendarGrid widget-nek kell egy `onDayTap: (String dateKey)` callback a meglévő `onDayLongPress` mellett.

- [ ] **Step 3:** `main.dart` — State bővítés:

```dart
String? _fastCardDateKey;
bool _fastCardShowAbove = true;
```

- [ ] **Step 4:** `main.dart` — Tap handler:

```dart
onDayTap: (dateKey, cellRect) {
  // Determine position: if cell is in upper half of screen → show below, else above
  final screenHeight = MediaQuery.of(context).size.height;
  final cellCenter = cellRect.center.dy;
  setState(() {
    _fastCardDateKey = _fastCardDateKey == dateKey ? null : dateKey; // toggle
    _fastCardShowAbove = cellCenter > screenHeight / 2;
  });
},
```

- [ ] **Step 5:** `main.dart` — FastColumnCard renderelés a Stack-ben (a daily breakdown overlay mellett):

```dart
if (_fastCardDateKey != null)
  Positioned(
    left: 0, right: 0,
    top: _fastCardShowAbove ? null : /* calendar area bottom */,
    bottom: _fastCardShowAbove ? /* above bottom card */ : null,
    child: FastColumnCard(
      dateKey: _fastCardDateKey!,
      showAbove: _fastCardShowAbove,
      onClose: () => setState(() => _fastCardDateKey = null),
      onChanged: () => setState(() {}),
    ),
  ),
```

A pontos pozícionálás a meglévő layout-tól függ. A fejlesztő olvassa el a main.dart-ot és igazítsa.

- [ ] **Step 6:** Long-press automatikusan zárja a fast card-ot:

```dart
onDayLongPress: (dateKey) => setState(() {
  _fastCardDateKey = null; // close fast card
  _breakdownDateKey = dateKey; // open full breakdown
}),
```

- [ ] **Step 7:** Commit

---

## Összefoglaló

| Task | Chunk | Leírás |
|------|-------|--------|
| 1 | Widget | FastColumnCard alap struktúra + pozícionálás + page grouping |
| 2 | Widget | _CardHeader — shift név + chevron navigáció |
| 3 | Widget | _ColumnBarsArea — progress bar oszlopok skill sub-barokkal |
| 4 | Widget | _WorkerSlotsRow — drag target slotok workereknek |
| 5 | Integration | Calendar grid tap handler + main.dart state + overlay pozícionálás |
