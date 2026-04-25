# Tag/Role/Round-Robin System Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Activate tags inside Roles, lift tag overlap restrictions, add tag-aware column grouping, and implement the RoundRobinConstraint model with solver logic.

**Architecture:** Three-phase approach — (1) Tag activation changes (TagManager + UI), (2) Tag-aware column engine (ScheduleBlock + day_column_engine), (3) RR constraint model + DB + solver. Each phase is independently testable and deployable.

**Tech Stack:** Flutter/Dart, Hive database, existing app architecture (core/models, core/utils, core/database, presentation/widgets, presentation/screens)

**Spec:** `docs/superpowers/specs/2026-03-12-tag-role-rr-design.md`
**Full spec:** `PROJECT.md` (Tag System, Role, Round-Robin System sections)

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/core/models/rr_constraint.dart` | RoundRobinConstraint model + RRMode enum |
| `lib/core/utils/rr_solver.dart` | Round-robin rotation logic (time alignment, per-slot/per-day swap) |

### Modified files
| File | Changes |
|------|---------|
| `lib/core/utils/tag_manager.dart` | `isTagActive()` → always true; remove `getInactiveSkillIdsForTag()` |
| `lib/presentation/widgets/skill_card.dart` | Remove `isInRole` property; tag badge always full opacity |
| `lib/presentation/screens/role_section.dart` | Stop passing `isInRole` to SkillCard |
| `lib/core/models/day_schedule.dart` | Add `tagId` and `roleId` fields to ScheduleBlock |
| `lib/core/utils/day_column_engine.dart` | Tag-aware column grouping; overlap exception for same tag/role |
| `lib/core/database/app_database.dart` | CRUD for RoundRobinConstraint; new storage key |

---

## Chunk 1: Tag Activation (foundation)

These changes make tags active everywhere — inside Roles, overlapping, etc. This is the prerequisite for everything else.

---

### Task 1: TagManager — tags always active

**Files:**
- Modify: `lib/core/utils/tag_manager.dart:17-45`

- [ ] **Step 1: Update `isTagActive()` to always return true**

Open `lib/core/utils/tag_manager.dart`. Change line 17-18:

```dart
// BEFORE:
static bool isTagActive(String skillId) {
    return AppDatabase.instance.getSkillRole(skillId) == null;
}

// AFTER:
static bool isTagActive(String skillId) {
    return true;
}
```

- [ ] **Step 2: Remove `getInactiveSkillIdsForTag()` method**

Delete lines 38-45 (`getInactiveSkillIdsForTag` method) — it returns skills where `!isTagActive()`, which is now always empty.

- [ ] **Step 3: Simplify `getActiveSkillIdsForTag()`**

Since `isTagActive()` is always true, the `.where()` filter is redundant. Simplify:

```dart
// BEFORE:
static List<String> getActiveSkillIdsForTag(String tagId) {
    final db = AppDatabase.instance;
    return db.getTagSkills(tagId)
        .where((s) => isTagActive(s.id))
        .map((s) => s.id)
        .toList();
}

// AFTER:
static List<String> getActiveSkillIdsForTag(String tagId) {
    final db = AppDatabase.instance;
    return db.getTagSkills(tagId).map((s) => s.id).toList();
}
```

- [ ] **Step 4: Verify no other code calls `getInactiveSkillIdsForTag`**

Run: `grep -rn "getInactiveSkillIdsForTag" lib/`

Expected: Only the deleted method definition. If any callers exist, remove those calls.

- [ ] **Step 5: Hot-restart the app and verify tags show at full strength inside Roles**

Tags on skills inside Roles should now appear in tag filter results. The tag badge opacity fix is in the next task.

- [ ] **Step 6: Commit**

```bash
git add lib/core/utils/tag_manager.dart
git commit -m "feat: tags always active — remove Role-based tag suppression"
```

---

### Task 2: SkillCard — remove isInRole tag dimming

**Files:**
- Modify: `lib/presentation/widgets/skill_card.dart:16,24,71`
- Modify: `lib/presentation/screens/role_section.dart` (multiple lines)

- [ ] **Step 1: Remove `isInRole` property from SkillCard**

In `lib/presentation/widgets/skill_card.dart`, remove the `isInRole` field and constructor parameter:

```dart
// REMOVE these lines:
final bool isInRole;
// In constructor, REMOVE:
this.isInRole = false,
```

- [ ] **Step 2: Remove opacity conditional on tag badge**

In the same file, change line 71 from:

```dart
opacity: isInRole ? 0.30 : 1.0,
```

To simply remove the `Opacity` widget wrapper entirely. The tag badge should always render at full opacity. Replace the `Opacity(opacity: ..., child: Container(...))` with just the `Container(...)`.

Before (lines 70-88):
```dart
child: Opacity(
    opacity: isInRole ? 0.30 : 1.0,
    child: Container(
      width: 20, height: 20,
      ...
    ),
),
```

After:
```dart
child: Container(
    width: 20, height: 20,
    ...
),
```

- [ ] **Step 3: Remove all `isInRole:` arguments from role_section.dart**

In `lib/presentation/screens/role_section.dart`, find all occurrences of `isInRole:` and remove them. There are approximately 10 occurrences on lines: 959, 961, 966, 1028, 1031, 1032, 1630, 1633, 1634, 3548.

For each occurrence, remove the `isInRole: AppDatabase.instance.getSkillRole(skill.id) != null` or `isInRole: false` parameter.

Example — line 959:
```dart
// BEFORE:
child: SkillCard(skill: skill, tag: AppDatabase.instance.getSkillTag(skill.id), isInRole: AppDatabase.instance.getSkillRole(skill.id) != null)

