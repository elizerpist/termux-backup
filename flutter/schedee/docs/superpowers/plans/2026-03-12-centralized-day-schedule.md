# Centralized DaySchedule Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace fragmented `_dayAssignments` + `_columnAssignments` with a single `DaySchedule` model that all four views (Shift/List/Worker modes + Daily Breakdown) read and write through shared functions.

**Architecture:** New `DaySchedule` / `ScheduleColumn` / `ScheduleBlock` / `DropEntry` models stored in `AppDatabase._daySchedules`. Column calculation runs once at drop time (snapshot). All modes call the same CRUD methods; `notifyListeners()` triggers instant rebuild across all views.

**Tech Stack:** Flutter/Dart, Hive persistence, ChangeNotifier pattern (existing).

**Spec:** `docs/superpowers/specs/2026-03-12-centralized-day-schedule-design.md`

---

## Chunk 1: Data Model + Database CRUD

### Task 1: Create DaySchedule model classes

**Files:**
- Create: `lib/core/models/day_schedule.dart`

- [ ] **Step 1: Create model file with all 4 classes**

```dart
// lib/core/models/day_schedule.dart
import '../utils/id_generator.dart';

class ScheduleBlock {
  final String id;
  final String? skillId;
  final String? roleId;
  final String name;
  final int startMins;
  final int endMins;
  final int colorSlot;
  final String entityType; // "skill" | "role"
  final int sourceDropIndex;

  const ScheduleBlock({
    required this.id,
    this.skillId,
    this.roleId,
    required this.name,
    required this.startMins,
    required this.endMins,
    required this.colorSlot,
    required this.entityType,
    required this.sourceDropIndex,
  });

  bool overlapsWith(ScheduleBlock other) =>
      startMins < other.endMins && endMins > other.startMins;

  int get durationMins => endMins - startMins;

  Map<String, dynamic> toJson() => {
    'id': id,
    'skillId': skillId,
    'roleId': roleId,
    'name': name,
    'startMins': startMins,
    'endMins': endMins,
    'colorSlot': colorSlot,
    'entityType': entityType,
    'sourceDropIndex': sourceDropIndex,
  };

  factory ScheduleBlock.fromJson(Map<String, dynamic> j) => ScheduleBlock(
    id: j['id'] as String? ?? generateId(),
    skillId: j['skillId'] as String?,
    roleId: j['roleId'] as String?,
    name: j['name'] as String? ?? '',
    startMins: (j['startMins'] as num?)?.toInt() ?? 0,
    endMins: (j['endMins'] as num?)?.toInt() ?? 0,
    colorSlot: (j['colorSlot'] as num?)?.toInt() ?? 0,
    entityType: j['entityType'] as String? ?? 'skill',
    sourceDropIndex: (j['sourceDropIndex'] as num?)?.toInt() ?? 0,
  );
}

class ScheduleColumn {
  final String id;
  final List<ScheduleBlock> blocks;
  String? assignedWorkerId;
  final String? parentShiftId;

  ScheduleColumn({
    required this.id,
    required this.blocks,
    this.assignedWorkerId,
    this.parentShiftId,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'blocks': blocks.map((b) => b.toJson()).toList(),
    'assignedWorkerId': assignedWorkerId,
    'parentShiftId': parentShiftId,
  };

  factory ScheduleColumn.fromJson(Map<String, dynamic> j) => ScheduleColumn(
    id: j['id'] as String? ?? generateId(),
    blocks: (j['blocks'] as List?)
        ?.map((b) => ScheduleBlock.fromJson(b as Map<String, dynamic>))
        .toList() ?? [],
    assignedWorkerId: j['assignedWorkerId'] as String?,
    parentShiftId: j['parentShiftId'] as String?,
  );
}

class DropEntry {
  final String unitId;
  final String unitType; // "shift" | "role" | "skill" | "migration"
  final int timestamp;

  const DropEntry({
    required this.unitId,
    required this.unitType,
    required this.timestamp,
  });

  Map<String, dynamic> toJson() => {
    'unitId': unitId,
    'unitType': unitType,
    'timestamp': timestamp,
  };

  factory DropEntry.fromJson(Map<String, dynamic> j) => DropEntry(
    unitId: j['unitId'] as String? ?? '',
    unitType: j['unitType'] as String? ?? 'skill',
    timestamp: (j['timestamp'] as num?)?.toInt() ?? 0,
  );
}

class DaySchedule {
  final String dateKey;
  final List<ScheduleColumn> columns;
  final List<DropEntry> dropHistory;

  DaySchedule({
    required this.dateKey,
    required this.columns,
    required this.dropHistory,
  });

  Map<String, dynamic> toJson() => {
    'dateKey': dateKey,
    'columns': columns.map((c) => c.toJson()).toList(),
    'dropHistory': dropHistory.map((d) => d.toJson()).toList(),
  };

  factory DaySchedule.fromJson(Map<String, dynamic> j) => DaySchedule(
    dateKey: j['dateKey'] as String? ?? '',
    columns: (j['columns'] as List?)
        ?.map((c) => ScheduleColumn.fromJson(c as Map<String, dynamic>))
        .toList() ?? [],
    dropHistory: (j['dropHistory'] as List?)
        ?.map((d) => DropEntry.fromJson(d as Map<String, dynamic>))
        .toList() ?? [],
  );
}
```

