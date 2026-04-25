# Worker Schedule Section Redesign — Implementation Plan

> **[2026-03-24 UPDATE]** DayCard rendszer: yellow típus megszűnt, green/red maradt. A "green/yellow/red day card strip" hivatkozás elavult — a strip most green/red kártyákat mutat.

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign worker schedule cards with drag-to-reorder, circular avatars, text chevrons, and paged mini-calendar pills showing column names.

**Architecture:** In-place modifications to `worker_schedule_section.dart` and `app_database.dart`. No new files created. Follows existing `LongPressDraggable` + `persistOrder` patterns from worker section team boxes.

**Tech Stack:** Flutter/Dart, Hive persistence, `LongPressDraggable`, `ListenableBuilder`, `AnimatedRotation`

**Spec:** `docs/superpowers/specs/2026-03-14-worker-schedule-redesign.md`

**Verification:** Manual — user runs `flutter run` in separate Termux window. No automated tests for this feature.

**IMPORTANT:** Do NOT run `flutter` commands or enter ubuntu. Edit files directly via absolute path from Termux.

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `lib/core/database/app_database.dart` | Modify | Add `_workerScheduleOrder` field, Hive key, getter, persist method, cleanup in `deleteWorker` |
| `lib/presentation/screens/worker_schedule_section.dart` | Modify | All UI changes: card visuals, drag-to-reorder, pill redesign, separator removal |

**Read-only dependencies** (import, no changes):
- `lib/core/utils/column_color_resolver.dart` — `resolveColumnPrimaryColor()`, `resolveColumnName()`
- `lib/core/utils/slot_manager.dart` — `getWorkerGradient()`, `getIconData()`
- `lib/presentation/widgets/month_nav_bar.dart` — reference for `›` character style

---

## Chunk 1: Database Layer + Card Visual Changes

### Task 1: Add worker schedule order to AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart`

**Context:** The database uses Hive `box<String>` with JSON. All data is in-memory lists with `_save()` persisting everything. The `_save()` method calls `notifyListeners()` at the end. The schedule view needs its own independent worker order (separate from `_workers` list used by the bottom card worker section).

- [ ] **Step 1: Add Hive key constant**

After line 60 (`_kWorkerDayCards`), add:

```dart
static const _kWorkerScheduleOrder = 'db_worker_schedule_order';
```

- [ ] **Step 2: Add in-memory field**

Add to the class fields (near the other list fields):

```dart
List<String> _workerScheduleOrder = [];
```

- [ ] **Step 3: Load from Hive in `init()`**

After line 79 (`_workerDayCards = ...`), add:

```dart
_workerScheduleOrder = _parseStringList(box.get(_kWorkerScheduleOrder));
```

Add the parse helper (near other `_parse*` methods):

```dart
static List<String> _parseStringList(String? raw) {
  if (raw == null) return [];
  final decoded = jsonDecode(raw);
  if (decoded is List) return decoded.cast<String>();
  return [];
}
```

- [ ] **Step 4: Save in `_save()`**

Add to the `Future.wait([...])` list in `_save()`, after the `_kWorkerDayCards` put (line ~119):

```dart
box.put(_kWorkerScheduleOrder, jsonEncode(_workerScheduleOrder)),
```

- [ ] **Step 5: Add getter**

Add in the Workers section (after `persistWorkerOrder`, around line 210):

```dart
/// Returns workers in schedule-view order.
/// Falls back to default `_workers` order for any workers not in the order list.
List<Worker> get workersInScheduleOrder {
  if (_workerScheduleOrder.isEmpty) return List.unmodifiable(_workers);
  final byId = {for (final w in _workers) w.id: w};
  final result = <Worker>[];
  for (final id in _workerScheduleOrder) {
    final w = byId.remove(id);
    if (w != null) result.add(w);
  }
  // Append any new workers not yet in the order list
  result.addAll(byId.values);
  return List.unmodifiable(result);
}
```