// AFTER:
child: SkillCard(skill: skill, tag: AppDatabase.instance.getSkillTag(skill.id))
```

- [ ] **Step 4: Verify compilation**

Run: `flutter analyze` (or hot-restart)

Expected: No errors. SkillCard no longer has `isInRole` parameter.

- [ ] **Step 5: Commit**

```bash
git add lib/presentation/widgets/skill_card.dart lib/presentation/screens/role_section.dart
git commit -m "feat: tag badge always full opacity — remove isInRole dimming"
```

---

## Chunk 2: Tag-Aware Column Engine

The day_column_engine currently uses simple greedy interval coloring with no tag awareness. This chunk adds:
- `tagId` field to ScheduleBlock
- Tag-based column grouping (same tag → same column)
- Overlap exception (same tag or same role → allowed in same column)

---

### Task 3: Add tagId to ScheduleBlock

**Files:**
- Modify: `lib/core/models/day_schedule.dart:3-54`

- [ ] **Step 1: Add `tagId` field to ScheduleBlock**

In `lib/core/models/day_schedule.dart`, add `tagId` to ScheduleBlock:

```dart
class ScheduleBlock {
  final String id;
  final String? skillId;
  final String? roleId;
  final String? tagId;      // ← NEW: tag for column grouping + RR
  final String name;
  final int startMins;
  final int endMins;
  final int colorSlot;
  final String entityType;
  final int sourceDropIndex;