- [ ] **Step 2: Verify no syntax errors**

Run: `cd /data/data/com.termux/files/usr/var/lib/proot-distro/installed-rootfs/ubuntu/home/flutteruser/flutterapps/schedee && proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze lib/core/models/day_schedule.dart 2>&1 | tail -5'`

- [ ] **Step 3: Commit**

```bash
git add lib/core/models/day_schedule.dart
git commit -m "feat: add DaySchedule, ScheduleColumn, ScheduleBlock, DropEntry models"
```

---

### Task 2: Update DayColumnEngine to produce ScheduleColumns

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart`

The existing `DayBlock` and `DayColumn` classes stay as-is for now (they're used by UI code that hasn't migrated yet). We add a NEW function `calculateScheduleColumns()` that produces `ScheduleColumn` objects. The old `calculateDayColumns()` remains until the UI migration tasks remove its callers.

- [ ] **Step 1: Add `calculateScheduleColumns()` function**

Add this function at the bottom of `day_column_engine.dart`. It takes a unitId and the current dropIndex, resolves it to skills/roles, creates `ScheduleBlock` objects with `colorSlot` + `entityType` (NOT Color objects), and runs greedy coloring to produce `ScheduleColumn` objects.

```dart
// Add import at top:
import '../models/day_schedule.dart';

// Add at bottom of file:

/// Converts a single unit into ScheduleBlocks.
List<ScheduleBlock> _unitToBlocks(String unitId, int dropIndex) {
  final db = AppDatabase.instance;

  if (db.shifts.any((s) => s.id == unitId)) {
    final blocks = <ScheduleBlock>[];
    // Skills directly in shift (not via role)
    for (final s in db.getShiftSkills(unitId)) {
      if (db.getSkillRole(s.id) != null) continue; // skip role-contained skills
      blocks.add(ScheduleBlock(
        id: generateId(),
        skillId: s.id,
        name: s.name,
        startMins: timeToMins(s.startTime),
        endMins: timeToMins(s.endTime),
        colorSlot: s.colorSlot,
        entityType: 'skill',
        sourceDropIndex: dropIndex,
      ));
    }
    // Roles in shift
    for (final r in db.getShiftRoles(unitId)) {
      final skills = db.getRoleSkills(r.id);
      int start = 8 * 60, end = 16 * 60;
      if (skills.isNotEmpty) {
        start = skills.map((s) => timeToMins(s.startTime)).reduce(min);
        end = skills.map((s) => timeToMins(s.endTime)).reduce(max);
      }
      blocks.add(ScheduleBlock(
        id: generateId(),
        roleId: r.id,
        name: r.name,
        startMins: start,
        endMins: end,
        colorSlot: r.colorSlot,
        entityType: 'role',
        sourceDropIndex: dropIndex,
      ));
    }
    return blocks;
  }

  if (db.roles.any((r) => r.id == unitId)) {
    final r = db.roles.firstWhere((r) => r.id == unitId);
    final skills = db.getRoleSkills(r.id);
    int start = 8 * 60, end = 16 * 60;
    if (skills.isNotEmpty) {
      start = skills.map((s) => timeToMins(s.startTime)).reduce(min);
      end = skills.map((s) => timeToMins(s.endTime)).reduce(max);
    }
    return [ScheduleBlock(
      id: generateId(),
      roleId: r.id,
      name: r.name,
      startMins: start,
      endMins: end,
      colorSlot: r.colorSlot,
      entityType: 'role',
      sourceDropIndex: dropIndex,
    )];
  }

  if (db.skills.any((s) => s.id == unitId)) {
    final s = db.skills.firstWhere((s) => s.id == unitId);
    return [ScheduleBlock(
      id: generateId(),
      skillId: s.id,
      name: s.name,
      startMins: timeToMins(s.startTime),
      endMins: timeToMins(s.endTime),
      colorSlot: s.colorSlot,
      entityType: 'skill',
      sourceDropIndex: dropIndex,
    )];
  }

  return [];
}

/// Greedy interval coloring → minimum ScheduleColumns.
List<ScheduleColumn> _greedySchedule(List<ScheduleBlock> blocks, {String? shiftId}) {
  if (blocks.isEmpty) return [];
  final sorted = [...blocks]..sort((a, b) => a.startMins.compareTo(b.startMins));
  final cols = <List<ScheduleBlock>>[];
  for (final b in sorted) {
    bool placed = false;
    for (final c in cols) {
      if (!c.any((x) => x.overlapsWith(b))) {
        c.add(b);
        placed = true;
        break;
      }
    }
    if (!placed) cols.add([b]);
  }
  return cols
      .map((c) => ScheduleColumn(
            id: generateId(),
            blocks: c,
            parentShiftId: shiftId,
          ))
      .toList();
}