- [ ] **Step 6: Add persist method**

```dart
/// Persists schedule-view worker order.
Future<void> persistWorkerScheduleOrder(List<String> orderedIds) async {
  _workerScheduleOrder = List<String>.from(orderedIds);
  await _save();
}
```

- [ ] **Step 7: Clean up in `deleteWorker()`**

In `deleteWorker()` (line 197), add before `await _save()`:

```dart
_workerScheduleOrder.remove(id);
```

So `deleteWorker` becomes:
```dart
Future<void> deleteWorker(String id) async {
  _workers = _workers.where((w) => w.id != id).toList();
  _workerTeamMap.remove(id);
  _workerDayCards.remove(id);
  _workerCardConfigs.remove(id);
  _workerScheduleOrder.remove(id);
  await _save();
}
```

---

### Task 2: Worker card visual changes — avatar circle, remove accent bar, text chevron

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

**Context:** `_WorkerScheduleCard` (line 110) has:
- `build()` (line 145): `Container > Stack > [Padding(left:4) > Column, Positioned accent bar]`
- `_buildHeader()` (line 225): `Row > [squircle avatar, name, badge, chevron Icon]`
- Current chevron: `Icons.keyboard_arrow_down_rounded` in a 26×26 grey box, `AnimatedRotation(turns: 0.5/0.0)`
- MonthNavBar uses `›` text char (U+203A) with `fontSize: 17, fontWeight: FontWeight.w700`

- [ ] **Step 1: Simplify card structure — remove accent bar**

Replace the `build()` method's Container child (lines 168-221) from `Stack` to simple `Column`:

**Old** (lines 168-221):
```dart
child: Stack(
  children: [
    Padding(
      padding: const EdgeInsets.only(left: 4),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _buildHeader(accentColor),
          AnimatedSize(
            ...
          ),
        ],
      ),
    ),
    Positioned(
      left: 0, top: 0, bottom: 0,
      child: Container(width: 4, ...gradient...),
    ),
  ],
),
```

**New:**
```dart
child: Column(
  mainAxisSize: MainAxisSize.min,
  children: [
    _buildHeader(accentColor),
    AnimatedSize(
      duration: const Duration(milliseconds: 260),
      curve: Curves.easeInOut,
      child: _expanded
          ? Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 4, 10, 0),
                  child: DayCardStrip(
                    activeCardId: _activeCardId,
                    onCardSelected: (id) => setState(() => _activeCardId = id),
                  ),
                ),
                _WorkerMiniCalendar(
                  worker: widget.worker,
                  year: widget.year,
                  month: widget.month,
                  activeCardId: _activeCardId,
                ),
              ],
            )
          : const SizedBox.shrink(),
    ),
  ],
),
```

- [ ] **Step 2: Avatar — squircle to circle**

In `_buildHeader()`, the avatar Container (lines 240-266):

**Old:**
```dart
decoration: BoxDecoration(
  borderRadius: BorderRadius.circular(10),
  gradient: ...,
  boxShadow: [...],
),
```

**New:**
```dart
decoration: BoxDecoration(
  shape: BoxShape.circle,
  gradient: LinearGradient(
    colors: gradient,
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  ),
  boxShadow: [
    BoxShadow(
      color: (gradient.isNotEmpty ? gradient.first : AppColors.primary)
          .withOpacity(0.30),
      offset: const Offset(0, 3),
      blurRadius: 6,
    ),
  ],
),
```

- [ ] **Step 3: Chevron — Icon to text character**

Replace the chevron widget (lines 319-335):

**Old:**
```dart
AnimatedRotation(
  turns: _expanded ? 0.5 : 0.0,
  duration: const Duration(milliseconds: 250),
  child: Container(
    width: 26, height: 26,
    decoration: BoxDecoration(
      color: const Color(0xFFF4F4F4),
      borderRadius: BorderRadius.circular(8),
    ),
    child: const Icon(
      Icons.keyboard_arrow_down_rounded,
      size: 18,
      color: AppColors.textSecondary,
    ),
  ),
),
```

