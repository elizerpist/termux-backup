# Role/Shift Drag Behavior — Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan.

**Goal:** Align role/shift folder card and box drag behavior with the team folder system in worker_section.dart.

**Architecture:** All drag state lives in `_RoleSectionState`. A single `ValueNotifier<_RoleSectionDragState>` drives AnimatedPositioned grids for closed role/shift cards and skills inside open role/shift boxes. Closed card grids get AnimatedPositioned gap animation + LongPressDraggable with pointer tracking. Open boxes get the same intra-box skill drag as `_TeamBigBox`.

**Tech Stack:** Flutter 3.x, Dart 3.x, `role_section.dart` (~2800 lines → ~4500 lines after changes), `app_database.dart` (read-only for mergeRoles/mergeShifts helpers)

**File:** `lib/presentation/screens/role_section.dart`

---

## Current State Summary

- `_CollapsedRoleCard` already has `LongPressDraggable<RoleGroup>` but: `childWhenDragging` opacity=0.25 (not 0), no `onDragStarted` callback with pointer offset, `onDragEnd` just calls `setState((){})`.
- `_CollapsedShiftCard` has NO `LongPressDraggable` at all.
- Closed role/shift grids use `AnimatedReorderableGridView` (no gap animation, no live tracking).
- Skills inside `_RoleBigBox` use `_SkillGrid` → `AnimatedReorderableGridView` (no live tracking).
- Skills inside `_ShiftBigBox` use a plain `GridView.builder` with `_SkillCellInShift` (no drag callbacks).
- `_SkillDragPointerState` / `_skillDragNotifier` already exist for no-role drag (from previous session).

---

## Task 1: Unified Drag State Class

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` (replace `_SkillDragPointerState`, update `_RoleSectionState`)

### What to replace

Replace:
```dart
class _SkillDragPointerState {
  final int noRoleSlot;
  final String? hoveredSkillId;
  const _SkillDragPointerState({required this.noRoleSlot, this.hoveredSkillId});
}
```

With:
```dart
class _RoleSectionDragState {
  // No-role skill drag
  final int noRoleSlot;
  final String? hoveredNoRoleSkillId;
  // Closed role card drag
  final int closedRoleSlot;
  final String? hoveredMergeRoleId;
  // Closed shift card drag
  final int closedShiftSlot;
  final String? hoveredMergeShiftId;
  // In-role skill drag (inside open role box)
  final String? inRoleId;          // which role's box is being dragged from
  final int inRoleSlot;
  final String? hoveredInRoleSkillId;
  // In-shift skill drag (inside open shift box, for direct shift skills)
  final String? inShiftId;
  final int inShiftSlot;
  final String? hoveredInShiftSkillId;

  const _RoleSectionDragState({
    this.noRoleSlot = -1,
    this.hoveredNoRoleSkillId,
    this.closedRoleSlot = -1,
    this.hoveredMergeRoleId,
    this.closedShiftSlot = -1,
    this.hoveredMergeShiftId,
    this.inRoleId,
    this.inRoleSlot = -1,
    this.hoveredInRoleSkillId,
    this.inShiftId,
    this.inShiftSlot = -1,
    this.hoveredInShiftSkillId,
  });

  _RoleSectionDragState copyWith({
    int? noRoleSlot, String? hoveredNoRoleSkillId,
    int? closedRoleSlot, String? hoveredMergeRoleId,
    int? closedShiftSlot, String? hoveredMergeShiftId,
    String? inRoleId, int? inRoleSlot, String? hoveredInRoleSkillId,
    String? inShiftId, int? inShiftSlot, String? hoveredInShiftSkillId,
    bool clearInRole = false, bool clearInShift = false,
    bool clearMergeRole = false, bool clearMergeShift = false,
  }) => _RoleSectionDragState(
    noRoleSlot: noRoleSlot ?? this.noRoleSlot,
    hoveredNoRoleSkillId: hoveredNoRoleSkillId ?? this.hoveredNoRoleSkillId,
    closedRoleSlot: closedRoleSlot ?? this.closedRoleSlot,
    hoveredMergeRoleId: clearMergeRole ? null : (hoveredMergeRoleId ?? this.hoveredMergeRoleId),
    closedShiftSlot: closedShiftSlot ?? this.closedShiftSlot,
    hoveredMergeShiftId: clearMergeShift ? null : (hoveredMergeShiftId ?? this.hoveredMergeShiftId),
    inRoleId: clearInRole ? null : (inRoleId ?? this.inRoleId),
    inRoleSlot: clearInRole ? -1 : (inRoleSlot ?? this.inRoleSlot),
    hoveredInRoleSkillId: clearInRole ? null : (hoveredInRoleSkillId ?? this.hoveredInRoleSkillId),
    inShiftId: clearInShift ? null : (inShiftId ?? this.inShiftId),
    inShiftSlot: clearInShift ? -1 : (inShiftSlot ?? this.inShiftSlot),
    hoveredInShiftSkillId: clearInShift ? null : (hoveredInShiftSkillId ?? this.hoveredInShiftSkillId),
  );
}
```

### State variables to update in `_RoleSectionState`

Replace:
```dart
final ValueNotifier<_SkillDragPointerState> _skillDragNotifier =
    ValueNotifier(const _SkillDragPointerState(noRoleSlot: -1));
