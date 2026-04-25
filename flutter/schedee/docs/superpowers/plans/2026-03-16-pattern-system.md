# Pattern System Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ismétlődő beosztási mintázatok (weekly/continuous) definiálása és havi alkalmazása drag & drop-pal.

**Architecture:** Új `SchedulePattern` model Hive persistence-szel. Pattern CRUD az `AppDatabase`-ben. Új `PatternSection` tab az expanded bottom card-ban, `AddPatternScreen`/`EditPatternScreen` teljes képernyős menük. Collapsed bottom card-on mini preview grid-del ellátott, draggable pattern chipek. Drop a naptárra → `applyPatternToMonth` → meglévő `addUnitToDaySchedule` hívások.

**Tech Stack:** Flutter/Dart, Hive, meglévő slot_manager színrendszer

**Spec:** `docs/superpowers/specs/2026-03-16-pattern-system-design.md`

---

## Chunk 1: Data Model + DB CRUD

### Task 1: Pattern model

**Files:**
- Create: `lib/core/models/pattern.dart`

- [ ] **Step 1: Create pattern model file**

```dart
import '../utils/id_generator.dart';

enum PatternType { weekly, continuous }

class PatternRow {
  String unitId;
  String unitType; // 'shift' | 'role' | 'skill'
  int sortOrder;
  List<bool> slots; // weekly: 7 elem, continuous: N elem

  PatternRow({
    required this.unitId,
    required this.unitType,
    required this.sortOrder,
    required this.slots,
  });

  Map<String, dynamic> toJson() => {
    'unitId': unitId,
    'unitType': unitType,
    'sortOrder': sortOrder,
    'slots': slots,
  };

  factory PatternRow.fromJson(Map<String, dynamic> json) => PatternRow(
    unitId: json['unitId'] as String,
    unitType: json['unitType'] as String,
    sortOrder: (json['sortOrder'] as num?)?.toInt() ?? 0,
    slots: (json['slots'] as List<dynamic>).map((e) => e as bool).toList(),
  );
}

class SchedulePattern {
  final String id;
  String name;
  PatternType type;
  List<PatternRow> rows;

  SchedulePattern({
    required this.id,
    required this.name,
    required this.type,
    required this.rows,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'type': type.name,
    'rows': rows.map((r) => r.toJson()).toList(),
  };

  factory SchedulePattern.fromJson(Map<String, dynamic> json) => SchedulePattern(
    id: json['id'] as String,
    name: json['name'] as String,
    type: PatternType.values.firstWhere(
      (e) => e.name == json['type'],
      orElse: () => PatternType.weekly,
    ),
    rows: (json['rows'] as List<dynamic>)
        .map((e) => PatternRow.fromJson(e as Map<String, dynamic>))
        .toList(),
  );
}
```

### Task 2: AppDatabase pattern CRUD + applyPatternToMonth

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Add import and storage field**

At the top imports, add:
```dart
import '../models/pattern.dart';
```

In the class fields (around line 40), add:
```dart
List<SchedulePattern> _patterns = [];
```

Add Hive key constant (around line 64):
```dart
static const _kPatterns = 'db_patterns';
```

- [ ] **Step 2: Add init + save logic**

In `init()` (after `_solverConstraints` parse, around line 84), add:
```dart
_patterns = _parsePatterns(box.get(_kPatterns));
```

In `_save()` (inside the `Future.wait` block, before the closing `]`), add:
```dart
box.put(_kPatterns, jsonEncode(_patterns.map((p) => p.toJson()).toList())),
```

Add parser method:
```dart
List<SchedulePattern> _parsePatterns(String? json) {
  if (json == null) return [];
  try {
    final list = jsonDecode(json) as List;
    return list
        .map((e) => SchedulePattern.fromJson(e as Map<String, dynamic>))
        .toList();
  } catch (_) {
    return [];
  }
}
```

- [ ] **Step 3: Add CRUD methods**