/// Calculate schedule columns for a SINGLE unit (used at drop time).
/// Returns new columns to append to existing DaySchedule.columns.
List<ScheduleColumn> calculateScheduleColumns(String unitId, int dropIndex) {
  final db = AppDatabase.instance;

  String? shiftId;
  if (db.shifts.any((s) => s.id == unitId)) shiftId = unitId;

  final blocks = _unitToBlocks(unitId, dropIndex);
  return _greedySchedule(blocks, shiftId: shiftId);
}
```

- [ ] **Step 2: Verify no syntax errors**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze lib/core/utils/day_column_engine.dart 2>&1 | tail -5'`

- [ ] **Step 3: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: add calculateScheduleColumns() for snapshot column generation"
```

---

### Task 3: Add DaySchedule CRUD to AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart`

This is the core task. We add `_daySchedules` map, all CRUD methods, migration logic, and the new Hive key. The OLD `_dayAssignments` / `_columnAssignments` fields stay temporarily (removed in Task 4).

- [ ] **Step 1: Add import, field, Hive key, and parse helper**

At top of `app_database.dart`, add import:
```dart
import '../models/day_schedule.dart';
import '../utils/day_column_engine.dart' show calculateScheduleColumns, timeToMins;
```

After line 33 (`Map<String, Map<int, String>> _columnAssignments = {};`), add:
```dart
Map<String, DaySchedule> _daySchedules = {}; // "yyyy-MM-dd" → DaySchedule
```

After line 47 (`static const _kColumnAssignments = 'db_column_assignments';`), add:
```dart
static const _kDaySchedules = 'db_day_schedules';
```

Add parse helper after `_parseColumnAssignments()` (after line 837):
```dart
static Map<String, DaySchedule> _parseDaySchedules(String? json) {
  if (json == null) return {};
  try {
    final map = jsonDecode(json) as Map<String, dynamic>;
    return map.map((k, v) =>
        MapEntry(k, DaySchedule.fromJson(v as Map<String, dynamic>)));
  } catch (_) {
    return {};
  }
}
```

- [ ] **Step 2: Add migration + loading in `init()`**

Replace lines 62-63 in `init()`:
```dart
// OLD:
_dayAssignments      = _parseDayAssignments(box.get(_kDayAssignments));
_columnAssignments   = _parseColumnAssignments(box.get(_kColumnAssignments));

// NEW:
_dayAssignments      = _parseDayAssignments(box.get(_kDayAssignments));
_columnAssignments   = _parseColumnAssignments(box.get(_kColumnAssignments));
// Migration: convert old format → DaySchedule
if (box.containsKey(_kDayAssignments)) {
  _daySchedules = _migrateToDaySchedules();
  // Persist new format and delete old keys
  final schedJson = jsonEncode(
    _daySchedules.map((k, v) => MapEntry(k, v.toJson())),
  );
  await box.put(_kDaySchedules, schedJson);
  await box.delete(_kDayAssignments);
  await box.delete(_kColumnAssignments);
  _dayAssignments = {};
  _columnAssignments = {};
} else {
  _daySchedules = _parseDaySchedules(box.get(_kDaySchedules));
}
```

- [ ] **Step 3: Add migration helper method**

After the parse helpers:
```dart
Map<String, DaySchedule> _migrateToDaySchedules() {
  final result = <String, DaySchedule>{};
  for (final entry in _dayAssignments.entries) {
    final dateKey = entry.key;
    final unitIds = entry.value;
    if (unitIds.isEmpty) continue;

    final columns = <ScheduleColumn>[];
    // Use OLD calculateDayColumns approach: resolve all units at once
    for (final uid in unitIds) {
      columns.addAll(calculateScheduleColumns(uid, 0));
    }

    // Apply existing column assignments
    final colAss = _columnAssignments[dateKey] ?? {};
    for (final ca in colAss.entries) {
      final idx = ca.key;
      if (idx < columns.length) {
        columns[idx].assignedWorkerId = ca.value;
      }
    }

    result[dateKey] = DaySchedule(
      dateKey: dateKey,
      columns: columns,
      dropHistory: [DropEntry(
        unitId: 'migration',
        unitType: 'migration',
        timestamp: DateTime.now().millisecondsSinceEpoch,
      )],
    );
  }
  return result;
}
```

- [ ] **Step 4: Add `_daySchedules` to `_save()`**

In the `_save()` method, add to `Future.wait([...])`:
```dart
box.put(_kDaySchedules, jsonEncode(
  _daySchedules.map((k, v) => MapEntry(k, v.toJson())),
)),
```

- [ ] **Step 5: Add Schedule CRUD methods**

Add after the `// ── Column Assignments ──` section (before `// ── Auto-calculate role time range`):