**New:**
```dart
AnimatedRotation(
  turns: _expanded ? 0.75 : 0.25,
  duration: const Duration(milliseconds: 250),
  child: Container(
    width: 26,
    height: 26,
    decoration: BoxDecoration(
      color: const Color(0xFFF4F4F4),
      borderRadius: BorderRadius.circular(8),
    ),
    child: const Center(
      child: Text(
        '›',
        style: TextStyle(
          fontSize: 15,
          fontWeight: FontWeight.w700,
          color: AppColors.textSecondary,
          height: 1.0,
        ),
      ),
    ),
  ),
),
```

- [ ] **Step 4: Verify visually**

User runs `flutter run` and checks:
1. Worker cards have circular avatars (not squircle)
2. No color bar on the left side
3. Chevron is `›` text, rotates smoothly (down when closed, up when open)
4. Count badge unchanged
5. Card expand/collapse works as before

---

## Chunk 2: Drag-to-Reorder

### Task 3: Add ghost widget and drag-to-reorder to worker schedule list

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

**Context:** The `_WorkerScheduleSectionState` uses `ListenableBuilder(AppDatabase.instance)` and `ListView.builder`. Team boxes in `worker_section.dart` use `LongPressDraggable<Team>` with `childWhenDragging: Opacity(opacity: 0)` and a ghost `Material` wrapper. The known `_suppressReload` bug pattern must be handled: during persist, `notifyListeners()` can reset optimistic state.

- [ ] **Step 1: Add `_ScheduleWorkerGhost` widget**

Add after the `_WorkerScheduleCard` class (after line 341):

```dart
class _ScheduleWorkerGhost extends StatelessWidget {
  final Worker worker;
  const _ScheduleWorkerGhost({required this.worker});

  @override
  Widget build(BuildContext context) {
    final gradient = getWorkerGradient(worker.colorSlot);
    final screenWidth = MediaQuery.of(context).size.width;
    return Material(
      color: Colors.transparent,
      child: Opacity(
        opacity: 0.85,
        child: Container(
          width: screenWidth * 0.5,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(12),
            boxShadow: const [
              BoxShadow(
                color: Color(0x33000000),
                offset: Offset(0, 4),
                blurRadius: 12,
              ),
            ],
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 28,
                height: 28,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(
                    colors: gradient,
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
                child: Center(
                  child: Icon(
                    getIconData(worker.iconSlot),
                    size: 13,
                    color: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Flexible(
                child: Text(
                  worker.name,
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.text,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
```

- [ ] **Step 2: Add reorder state to `_WorkerScheduleSectionState`**

Add fields to `_WorkerScheduleSectionState` (after line 29):

```dart
bool _suppressRebuild = false;
Widget? _cachedChild;
List<String> _currentOrder = [];
bool _isDragging = false;
```

- [ ] **Step 3: Initialize `_currentOrder` and handle suppress in builder**

Replace the `build()` method of `_WorkerScheduleSectionState` (lines 52-103):

```dart
@override
Widget build(BuildContext context) {
  return Column(
    children: [
      MonthNavBar(year: _year, month: _month, onPrev: _prevMonth, onNext: _nextMonth),
      Expanded(
        child: ListenableBuilder(
          listenable: AppDatabase.instance,
          builder: (context, _) {
            if (_suppressRebuild && _cachedChild != null) return _cachedChild!;

            final db = AppDatabase.instance;
            final workers = db.workersInScheduleOrder;
            DebugConsole.log('WorkerScheduleSection: ${workers.length} worker(s) in DB');

            // Sync local order if not dragging
            if (!_isDragging) {
              _currentOrder = workers.map((w) => w.id).toList();
            }

            if (workers.isEmpty) {
              final empty = Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      Icons.people_outline_rounded,
                      size: 40,
                      color: AppColors.textSecondary.withOpacity(0.4),
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Nincsenek munkások',
                      style: TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                  ],
                ),
              );
              _cachedChild = empty;
              return empty;
            }

            // Resolve order: use _currentOrder (may be optimistically reordered)
            final byId = {for (final w in workers) w.id: w};
            final ordered = <Worker>[];
            for (final id in _currentOrder) {
              final w = byId.remove(id);
              if (w != null) ordered.add(w);
            }
            ordered.addAll(byId.values);

            final child = _buildReorderableList(ordered);
            _cachedChild = child;
            return child;
          },
        ),
      ),
    ],
  );
}
```