```

With:
```dart
final ValueNotifier<_RoleSectionDragState> _dragNotifier =
    ValueNotifier(const _RoleSectionDragState());
```

Add to drag state vars section:
```dart
// Closed role drag
RoleGroup? _draggingRole;
int _closedRoleInsertSlot = -1;
RoleGroup? _hoveredMergeRole;
final GlobalKey _closedRoleGridKey = GlobalKey();
final Map<String, GlobalKey> _roleFolderBoxKeys = {};   // for merge detection

// Closed shift drag
ShiftGroup? _draggingShift;
int _closedShiftInsertSlot = -1;
ShiftGroup? _hoveredMergeShift;
final GlobalKey _closedShiftGridKey = GlobalKey();
final Map<String, GlobalKey> _shiftFolderBoxKeys = {};

// In-role skill drag
Skill? _draggingRoleSkill;
String? _draggingFromRoleId;
int _roleSkillInsertSlot = -1;
Skill? _hoveredRoleSkill;
final Map<String, GlobalKey> _roleGridKeys = {};
final Map<String, GlobalKey> _roleCellKeys = {};        // per-skill in role

// In-shift skill drag (direct shift skills, not in sub-roles)
Skill? _draggingShiftSkill;
String? _draggingFromShiftId;
int _shiftSkillInsertSlot = -1;
Skill? _hoveredShiftSkill;
final Map<String, GlobalKey> _shiftGridKeys = {};
final Map<String, GlobalKey> _shiftCellKeys = {};
```

Update `dispose()` to call `_dragNotifier.dispose()` (remove `_skillDragNotifier.dispose()`).

Update all existing references from `_skillDragNotifier` → `_dragNotifier`, `_SkillDragPointerState` → `_RoleSectionDragState`, `noRoleSlot` → `noRoleSlot` (unchanged), `hoveredSkillId` → `hoveredNoRoleSkillId`.

### Key providers
```dart
GlobalKey _getRoleFolderBoxKey(String id) => _roleFolderBoxKeys.putIfAbsent(id, GlobalKey.new);
GlobalKey _getShiftFolderBoxKey(String id) => _shiftFolderBoxKeys.putIfAbsent(id, GlobalKey.new);
GlobalKey _getRoleGridKey(String id) => _roleGridKeys.putIfAbsent(id, GlobalKey.new);
GlobalKey _getShiftGridKey(String id) => _shiftGridKeys.putIfAbsent(id, GlobalKey.new);
GlobalKey _getRoleCellKey(String skillId) => _roleCellKeys.putIfAbsent(skillId, GlobalKey.new);
GlobalKey _getShiftCellKey(String skillId) => _shiftCellKeys.putIfAbsent(skillId, GlobalKey.new);
```

- [ ] Replace `_SkillDragPointerState` class with `_RoleSectionDragState`
- [ ] Update state vars (rename `_skillDragNotifier` → `_dragNotifier`, add all new vars)
- [ ] Update all existing usages of old class/notifier names
- [ ] Add all key providers
- [ ] Update `dispose()` and `_updateSkillDragState` method to use new state class

---

## Task 2: Closed Role Card Drag

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — `_CollapsedRoleCard`, closed role grid section (~line 2406), new methods in `_RoleSectionState`

### 2a: Update `_CollapsedRoleCard`

Add params:
```dart
final bool hovering;
final VoidCallback? onDragStarted;
final void Function(DraggableDetails)? onDragEnd;
final Key? containerKey;
final void Function(RoleGroup source)? onMergeInto;
```

Change `childWhenDragging`:
```dart
childWhenDragging: Opacity(opacity: 0, child: cardContent(false)),
```

Pass callbacks to `LongPressDraggable`:
```dart
LongPressDraggable<RoleGroup>(
  data: widget.role,
  delay: const Duration(milliseconds: 350),
  onDragStarted: widget.onDragStarted,
  onDragEnd: widget.onDragEnd ?? (_) => setState(() {}),
  onDraggableCanceled: (_, __) => setState(() {}),
  feedback: ghostCard,
  childWhenDragging: Opacity(opacity: 0, child: cardContent(false)),
  child: DragTarget<Skill>(
    onWillAcceptWithDetails: (d) => widget.onSkillDrop != null,
    onAcceptWithDetails: (d) => widget.onSkillDrop?.call(d.data),
    builder: (ctx, skillCandidates, _) {
      final hov = skillCandidates.isNotEmpty || widget.hovering;
      return Container(
        key: widget.containerKey,
        child: cardContent(hov),
      );
    },
  ),
);
```

### 2b: New methods in `_RoleSectionState`

```dart
List<RoleGroup> _closedRoleBase() {
  final db = AppDatabase.instance;
  return _roles.where((r) => db.getRoleShift(r.id) == null && _collapsedRoles.contains(r.id)).toList();
}