```dart
// ── DaySchedule API ─────────────────────────────────────────────────

DaySchedule? getDaySchedule(String dateKey) => _daySchedules[dateKey];

List<ScheduleColumn> getDayColumns(String dateKey) =>
    _daySchedules[dateKey]?.columns ?? [];

/// Adds a unit to a day: calculates columns, appends to existing schedule.
Future<void> addUnitToDaySchedule(String dateKey, String unitId) async {
  final schedule = _daySchedules[dateKey] ?? DaySchedule(
    dateKey: dateKey,
    columns: [],
    dropHistory: [],
  );

  final dropIndex = schedule.dropHistory.length;
  final unitType = _resolveUnitType(unitId);
  final newCols = calculateScheduleColumns(unitId, dropIndex);

  final updatedColumns = [...schedule.columns, ...newCols];
  final updatedHistory = [...schedule.dropHistory, DropEntry(
    unitId: unitId,
    unitType: unitType,
    timestamp: DateTime.now().millisecondsSinceEpoch,
  )];

  _daySchedules[dateKey] = DaySchedule(
    dateKey: dateKey,
    columns: updatedColumns,
    dropHistory: updatedHistory,
  );
  await _save();
}

String _resolveUnitType(String unitId) {
  if (_shifts.any((s) => s.id == unitId)) return 'shift';
  if (_roles.any((r) => r.id == unitId)) return 'role';
  return 'skill';
}

/// Assigns a worker to a column. Returns false if not competent.
Future<bool> assignWorkerToScheduleColumn(
    String dateKey, String columnId, String workerId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return false;

  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return false;

  // Competency check
  final worker = getWorkerById(workerId);
  if (worker == null) return false;

  final requiredSkillIds = <String>{};
  for (final b in col.blocks) {
    if (b.roleId != null) {
      for (final s in getRoleSkills(b.roleId!)) requiredSkillIds.add(s.id);
    } else if (b.skillId != null) {
      requiredSkillIds.add(b.skillId!);
    }
  }
  if (requiredSkillIds.isNotEmpty &&
      !requiredSkillIds.every((id) => worker.competencyIds.contains(id))) {
    return false;
  }

  col.assignedWorkerId = workerId;
  await _save();
  return true;
}

/// Removes worker from a column.
Future<void> unassignWorkerFromScheduleColumn(
    String dateKey, String columnId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;

  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;

  col.assignedWorkerId = null;
  await _save();
}

/// Removes a block from a column. If column becomes empty, removes column.
Future<void> removeBlockFromColumn(
    String dateKey, String columnId, String blockId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;

  final colIdx = schedule.columns.indexWhere((c) => c.id == columnId);
  if (colIdx < 0) return;

  final col = schedule.columns[colIdx];
  col.blocks.removeWhere((b) => b.id == blockId);

  if (col.blocks.isEmpty) {
    schedule.columns.removeAt(colIdx);
  }

  if (schedule.columns.isEmpty) {
    _daySchedules.remove(dateKey);
  }

  await _save();
}

/// Removes an entire column.
Future<void> removeScheduleColumn(String dateKey, String columnId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;

  schedule.columns.removeWhere((c) => c.id == columnId);

  if (schedule.columns.isEmpty) {
    _daySchedules.remove(dateKey);
  }

  await _save();
}

/// Removes all columns belonging to a shift.
Future<void> removeShiftColumns(String dateKey, String parentShiftId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;

  schedule.columns.removeWhere((c) => c.parentShiftId == parentShiftId);

  if (schedule.columns.isEmpty) {
    _daySchedules.remove(dateKey);
  }

  await _save();
}

/// Adds a block to an existing column. Returns false if incompatible.
Future<bool> addBlockToColumn(
    String dateKey, String columnId, ScheduleBlock block) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return false;

  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return false;

  // Overlap check
  if (col.blocks.any((b) => b.overlapsWith(block))) return false;

  // Competency check if worker assigned
  if (col.assignedWorkerId != null) {
    final worker = getWorkerById(col.assignedWorkerId!);
    if (worker != null) {
      final skillId = block.skillId;
      final roleId = block.roleId;
      if (skillId != null && !worker.competencyIds.contains(skillId)) {
        return false;
      }
      if (roleId != null) {
        final roleSkills = getRoleSkills(roleId);
        if (!roleSkills.every((s) => worker.competencyIds.contains(s.id))) {
          return false;
        }
      }
    }
  }

  col.blocks.add(block);
  await _save();
  return true;
}

/// Moves a block between columns. Returns false if incompatible.
Future<bool> moveBlock(
    String dateKey, String fromColumnId, String toColumnId, String blockId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return false;

  final fromCol = schedule.columns.where((c) => c.id == fromColumnId).firstOrNull;
  final toCol = schedule.columns.where((c) => c.id == toColumnId).firstOrNull;
  if (fromCol == null || toCol == null) return false;

  final blockIdx = fromCol.blocks.indexWhere((b) => b.id == blockId);
  if (blockIdx < 0) return false;
  final block = fromCol.blocks[blockIdx];

  // Overlap check
  if (toCol.blocks.any((b) => b.overlapsWith(block))) return false;

  // Competency check on target
  if (toCol.assignedWorkerId != null) {
    final worker = getWorkerById(toCol.assignedWorkerId!);
    if (worker != null) {
      if (block.skillId != null && !worker.competencyIds.contains(block.skillId!)) {
        return false;
      }
      if (block.roleId != null) {
        final roleSkills = getRoleSkills(block.roleId!);
        if (!roleSkills.every((s) => worker.competencyIds.contains(s.id))) {
          return false;
        }
      }
    }
  }

  fromCol.blocks.removeAt(blockIdx);
  toCol.blocks.add(block);

  // Remove empty source column
  if (fromCol.blocks.isEmpty) {
    schedule.columns.removeWhere((c) => c.id == fromColumnId);
  }

  await _save();
  return true;
}

/// Clears entire day schedule.
Future<void> clearDaySchedule(String dateKey) async {
  _daySchedules.remove(dateKey);
  await _save();
}

/// Clears all schedules for a month.
Future<void> clearMonthSchedule(int year, int month) async {
  final prefix =
      '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
  _daySchedules.removeWhere((k, _) => k.startsWith(prefix));
  await _save();
}

/// Returns columns compatible with a worker (competent AND not taken by another).
List<ScheduleColumn> getCompatibleColumns(String dateKey, String workerId) {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return [];

  final worker = getWorkerById(workerId);
  if (worker == null) return [];

  return schedule.columns.where((col) {
    // Check: not assigned to someone else
    if (col.assignedWorkerId != null && col.assignedWorkerId != workerId) {
      return false;
    }
    // Check competency
    final requiredSkillIds = <String>{};
    for (final b in col.blocks) {
      if (b.roleId != null) {
        for (final s in getRoleSkills(b.roleId!)) requiredSkillIds.add(s.id);
      } else if (b.skillId != null) {
        requiredSkillIds.add(b.skillId!);
      }
    }
    return requiredSkillIds.isEmpty ||
        requiredSkillIds.every((id) => worker.competencyIds.contains(id));
  }).toList();
}

/// Returns all worker IDs that have at least one column assignment in the month.
Set<String> getAssignedWorkerIdsForMonth(int year, int month) {
  final prefix =
      '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
  final result = <String>{};
  for (final entry in _daySchedules.entries) {
    if (!entry.key.startsWith(prefix)) continue;
    for (final col in entry.value.columns) {
      if (col.assignedWorkerId != null) {
        result.add(col.assignedWorkerId!);
      }
    }
  }
  return result;
}
```

