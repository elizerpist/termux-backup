# Daily Breakdown Menu Redesign — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the daily breakdown overlay with shift/role visual containers, tag badges on skill blocks, expanded drag mechanics (role/shift as units), and tag-based column rules.

**Architecture:** In-place modifications to `daily_breakdown_overlay.dart` (visual + drag), `app_database.dart` (DB methods), plus a quick fix to `_isColumnCompatible`. No new files.

**Tech Stack:** Flutter/Dart, Hive, LongPressDraggable, DragTarget, Positioned/Stack layout

**Spec:** `docs/superpowers/specs/2026-03-15-daily-breakdown-redesign.md`

**Verification:** Manual — user runs `flutter run` in separate Termux window.

**IMPORTANT:** Do NOT run `flutter` commands or enter ubuntu. Edit files directly via absolute path from Termux.

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `lib/presentation/screens/daily_breakdown_overlay.dart` | Modify | All visual + drag changes |
| `lib/core/database/app_database.dart` | Modify | `moveScheduleBlock` fix, new `moveRoleBlocks`, `moveShiftColumns` |

---

## Chunk 1: DB Layer + Quick Fixes

### Task 1: Fix `_isColumnCompatible` in daily breakdown overlay

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:36-49`

- [ ] **Step 1: Replace `_isColumnCompatible`**

Replace lines 36-49 with:

```dart
bool _isColumnCompatible(ScheduleColumn col, String workerId) {
  final db = AppDatabase.instance;
  final w = db.getWorkerById(workerId);
  if (w == null) return false;
  final req = <String>{};
  for (final b in col.blocks) {
    if (b.skillId != null) req.add(b.skillId!);
  }
  return req.isEmpty || req.every((id) => w.competencyIds.contains(id));
}
```

This removes the `b.roleId` branch — always uses `b.skillId` directly, matching the fix already applied to `_isCompatible` in `worker_schedule_section.dart`.

- [ ] **Step 2: Verify visually**

User: open daily breakdown, check that workers can be assigned to columns with role-based blocks where they have skill competencies.

---

### Task 2: Fix `moveScheduleBlock` — remove adjacent-only + fix competency check

**Files:**
- Modify: `lib/core/database/app_database.dart:1317-1358`

- [ ] **Step 1: Replace `moveScheduleBlock`**

Replace lines 1317-1358 with:

```dart
  Future<bool> moveScheduleBlock(
      String dateKey, String fromColumnId, String toColumnId, String blockId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final fromCol = schedule.columns.where((c) => c.id == fromColumnId).firstOrNull;
    final toCol = schedule.columns.where((c) => c.id == toColumnId).firstOrNull;
    if (fromCol == null || toCol == null) return false;

    // Shift boundary check
    if (fromCol.parentShiftId != toCol.parentShiftId) return false;

    final blockIdx = fromCol.blocks.indexWhere((b) => b.id == blockId);
    if (blockIdx < 0) return false;
    final block = fromCol.blocks[blockIdx];

    // Overlap check — exceptions for same roleId or same tagId
    final hasConflict = toCol.blocks.any((b) =>
      b.id != block.id &&
      b.overlapsWith(block) &&
      !(b.roleId != null && b.roleId == block.roleId) &&
      !(b.tagId != null && b.tagId == block.tagId));
    if (hasConflict) return false;

    // Competency check on target (skillId-only)
    if (toCol.assignedWorkerId != null) {
      final worker = getWorkerById(toCol.assignedWorkerId!);
      if (worker != null && block.skillId != null &&
          !worker.competencyIds.contains(block.skillId!)) {
        return false;
      }
    }

    fromCol.blocks.removeAt(blockIdx);
    toCol.blocks.add(block);

    if (fromCol.blocks.isEmpty) {
      schedule.columns.removeWhere((c) => c.id == fromColumnId);
    }

    await _save();
    return true;
  }