- [ ] **Step 4: Add `_buildReorderableList` method**

```dart
Widget _buildReorderableList(List<Worker> ordered) {
  return ReorderableListView.builder(
    padding: const EdgeInsets.fromLTRB(14, 8, 14, 80),
    itemCount: ordered.length,
    proxyDecorator: (child, index, animation) {
      // Ghost feedback — the default proxy is the child itself;
      // we override with our custom ghost.
      return _ScheduleWorkerGhost(worker: ordered[index]);
    },
    onReorderStart: (index) {
      _isDragging = true;
    },
    onReorderEnd: (index) {
      _isDragging = false;
    },
    onReorder: (oldIndex, newIndex) {
      // ReorderableListView adjusts newIndex for removal
      if (newIndex > oldIndex) newIndex--;
      final id = _currentOrder.removeAt(oldIndex);
      _currentOrder.insert(newIndex, id);
      _persistOrder();
    },
    itemBuilder: (_, i) {
      final worker = ordered[i];
      return Padding(
        key: ValueKey(worker.id),
        padding: const EdgeInsets.only(bottom: 8),
        child: _WorkerScheduleCard(
          worker: worker,
          year: _year,
          month: _month,
        ),
      );
    },
  );
}

Future<void> _persistOrder() async {
  _suppressRebuild = true;
  setState(() {}); // optimistic UI update
  try {
    await AppDatabase.instance.persistWorkerScheduleOrder(_currentOrder.toList());
  } finally {
    _suppressRebuild = false;
  }
}
```

- [ ] **Step 5: Verify visually**

User runs `flutter run` and checks:
1. Long-press a worker card → ghost appears, card disappears
2. Drag up/down → other cards shift with gap animation
3. Release → card inserted at new position
4. Order persists after app restart (hot restart)
5. Works with both expanded and collapsed cards
6. New workers appear at end of list
7. Deleting a worker doesn't break the order

---

## Chunk 3: Pill Redesign + Paging + Separator

### Task 4: Convert `_DayCell` to StatefulWidget with paging

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

**Context:** `_DayCell` is currently `StatelessWidget` (line 448). It builds chips as a flat list of colored `Container`s (height: 14, no text). The pill redesign changes height to 18, adds column name text, and adds paging for >3 pills. The page indicator `1/2` goes in the cell header top-right corner.

- [ ] **Step 1: Convert `_DayCell` class declaration**

Replace lines 448-461:

**Old:**
```dart
class _DayCell extends StatelessWidget {
  final int day;
  final String dateKey;
  final Worker worker;
  final List<ScheduleColumn> columns;
  final String? activeCardId;

  const _DayCell({
    required this.day,
    required this.dateKey,
    required this.worker,
    required this.columns,
    required this.activeCardId,
  });
```

**New:**
```dart
class _DayCell extends StatefulWidget {
  final int day;
  final String dateKey;
  final Worker worker;
  final List<ScheduleColumn> columns;
  final String? activeCardId;

  const _DayCell({
    required this.day,
    required this.dateKey,
    required this.worker,
    required this.columns,
    required this.activeCardId,
  });

  @override
  State<_DayCell> createState() => _DayCellState();
}

class _DayCellState extends State<_DayCell> {
  int _page = 0;
```

- [ ] **Step 2: Move static helpers and `_isCompatible` into state class**

