# Pattern Worker Assignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add custom column layout and worker assignment to schedule patterns — users can rearrange skills between columns and assign specific workers per column, applied as fixed assignments when the pattern runs.

**Architecture:** `PatternRow` gets nullable `customColumns` (list of `PatternColumn` with `PatternBlock` items + optional `assignedWorkerId`). UI: inline expand in pattern row with skill drag & drop (daily breakdown pattern) + worker picker popup. Apply: custom columns bypass `calculateScheduleColumns()` and build `ScheduleColumn` directly from stored layout.

**Tech Stack:** Flutter/Dart, Hive (persistence), existing drag & drop patterns from daily_breakdown_overlay.dart

**Spec:** `docs/superpowers/specs/2026-03-25-pattern-worker-assignment-design.md`

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `lib/core/models/pattern.dart` | Modify | Add `PatternColumn`, `PatternBlock`, extend `PatternRow` with `customColumns` |
| `lib/core/database/app_database.dart` | Modify | `applyPatternToMonth()` custom column branch |
| `lib/presentation/screens/add_pattern_screen.dart` | Modify | Kiosztás button, inline expand, skill drag & drop, worker popup |
| `lib/presentation/screens/edit_pattern_screen.dart` | Modify | Same as add_pattern_screen |

---

### Task 1: Data model — PatternColumn, PatternBlock, PatternRow extension

**Files:**
- Modify: `lib/core/models/pattern.dart:5-31` (PatternRow), `lib/core/models/pattern.dart:46-63` (serialization)

- [ ] **Step 1: Add PatternBlock class**

In `pattern.dart`, add before `PatternRow`:

```dart
class PatternBlock {
  final String skillId;
  final String? roleId;

  PatternBlock({required this.skillId, this.roleId});

  Map<String, dynamic> toJson() => {
    'skillId': skillId,
    if (roleId != null) 'roleId': roleId,
  };

  factory PatternBlock.fromJson(Map<String, dynamic> json) => PatternBlock(
    skillId: json['skillId'] as String,
    roleId: json['roleId'] as String?,
  );
}
```

- [ ] **Step 2: Add PatternColumn class**

```dart
class PatternColumn {
  List<PatternBlock> blocks;
  String? assignedWorkerId;

  PatternColumn({required this.blocks, this.assignedWorkerId});

  Map<String, dynamic> toJson() => {
    'blocks': blocks.map((b) => b.toJson()).toList(),
    if (assignedWorkerId != null) 'assignedWorkerId': assignedWorkerId,
  };

  factory PatternColumn.fromJson(Map<String, dynamic> json) => PatternColumn(
    blocks: (json['blocks'] as List<dynamic>)
        .map((e) => PatternBlock.fromJson(e as Map<String, dynamic>))
        .toList(),
    assignedWorkerId: json['assignedWorkerId'] as String?,
  );

  PatternColumn deepCopy() => PatternColumn(
    blocks: blocks.map((b) => PatternBlock(skillId: b.skillId, roleId: b.roleId)).toList(),
    assignedWorkerId: assignedWorkerId,
  );
}
```

- [ ] **Step 3: Extend PatternRow with customColumns**

Add field to `PatternRow`:
```dart
List<PatternColumn>? customColumns;
```

Add to constructor:
```dart
this.customColumns,
```

Update `toJson()`:
```dart
if (customColumns != null) 'customColumns': customColumns!.map((c) => c.toJson()).toList(),
```

Update `fromJson()`:
```dart
customColumns: json['customColumns'] != null
    ? (json['customColumns'] as List<dynamic>)
        .map((e) => PatternColumn.fromJson(e as Map<String, dynamic>))
        .toList()
    : null,
```

- [ ] **Step 4: Commit**

```
feat: add PatternColumn/PatternBlock models with customColumns on PatternRow
```

---

### Task 2: Apply logic — custom column branch in applyPatternToMonth

**Files:**
- Modify: `lib/core/database/app_database.dart:2162-2191` (applyPatternToMonth)

- [ ] **Step 1: Add helper to build ScheduleColumns from custom layout**

Add a private method near `applyPatternToMonth`:

```dart
/// Build ScheduleColumns from PatternRow.customColumns (bypasses calculateScheduleColumns).
List<ScheduleColumn> _buildCustomColumns(PatternRow row, int dropIndex) {
  final result = <ScheduleColumn>[];
  for (final pc in row.customColumns!) {
    final blocks = <ScheduleBlock>[];
    for (final pb in pc.blocks) {
      final skill = getSkillById(pb.skillId);
      if (skill == null) continue; // skip deleted skills
      blocks.add(ScheduleBlock(
        id: generateId(),
        skillId: skill.id,
        roleId: pb.roleId,
        tagId: skill.tagId,
        name: skill.name,
        startMins: skill.is24h ? 0 : timeToMins(skill.startTime),
        endMins: skill.is24h ? 1440 : timeToMins(skill.endTime),
        colorSlot: skill.colorSlot,
        entityType: pb.roleId != null ? 'role' : 'skill',
        sourceDropIndex: dropIndex,
      ));
    }
    if (blocks.isEmpty) continue; // all blocks were deleted skills
    result.add(ScheduleColumn(
      id: generateId(),
      blocks: blocks,
      assignedWorkerId: pc.assignedWorkerId,
      parentShiftId: row.unitType == 'shift' ? row.unitId : null,
      sourceDropIndex: dropIndex,
      locked: pc.assignedWorkerId != null,
    ));
  }
  return result;
}
```

- [ ] **Step 2: Modify applyPatternToMonth to use custom columns when available**

In the existing `if (active)` block, replace:
```dart
_addUnitToDayScheduleNoSave(dateKey, row.unitId);
```
with:
```dart
if (row.customColumns != null) {
  final schedule = _daySchedules.putIfAbsent(dateKey, () => DaySchedule(dateKey: dateKey, columns: []));
  final dropIndex = schedule.dropHistory.length;
  final columns = _buildCustomColumns(row, dropIndex);
  schedule.columns.addAll(columns);
  schedule.dropHistory.add(DropEntry(
    unitId: row.unitId,
    unitType: row.unitType,
    timestamp: DateTime.now().millisecondsSinceEpoch,
  ));
} else {
  _addUnitToDayScheduleNoSave(dateKey, row.unitId);
}
```

- [ ] **Step 3: Commit**

```
feat: applyPatternToMonth supports custom column layouts with worker assignments
```

---

### Task 3: UI — Kiosztás button + inline expand skeleton (add_pattern_screen)

**Files:**
- Modify: `lib/presentation/screens/add_pattern_screen.dart:8-26` (_EditableRow), `lib/presentation/screens/add_pattern_screen.dart:429-454` (row buttons)

- [ ] **Step 1: Add customColumns to _EditableRow**

In the `_EditableRow` class (line 8), add:
```dart
List<PatternColumn>? customColumns;
```

- [ ] **Step 2: Add expand state tracking**

In `_AddPatternScreenState`, add:
```dart
Set<int> _expandedRows = {};
```

- [ ] **Step 3: Add kiosztás button to row action buttons**

In `_buildUnitRow`, after the duplicate button and before the delete button (around line 440), add:

```dart
GestureDetector(
  behavior: HitTestBehavior.opaque,
  onTap: () {
    final rowIdx = rowIndex;
    setState(() {
      if (_expandedRows.contains(rowIdx)) {
        _expandedRows.remove(rowIdx);
      } else {
        // Initialize customColumns from calculateScheduleColumns on first expand
        if (_rows[rowIdx].customColumns == null) {
          final cols = calculateScheduleColumns(_rows[rowIdx].unitId, 0);
          _rows[rowIdx].customColumns = cols.map((sc) => PatternColumn(
            blocks: sc.blocks.map((b) => PatternBlock(
              skillId: b.skillId ?? '',
              roleId: b.roleId,
            )).where((pb) => pb.skillId.isNotEmpty).toList(),
            assignedWorkerId: sc.assignedWorkerId,
          )).toList();
        }
        _expandedRows.add(rowIdx);
      }
    });
  },
  child: Container(
    width: 30, height: 30,
    decoration: BoxDecoration(
      color: AppColors.background,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Icon(
      _expandedRows.contains(rowIndex) ? Icons.view_column : Icons.view_column_outlined,
      size: 14, color: AppColors.textSecondary,
    ),
  ),
),
const SizedBox(width: 4),
```

- [ ] **Step 4: Add inline expand panel below row**

After `_buildUnitRow` returns the main row card, wrap it to conditionally show the expand panel:

```dart
// In the itemBuilder that calls _buildUnitRow, after the row widget:
if (_expandedRows.contains(rowIndex))
  _buildColumnExpand(rowIndex),
```

Add skeleton expand builder:

```dart
Widget _buildColumnExpand(int rowIndex) {
  final row = _rows[rowIndex];
  final columns = row.customColumns ?? [];
  return Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(12),
      border: Border.all(color: const Color(0xFFEEEEEE)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Reset button
        Row(children: [
          const Expanded(child: Text('Oszlopkiosztás',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary))),
          GestureDetector(
            onTap: () => setState(() {
              _rows[rowIndex].customColumns = null;
              _expandedRows.remove(rowIndex);
            }),
            child: const Text('Alapértelmezett', style: TextStyle(fontSize: 11, color: AppColors.primary)),
          ),
        ]),
        const SizedBox(height: 8),
        // Column cards (horizontally scrollable)
        SizedBox(
          height: 200, // will be refined
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: columns.length + 1, // +1 for "+" button
            separatorBuilder: (_, __) => const SizedBox(width: 8),
            itemBuilder: (ctx, i) {
              if (i == columns.length) return _buildAddColumnButton(rowIndex);
              return _buildColumnCard(rowIndex, i);
            },
          ),
        ),
      ],
    ),
  );
}

Widget _buildColumnCard(int rowIndex, int colIndex) {
  final col = _rows[rowIndex].customColumns![colIndex];
  return Container(
    width: 120,
    padding: const EdgeInsets.all(8),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(10),
      border: Border.all(color: const Color(0xFFDDDDDD)),
    ),
    child: Column(
      children: [
        Text('Oszlop ${colIndex + 1}', style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
        const SizedBox(height: 4),
        // Skill blocks will go here (Task 4)
        Expanded(child: Container()), // placeholder
        const Divider(height: 1),
        const SizedBox(height: 4),
        // Worker slot will go here (Task 5)
        const SizedBox(height: 36), // placeholder
      ],
    ),
  );
}

Widget _buildAddColumnButton(int rowIndex) {
  return GestureDetector(
    onTap: () => setState(() {
      _rows[rowIndex].customColumns ??= [];
      _rows[rowIndex].customColumns!.add(PatternColumn(blocks: []));
    }),
    child: Container(
      width: 60,
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: const Color(0xFFDDDDDD)),
      ),
      child: const Center(child: Icon(Icons.add, size: 20, color: AppColors.textSecondary)),
    ),
  );
}
```

- [ ] **Step 5: Update _duplicateRow to deep-copy customColumns**

In `_duplicateRow` (line 82), add after `slots: List.of(src.slots),`:
```dart
customColumns: src.customColumns?.map((c) => c.deepCopy()).toList(),
```

- [ ] **Step 6: Wire customColumns into pattern submission**

In the submit method where `PatternRow` is built from `_EditableRow`, add:
```dart
customColumns: row.customColumns,
```

- [ ] **Step 7: Commit**

```
feat: kiosztás button with inline expand skeleton in add_pattern_screen
```

---

### Task 4: UI — Skill drag & drop in column expand

**Files:**
- Modify: `lib/presentation/screens/add_pattern_screen.dart` (expand panel)

- [ ] **Step 1: Implement skill blocks in column card**

Replace the placeholder in `_buildColumnCard`:

```dart
// Skill blocks — DragTarget + LongPressDraggable
Expanded(
  child: DragTarget<_PatternBlockDrag>(
    onWillAcceptWithDetails: (d) => d.data.sourceColIndex != colIndex,
    onAcceptWithDetails: (d) {
      setState(() {
        // Remove from source
        _rows[rowIndex].customColumns![d.data.sourceColIndex].blocks.removeAt(d.data.blockIndex);
        // Add to target
        _rows[rowIndex].customColumns![colIndex].blocks.add(d.data.block);
        // Remove empty source columns (optional — keep for now)
      });
    },
    builder: (ctx, candidates, rejected) {
      final isHover = candidates.isNotEmpty;
      return Container(
        decoration: BoxDecoration(
          color: isHover ? const Color(0xFFE0F7FA) : Colors.transparent,
          borderRadius: BorderRadius.circular(6),
        ),
        child: ListView(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          children: col.blocks.asMap().entries.map((entry) {
            final bIdx = entry.key;
            final block = entry.value;
            final skill = AppDatabase.instance.getSkillById(block.skillId);
            final name = skill?.name ?? 'Törölt skill';
            final color = skill != null ? getSkillColor(skill.colorSlot) : Colors.grey;
            return LongPressDraggable<_PatternBlockDrag>(
              data: _PatternBlockDrag(sourceColIndex: colIndex, blockIndex: bIdx, block: block),
              delay: const Duration(milliseconds: 300),
              feedback: Material(
                color: Colors.transparent,
                child: Opacity(
                  opacity: 0.8,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(6)),
                    child: Text(name, style: const TextStyle(fontSize: 10, color: Colors.white)),
                  ),
                ),
              ),
              childWhenDragging: Opacity(
                opacity: 0.3,
                child: _skillBlockChip(name, color),
              ),
              child: _skillBlockChip(name, color),
            );
          }).toList(),
        ),
      );
    },
  ),
),
```