- [ ] **Step 6: Verify no syntax errors**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze lib/core/database/app_database.dart 2>&1 | tail -10'`

- [ ] **Step 7: Commit**

```bash
git add lib/core/database/app_database.dart
git commit -m "feat: add DaySchedule CRUD methods and migration to AppDatabase"
```

---

## Chunk 2: Migrate UI — Calendar Grid + Daily Breakdown

### Task 4: Migrate CalendarGrid to read from DaySchedule

**Files:**
- Modify: `lib/presentation/widgets/calendar_grid.dart`

The CalendarGrid currently receives `dayColors: Map<String, List<Color>>` from its parent. The parent constructs this from `getDayUnitIds()` + `_entityColors()`. We need to change the PARENT to construct dayColors from `getDayColumns()` instead.

The CalendarGrid widget itself doesn't need to change — it still receives `dayColors` and `onDrop`. The change is in the parent that BUILDS the dayColors map and the onDrop callback.

We need to find where CalendarGrid is instantiated and change the data source.

- [ ] **Step 1: Find CalendarGrid instantiation**

Search for `CalendarGrid(` in the codebase to find the parent widget that builds dayColors and passes onDrop. Then modify the parent to:
1. Build dayColors from `db.getDayColumns(dateKey)` → extract first block's color per column
2. Change onDrop to call `db.addUnitToDaySchedule(date, unitId)` instead of `db.addUnitToDay(date, unitId)`

The dayColors construction should look like:
```dart
// OLD: from getDayUnitIds + _entityColors
// NEW:
final dayColors = <String, List<Color>>{};
for (final entry in /* dates in current month */) {
  final cols = db.getDayColumns(dateKey);
  if (cols.isNotEmpty) {
    dayColors[dateKey] = cols.map((col) {
      if (col.blocks.isEmpty) return const Color(0xFFADB5BD);
      final b = col.blocks.first;
      final colors = b.entityType == 'role'
          ? getRoleGradient(b.colorSlot)
          : getSkillGradient(b.colorSlot);
      return colors.first;
    }).toList();
  }
}
```

- [ ] **Step 2: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "feat: migrate CalendarGrid parent to read dayColors from DaySchedule"
```

---

### Task 5: Migrate DailyBreakdownOverlay to use DaySchedule

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

This is the most impactful UI change. Currently:
- `_cols` is `List<DayColumn>` calculated once in `initState`
- Worker assign/remove are local `setState`
- Block move is local `setState`

After migration:
- Read `getDayColumns(dateKey)` — but we need to convert `ScheduleColumn` → rendering
- Worker assign/remove call DB methods
- Block move calls DB methods
- The widget becomes a `ListenableBuilder` wrapper so it auto-refreshes on any change

- [ ] **Step 1: Replace DayColumn references with ScheduleColumn**

Change imports:
```dart
// ADD:
import '../../core/models/day_schedule.dart';
```

Replace `_BlockDrag` to use ScheduleBlock:
```dart
class _BlockDrag {
  final String colId;   // was colIdx
  final ScheduleBlock block;
  const _BlockDrag({required this.colId, required this.block});
}
```

Change `_cols` type and initialization:
```dart
// OLD:
late List<DayColumn> _cols;
// initState: _cols = calculateDayColumns(widget.dateKey);