List<RoleGroup> _buildDisplayedClosedRoles() {
  final base = _closedRoleBase();
  if (_draggingRole == null) return base;
  final without = base.where((r) => r.id != _draggingRole!.id).toList();
  final orig = base.indexWhere((r) => r.id == _draggingRole!.id);
  final slot = _closedRoleInsertSlot >= 0
      ? _closedRoleInsertSlot.clamp(0, without.length)
      : orig.clamp(0, without.length);
  without.insert(slot, _draggingRole!);
  return without;
}

void _onClosedRoleDragStarted(RoleGroup role) {
  _dragOffset = _computeSkillDragOffset(_getRoleFolderBoxKey(role.id));
  final base = _closedRoleBase();
  final orig = base.indexWhere((r) => r.id == role.id);
  setState(() {
    _draggingRole = role;
    _closedRoleInsertSlot = orig.clamp(0, max(0, base.length - 1));
    _hoveredMergeRole = null;
  });
}

void _onClosedRoleDragEnd(DraggableDetails details, RoleGroup role) {
  final slot = _closedRoleInsertSlot;
  final mergeTarget = _hoveredMergeRole;
  final stillExists = _closedRoleBase().any((r) => r.id == role.id);
  setState(() {
    _draggingRole = null;
    _closedRoleInsertSlot = -1;
    _hoveredMergeRole = null;
    if (stillExists && mergeTarget == null && slot >= 0) {
      _applyClosedRoleReorderSync(role, slot);
    }
  });
  _dragNotifier.value = const _RoleSectionDragState();
  if (stillExists && mergeTarget != null) {
    _mergeRoles(role, mergeTarget);
  }
}

void _applyClosedRoleReorderSync(RoleGroup role, int displayedSlot) {
  final base = _closedRoleBase();
  final without = base.where((r) => r.id != role.id).toList();
  final slot = displayedSlot.clamp(0, without.length);
  final ri = _roles.indexWhere((r) => r.id == role.id);
  if (ri < 0) return;
  _roles.removeAt(ri);
  if (slot >= without.length) {
    final li = without.isNotEmpty ? _roles.indexWhere((r) => r.id == without.last.id) : -1;
    _roles.insert(li >= 0 ? li + 1 : _roles.length, role);
  } else {
    final ai = _roles.indexWhere((r) => r.id == without[slot].id);
    _roles.insert(ai >= 0 ? ai : _roles.length, role);
  }
}

Future<void> _mergeRoles(RoleGroup source, RoleGroup target) async {
  _collapsedRoles.remove(source.id);
  final db = AppDatabase.instance;
  final sourceSkills = _getRoleSkills(source.id);
  for (final s in sourceSkills) {
    await db.setSkillRole(s.id, target.id);
  }
  await db.deleteRole(source.id);
  _reload();
}
```

### 2c: Update pointer tracking in `_updateSkillDragState` for closed role drag

Add a branch at the start of the update method (after no-skill guard):
```dart
// ── Closed role drag ─────────────────────────────────────────────
if (_draggingRole != null) {
  final box = _closedRoleGridKey.currentContext?.findRenderObject() as RenderBox?;
  if (box == null || !box.hasSize || !box.attached) return;
  const cols = 3, spacing = 6.0;
  final cellW = (box.size.width - spacing * (cols - 1)) / cols;
  final cellH = cellW * 128.0 / 90.0;
  final ghostCenter = Offset(
    pointer.dx - _dragOffset.dx + cellW / 2,
    pointer.dy - _dragOffset.dy + cellH / 2,
  );
  final local = box.globalToLocal(ghostCenter);
  int newSlot = _closedRoleInsertSlot;
  RoleGroup? newMerge;
  if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
    final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
    final row = max(0, (local.dy / (cellH + spacing)).floor());
    final wo = _closedRoleBase().where((r) => r.id != _draggingRole!.id).toList();
    newSlot = (row * cols + col).clamp(0, wo.length);
  }
  // Merge detection: ghost rect overlaps another card
  final ghostGlobalTL = Offset(pointer.dx - _dragOffset.dx, pointer.dy - _dragOffset.dy);
  final ghostRect = ghostGlobalTL & Size(cellW, cellH);
  for (final r in _closedRoleBase()) {
    if (r.id == _draggingRole!.id) continue;
    final rbox = _roleFolderBoxKeys[r.id]?.currentContext?.findRenderObject() as RenderBox?;
    if (rbox == null || !rbox.hasSize || !rbox.attached) continue;
    Rect rect;
    try { rect = rbox.localToGlobal(Offset.zero) & rbox.size; } catch (_) { continue; }
    if (!ghostRect.intersect(rect).isEmpty) { newMerge = r; break; }
  }
  final changed = newSlot != _closedRoleInsertSlot || newMerge?.id != _hoveredMergeRole?.id;
  if (changed) {
    _closedRoleInsertSlot = newSlot;
    _hoveredMergeRole = newMerge;
    _dragNotifier.value = _RoleSectionDragState(
      noRoleSlot: _noRoleInsertSlot,
      hoveredNoRoleSkillId: _hoveredSkill?.id,
      closedRoleSlot: newSlot,
      hoveredMergeRoleId: newMerge?.id,
    );
  }
  return;
}
```

### 2d: Replace closed role `AnimatedReorderableGridView` with AnimatedPositioned grid

Replace in `build()` (inside the `Builder` that renders free roles):
```dart
// OLD:
AnimatedReorderableGridView<RoleGroup>(...)