```dart
// ── Patterns ─────────────────────────────────────────────────────────

List<SchedulePattern> get patterns => List.unmodifiable(_patterns);

Future<void> addPattern(SchedulePattern pattern) async {
  _patterns.add(pattern);
  await _save();
}

Future<void> updatePattern(SchedulePattern pattern) async {
  final idx = _patterns.indexWhere((p) => p.id == pattern.id);
  if (idx >= 0) {
    _patterns[idx] = pattern;
    await _save();
  }
}

Future<void> deletePattern(String patternId) async {
  _patterns.removeWhere((p) => p.id == patternId);
  await _save();
}
```

- [ ] **Step 4: Add applyPatternToMonth**

```dart
Future<void> applyPatternToMonth(SchedulePattern pattern, int year, int month) async {
  final daysInMonth = DateTime(year, month + 1, 0).day;

  for (final row in pattern.rows) {
    if (row.slots.isEmpty) continue;

    for (int dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
      final day = dayIdx + 1;
      bool active;

      if (pattern.type == PatternType.weekly) {
        // weekday: 0=Mon..6=Sun
        final weekday = DateTime(year, month, day).weekday - 1;
        active = weekday < row.slots.length && row.slots[weekday];
      } else {
        // continuous: cycle through slots
        active = row.slots[dayIdx % row.slots.length];
      }

      if (active) {
        final dateKey = '${year.toString().padLeft(4, '0')}-'
            '${month.toString().padLeft(2, '0')}-'
            '${day.toString().padLeft(2, '0')}';
        await addUnitToDaySchedule(dateKey, row.unitId);
      }
    }
  }
}
```

---

## Chunk 2: AddPatternScreen

### Task 3: Add Pattern Screen

**Files:**
- Create: `lib/presentation/screens/add_pattern_screen.dart`

- [ ] **Step 1: Create AddPatternScreen**

Full-screen menu identical in style to AddWorkerScreen. Contains:
- Name text field at top
- Type toggle (Weekly / Continuous) — two pill buttons
- Unit rows list (scrollable)
- Each row: unit color dot + name + slot grid + duplicate/delete buttons
- Weekly row: 7 tap-toggleable day cells (H K Sz Cs P Sz V)
- Continuous row: N slot cells + "+" button to add slot, tap to toggle, long-press to remove
- "+ Unit hozzáadása" button opens picker overlay showing depth=0 units from `buildMenuItems()`
- Bottom: OK (saves) + Mégse (pops) buttons

Key state:
```dart
PatternType _type = PatternType.weekly;
final _nameCtrl = TextEditingController();
List<_EditableRow> _rows = [];
bool _showUnitPicker = false;
```

Where `_EditableRow`:
```dart
class _EditableRow {
  final String unitId;
  final String unitType;
  final String unitName;
  final Color unitColor;
  final IconData unitIcon;
  int sortOrder;
  List<bool> slots;
}
```

Colors from: `getSkillColor()` / `getRoleColor()` / `getShiftColor()` based on `unitType`.

On save:
```dart
final pattern = SchedulePattern(
  id: generateId(),
  name: _nameCtrl.text.trim(),
  type: _type,
  rows: _rows.map((r) => PatternRow(
    unitId: r.unitId,
    unitType: r.unitType,
    sortOrder: r.sortOrder,
    slots: List.of(r.slots),
  )).toList(),
);
await AppDatabase.instance.addPattern(pattern);
Navigator.of(context).pop();
widget.onPatternCreated?.call();
```

When switching type (weekly↔continuous):
- Weekly→Continuous: each row's slots truncated/extended (keep first N, or pad)
- Continuous→Weekly: each row's slots resized to 7 (pad with false if shorter, truncate if longer)

---

## Chunk 3: EditPatternScreen

### Task 4: Edit Pattern Screen

**Files:**
- Create: `lib/presentation/screens/edit_pattern_screen.dart`