- [ ] **Step 2: Add helper classes and widgets**

```dart
class _PatternBlockDrag {
  final int sourceColIndex;
  final int blockIndex;
  final PatternBlock block;
  const _PatternBlockDrag({required this.sourceColIndex, required this.blockIndex, required this.block});
}

Widget _skillBlockChip(String name, Color color) {
  return Container(
    margin: const EdgeInsets.only(bottom: 4),
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
    decoration: BoxDecoration(
      color: color.withOpacity(0.15),
      borderRadius: BorderRadius.circular(6),
      border: Border.all(color: color.withOpacity(0.3)),
    ),
    child: Text(name, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: color), maxLines: 1, overflow: TextOverflow.ellipsis),
  );
}
```

- [ ] **Step 3: Commit**

```
feat: skill drag & drop between columns in pattern expand panel
```

---

### Task 5: UI — Worker picker popup

**Files:**
- Modify: `lib/presentation/screens/add_pattern_screen.dart`

- [ ] **Step 1: Implement worker slot in column card**

Replace the worker slot placeholder in `_buildColumnCard`:

```dart
// Worker slot
GestureDetector(
  behavior: HitTestBehavior.opaque,
  onTap: () => _showWorkerPicker(rowIndex, colIndex),
  child: SizedBox(
    height: 36,
    child: col.assignedWorkerId != null
        ? _buildAssignedWorker(col.assignedWorkerId!)
        : const Center(child: Icon(Icons.person_add_outlined, size: 18, color: AppColors.textSecondary)),
  ),
),
```

- [ ] **Step 2: Build assigned worker avatar widget**

```dart
Widget _buildAssignedWorker(String workerId) {
  final db = AppDatabase.instance;
  final worker = db.workers.where((w) => w.id == workerId).firstOrNull;
  if (worker == null) return const SizedBox();
  final grad = getWorkerGradient(worker.colorSlot);
  return Row(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      Container(
        width: 28, height: 28,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(colors: grad),
        ),
        child: Center(child: Icon(getIconData(worker.iconSlot), size: 14, color: Colors.white)),
      ),
      const SizedBox(width: 4),
      Flexible(child: Text(worker.name.split(' ').first, style: const TextStyle(fontSize: 9), maxLines: 1, overflow: TextOverflow.ellipsis)),
    ],
  );
}
```

- [ ] **Step 3: Implement worker picker popup**

```dart
void _showWorkerPicker(int rowIndex, int colIndex) {
  final col = _rows[rowIndex].customColumns![colIndex];
  // Collect required skill IDs from column blocks
  final requiredSkills = col.blocks.map((b) => b.skillId).toSet();
  // Filter compatible workers
  final db = AppDatabase.instance;
  final compatible = db.workers.where((w) {
    return requiredSkills.every((skillId) => w.competencyIds.contains(skillId));
  }).toList();

  final hasWorker = col.assignedWorkerId != null;

  showDialog(
    context: context,
    barrierColor: Colors.black26,
    builder: (ctx) => Dialog(
      alignment: Alignment.center,
      insetPadding: const EdgeInsets.symmetric(horizontal: 32, vertical: 80),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxHeight: 400),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
              child: Text('Worker kiválasztása',
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
            ),
            if (hasWorker)
              ListTile(
                leading: const Icon(Icons.person_remove_outlined, size: 20, color: Color(0xFFE53935)),
                title: const Text('Eltávolítás', style: TextStyle(fontSize: 13, color: Color(0xFFE53935))),
                onTap: () {
                  Navigator.pop(ctx);
                  setState(() => _rows[rowIndex].customColumns![colIndex].assignedWorkerId = null);
                },
              ),
            if (hasWorker) const Divider(height: 1),
            if (compatible.isEmpty)
              const Padding(
                padding: EdgeInsets.all(24),
                child: Text('Nincs kompatibilis munkavállaló',
                  style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
              )
            else
              Flexible(
                child: ListView.builder(
                  shrinkWrap: true,
                  itemCount: compatible.length,
                  itemBuilder: (_, i) {
                    final w = compatible[i];
                    final grad = getWorkerGradient(w.colorSlot);
                    return ListTile(
                      leading: Container(
                        width: 36, height: 36,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: LinearGradient(colors: grad),
                        ),
                        child: Center(child: Icon(w.avatarIcon ?? Icons.person, size: 18, color: Colors.white)),
                      ),
                      title: Text(w.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                      onTap: () {
                        Navigator.pop(ctx);
                        setState(() => _rows[rowIndex].customColumns![colIndex].assignedWorkerId = w.id);
                      },
                    );
                  },
                ),
              ),
          ],
        ),
      ),
    ),
  );
}
```