// NEW:
Container(
  key: _closedRoleGridKey,
  child: ValueListenableBuilder<_RoleSectionDragState>(
    valueListenable: _dragNotifier,
    builder: (ctx, ds, _) => LayoutBuilder(builder: (ctx2, box) {
      final displayed = _buildDisplayedClosedRoles();
      const cols = 3, spacing = 6.0;
      final cellW = (box.maxWidth - spacing * (cols - 1)) / cols;
      final cellH = cellW * 128.0 / 90.0;
      final rowCount = (displayed.length / cols).ceil();
      final totalH = rowCount > 0 ? rowCount * (cellH + spacing) - spacing : 0.0;
      return SizedBox(
        height: totalH,
        child: Stack(
          children: displayed.asMap().entries.map((e) {
            final i = e.key;
            final role = e.value;
            final isDragging = _draggingRole?.id == role.id;
            final left = (i % cols) * (cellW + spacing);
            final top = (i ~/ cols) * (cellH + spacing);
            return AnimatedPositioned(
              key: ValueKey('cr-${role.id}'),
              duration: const Duration(milliseconds: 200),
              curve: Curves.easeOut,
              left: left, top: top, width: cellW, height: cellH,
              child: _CollapsedRoleCard(
                key: ValueKey('crc-${role.id}'),
                role: role,
                members: _getRoleSkills(role.id),
                hovering: !isDragging && (ds.hoveredMergeRoleId == role.id),
                containerKey: _getRoleFolderBoxKey(role.id),
                onExpand: () => setState(() => _collapsedRoles.remove(role.id)),
                onSkillDrop: (skill) { _lastSkillHandledId = skill.id; _onSkillDrop(skill, role.id); },
                onDragStarted: () => _onClosedRoleDragStarted(role),
                onDragEnd: (d) => _onClosedRoleDragEnd(d, role),
                onMergeInto: (src) => _mergeRoles(src, role),
              ),
            );
          }).toList(),
        ),
      );
    }),
  ),
),
```

- [ ] Add params to `_CollapsedRoleCard` + change `childWhenDragging` to 0
- [ ] Add `_closedRoleBase`, `_buildDisplayedClosedRoles` methods
- [ ] Add `_onClosedRoleDragStarted`, `_onClosedRoleDragEnd`, `_applyClosedRoleReorderSync`, `_mergeRoles` methods
- [ ] Add closed role branch to `_updateSkillDragState`
- [ ] Replace `AnimatedReorderableGridView<RoleGroup>` with AnimatedPositioned grid

---

## Task 3: Closed Shift Card Drag

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — `_CollapsedShiftCard`, closed shift grid section, new methods

### 3a: Add `LongPressDraggable<ShiftGroup>` to `_CollapsedShiftCard`

Add params to `_CollapsedShiftCard`:
```dart
final bool hovering;
final VoidCallback? onDragStarted;
final void Function(DraggableDetails)? onDragEnd;
final Key? containerKey;
```

Wrap current `AnimatedContainer` in `LongPressDraggable<ShiftGroup>`:
```dart
Widget ghostCard = Builder(builder: (ctx) {
  final screenW = MediaQuery.of(ctx).size.width;
  final cardW = (screenW - 24 - 12) / 3;
  final cardH = cardW * 128 / 90;
  final gradient = getShiftGradient(widget.shift.colorSlot);
  return Material(
    color: Colors.transparent,
    child: Opacity(opacity: 0.9,
      child: SizedBox(width: cardW, height: cardH,
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white, borderRadius: BorderRadius.circular(12),
            border: Border.all(color: const Color(0xFFEEEEEE)),
            boxShadow: const [BoxShadow(color: Color(0x33000000), offset: Offset(0, 4), blurRadius: 12)],
          ),
          child: Column(children: [
            Container(height: 26,
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: gradient, begin: Alignment.topLeft, end: Alignment.bottomRight),
                borderRadius: const BorderRadius.vertical(top: Radius.circular(12)),
              ),
              child: Row(children: [
                const SizedBox(width: 6),
                const Icon(Icons.folder_outlined, size: 10, color: Colors.white70),
                const SizedBox(width: 4),
                Expanded(child: Text(widget.shift.name,
                    style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white),
                    maxLines: 1, overflow: TextOverflow.ellipsis)),
              ]),
            ),
            Expanded(child: Center(child: LayoutBuilder(
              builder: (ctx, c) => _buildAvatarsPage(_page, c),
            ))),
          ]),
        ),
      ),
    ),
  );
});