```

Changes from original:
- Removed adjacent-only check (`abs() != 1`)
- Added shift boundary check (`parentShiftId`)
- Added tag overlap exception (`b.tagId == block.tagId`)
- Simplified competency check to `skillId`-only

---

### Task 3: Add `moveRoleBlocks` to AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart` (add after `moveScheduleBlock`)

- [ ] **Step 1: Add method**

Add after the `moveScheduleBlock` method (after line ~1358):

```dart
  /// Moves all blocks of a role from one column to another.
  Future<bool> moveRoleBlocks(
      String dateKey, String roleId, String fromColId, String toColId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final fromCol = schedule.columns.where((c) => c.id == fromColId).firstOrNull;
    final toCol = schedule.columns.where((c) => c.id == toColId).firstOrNull;
    if (fromCol == null || toCol == null) return false;

    // Shift boundary
    if (fromCol.parentShiftId != toCol.parentShiftId) return false;

    final roleBlocks = fromCol.blocks.where((b) => b.roleId == roleId).toList();
    if (roleBlocks.isEmpty) return false;

    // Competency check on target worker
    if (toCol.assignedWorkerId != null) {
      final worker = getWorkerById(toCol.assignedWorkerId!);
      if (worker != null) {
        final allCompetent = roleBlocks.every((b) =>
            b.skillId == null || worker.competencyIds.contains(b.skillId!));
        if (!allCompetent) return false;
      }
    }

    fromCol.blocks.removeWhere((b) => b.roleId == roleId);
    toCol.blocks.addAll(roleBlocks);

    if (fromCol.blocks.isEmpty) {
      schedule.columns.removeWhere((c) => c.id == fromColId);
    }

    await _save();
    return true;
  }
```

---

### Task 4: Add `moveShiftColumns` to AppDatabase

**Files:**
- Modify: `lib/core/database/app_database.dart` (add after `moveRoleBlocks`)

- [ ] **Step 1: Add method**

```dart
  /// Moves all columns of a shift to a new position.
  Future<void> moveShiftColumns(
      String dateKey, String shiftId, int newStartIndex) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    // Extract shift columns
    final shiftCols = schedule.columns
        .where((c) => c.parentShiftId == shiftId)
        .toList();
    if (shiftCols.isEmpty) return;

    // Remove them
    schedule.columns.removeWhere((c) => c.parentShiftId == shiftId);

    // Re-insert at new position
    final insertAt = newStartIndex.clamp(0, schedule.columns.length);
    schedule.columns.insertAll(insertAt, shiftCols);

    await _save();
  }
```

---

## Chunk 2: Visual Redesign