// NEW: read from DB
List<ScheduleColumn> get _cols =>
    AppDatabase.instance.getDayColumns(widget.dateKey);
```

Remove `_cols` from state entirely — make the widget rebuild from DB on every change by wrapping in ListenableBuilder.

- [ ] **Step 2: Replace block move with DB call**

```dart
// OLD:
void _moveBlock(_BlockDrag drag, int targetIdx) {
  setState(() {
    _cols[drag.colIdx].blocks.remove(drag.block);
    _cols[targetIdx].blocks.add(drag.block);
  });
}

// NEW:
Future<void> _moveBlock(_BlockDrag drag, String targetColId) async {
  await AppDatabase.instance.moveBlock(
    widget.dateKey, drag.colId, targetColId, drag.block.id,
  );
}
```

- [ ] **Step 3: Replace worker assign/remove with DB calls**

```dart
// OLD:
onAssign: (workerId, idx) =>
    setState(() => _cols[idx].assignedWorkerId = workerId),
onRemove: (idx) =>
    setState(() => _cols[idx].assignedWorkerId = null),

// NEW:
onAssign: (workerId, colId) async {
  await AppDatabase.instance.assignWorkerToScheduleColumn(
    widget.dateKey, colId, workerId,
  );
},
onRemove: (colId) async {
  await AppDatabase.instance.unassignWorkerFromScheduleColumn(
    widget.dateKey, colId,
  );
},
```

- [ ] **Step 4: Update `_WorkerHeader` to use ScheduleColumn**

Change `_WorkerHeader` to accept `List<ScheduleColumn>` and use `col.id` instead of integer index. The `isCompatible` check needs to be done via the DB's competency logic.

- [ ] **Step 5: Update `_BlockChip` to use ScheduleBlock**

The `_BlockChip` currently reads `block.colors` directly. Change to resolve colors at render time:
```dart
// OLD: block.colors
// NEW:
final colors = block.entityType == 'role'
    ? getRoleGradient(block.colorSlot)
    : getSkillGradient(block.colorSlot);
```

Also update `block.isRole` → `block.roleId != null`.

- [ ] **Step 6: Wrap main build in ListenableBuilder**

```dart
@override
Widget build(BuildContext context) {
  return Material(
    color: AppColors.background,
    child: ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (context, _) {
        final cols = AppDatabase.instance.getDayColumns(widget.dateKey);
        return Column(
          children: [
            _TopBar(dateKey: widget.dateKey, onClose: widget.onClose),
            Expanded(
              child: cols.isEmpty
                  ? const Center(child: Text('Nincs tartalom erre a napra.',
                      style: TextStyle(color: AppColors.textSecondary)))
                  : _buildBody(cols),
            ),
          ],
        );
      },
    ),
  );
}
```

- [ ] **Step 7: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 8: Commit**

```bash
git add lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: migrate DailyBreakdownOverlay to centralized DaySchedule"
```

---

## Chunk 3: Migrate UI — List Mode + Worker Mode

### Task 6: Migrate ListModeGrid to use DaySchedule

**Files:**
- Modify: `lib/presentation/widgets/list_mode_grid.dart`

Key changes:
1. Remove `_colAss` local map — read assignments from DB
2. Remove `_dayAss` local map — read from `getDaySchedule()`
3. Auto-populate `_visibleWorkerIds` from `getAssignedWorkerIdsForMonth()`
4. Change `_assignCol` to call `assignWorkerToScheduleColumn()`
5. Change `_ColEntry` to use `columnId: String` instead of `idx: int`
6. Change `onUnitDrop` to call `addUnitToDaySchedule()`

- [ ] **Step 1: Replace `_ColEntry` with column ID**

```dart
// OLD:
class _ColEntry {
  final String dateKey;
  final String unitId;
  final int idx;
  const _ColEntry(this.dateKey, this.unitId, this.idx);
}