  const ScheduleBlock({
    required this.id,
    this.skillId,
    this.roleId,
    this.tagId,              // ← NEW
    required this.name,
    required this.startMins,
    required this.endMins,
    required this.colorSlot,
    required this.entityType,
    required this.sourceDropIndex,
  });
```

- [ ] **Step 2: Update toJson/fromJson for tagId**

In `toJson()`:
```dart
Map<String, dynamic> toJson() => {
    'id': id,
    'skillId': skillId,
    'roleId': roleId,
    'tagId': tagId,          // ← NEW
    'name': name,
    ...
};
```

In `fromJson()`:
```dart
factory ScheduleBlock.fromJson(Map<String, dynamic> j) => ScheduleBlock(
    id: j['id'] as String? ?? generateId(),
    skillId: j['skillId'] as String?,
    roleId: j['roleId'] as String?,
    tagId: j['tagId'] as String?,    // ← NEW
    name: j['name'] as String? ?? '',
    ...
);
```

- [ ] **Step 3: Commit**

```bash
git add lib/core/models/day_schedule.dart
git commit -m "feat: add tagId field to ScheduleBlock for column grouping"
```

---

### Task 4: Populate tagId in day_column_engine

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart:18-94`

- [ ] **Step 1: Populate tagId for standalone skill blocks**

In `_unitToBlocks()`, when creating ScheduleBlock for a standalone skill (not via role), add `tagId`:

For skills directly in shift (line 26-35):
```dart
blocks.add(ScheduleBlock(
    id: generateId(),
    skillId: s.id,
    tagId: db.getSkillTagId(s.id),   // ← NEW
    name: s.name,
    startMins: s.is24h ? 0 : timeToMins(s.startTime),
    endMins: s.is24h ? 1440 : timeToMins(s.endTime),
    colorSlot: s.colorSlot,
    entityType: 'skill',
    sourceDropIndex: dropIndex,
));
```

For standalone skill (line 81-90):
```dart
return [ScheduleBlock(
    id: generateId(),
    skillId: s.id,
    tagId: db.getSkillTagId(s.id),   // ← NEW
    name: s.name,
    startMins: s.is24h ? 0 : timeToMins(s.startTime),
    endMins: s.is24h ? 1440 : timeToMins(s.endTime),
    colorSlot: s.colorSlot,
    entityType: 'skill',
    sourceDropIndex: dropIndex,
)];
```

- [ ] **Step 2: Add import for tag_manager**

At top of `day_column_engine.dart`, the `db.getSkillTagId()` call is already available via AppDatabase. No extra import needed since `AppDatabase` is already imported.

- [ ] **Step 3: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: populate tagId on ScheduleBlocks in column engine"
```

---

### Task 5: Tag-aware column grouping in greedy scheduler

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart:96-120`

This is the key algorithm change. The current greedy scheduler places blocks into the first non-overlapping column. The new version must:
1. Group same-tag blocks into the same column
2. Allow overlap if blocks share a tag or a roleId

- [ ] **Step 1: Replace `_greedySchedule` with tag-aware version**

Replace the entire `_greedySchedule` function (lines 97-120) with:

```dart
/// Tag-aware greedy column scheduler.
/// 1. Pre-groups blocks by tag (same tag → same column)
/// 2. Allows overlap within same tag or same roleId
/// 3. Falls back to greedy interval coloring for untagged blocks
List<ScheduleColumn> _greedySchedule(List<ScheduleBlock> blocks, {String? shiftId, int dropIndex = 0}) {
  if (blocks.isEmpty) return [];

  // Separate tagged and untagged blocks
  final tagged = <String, List<ScheduleBlock>>{}; // tagId → blocks
  final untagged = <ScheduleBlock>[];

  for (final b in blocks) {
    if (b.tagId != null) {
      tagged.putIfAbsent(b.tagId!, () => []).add(b);
    } else {
      untagged.add(b);
    }
  }

  final cols = <List<ScheduleBlock>>[];

  // Phase 1: Each tag group gets its own column
  for (final entry in tagged.entries) {
    final tagBlocks = entry.value
      ..sort((a, b) => a.startMins.compareTo(b.startMins));
    cols.add(tagBlocks);
  }

  // Phase 2: Place untagged blocks via greedy interval coloring
  final sortedUntagged = [...untagged]
    ..sort((a, b) => a.startMins.compareTo(b.startMins));

  for (final b in sortedUntagged) {
    bool placed = false;
    for (final c in cols) {
      // Can place in this column if:
      // - no overlap with existing blocks, OR
      // - overlap is with a block sharing the same roleId
      final hasConflict = c.any((x) =>
        x.overlapsWith(b) &&
        !(b.roleId != null && b.roleId == x.roleId));
      if (!hasConflict) {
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
            sourceDropIndex: dropIndex,
          ))
      .toList();
}
```

- [ ] **Step 2: Test by dropping a shift with tagged skills onto a day**

Create test scenario:
1. Create 3 skills: Fekteto 8-12, 12-16, 16-20 → assign tag1
2. Create 3 skills: Vizsgalo 8-12, 12-16, 16-20 → assign tag2
3. Put all in a Shift
4. Drop onto a day

Expected: 2 columns — Column 1 has all tag1 skills, Column 2 has all tag2 skills.

- [ ] **Step 3: Test overlapping same-tag skills**

Create test scenario:
1. Create Fekteto 8-12 (tag1), Admin 8-12 (tag1) — both same tag, overlapping
2. Drop onto a day

Expected: 1 column containing both blocks (overlap allowed because same tag).

- [ ] **Step 4: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: tag-aware column grouping — same tag same column, overlap allowed"
```

---

## Chunk 3: RoundRobinConstraint Model + Database

---

### Task 6: Create RoundRobinConstraint model

**Files:**
- Create: `lib/core/models/rr_constraint.dart`

- [ ] **Step 1: Create the model file**

Create `lib/core/models/rr_constraint.dart`:

```dart
enum RRMode { perSlot, perDay, perWeek }

class RRConstraint {
  final String id;
  final List<String> participatingTagIds;
  final RRMode mode;

  const RRConstraint({
    required this.id,
    required this.participatingTagIds,
    required this.mode,
  });