### Task 5: Rewrite `_buildShiftBoxes` — shift containers with color + label

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:402-443`

**Context:** The current `_buildShiftBoxes` (lines 402-443) draws faint blue boxes. The new version uses the shift's own color from `getShiftGradient(colorSlot)` with 10% opacity, plus a label strip above the border with drag icon + shift name. The shift needs its `colorSlot` — this comes from looking up the shift in DB by `parentShiftId`.

- [ ] **Step 1: Replace `_buildShiftBoxes`**

Replace lines 402-443 with:

```dart
  List<Widget> _buildShiftBoxes() {
    final widgets = <Widget>[];
    final cols = _cols;
    if (cols.isEmpty) return widgets;

    final db = AppDatabase.instance;
    int i = 0;
    while (i < cols.length) {
      final shiftId = cols[i].parentShiftId;
      if (shiftId == null) { i++; continue; }

      // Find contiguous columns with same shiftId
      int j = i;
      while (j < cols.length && cols[j].parentShiftId == shiftId) j++;

      final shift = db.shifts.where((s) => s.id == shiftId).firstOrNull;
      if (shift == null) { i = j; continue; }

      final gradient = getShiftGradient(shift.colorSlot);

      // Calculate bounds
      final leftPx = i * (_kColW + _kColGap);
      final rightPx = j * (_kColW + _kColGap) - _kColGap;
      final width = rightPx - leftPx;

      int minStart = 1440, maxEnd = 0;
      for (int k = i; k < j; k++) {
        for (final b in cols[k].blocks) {
          if (b.startMins < minStart) minStart = b.startMins;
          if (b.endMins > maxEnd) maxEnd = b.endMins;
        }
      }
      if (minStart >= maxEnd) { i = j; continue; }

      // Check if any column has role blocks → extra top padding
      final hasRoles = cols.sublist(i, j).any((c) =>
          c.blocks.any((b) => b.roleId != null));
      const labelH = 16.0;
      final extraTopForRole = hasRoles ? labelH : 0.0;

      final topPx = (minStart - _kDayStart) * _kPxPerMin - labelH - extraTopForRole - 6;
      final bottomPx = (maxEnd - _kDayStart) * _kPxPerMin + 6;
      final height = bottomPx - topPx;

      widgets.add(Positioned(
        left: leftPx - 2,
        top: topPx,
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            // Shift container background + border (below label)
            Positioned(
              top: labelH,
              child: Container(
                width: width + 4,
                height: height - labelH,
                decoration: BoxDecoration(
                  color: gradient[0].withOpacity(0.10),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(
                    color: gradient[0].withOpacity(0.25),
                    width: 1,
                  ),
                ),
              ),
            ),
            // Shift label (above border)
            Positioned(
              top: 0,
              left: 4,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.drag_indicator, size: 12, color: gradient[0].withOpacity(0.54)),
                  const SizedBox(width: 2),
                  Text(
                    shift.name,
                    style: TextStyle(
                      fontSize: 8,
                      fontWeight: FontWeight.w600,
                      color: gradient[0].withOpacity(0.80),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ));

      i = j;
    }
    return widgets;
  }
```

---

### Task 6: Rewrite `_buildRoleFrames` — role containers with color + label

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:446-482`

- [ ] **Step 1: Replace `_buildRoleFrames`**

Replace lines 446-482 with:

```dart
  List<Widget> _buildRoleFrames() {
    final widgets = <Widget>[];
    final db = AppDatabase.instance;
    const labelH = 16.0;

    for (int ci = 0; ci < _cols.length; ci++) {
      final col = _cols[ci];
      final roleIds = col.blocks
          .where((b) => b.roleId != null)
          .map((b) => b.roleId!)
          .toSet();

      for (final roleId in roleIds) {
        final roleBlocks = col.blocks.where((b) => b.roleId == roleId).toList();
        if (roleBlocks.isEmpty) continue;

        final role = db.roles.where((r) => r.id == roleId).firstOrNull;
        if (role == null) continue;

        final gradient = getRoleGradient(role.colorSlot);

        int minStart = 1440, maxEnd = 0;
        for (final b in roleBlocks) {
          if (b.startMins < minStart) minStart = b.startMins;
          if (b.endMins > maxEnd) maxEnd = b.endMins;
        }

        final leftPx = ci * (_kColW + _kColGap) - 1;
        final topPx = (minStart - _kDayStart) * _kPxPerMin - labelH - 4;
        final bottomPx = (maxEnd - _kDayStart) * _kPxPerMin + 4;
        final height = bottomPx - topPx;

        widgets.add(Positioned(
          left: leftPx,
          top: topPx,
          child: IgnorePointer(
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                // Role container background + border
                Positioned(
                  top: labelH,
                  child: Container(
                    width: _kColW + 2,
                    height: height - labelH,
                    decoration: BoxDecoration(
                      color: gradient[0].withOpacity(0.10),
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(
                        color: gradient[0].withOpacity(0.25),
                        width: 1,
                      ),
                    ),
                  ),
                ),
                // Role label (above border)
                Positioned(
                  top: 0,
                  left: 2,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.drag_indicator, size: 10, color: gradient[0].withOpacity(0.54)),
                      const SizedBox(width: 2),
                      Text(
                        role.name,
                        style: TextStyle(
                          fontSize: 8,
                          fontWeight: FontWeight.w600,
                          color: gradient[0].withOpacity(0.80),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ));
      }
    }
    return widgets;
  }
```

---

### Task 7: Add tag badge to `_BlockChip` + remove from column header

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`
  - `_BlockChip` class (lines 884-935): add tag badge
  - `_ColumnHeader` class (lines 579-714): remove tag badge section (lines 617-655)

- [ ] **Step 1: Modify `_BlockChip` — add tag badge**

The `_BlockChip` currently returns a simple `Container`. Wrap it in a `Stack` with `clipBehavior: Clip.none` and add a `Positioned` tag badge at top-right.

Replace the `_BlockChip.build()` method (lines 897-935) with:

```dart
  @override
  Widget build(BuildContext context) {
    final colors = _blockColors(block);
    final isRole = block.entityType == 'role';
    final hasMultiColor = colors.length > 1 &&
        colors[0] != colors[1];

    final chip = Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        gradient: hasMultiColor
            ? LinearGradient(
                colors: colors,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              )
            : null,
        color: hasMultiColor ? null : colors[0],
        borderRadius: BorderRadius.circular(6),
        // Role blocks no longer get white border — role container provides grouping
      ),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
      child: Text(
        block.name,
        style: TextStyle(
          fontSize: 9,
          fontWeight: FontWeight.w600,
          color: Colors.white,
          height: 1.2,
          shadows: const [Shadow(color: Color(0x66000000), blurRadius: 2)],
        ),
        maxLines: 3,
        overflow: TextOverflow.ellipsis,
      ),
    );

    // Tag badge (if block has tagId)
    if (block.tagId == null) return chip;

    final tag = AppDatabase.instance.tags
        .where((t) => t.id == block.tagId)
        .firstOrNull;
    if (tag == null) return chip;

    final tagGradient = getTagGradient(tag.colorSlot);

    return Stack(
      clipBehavior: Clip.none,
      children: [
        chip,
        Positioned(
          top: -5,
          right: -5,
          child: Container(
            width: 20,
            height: 20,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                colors: tagGradient,
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              border: Border.all(color: Colors.white, width: 1.5),
            ),
            child: const Center(
              child: Icon(Icons.local_offer, size: 9, color: Colors.white),
            ),
          ),
        ),
      ],
    );
  }