Widget cardBody = Container(
  key: widget.containerKey,
  child: AnimatedContainer(
    duration: const Duration(milliseconds: 150),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(12),
      border: widget.hovering
          ? Border.all(color: const Color(0xFF2ECDC4), width: 2)
          : Border.all(color: const Color(0xFFEEEEEE)),
      boxShadow: const [BoxShadow(color: Color(0x14000000), offset: Offset(0, 1), blurRadius: 3)],
    ),
    child: Column(...), // existing content
  ),
);

return LongPressDraggable<ShiftGroup>(
  data: widget.shift,
  delay: const Duration(milliseconds: 350),
  onDragStarted: widget.onDragStarted,
  onDragEnd: widget.onDragEnd ?? (_) {},
  feedback: ghostCard,
  childWhenDragging: Opacity(opacity: 0, child: cardBody),
  child: cardBody,
);
```

### 3b: New shift drag methods
```dart
List<ShiftGroup> _closedShiftBase() =>
    _shifts.where((s) => _collapsedShifts.contains(s.id)).toList();

List<ShiftGroup> _buildDisplayedClosedShifts() {
  final base = _closedShiftBase();
  if (_draggingShift == null) return base;
  final without = base.where((s) => s.id != _draggingShift!.id).toList();
  final orig = base.indexWhere((s) => s.id == _draggingShift!.id);
  final slot = _closedShiftInsertSlot >= 0
      ? _closedShiftInsertSlot.clamp(0, without.length)
      : orig.clamp(0, without.length);
  without.insert(slot, _draggingShift!);
  return without;
}

void _onClosedShiftDragStarted(ShiftGroup shift) {
  _dragOffset = _computeSkillDragOffset(_getShiftFolderBoxKey(shift.id));
  final base = _closedShiftBase();
  final orig = base.indexWhere((s) => s.id == shift.id);
  setState(() {
    _draggingShift = shift;
    _closedShiftInsertSlot = orig.clamp(0, max(0, base.length - 1));
    _hoveredMergeShift = null;
  });
}

void _onClosedShiftDragEnd(DraggableDetails details, ShiftGroup shift) {
  final slot = _closedShiftInsertSlot;
  final mergeTarget = _hoveredMergeShift;
  final stillExists = _closedShiftBase().any((s) => s.id == shift.id);
  setState(() {
    _draggingShift = null;
    _closedShiftInsertSlot = -1;
    _hoveredMergeShift = null;
    if (stillExists && mergeTarget == null && slot >= 0) {
      _applyClosedShiftReorderSync(shift, slot);
    }
  });
  _dragNotifier.value = const _RoleSectionDragState();
  if (stillExists && mergeTarget != null) {
    _mergeShifts(shift, mergeTarget);
  }
}

void _applyClosedShiftReorderSync(ShiftGroup shift, int displayedSlot) {
  final base = _closedShiftBase();
  final without = base.where((s) => s.id != shift.id).toList();
  final slot = displayedSlot.clamp(0, without.length);
  final si = _shifts.indexWhere((s) => s.id == shift.id);
  if (si < 0) return;
  _shifts.removeAt(si);
  if (slot >= without.length) {
    final li = without.isNotEmpty ? _shifts.indexWhere((s) => s.id == without.last.id) : -1;
    _shifts.insert(li >= 0 ? li + 1 : _shifts.length, shift);
  } else {
    final ai = _shifts.indexWhere((s) => s.id == without[slot].id);
    _shifts.insert(ai >= 0 ? ai : _shifts.length, shift);
  }
}

Future<void> _mergeShifts(ShiftGroup source, ShiftGroup target) async {
  _collapsedShifts.remove(source.id);
  final db = AppDatabase.instance;
  // Move all skills from source shift to target shift
  final sourceSkills = db.getShiftSkills(source.id);
  for (final s in sourceSkills) {
    await db.setSkillShift(s.id, target.id);
  }
  // Move all roles from source shift to target shift
  final sourceRoles = db.getShiftRoles(source.id);
  for (final r in sourceRoles) {
    await db.setRoleShift(r.id, target.id);
  }
  await db.deleteShift(source.id);
  _reload();
}
```

### 3c: Add closed shift branch to `_updateSkillDragState`
Same pattern as closed role branch but using `_closedShiftGridKey`, `_shiftFolderBoxKeys`, etc.

### 3d: Replace closed shift `AnimatedReorderableGridView` with AnimatedPositioned grid
Same pattern as closed role grid.

- [ ] Add `LongPressDraggable<ShiftGroup>` to `_CollapsedShiftCard` with ghost + opacity 0
- [ ] Add closed shift methods
- [ ] Add closed shift pointer tracking branch
- [ ] Replace `AnimatedReorderableGridView<ShiftGroup>` with AnimatedPositioned grid

---

## Task 4: Skills Inside Role Box (Intra-role drag)

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — `_RoleBigBox`, `_RoleSectionState`, `_SkillGrid`

### 4a: New skill-in-role drag methods

```dart
// In _RoleSectionState:

List<Skill> _buildDisplayedRoleSkills(String roleId) {
  final base = _getRoleSkills(roleId);
  if (_draggingRoleSkill == null || _draggingFromRoleId != roleId) return base;
  if (_roleSkillInsertSlot < 0) return base;
  final without = base.where((s) => s.id != _draggingRoleSkill!.id).toList();
  final slot = _roleSkillInsertSlot.clamp(0, without.length);
  without.insert(slot, _draggingRoleSkill!);
  return without;
}

void _onRoleSkillDragStarted(Skill skill, String roleId) {
  _dragOffset = _computeSkillDragOffset(_getRoleCellKey(skill.id));
  final base = _getRoleSkills(roleId);
  final orig = base.indexWhere((s) => s.id == skill.id);
  setState(() {
    _draggingRoleSkill = skill;
    _draggingFromRoleId = roleId;
    _roleSkillInsertSlot = orig.clamp(0, max(0, base.length - 1));
    _hoveredRoleSkill = null;
  });
}

void _onRoleSkillDragEnd(DraggableDetails details, Skill skill, String roleId) {
  final slot = _roleSkillInsertSlot;
  final hov = _hoveredRoleSkill;
  final noRoleHov = _hoveredSkill;  // from no-role tracking

  setState(() {
    _draggingRoleSkill = null;
    _draggingFromRoleId = null;
    _roleSkillInsertSlot = -1;
    _hoveredRoleSkill = null;
    _hoveredSkill = null;
    _noRoleInsertSlot = -1;
  });
  _dragNotifier.value = const _RoleSectionDragState();

  // Intra-role reorder
  if (hov == null && noRoleHov == null) {
    // Just reorder within role
    if (slot >= 0) _applyRoleSkillReorder(skill, roleId, slot);
    return;
  }

  // Skill dropped on another skill in same role → create new role
  if (hov != null && _skillRoleMap[hov.id] == roleId) {
    if (slot >= 0) _applyRoleSkillReorder(skill, roleId, slot);
    // Actually for same-role skill-on-skill: do nothing special (just reorder)
    return;
  }

  // Skill dropped on a no-role skill → create new role (remove from current role)
  if (noRoleHov != null) {
    // Remove skill from current role (may dissolve role)
    _performSkillExitRole(skill, roleId);
    _createRoleFromSkillDrop(skill, noRoleHov);
    return;
  }

  // Skill exits role (dropped outside)
  _performSkillExitRole(skill, roleId);
  // Apply to no-role position if slot available
  if (_noRoleInsertSlot >= 0) _applyNoRoleReorder(skill, _noRoleInsertSlot);
}

void _applyRoleSkillReorder(Skill skill, String roleId, int displayedSlot) {
  setState(() {
    final base = _getRoleSkills(roleId);
    final without = base.where((s) => s.id != skill.id).toList();
    final slot = displayedSlot.clamp(0, without.length);
    final si = _skills.indexWhere((s) => s.id == skill.id);
    if (si < 0) return;
    _skills.removeAt(si);
    if (slot >= without.length) {
      final li = without.isNotEmpty ? _skills.indexWhere((s) => s.id == without.last.id) : -1;
      _skills.insert(li >= 0 ? li + 1 : _skills.length, skill);
    } else {
      final ai = _skills.indexWhere((s) => s.id == without[slot].id);
      _skills.insert(ai >= 0 ? ai : _skills.length, skill);
    }
  });
}