// NEW:
class _ColEntry {
  final String dateKey;
  final String columnId;
  final ScheduleColumn column;
  const _ColEntry(this.dateKey, this.columnId, this.column);
}
```

- [ ] **Step 2: Replace `_loadData()` to read from DaySchedule**

```dart
void _loadData() {
  final db = AppDatabase.instance;
  _allWorkers = db.workers.toList();
  // Remove stale visible IDs
  final ids = _allWorkers.map((w) => w.id).toSet();
  _visibleWorkerIds.removeWhere((id) => !ids.contains(id));
  // Auto-add workers that have assignments this month
  final (year, month) = _monthVal.value;
  final assignedIds = db.getAssignedWorkerIdsForMonth(year, month);
  for (final id in assignedIds) {
    if (!_visibleWorkerIds.contains(id)) _visibleWorkerIds.add(id);
  }
}
```

- [ ] **Step 3: Replace `_assignCol` with DB call**

```dart
Future<void> _assignCol(_ColEntry col, String workerId) async {
  await AppDatabase.instance.assignWorkerToScheduleColumn(
    col.dateKey, col.columnId, workerId,
  );
  _stopScroll();
  if (mounted) {
    setState(() {
      _compatibleWids = null;
      _dragDateKey = null;
      // Auto-add worker to visible if not already
      if (!_visibleWorkerIds.contains(workerId)) {
        _visibleWorkerIds.add(workerId);
      }
    });
  }
}
```

- [ ] **Step 4: Replace `onUnitDrop` with `addUnitToDaySchedule`**

```dart
onUnitDrop: (uid) {
  AppDatabase.instance.addUnitToDaySchedule(dk, uid).then((_) {
    if (mounted) setState(_loadData);
  });
},
```

- [ ] **Step 5: Update `_UnitsCell._colBody()` to use ScheduleColumns**

```dart
// Instead of building _ColEntry from unitIds indices:
Widget _colBody() {
  final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
  if (schedule == null || schedule.columns.isEmpty) return const SizedBox.shrink();
  final cols = schedule.columns
      .map((c) => _ColEntry(widget.dateKey, c.id, c))
      .toList();
  // ... rest of pagination and rendering
}
```

- [ ] **Step 6: Update `_assignedColors` to read from DaySchedule**

```dart
List<Color> _assignedColors(String dateKey, String workerId) {
  final cols = AppDatabase.instance.getDayColumns(dateKey);
  return cols
      .where((c) => c.assignedWorkerId == workerId)
      .map((c) {
        if (c.blocks.isEmpty) return const Color(0xFFADB5BD);
        final b = c.blocks.first;
        final colors = b.entityType == 'role'
            ? getRoleGradient(b.colorSlot)
            : getSkillGradient(b.colorSlot);
        return colors.first;
      })
      .toList();
}
```

- [ ] **Step 7: Remove `_colAss` and `_dayAss` fields**

Remove these fields entirely:
```dart
// REMOVE:
Map<String, List<String>> _dayAss = {};
Map<String, String> _colAss = {};
```

- [ ] **Step 8: Wrap body in ListenableBuilder**

The outer `build()` should be inside a `ListenableBuilder` on `AppDatabase.instance` so changes from other modes trigger rebuild.

- [ ] **Step 9: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 10: Commit**

```bash
git add lib/presentation/widgets/list_mode_grid.dart
git commit -m "feat: migrate ListModeGrid to centralized DaySchedule"
```

---

### Task 7: Migrate WorkerScheduleSection to use DaySchedule

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

Key changes:
1. `_WorkerMiniCalendar` uses `getDayColumns()` instead of `calculateDayColumns()`
2. `_DayCell` uses `getCompatibleColumns()` for filtering
3. Assign/unassign calls use `columnId: String` instead of `colIdx: int`
4. `_assignedCount` reads from DaySchedule columns

- [ ] **Step 1: Replace `calculateDayColumns` import with DaySchedule import**

```dart
// REMOVE: import '../../core/utils/day_column_engine.dart';
// ADD:
import '../../core/models/day_schedule.dart';
```

- [ ] **Step 2: Update `_assignedCount` getter**

```dart
int get _assignedCount {
  final db = AppDatabase.instance;
  final prefix = '${widget.year.toString().padLeft(4, '0')}-'
      '${widget.month.toString().padLeft(2, '0')}-';
  int count = 0;
  // Iterate daySchedules for the month
  for (int d = 1; d <= DateTime(widget.year, widget.month + 1, 0).day; d++) {
    final dk = '${prefix}${d.toString().padLeft(2, '0')}';
    final cols = db.getDayColumns(dk);
    count += cols.where((c) => c.assignedWorkerId == widget.worker.id).length;
  }
  return count;
}
```

- [ ] **Step 3: Update `_WorkerMiniCalendar` to use `getDayColumns()`**

```dart
// OLD:
final cols = calculateDayColumns(dk);

// NEW:
final cols = AppDatabase.instance.getDayColumns(dk);
```

Change cache type from `Map<String, List<DayColumn>>` to `Map<String, List<ScheduleColumn>>`.

- [ ] **Step 4: Update `_DayCell` to use ScheduleColumn**

```dart
// Change type from List<DayColumn> to List<ScheduleColumn>
final List<ScheduleColumn> columns;

// Change compatibility check:
// OLD: if (!col.isCompatible(worker.id)) continue;
// NEW:
final compatCols = AppDatabase.instance.getCompatibleColumns(dateKey, worker.id);
final compatIds = compatCols.map((c) => c.id).toSet();
// then: if (!compatIds.contains(col.id)) continue;

// Change assign/unassign:
// OLD:
await db.unassignWorkerFromColumn(dateKey, i);
await db.assignWorkerToColumn(dateKey, i, worker.id);

// NEW:
await db.unassignWorkerFromScheduleColumn(dateKey, col.id);
await db.assignWorkerToScheduleColumn(dateKey, col.id, worker.id);
```

- [ ] **Step 5: Update block color resolution**

```dart
// OLD: col.blocks.first.colors.first
// NEW:
final b = col.blocks.first;
final blockColor = b.entityType == 'role'
    ? getRoleGradient(b.colorSlot).first
    : getSkillGradient(b.colorSlot).first;
```

- [ ] **Step 6: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 7: Commit**

```bash
git add lib/presentation/screens/worker_schedule_section.dart
git commit -m "feat: migrate WorkerScheduleSection to centralized DaySchedule"
```

---

## Chunk 4: Cleanup Old Code + is24h Skill

### Task 8: Remove old `_dayAssignments` and `_columnAssignments` from AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart`