```

- [ ] **Step 2: Remove tag badge from `_ColumnHeader`**

In `_ColumnHeader.build()` (line 591), find the tag badge section (lines 617-655) and replace it with:

```dart
const SizedBox(height: 2),
```

This removes the tag badge from the column header (tags are now on individual skill blocks).

- [ ] **Step 3: Add imports**

Ensure the overlay file imports `getTagGradient` — add to the existing slot_manager import if needed. Check if `AppDatabase` is already imported (it is at line 3).

---

## Chunk 3: Drag Mechanics

### Task 8: Update `_canDrop` — remove adjacent-only, add tag exception

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:116-129`

- [ ] **Step 1: Replace `_canDrop`**

Replace lines 116-129 with:

```dart
  bool _canDrop(_BlockDrag drag, int targetIdx) {
    if (drag.colIdx == targetIdx) return false;
    final sourceCol = _cols[drag.colIdx];
    final targetCol = _cols[targetIdx];
    // Shift boundary
    if (sourceCol.parentShiftId != targetCol.parentShiftId) return false;
    // Overlap check with role + tag exceptions
    return !targetCol.blocks.any((b) =>
      b.id != drag.block.id &&
      b.overlapsWith(drag.block) &&
      !(b.roleId != null && b.roleId == drag.block.roleId) &&
      !(b.tagId != null && b.tagId == drag.block.tagId));
  }
```

---