Future<void> _performSkillExitRole(Skill skill, String roleId) async {
  // Check if role will dissolve (only 1 skill remains after removal)
  final remaining = _getRoleSkills(roleId).where((s) => s.id != skill.id).toList();
  if (remaining.length == 1) {
    // Dissolve role: remove last member too
    await AppDatabase.instance.setSkillRole(remaining.first.id, null);
    await AppDatabase.instance.deleteRole(roleId);
    _collapsedRoles.remove(roleId);
  }
  await AppDatabase.instance.setSkillRole(skill.id, null);
  _reload();
}
```

### 4b: Update pointer tracking for in-role skill drag

Add to `_updateSkillDragState`:
```dart
// ── In-role skill drag ───────────────────────────────────────────
if (_draggingRoleSkill != null && _draggingFromRoleId != null) {
  final roleId = _draggingFromRoleId!;
  final box = _roleGridKeys[roleId]?.currentContext?.findRenderObject() as RenderBox?;

  // Check if ghost is still inside the role box
  final roleBoxKey = _roleFolderBoxKeys[roleId];
  final roleBox = roleBoxKey?.currentContext?.findRenderObject() as RenderBox?;
  bool ghostInRoleBox = false;
  if (roleBox != null && roleBox.hasSize && roleBox.attached) {
    final roleRect = roleBox.localToGlobal(Offset.zero) & roleBox.size;
    final ghostCenter = Offset(
      pointer.dx - _dragOffset.dx + /* cellW */ 50,
      pointer.dy - _dragOffset.dy + /* cellH/2 */ 67,
    );
    ghostInRoleBox = roleRect.contains(ghostCenter);
  }

  if (ghostInRoleBox && box != null && box.hasSize && box.attached) {
    // Intra-role slot calculation
    const cols = 3, spacing = 6.0, cellH = 135.0;
    final cellW = (box.size.width - spacing * (cols - 1)) / cols;
    final ghostCenter = Offset(
      pointer.dx - _dragOffset.dx + cellW / 2,
      pointer.dy - _dragOffset.dy + cellH / 2,
    );
    final local = box.globalToLocal(ghostCenter);
    int newSlot = _roleSkillInsertSlot;
    if (local.dy > -cellH && local.dx > -cellW && local.dx < box.size.width + cellW) {
      final col = (local.dx / (cellW + spacing)).floor().clamp(0, cols - 1);
      final row = max(0, (local.dy / (cellH + spacing)).floor());
      final wo = _getRoleSkills(roleId).where((s) => s.id != _draggingRoleSkill!.id).toList();
      newSlot = (row * cols + col).clamp(0, wo.length);
    }
    if (newSlot != _roleSkillInsertSlot) {
      _roleSkillInsertSlot = newSlot;
      _dragNotifier.value = _RoleSectionDragState(inRoleId: roleId, inRoleSlot: newSlot);
    }
  } else {
    // Ghost outside role box → track no-role area
    // [use same logic as no-role skill drag but for this skill]
    _updateNoRoleAreaForExitSkill(pointer, _draggingRoleSkill!);
  }
  return;
}
```

### 4c: Update `_RoleBigBox` to support live drag

`_RoleBigBox` needs new params:
```dart
final Skill? draggingSkill;
final int dragSlot;
final String? hoveredSkillId;
final GlobalKey Function(String skillId)? cellKeyProvider;
final GlobalKey? gridKey;
final void Function(Skill, String roleId)? onSkillDragStarted;
final void Function(DraggableDetails, Skill, String roleId)? onSkillDragEnd;
```

Replace `_SkillGrid` call with:
```dart
if (members.isEmpty)
  const Padding(...)
else
  Padding(
    padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
    child: _InRoleBigSkillGrid(
      roleId: role.id,
      skills: members,
      displayedSkills: draggingSkill != null ? _buildDisplayedForRole() : members,
      draggingSkill: draggingSkill,
      hoveredSkillId: hoveredSkillId,
      gridKey: gridKey,
      cellKeyProvider: cellKeyProvider,
      onEditSkill: onEditSkill,
      onDragStarted: onSkillDragStarted,
      onDragEnd: onSkillDragEnd,
    ),
  ),
```

But since `_RoleBigBox` is currently a `StatelessWidget`, the easiest approach is to make `_RoleSectionState.build()` wrap `_RoleBigBox` in a `ValueListenableBuilder` and pass the drag state down.

The cleanest solution: inside the open roles `itemBuilder`, wrap with `ValueListenableBuilder`:

```dart
itemBuilder: (ctx, index) {
  final role = openRoles[index];
  final members = _getRoleSkills(role.id);
  return ValueListenableBuilder<_RoleSectionDragState>(
    valueListenable: _dragNotifier,
    builder: (ctx2, ds, _) => _RoleBigBox(
      key: ValueKey('role-box-${role.id}'),
      role: role,
      members: members,
      draggingSkill: _draggingFromRoleId == role.id ? _draggingRoleSkill : null,
      displayedMembers: _buildDisplayedRoleSkills(role.id),
      hoveredSkillId: ds.inRoleId == role.id ? ds.hoveredInRoleSkillId : null,
      gridKey: _getRoleGridKey(role.id),
      cellKeyProvider: _getRoleCellKey,
      // ...callbacks...
      onSkillDragStarted: (s) => _onRoleSkillDragStarted(s, role.id),
      onSkillDragEnd: (d, s) => _onRoleSkillDragEnd(d, s, role.id),
    ),
  );
},
```

And inside `_RoleBigBox`, replace `_SkillGrid` with direct `AnimatedPositioned` grid using the passed `displayedMembers`.

- [ ] Add new params to `_RoleBigBox`
- [ ] Add in-role skill drag methods to `_RoleSectionState`
- [ ] Add in-role tracking branch to `_updateSkillDragState`
- [ ] Update open roles `itemBuilder` to use VLB + pass drag state
- [ ] Replace `_SkillGrid` in `_RoleBigBox` with AnimatedPositioned grid

---

## Task 5: Skills Inside Shift Box (Intra-shift drag)

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — `_ShiftBigBox`, `_SkillCellInShift`, `_RoleSectionState`

Same pattern as Task 4 but for `_ShiftBigBox`. Key differences:
- Shift does NOT dissolve when skills are removed
- `_SkillCellInShift` gets replaced by `_DraggableSkillCell` with drag callbacks (same as no-role cells)

New methods:
```dart
List<Skill> _buildDisplayedShiftSkills(String shiftId) {
  final base = AppDatabase.instance.getShiftSkills(shiftId);
  if (_draggingShiftSkill == null || _draggingFromShiftId != shiftId) return base;
  if (_shiftSkillInsertSlot < 0) return base;
  final without = base.where((s) => s.id != _draggingShiftSkill!.id).toList();
  final slot = _shiftSkillInsertSlot.clamp(0, without.length);
  without.insert(slot, _draggingShiftSkill!);
  return without;
}