Move `_todayKey()`, `_isCompatible()`, and `_cardHeaderColors()` into `_DayCellState`.

**IMPORTANT — `widget.` prefix**: In the **entire** `build()` method (lines 497-634), replace ALL bare field references:
- `day` → `widget.day`
- `dateKey` → `widget.dateKey`
- `worker` → `widget.worker`
- `columns` → `widget.columns`
- `activeCardId` → `widget.activeCardId`

There are ~15+ occurrences throughout `build()`. Search for each field name and add the `widget.` prefix everywhere.

`_isCompatible`:
```dart
bool _isCompatible(ScheduleColumn col) {
  final db = AppDatabase.instance;
  final req = <String>{};
  for (final b in col.blocks) {
    if (b.roleId != null) {
      for (final s in db.getRoleSkills(b.roleId!)) req.add(s.id);
    } else if (b.skillId != null) {
      req.add(b.skillId!);
    }
  }
  return req.isEmpty || req.every((id) => widget.worker.competencyIds.contains(id));
}
```

`_todayKey` and `_cardHeaderColors` stay as `static` methods — no change needed for those.

- [ ] **Step 3: Build paged chips in `build()`**

In the `build()` method, replace the chip-building loop (lines 508-543). The new logic:

1. Build all chip data (not widgets yet)
2. Slice into pages of 3
3. Build only the current page's widgets
4. Calculate total pages for indicator

Replace the chip loop with:

```dart
// Build eligible columns (only for non-red days)
final eligibleCols = <(ScheduleColumn, bool)>[]; // (col, isAssignedToMe)
if (!isRedCard) {
  for (final col in widget.columns) {
    if (!_isCompatible(col)) continue;
    final isAssignedToMe = col.assignedWorkerId == widget.worker.id;
    final isTakenByOther = col.assignedWorkerId != null && !isAssignedToMe;
    if (isTakenByOther) continue;
    eligibleCols.add((col, isAssignedToMe));
  }
}

final totalPages = eligibleCols.isEmpty ? 1 : ((eligibleCols.length + 2) ~/ 3);
// Clamp page in case columns changed
final page = _page.clamp(0, totalPages - 1);
final pageStart = page * 3;
final pageEnd = (pageStart + 3).clamp(0, eligibleCols.length);
final pageItems = eligibleCols.sublist(pageStart, pageEnd);

final chips = <Widget>[];
for (final (col, isAssignedToMe) in pageItems) {
  final blockColor = resolveColumnPrimaryColor(col);
  final colIdx = eligibleCols.indexOf((col, isAssignedToMe));
  final colName = resolveColumnName(col, index: colIdx);
  final colId = col.id;
  chips.add(GestureDetector(
    onTap: isPainting
        ? null
        : () async {
            if (isAssignedToMe) {
              await db.unassignWorkerFromScheduleColumn(widget.dateKey, colId);
            } else {
              await db.assignWorkerToScheduleColumn(widget.dateKey, colId, widget.worker.id);
            }
          },
    child: Container(
      margin: const EdgeInsets.only(top: 2),
      height: 18,
      padding: const EdgeInsets.symmetric(horizontal: 4),
      decoration: BoxDecoration(
        color: isAssignedToMe ? blockColor : blockColor.withOpacity(0.18),
        borderRadius: BorderRadius.circular(99),
        border: isAssignedToMe
            ? null
            : Border.all(color: blockColor.withOpacity(0.40), width: 0.5),
      ),
      child: Center(
        child: Text(
          colName,
          style: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            color: isAssignedToMe ? Colors.white : blockColor,
            height: 1.0,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    ),
  ));
}
```

- [ ] **Step 4: Modify cell header to Stack with page indicator**

The cell header area needs to become a `Stack` to place the page indicator in the top-right. Replace both header branches (hasCard and !hasCard) to wrap in a Stack when paging is active.

Replace the header section inside the Column children (lines 562-594):