### Task 9: Fix ghost sizing for skill blocks

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:527-538`

**Context:** The current ghost (drag feedback) creates a new `_BlockChip` with the same dimensions. This already uses `height` calculated from `block.durationMins * _kPxPerMin`. The ghost should use exactly the same dimensions — this is already working correctly since the height is computed dynamically. Just ensure the ghost Material wrapper is clean.

- [ ] **Step 1: Verify ghost sizing**

Check lines 527-538 — the ghost already uses `_BlockChip(block: block, width: _kColW, height: height, alpha: 0.85)` where `height = max(block.durationMins * _kPxPerMin, 22)`. This scales with zoom. No change needed unless `_kPxPerMin` becomes dynamic (it's currently a const). Mark as verified.

---

### Task 10: Add `_RoleDrag` and `_ShiftDrag` payload classes

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart` (add after `_BlockDrag` class, line 33)

- [ ] **Step 1: Add payload classes**

After line 33 (end of `_BlockDrag`), add:

```dart
class _RoleDrag {
  final String roleId;
  final String roleName;
  final int sourceColIdx;
  final String sourceColId;
  final List<ScheduleBlock> blocks;

  const _RoleDrag({
    required this.roleId,
    required this.roleName,
    required this.sourceColIdx,
    required this.sourceColId,
    required this.blocks,
  });
}

class _ShiftDrag {
  final String shiftId;
  final String shiftName;
  final List<int> columnIndices;

  const _ShiftDrag({
    required this.shiftId,
    required this.shiftName,
    required this.columnIndices,
  });
}
```

---

### Task 11: Add role drag to `_buildRoleFrames`

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart` — update `_buildRoleFrames` (from Task 6)

- [ ] **Step 1: Make role label draggable**

In `_buildRoleFrames` (rewritten in Task 6), change the role label `Positioned` widget to be wrapped in `LongPressDraggable<_RoleDrag>`. Remove the outer `IgnorePointer` wrapper (role labels need to be interactive now).

Replace the label `Positioned` section with:

```dart
                // Role label (draggable)
                Positioned(
                  top: 0,
                  left: 2,
                  child: LongPressDraggable<_RoleDrag>(
                    data: _RoleDrag(
                      roleId: roleId,
                      roleName: role.name,
                      sourceColIdx: ci,
                      sourceColId: col.id,
                      blocks: roleBlocks,
                    ),
                    delay: const Duration(milliseconds: 400),
                    feedback: Material(
                      color: Colors.transparent,
                      child: Opacity(
                        opacity: 0.85,
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                          decoration: BoxDecoration(
                            color: gradient[0].withOpacity(0.80),
                            borderRadius: BorderRadius.circular(6),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.drag_indicator, size: 10, color: Colors.white54),
                              const SizedBox(width: 2),
                              Text(role.name, style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: Colors.white)),
                            ],
                          ),
                        ),
                      ),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Icon(Icons.drag_indicator, size: 10, color: gradient[0].withOpacity(0.54)),
                        const SizedBox(width: 2),
                        Text(
                          role.name,
                          style: TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: gradient[0].withOpacity(0.80)),
                        ),
                      ],
                    ),
                  ),
                ),