After all UI modes are migrated, remove:
1. `_dayAssignments` field and `_columnAssignments` field
2. All old CRUD methods: `getDayUnitIds()`, `addUnitToDay()`, `removeUnitFromDay()`, `clearDay()`, `clearMonth()`, `allDayAssignments`, `getColumnAssignments()`, `allColumnAssignments`, old `assignWorkerToColumn()`, old `unassignWorkerFromColumn()`
3. `_kDayAssignments` and `_kColumnAssignments` constants
4. `_parseDayAssignments()` and `_parseColumnAssignments()` methods
5. The old serialization in `_save()`
6. The old loading in `init()` (migration code stays for safety — checks if old keys exist)

- [ ] **Step 1: Remove old fields, constants, getters, methods, and parsers**

Remove all the items listed above. Keep the migration code in `init()` as a safety net.

- [ ] **Step 2: Remove old `calculateDayColumns()` callers**

Search for any remaining references to `calculateDayColumns()` in UI code. If none remain (all migrated in Tasks 4-7), this is a no-op.

- [ ] **Step 3: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 4: Commit**

```bash
git add lib/core/database/app_database.dart
git commit -m "refactor: remove old _dayAssignments and _columnAssignments"
```

---

### Task 9: Add `is24h` field to Skill model

**Files:**
- Modify: `lib/core/models/skill.dart`

- [ ] **Step 1: Add `is24h` field**

```dart
class Skill {
  // ... existing fields ...
  final bool is24h;

  const Skill({
    // ... existing params ...
    this.is24h = false,
  });

  Skill copyWith({
    // ... existing params ...
    bool? is24h,
  }) {
    return Skill(
      // ... existing ...
      is24h: is24h ?? this.is24h,
    );
  }

  Map<String, dynamic> toJson() => {
    // ... existing ...
    'is24h': is24h,
  };

  factory Skill.fromJson(Map<String, dynamic> json) => Skill(
    // ... existing ...
    is24h: json['is24h'] as bool? ?? false,
  );
}
```

- [ ] **Step 2: Update `calculateScheduleColumns` to handle is24h**

In `day_column_engine.dart`, update `_unitToBlocks`:
```dart
// When creating a ScheduleBlock from a skill:
startMins: s.is24h ? 0 : timeToMins(s.startTime),
endMins: s.is24h ? 1440 : timeToMins(s.endTime),
```

- [ ] **Step 3: Verify app builds**

Run: `proot-distro login ubuntu --user flutteruser -- bash -c 'cd ~/flutterapps/schedee && flutter analyze 2>&1 | tail -10'`

- [ ] **Step 4: Commit**

```bash
git add lib/core/models/skill.dart lib/core/utils/day_column_engine.dart
git commit -m "feat: add is24h field to Skill model"
```

---

### Task 10: Add `is24h` checkbox to Add/Edit Skill screens

**Files:**
- Modify: `lib/presentation/screens/add_skill_screen.dart`
- Modify: `lib/presentation/screens/edit_skill_screen.dart`

- [ ] **Step 1: Find and read add_skill_screen.dart and edit_skill_screen.dart**

Search for the endTime picker section. When `is24h` is checked:
- Hide end time picker
- Set startTime to "00:00" (or keep user's choice)
- On save, pass `is24h: true` to createSkill/updateSkill

- [ ] **Step 2: Add `_is24h` state variable and checkbox widget**

In both screens, add a `bool _is24h = false;` state variable and a `CheckboxListTile` or `SwitchListTile`:
```dart
SwitchListTile(
  title: const Text('24 órás'),
  value: _is24h,
  onChanged: (v) => setState(() => _is24h = v),
),
```

When `_is24h` is true, hide the end time picker.

- [ ] **Step 3: Pass `is24h` on save**

```dart
await db.createSkill(
  // ... existing params ...
  is24h: _is24h,
);
```

- [ ] **Step 4: Verify app builds**

- [ ] **Step 5: Commit**

```bash
git add lib/presentation/screens/add_skill_screen.dart lib/presentation/screens/edit_skill_screen.dart
git commit -m "feat: add 24h checkbox to add/edit skill screens"
```

---

## Implementation Notes

### Execution order
Tasks MUST be executed sequentially: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. Each task depends on the previous.

### Key risk
The migration (Task 3, Step 2-3) must be tested carefully. If the old Hive keys exist, the migration converts them and deletes the old keys. This is idempotent and safe.

### What NOT to change
- The CalendarGrid widget itself (CustomPainter, drag target) — only change the PARENT that provides dayColors
- The DayColumnEngine's old `DayBlock`/`DayColumn` classes — leave them until Task 8 cleanup
- Worker, Team, Tag, Role, Shift CRUD in AppDatabase — these are untouched
- The bottom card menu hierarchy (MenuItemEntry, UnitEntry) — untouched

### Testing strategy
After each task, the user runs `flutter run` in their separate terminal and verifies:
1. App starts without crash (migration works)
2. Existing schedule data appears correctly
3. Each mode shows consistent data