  RRConstraint copyWith({
    List<String>? participatingTagIds,
    RRMode? mode,
  }) =>
      RRConstraint(
        id: id,
        participatingTagIds: participatingTagIds ?? this.participatingTagIds,
        mode: mode ?? this.mode,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'participatingTagIds': participatingTagIds,
        'mode': mode.name,
      };

  factory RRConstraint.fromJson(Map<String, dynamic> json) => RRConstraint(
        id: json['id'] as String,
        participatingTagIds: (json['participatingTagIds'] as List?)
                ?.map((e) => e as String)
                .toList() ??
            [],
        mode: RRMode.values.firstWhere(
          (m) => m.name == (json['mode'] as String? ?? 'perDay'),
          orElse: () => RRMode.perDay,
        ),
      );
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/models/rr_constraint.dart
git commit -m "feat: add RRConstraint model with RRMode enum"
```

---

### Task 7: Database CRUD for RR constraints

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Add import and storage key**

At top of `app_database.dart`, add import:
```dart
import '../models/rr_constraint.dart';
```

Add storage key constant (near other `_k` constants):
```dart
static const _kRrConstraints = 'db_rr_constraints';
```

- [ ] **Step 2: Add in-memory list and getter**

Add field alongside other lists:
```dart
List<RRConstraint> _rrConstraints = [];
```

Add getter:
```dart
List<RRConstraint> get rrConstraints => List.unmodifiable(_rrConstraints);
```

- [ ] **Step 3: Add CRUD methods**

Add after the tag methods section:

```dart
// ── RR Constraints ───────────────────────────────────────────────────────────

RRConstraint? getRRConstraintById(String id) {
  final idx = _rrConstraints.indexWhere((c) => c.id == id);
  return idx == -1 ? null : _rrConstraints[idx];
}

/// Returns the RR constraint that includes the given tagId, or null.
RRConstraint? getRRConstraintForTag(String tagId) {
  for (final c in _rrConstraints) {
    if (c.participatingTagIds.contains(tagId)) return c;
  }
  return null;
}

Future<RRConstraint> createRRConstraint({
  required List<String> participatingTagIds,
  required RRMode mode,
}) async {
  final c = RRConstraint(
    id: generateId(),
    participatingTagIds: participatingTagIds,
    mode: mode,
  );
  _rrConstraints.add(c);
  await _persistRRConstraints();
  return c;
}

Future<RRConstraint> updateRRConstraint(
  String id, {
  List<String>? participatingTagIds,
  RRMode? mode,
}) async {
  final idx = _rrConstraints.indexWhere((c) => c.id == id);
  if (idx == -1) throw StateError('RRConstraint $id not found');
  _rrConstraints[idx] = _rrConstraints[idx].copyWith(
    participatingTagIds: participatingTagIds,
    mode: mode,
  );
  await _persistRRConstraints();
  return _rrConstraints[idx];
}

Future<void> deleteRRConstraint(String id) async {
  _rrConstraints.removeWhere((c) => c.id == id);
  await _persistRRConstraints();
}

Future<void> _persistRRConstraints() async {
  final json = _rrConstraints.map((c) => c.toJson()).toList();
  await _box.put(_kRrConstraints, jsonEncode(json));
}
```

- [ ] **Step 4: Load RR constraints in `_loadAll()`**

Find the `_loadAll()` method and add loading logic:

```dart
// Load RR constraints
final rrJson = _box.get(_kRrConstraints) as String?;
if (rrJson != null) {
  final list = jsonDecode(rrJson) as List;
  _rrConstraints = list
      .map((e) => RRConstraint.fromJson(e as Map<String, dynamic>))
      .toList();
}
```

- [ ] **Step 5: Add generateId import if not present**

Ensure `import '../utils/id_generator.dart';` is at top of file (likely already there).

- [ ] **Step 6: Commit**

```bash
git add lib/core/database/app_database.dart
git commit -m "feat: add RRConstraint CRUD to database"
```

---

## Chunk 4: RR Solver Logic

The solver takes a DaySchedule (columns with tagged blocks) and applies round-robin rotation based on active RR constraints.

---

### Task 8: Create RR solver — time alignment detection

**Files:**
- Create: `lib/core/utils/rr_solver.dart`

- [ ] **Step 1: Create solver file with time boundary detection**

Create `lib/core/utils/rr_solver.dart`:

```dart
import '../database/app_database.dart';
import '../models/day_schedule.dart';
import '../models/rr_constraint.dart';
import 'day_column_engine.dart';

/// Round-Robin solver.
/// Takes a DaySchedule and applies RR rotation based on active constraints.
class RRSolver {
  RRSolver._();