```dart
// Header: Stack for day number + optional page indicator
Stack(
  children: [
    // Day number (existing logic)
    if (hasCard) ...[
      () {
        final (headerBg, headerTextColor) = _cardHeaderColors(dayCard.type);
        return Container(
          width: double.infinity,
          color: headerBg,
          padding: const EdgeInsets.symmetric(horizontal: 3, vertical: 1),
          child: Text(
            '${widget.day}',
            style: TextStyle(
              fontSize: 8,
              fontWeight: FontWeight.w800,
              color: headerTextColor,
              height: 1.1,
            ),
          ),
        );
      }(),
    ] else ...[
      Padding(
        padding: const EdgeInsets.only(left: 3, top: 3),
        child: Text(
          '${widget.day}',
          style: TextStyle(
            fontSize: 8,
            fontWeight: isToday ? FontWeight.w800 : FontWeight.w500,
            color: isToday ? AppColors.primary : AppColors.textSecondary,
            height: 1.1,
          ),
        ),
      ),
    ],
    // Page indicator (top-right)
    if (totalPages > 1)
      Positioned(
        right: 2,
        top: 1,
        child: Text(
          '${page + 1}/$totalPages',
          style: const TextStyle(
            fontSize: 7,
            fontWeight: FontWeight.w600,
            color: AppColors.textSecondary,
            height: 1.0,
          ),
        ),
      ),
  ],
),
```

- [ ] **Step 5: Add cell tap for page change**

The cell content Container is currently wrapped in a `GestureDetector` only for painting mode (lines 624-631). Add a page-change tap for non-painting mode when there are multiple pages.

After building `cellContent`, before the painting-mode wrap:

```dart
// Paging tap: tap cell (not pill) → next page (cyclic)
if (totalPages > 1 && !isPainting) {
  cellContent = GestureDetector(
    behavior: HitTestBehavior.opaque,
    onTap: () => setState(() {
      _page = (page + 1) % totalPages;
    }),
    child: cellContent,
  );
}
```

Then the existing painting-mode GestureDetector wraps on top as before.

- [ ] **Step 6: Verify visually**

User runs `flutter run` and checks:
1. Pill height is 18px (visually taller than before)
2. Column name text visible inside pills
3. Active pill: solid color bg + white text
4. Inactive pill: light bg + full color text
5. With ≤3 pills: all visible, no paging
6. With >3 pills: only 3 shown, page indicator `1/2` in header top-right
7. Tap cell → page cycles (wraps around)
8. Tap pill → assign/unassign still works
9. Page resets when card collapses and reopens

---

### Task 5: Remove separator line

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

**Context:** `_WorkerMiniCalendar.build()` (line 380) has a 1px grey separator between DayCardStrip and calendar grid (lines 383-388).

- [ ] **Step 1: Delete separator**

Remove lines 383-388:

```dart
// DELETE THIS:
// Subtle separator with left offset to align with content (skipping accent bar)
Container(
  height: 1,
  margin: const EdgeInsets.only(left: 4),
  color: const Color(0xFFF0F2F4),
),
```

The separator's left margin of 4px was also aligned to the accent bar which no longer exists, so this cleanup is consistent.

- [ ] **Step 2: Verify visually**

User checks: no grey line between the green/yellow/red day card strip and the mini calendar grid.

---

### Task 6: Final verification

- [ ] **Step 1: Full feature check**

User verifies all changes together:
1. **Avatar**: circular, not squircle
2. **Accent bar**: gone
3. **Chevron**: `›` text, rotates down↔up
4. **Drag-to-reorder**: long-press → ghost → gap → drop → persists
5. **Drag works expanded & collapsed**
6. **Pill text**: column name visible
7. **Pill colors**: active=white text, inactive=color text
8. **Pill height**: 18px, fits 3 per cell
9. **Paging**: >3 pills → pages, indicator `1/2` in header, tap cycles
10. **Separator**: removed
11. **Order persists**: survives hot restart
12. **New worker**: appears at list end