```

- [ ] **Step 2: Add `_RoleDrag` DragTarget to column widgets**

In `_buildColumnWidgets` (line ~493), the existing `DragTarget<_BlockDrag>` needs to also accept `_RoleDrag`. Wrap the column area in a `DragTarget<Object>` that checks the type:

Update the `DragTarget` in `_buildColumnWidgets` to handle both types:

```dart
        child: DragTarget<Object>(
          onWillAcceptWithDetails: (d) {
            if (d.data is _BlockDrag) return _canDrop(d.data as _BlockDrag, i);
            if (d.data is _RoleDrag) {
              final rd = d.data as _RoleDrag;
              if (rd.sourceColIdx == i) return false;
              final sourceCol = _cols[rd.sourceColIdx];
              final targetCol = _cols[i];
              return sourceCol.parentShiftId == targetCol.parentShiftId;
            }
            return false;
          },
          onAcceptWithDetails: (d) {
            if (d.data is _BlockDrag) _moveBlock(d.data as _BlockDrag, i);
            if (d.data is _RoleDrag) {
              final rd = d.data as _RoleDrag;
              final targetColId = _cols[i].id;
              AppDatabase.instance.moveRoleBlocks(
                widget.dateKey, rd.roleId, rd.sourceColId, targetColId,
              ).then((ok) { if (mounted) _refreshCols(); });
            }
          },
          builder: (ctx, candidates, __) {
```

---

### Task 12: Add shift drag to `_buildShiftBoxes`

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart` — update shift label in `_buildShiftBoxes` (from Task 5)

- [ ] **Step 1: Make shift label draggable**

In `_buildShiftBoxes`, wrap the shift label in `LongPressDraggable<_ShiftDrag>`:

```dart
            // Shift label (draggable)
            Positioned(
              top: 0,
              left: 4,
              child: LongPressDraggable<_ShiftDrag>(
                data: _ShiftDrag(
                  shiftId: shiftId,
                  shiftName: shift.name,
                  columnIndices: List.generate(j - i, (k) => i + k),
                ),
                delay: const Duration(milliseconds: 400),
                feedback: Material(
                  color: Colors.transparent,
                  child: Opacity(
                    opacity: 0.85,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 3),
                      decoration: BoxDecoration(
                        color: gradient[0].withOpacity(0.80),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.drag_indicator, size: 12, color: Colors.white54),
                          const SizedBox(width: 2),
                          Text(shift.name, style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: Colors.white)),
                        ],
                      ),
                    ),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.drag_indicator, size: 12, color: gradient[0].withOpacity(0.54)),
                    const SizedBox(width: 2),
                    Text(
                      shift.name,
                      style: TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: gradient[0].withOpacity(0.80)),
                    ),
                  ],
                ),
              ),
            ),
```

- [ ] **Step 2: Add `_ShiftDrag` drop handling**

Add a general drop area for shift reordering. In the timeline's background area (the `Stack` in `build()` around line 198), add a `DragTarget<_ShiftDrag>`:

This is complex — the drop target for shift reorder should detect which column position the shift is being dropped at based on the pointer's X position. For now, implement basic shift column ordering via `moveShiftColumns` by calculating the target index from the drop position:

```dart
void _handleShiftDrop(_ShiftDrag drag, Offset localPosition) {
  final targetIdx = (localPosition.dx / (_kColW + _kColGap)).floor().clamp(0, _cols.length - 1);
  AppDatabase.instance.moveShiftColumns(
    widget.dateKey, drag.shiftId, targetIdx,
  ).then((_) { if (mounted) _refreshCols(); });
}
```

---

### Task 13: Remove debug logs from worker_schedule_section.dart

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

- [ ] **Step 1: Remove INCOMPAT debug logs**

Find and remove the debug log block in `_DayCellState.build()` that logs INCOMPAT details (lines with `DebugConsole.log('INCOMPAT` and the surrounding `if (!compat)` block).

- [ ] **Step 2: Remove `_unitToBlocks` debug logs**

In `lib/core/utils/day_column_engine.dart`, remove the `DebugConsole.log` lines added for debugging (the `_unitToBlocks` logging + `BLOCK:` + `SKIP:` lines).

---

### Task 14: Final verification

- [ ] **Step 1: Full feature check**

User verifies:
1. Shift containers: correct color (shift's own gradient), 10% opacity bg, label above border with drag icon
2. Role containers: correct color, 10% opacity, label above border
3. Shift with role: shift box taller to accommodate role label
4. Tag badges: on each skill block's top-right, not in column header
5. Skill drag: works to any column within shift (not just adjacent)
6. Same-tag skills: can be combined in one column despite overlap
7. Role label drag: moves all role blocks to target column
8. Shift label drag: moves all shift columns
9. Ghost sizing: matches original block size
10. `_isColumnCompatible`: workers can be assigned when competent for skillIds