  /// Finds shared time boundaries across all blocks in the given tag groups.
  /// Returns sorted list of minute values where ALL tags have a boundary.
  ///
  /// A boundary is any startMins or endMins of a block.
  /// A shared boundary must appear in EVERY participating tag's boundary set.
  static List<int> findSharedBoundaries(
    List<ScheduleColumn> columns,
    List<String> tagIds,
  ) {
    // Collect all blocks per tag
    final tagBoundaries = <String, Set<int>>{};
    for (final tagId in tagIds) {
      tagBoundaries[tagId] = {};
    }

    for (final col in columns) {
      for (final block in col.blocks) {
        if (block.tagId != null && tagIds.contains(block.tagId)) {
          tagBoundaries[block.tagId]!.add(block.startMins);
          tagBoundaries[block.tagId]!.add(block.endMins);
        }
      }
    }

    if (tagBoundaries.values.any((s) => s.isEmpty)) return [];

    // Find intersection of all boundary sets
    Set<int> shared = tagBoundaries.values.first;
    for (final s in tagBoundaries.values.skip(1)) {
      shared = shared.intersection(s);
    }

    final sorted = shared.toList()..sort();
    return sorted;
  }

  /// Checks if per-slot RR is possible for this constraint.
  /// Per-slot requires at least 2 shared internal boundaries
  /// (start, boundary1, ..., end) — meaning at least 2 swap slots exist.
  static bool canDoPerSlot(
    List<ScheduleColumn> columns,
    RRConstraint constraint,
  ) {
    final boundaries = findSharedBoundaries(
      columns,
      constraint.participatingTagIds,
    );
    // Need at least 3 boundaries (start + 1 internal + end) to have 2 slots
    return boundaries.length >= 3;
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/utils/rr_solver.dart
git commit -m "feat: RR solver — time boundary detection for per-slot alignment"
```

---

### Task 9: RR solver — per-slot and per-day rotation

**Files:**
- Modify: `lib/core/utils/rr_solver.dart`

- [ ] **Step 1: Add slot-based rotation method**

Append to `RRSolver` class:

```dart
  /// Applies per-slot round-robin rotation to a DaySchedule.
  ///
  /// For each time slot (defined by shared boundaries), rotates
  /// tagged blocks between columns in a round-robin pattern.
  ///
  /// Returns a new list of ScheduleColumns with rotated blocks.
  static List<ScheduleColumn> applyPerSlotRR(
    List<ScheduleColumn> columns,
    RRConstraint constraint,
  ) {
    final tagIds = constraint.participatingTagIds;
    final boundaries = findSharedBoundaries(columns, tagIds);

    if (boundaries.length < 3) {
      // Cannot do per-slot, fall back to no rotation
      return columns;
    }

    // Build time slots from boundaries
    final slots = <List<int>>[];
    for (int i = 0; i < boundaries.length - 1; i++) {
      slots.add([boundaries[i], boundaries[i + 1]]);
    }

    // For each slot, find which columns hold which tag's blocks
    // Then rotate: slot 0 = original, slot 1 = shift by 1, slot 2 = shift by 2, etc.

    // Deep copy columns (mutable)
    final result = columns.map((col) => ScheduleColumn(
      id: col.id,
      blocks: List<ScheduleBlock>.from(col.blocks),
      assignedWorkerId: col.assignedWorkerId,
      parentShiftId: col.parentShiftId,
      sourceDropIndex: col.sourceDropIndex,
    )).toList();

    // Find which column index each tag belongs to (first occurrence)
    final tagToColIndex = <String, int>{};
    for (int ci = 0; ci < result.length; ci++) {
      for (final block in result[ci].blocks) {
        if (block.tagId != null &&
            tagIds.contains(block.tagId) &&
            !tagToColIndex.containsKey(block.tagId)) {
          tagToColIndex[block.tagId!] = ci;
        }
      }
    }

    // Participating column indices in tag order
    final participatingCols = tagIds
        .where((t) => tagToColIndex.containsKey(t))
        .map((t) => tagToColIndex[t]!)
        .toSet()
        .toList();

    if (participatingCols.length < 2) return columns; // nothing to rotate

    // For each slot after the first, rotate blocks between participating columns
    for (int si = 1; si < slots.length; si++) {
      final slotStart = slots[si][0];
      final slotEnd = slots[si][1];
      final rotateBy = si % participatingCols.length;

      if (rotateBy == 0) continue; // no rotation needed

      // Collect tagged blocks in this time slot from participating columns
      final blocksPerCol = <int, List<ScheduleBlock>>{};
      for (final ci in participatingCols) {
        blocksPerCol[ci] = result[ci].blocks
            .where((b) =>
                b.tagId != null &&
                tagIds.contains(b.tagId) &&
                b.startMins >= slotStart &&
                b.endMins <= slotEnd)
            .toList();
      }

      // Remove these blocks from their current columns
      for (final ci in participatingCols) {
        result[ci].blocks.removeWhere((b) =>
            b.tagId != null &&
            tagIds.contains(b.tagId) &&
            b.startMins >= slotStart &&
            b.endMins <= slotEnd);
      }

      // Re-insert with rotation
      for (int i = 0; i < participatingCols.length; i++) {
        final sourceIdx = participatingCols[i];
        final targetIdx =
            participatingCols[(i + rotateBy) % participatingCols.length];
        result[targetIdx].blocks.addAll(blocksPerCol[sourceIdx] ?? []);
      }
    }

    return result;
  }

  /// Applies per-day round-robin rotation.
  ///
  /// For day-level rotation, the solver does NOT modify intra-day layout.
  /// Instead, it returns a rotation index (0..n-1) that tells the caller
  /// which column shift to apply for this day.
  ///
  /// The schedule planner uses this to rotate worker assignments across days.
  static int getDayRotationIndex(
    RRConstraint constraint,
    int dayIndex,
  ) {
    return dayIndex % constraint.participatingTagIds.length;
  }

  /// Applies all active RR constraints to a DaySchedule.
  /// Returns new columns with per-slot rotations applied.
  /// Per-day/per-week rotations are handled at the monthly planner level.
  static List<ScheduleColumn> applyAllConstraints(
    List<ScheduleColumn> columns,
  ) {
    final db = AppDatabase.instance;
    var result = columns;

    for (final constraint in db.rrConstraints) {
      if (constraint.mode == RRMode.perSlot) {
        result = applyPerSlotRR(result, constraint);
      }
      // perDay and perWeek are handled at the monthly planner level,
      // not at the single-day column level
    }

    return result;
  }
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/utils/rr_solver.dart
git commit -m "feat: RR solver — per-slot rotation and day rotation index"
```

---

### Task 10: Integrate RR solver into day column engine

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart`

- [ ] **Step 1: Import RR solver**

At top of `day_column_engine.dart`, add:

```dart
import 'rr_solver.dart';
```

- [ ] **Step 2: Apply RR after column calculation**

In `calculateScheduleColumns()`, apply RR solver after greedy scheduling:

```dart
List<ScheduleColumn> calculateScheduleColumns(String unitId, int dropIndex) {
  final db = AppDatabase.instance;

  String? shiftId;
  if (db.shifts.any((s) => s.id == unitId)) shiftId = unitId;

  final blocks = _unitToBlocks(unitId, dropIndex);
  final columns = _greedySchedule(blocks, shiftId: shiftId, dropIndex: dropIndex);

  // Apply per-slot round-robin rotations
  return RRSolver.applyAllConstraints(columns);
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: integrate RR solver into column engine"
```

---

## Chunk 5: Cleanup and Verification

---

### Task 11: End-to-end verification

- [ ] **Step 1: Verify tag active in Roles**

1. Open app
2. Create a Role with 2 skills
3. Assign tag to one skill inside the Role
4. Check tag filter — skill should appear in filtered results
5. Check SkillCard — tag badge should be full opacity

- [ ] **Step 2: Verify tag-based column grouping**

1. Create 3 skills with tag1, 3 skills with tag2
2. Put all in a Shift
3. Drop onto a calendar day
4. Verify: 2 columns, each containing its tag's skills

- [ ] **Step 3: Verify overlapping same-tag skills**

1. Create Skill A 8-12 (tag1), Skill B 8-12 (tag1)
2. Drop onto a day
3. Verify: both in same column (overlap allowed)

- [ ] **Step 4: Verify untagged skills still auto-arrange**

1. Create skills with no tags that overlap
2. Drop onto a day
3. Verify: placed into separate columns (overlap NOT allowed for untagged)

- [ ] **Step 5: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix: end-to-end verification fixes for tag/role/RR system"
```