- [ ] **Step 4: Commit**

```
feat: worker picker popup for pattern column assignment
```

---

### Task 6: Mirror all UI changes to edit_pattern_screen

**Files:**
- Modify: `lib/presentation/screens/edit_pattern_screen.dart:9-25` (_EditableRow), row rendering, submission

- [ ] **Step 1: Add customColumns to edit_pattern_screen _EditableRow**

```dart
List<PatternColumn>? customColumns;
```

- [ ] **Step 2: Restore customColumns from pattern on load**

In the init method where `_EditableRow` is built from `PatternRow` (around line 98):
```dart
customColumns: r.customColumns?.map((c) => c.deepCopy()).toList(),
```

- [ ] **Step 3: Copy all expand/drag/worker logic from add_pattern_screen**

Copy these methods from add_pattern_screen (Task 3-5):
- `_expandedRows` state
- `_buildColumnExpand()`
- `_buildColumnCard()`
- `_buildAddColumnButton()`
- `_PatternBlockDrag` class
- `_skillBlockChip()`
- `_buildAssignedWorker()`
- `_showWorkerPicker()`

**IMPORTANT field name differences:** edit_pattern_screen uses `displayName`/`color`/`icon` instead of `unitName`/`unitColor`/`unitIcon`. Adjust all copied code to use edit_pattern_screen field names.

**IMPORTANT structural difference:** edit_pattern_screen renders rows inline in `_slotGrid()` (lines 433-522) without a separate `_buildUnitRow()` method. The kiosztás button must be added alongside the existing delete icon (line 508-516). The expand panel must be rendered below the row within `_slotGrid()` — after each row's main content, add `if (_expandedRows.contains(rowIdx)) _buildColumnExpand(rowIdx)`.

**edit_pattern_screen has no `_duplicateRow`** — the deep-copy concern only applies to add_pattern_screen. No changes needed for this in edit.

- [ ] **Step 4: Wire customColumns into pattern update submission**

In the submit method where `PatternRow` is built, add:
```dart
customColumns: row.customColumns,
```

- [ ] **Step 5: Commit**

```
feat: mirror column expand and worker assignment to edit_pattern_screen
```

---

### Task 7: Add imports and verify compilation

**Files:**
- Modify: `lib/presentation/screens/add_pattern_screen.dart` (imports)
- Modify: `lib/presentation/screens/edit_pattern_screen.dart` (imports)

- [ ] **Step 1: Ensure pattern.dart exports new classes**

Verify `PatternColumn` and `PatternBlock` are accessible from the screens. Add imports if needed:
```dart
import '../../core/models/pattern.dart';
import '../../core/utils/day_column_engine.dart';
import '../../core/utils/slot_manager.dart';
```

- [ ] **Step 2: Verify getSkillById, getWorkerGradient, etc. are accessible**

Check that `AppDatabase.instance.getSkillById()` exists. If not, add a simple lookup:
```dart
Skill? getSkillById(String id) => _skills.firstWhere((s) => s.id == id, orElse: () => null as dynamic);
```

Similarly verify `worker.avatarIcon` field exists — if not, use a default `Icons.person`.

- [ ] **Step 3: Commit**

```
feat: add imports and verify pattern worker assignment compilation
```

---

### Task 8: Manual verification

- [ ] **Step 1: Create a pattern with a shift that generates multiple columns**
- [ ] **Step 2: Tap the kiosztás button — verify inline expand shows columns**
- [ ] **Step 3: Drag a skill block from one column to another**
- [ ] **Step 4: Tap a worker slot — verify popup shows compatible workers**
- [ ] **Step 5: Assign a worker, verify avatar appears in slot**
- [ ] **Step 6: Apply pattern to a month — verify custom columns and worker assignments appear in day schedule**
- [ ] **Step 7: Test "Alapértelmezett" reset button**
- [ ] **Step 8: Test duplicate row with custom columns**