- [ ] **Step 1: Create EditPatternScreen**

Nearly identical to AddPatternScreen but:
- Receives `patternId` parameter
- Loads existing pattern from `AppDatabase.instance.patterns` on init
- Pre-fills name, type, rows
- Save calls `updatePattern()` instead of `addPattern()`
- Has delete button (red trash icon) that calls `deletePattern()` + pops

---

## Chunk 4: PatternSection (Expanded Bottom Card Tab)

### Task 5: Pattern Section

**Files:**
- Create: `lib/presentation/screens/pattern_section.dart`

- [ ] **Step 1: Create PatternSection widget**

Identical structure to WorkerSection:
- `StatefulWidget` with `ListenableBuilder(listenable: AppDatabase.instance)`
- Shows pattern cards in a grid/list
- Each card: mini preview grid showing the pattern's rows and colored slots
- Long-press card → `Navigator.push(EditPatternScreen(patternId: ...))`
- Empty state: centered placeholder text "Még nincs pattern"
- FAB button opens `AddPatternScreen`

Pattern card widget (inside section):
- Rounded container with white background
- Mini grid: max 3 rows, each row shows slot cells
  - Weekly: 7 small squares per row
  - Continuous: up to 8 small squares per row
  - Filled slot: unit color (`getSkillColor`/`getRoleColor`/`getShiftColor` based on row's unitType)
  - Empty slot: `Color(0xFFE0E0E0)`
- Pattern name below grid
- Card size similar to worker cards

### Task 6: Wire PatternSection into BottomCard

**Files:**
- Modify: `lib/presentation/widgets/bottom_card.dart`
- Modify: `lib/presentation/screens/pattern_section.dart` (import)

- [ ] **Step 1: Replace placeholder with PatternSection**

In `_buildTabContent` (around line 825-833), change:
```dart
case 2: return const _PlaceholderTab('Pattern — hamarosan');
```
to:
```dart
case 2: return const PatternSection();
```

Add import at top:
```dart
import '../screens/pattern_section.dart';
```

---

## Chunk 5: Collapsed Bottom Card Pattern Strip + Drag & Drop

### Task 7: Pattern strip in collapsed card

**Files:**
- Modify: `lib/presentation/widgets/bottom_card.dart`

- [ ] **Step 1: Add pattern strip as 3rd cycle index**

In `_ClosedCardContentState`:

Change `_cycleIndex` modulo from 2 to 3:
```dart
onTap: () => setState(() => _cycleIndex = (_cycleIndex + 1) % 3),
```

Update cycle icon:
```dart
child: Icon(
  _cycleIndex == 0 ? Icons.people_outline
      : _cycleIndex == 1 ? Icons.category_outlined
      : Icons.grid_view_outlined,
  size: 14,
  color: AppColors.textSecondary,
),
```

Add pattern items loading in `initState`:
```dart
late List<SchedulePattern> _patternItems;
// in initState:
_patternItems = AppDatabase.instance.patterns;
```

Update build to handle `_cycleIndex == 2`:
```dart
child: _cycleIndex == 0
    ? _MenuItemStrip(items: items!)
    : _cycleIndex == 1
        ? _TeamWorkerStrip(items: teamItems!)
        : _PatternStrip(patterns: _patternItems),
```

- [ ] **Step 2: Create _PatternStrip widget**

```dart
class _PatternStrip extends StatelessWidget {
  final List<SchedulePattern> patterns;
  const _PatternStrip({required this.patterns});

  @override
  Widget build(BuildContext context) {
    if (patterns.isEmpty) {
      return const Center(
        child: Text('Még nincs pattern',
          style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: patterns.map((p) => Padding(
          padding: const EdgeInsets.only(right: 8),
          child: _PatternChip(pattern: p),
        )).toList(),
      ),
    );
  }
}
```

- [ ] **Step 3: Create _PatternChip with mini preview grid + drag**

```dart
class _PatternChip extends StatelessWidget {
  final SchedulePattern pattern;
  const _PatternChip({required this.pattern});

  Color _rowColor(PatternRow row) {
    switch (row.unitType) {
      case 'shift': return getShiftColor(/* resolve colorSlot from DB */);
      case 'role': return getRoleColor(/* resolve colorSlot from DB */);
      default: return getSkillColor(/* resolve colorSlot from DB */);
    }
  }

  @override
  Widget build(BuildContext context) {
    final previewRows = pattern.rows.take(3).toList();
    final maxSlots = pattern.type == PatternType.weekly ? 7 : 8;

    final chip = Container(
      width: 64, height: 64,
      decoration: BoxDecoration(
        color: const Color(0xFF37474F),
        borderRadius: BorderRadius.circular(10),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
      ),
      padding: const EdgeInsets.all(4),
      child: Column(
        children: [
          // Mini grid
          Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: previewRows.map((row) {
                final slots = row.slots.take(maxSlots).toList();
                final color = _rowColor(row);
                return Padding(
                  padding: const EdgeInsets.only(bottom: 2),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: slots.map((active) => Container(
                      width: 6, height: 6,
                      margin: const EdgeInsets.symmetric(horizontal: 0.5),
                      decoration: BoxDecoration(
                        color: active ? color : const Color(0xFF555555),
                        borderRadius: BorderRadius.circular(1),
                      ),
                    )).toList(),
                  ),
                );
              }).toList(),
            ),
          ),
          // Name
          Text(
            pattern.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 7, color: Colors.white, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );

    return LongPressDraggable<SchedulePattern>(
      data: pattern,
      hapticFeedbackOnStart: true,
      feedback: Material(
        color: Colors.transparent,
        child: Opacity(opacity: 0.85, child: chip),
      ),
      childWhenDragging: Opacity(opacity: 0.3, child: chip),
      child: chip,
    );
  }
}
```

### Task 8: Drop handler in main.dart

**Files:**
- Modify: `lib/main.dart`
- Modify: `lib/presentation/widgets/month_carousel.dart` (add DragTarget for SchedulePattern)

- [ ] **Step 1: Add DragTarget in MonthCarousel for SchedulePattern**

The existing MonthCarousel already has DragTarget for `MenuItemEntry`. Add a second `DragTarget<SchedulePattern>` wrapping it (or extend the existing one to accept both types using `DragTarget<Object>` with type checking).

On accept:
```dart
if (data is SchedulePattern) {
  onPatternDrop?.call(data);
}
```

Add `onPatternDrop` callback to MonthCarousel constructor.

- [ ] **Step 2: Wire up in main.dart**

In MainScreen, add handler:
```dart
onPatternDrop: (pattern) {
  AppDatabase.instance
      .applyPatternToMonth(pattern, _currentYear, _currentMonth)
      .then((_) {
    if (mounted) setState(() => _calRefreshToken++);
  });
},
```

Note: The `_PatternChip._rowColor` method needs to resolve the unit's colorSlot from the DB. Look up the unit by `row.unitId` in shifts/roles/skills to get its `colorSlot`, then call the appropriate color function.

---

## Summary

| Task | Leírás | Fájlok |
|------|--------|--------|
| 1 | Pattern model | `models/pattern.dart` (create) |
| 2 | DB CRUD + applyPatternToMonth | `app_database.dart` (modify) |
| 3 | AddPatternScreen | `add_pattern_screen.dart` (create) |
| 4 | EditPatternScreen | `edit_pattern_screen.dart` (create) |
| 5 | PatternSection (expanded tab) | `pattern_section.dart` (create) |
| 6 | Wire PatternSection into BottomCard | `bottom_card.dart` (modify) |
| 7 | Collapsed pattern strip + drag | `bottom_card.dart` (modify) |
| 8 | Drop handler | `main.dart` + `month_carousel.dart` (modify) |