void _onShiftSkillDragStarted(Skill skill, String shiftId) {...}
void _onShiftSkillDragEnd(DraggableDetails details, Skill skill, String shiftId) {
  // If dropped on no-role skill → create role
  // If dropped on role box → add to role
  // If dropped outside shift → remove from shift (setSkillShift null)
  // Shift does NOT dissolve
}

Future<void> _performSkillExitShift(Skill skill, String shiftId) async {
  await AppDatabase.instance.setSkillShift(skill.id, null);
  _reload();
}
```

- [ ] Add in-shift skill drag methods
- [ ] Add in-shift tracking branch to `_updateSkillDragState`
- [ ] Update `_ShiftBigBox` to accept drag state + AnimatedPositioned grid
- [ ] Update open shifts `itemBuilder` with VLB + drag state

---

## Task 6: Role/Shift Box List Drag (make boxes draggable)

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — open role/shift list sections

### Current state
Open roles use `AnimatedReorderableListView<RoleGroup>` with `buildDefaultDragHandles: false`. The `_RoleBigBox` has a `ReorderableGridDragStartListener` drag handle on the role header. This ALREADY provides list reorder.

### What needs to change
The user wants the ENTIRE box to be draggable (not just via drag handle). But the current `AnimatedReorderableListView` approach means drag is via handle only.

Options:
1. Keep drag handle (simpler, already works)
2. Make entire header area a drag handle with `ReorderableListDragStartListener`

For option 2, wrap the header row in `ReorderableListDragStartListener`:
```dart
// In _RoleBigBox header row, replace ReorderableGridDragStartListener with:
ReorderableListDragStartListener(
  index: listIndex,
  child: Padding(
    padding: const EdgeInsets.only(right: 6),
    child: Icon(Icons.drag_indicator, size: 18, color: Colors.white54),
  ),
),
```

Actually, looking at the worker section: open teams use `AnimatedReorderableListView` too, and the team header has a drag handle. So this is already the correct behavior. **The open role/shift list reorder already works via drag handle — no change needed here.**

For **shift boxes** as whole draggable items: same principle. The `_ShiftBigBox` header already has a drag handle (via `ReorderableGridDragStartListener`). This provides drag-to-reorder.

✅ No additional changes needed for box list reorder — it already works.

---

## Task 7: Drop on Empty/Padding Area = Exit Role/Shift

**Files:**
- Modify: `lib/presentation/screens/role_section.dart` — outer `DragTarget<Object>`

### Current state
The outer `DragTarget<Object>` in `build()` already handles:
- Skills being dragged out of roles (via `onWillAcceptWithDetails` checking `_skillRoleMap`)
- Skills being dragged out of shifts (checking `getSkillShift`)

This means dropping on empty area ALREADY removes from role/shift.

However, the drag-end handlers for in-role/in-shift skills need to NOT double-apply when the outer DragTarget has already handled it. Use `_lastSkillHandledId` pattern.

In `_onRoleSkillDragEnd`:
```dart
// Check if outer DragTarget already handled this drop
if (_lastSkillHandledId == skill.id) {
  _lastSkillHandledId = null;
  return;
}
```

✅ The outer DragTarget already provides empty-area drop behavior. Just make sure the `_onRoleSkillDragEnd` and `_onShiftSkillDragEnd` methods respect the `_lastSkillHandledId` guard.

---

## Implementation Order

1. Task 1 (unified state) — foundation everything else builds on
2. Task 2 (closed role grid) — visible, testable change
3. Task 3 (closed shift grid) — same pattern, quick to implement
4. Task 4 (skill in role box) — most complex
5. Task 5 (skill in shift box) — same pattern as Task 4
6. Task 6 (box list reorder) — already works, verify only
7. Task 7 (empty area drop) — integrate guards

## Notes

- `_computeSkillDragOffset` is shared across all drag types (same Offset calculation)
- Single `Listener` wrapping the ListView already tracks all pointer events
- `_dragNotifier.value = const _RoleSectionDragState()` resets all drag state
- For ghost cell width: `(MediaQuery.of(ctx).size.width - 24 - 12) / 3` (consistent with existing ghosts)
- Role box `GlobalKey` needs to be on the outer container (for hit testing)
