# Hard Constraint Pin System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pin-based hard constraint system — users can pin constraints/groups to make them absolute requirements for the solver; two-phase solver with infeasibility detection and user-facing bottom sheet.

**Architecture:** `isPinned` flag on both `Constraint` and `ConstraintGroup`, propagated through `ConstraintConfig` to solver engine. Solver runs heuristic → feasibility verification → infeasibility detection (single local search pass) → bottom sheet if infeasible. UI gets two sections ("Rögzített szabályok" / "Ajánlott szabályok") with pin icon on cards and animated section transitions.

**Tech Stack:** Flutter/Dart, Hive (persistence), Isolate (solver), LucideIcons (pin icon)

**Spec:** `docs/superpowers/specs/2026-03-25-hard-constraint-pin-system-design.md`

---

## File Map

| File | Action | Responsibility |
|------|--------|----------------|
| `lib/core/solver/constraints/constraint.dart` | Modify | Add `isPinned` field, modify `calculateScore()` |
| `lib/core/solver/constraints/constraint_list.dart` | Modify | Add `isPinned` to `ConstraintGroup`, pinned/unpinned helpers |
| `lib/core/solver/solution/solver_solution.dart` | Modify | Add `isPinned` to `ConstraintConfig`, add `isPartial` to `SolverSolution`, add `SolverResult`/`InfeasibilityReport` to `SolverFeedback` |
| `lib/core/solver/engine/solver_state.dart` | Modify | Add `SolverResult` enum |
| `lib/core/solver/engine/solver_engine.dart` | Modify | Two-phase solver: feasibility verification + infeasibility detection |
| `lib/core/solver/constraints/preference/green_day_preference.dart` | Modify | Fix `calculateScore()` override to respect `isPinned` |
| `lib/core/database/app_database.dart` | Modify | Serialize/deserialize `isPinned` |
| `lib/core/solver/solution/solution_converter.dart` | Modify | `isPinned` propagation in `buildInput()` path |
| `lib/presentation/screens/automation_section.dart` | Modify | Pin icon, two sections, drag across sections, bottom sheet |

**Note:** `_ConstraintCard` is a `StatelessWidget` — pin callbacks must be passed as `VoidCallback` parameters, not called via `setState()` directly.

---

### Task 1: Data model — `isPinned` on Constraint

**Files:**
- Modify: `lib/core/solver/constraints/constraint.dart:84-90` (fields section)
- Modify: `lib/core/solver/constraints/constraint.dart:130-139` (calculateScore)

- [ ] **Step 1: Add `isPinned` field to Constraint**

In `constraint.dart`, add after line 90 (`ConstraintMode mode`):

```dart
bool isPinned;
```

Update the constructor (around line 80) to include:
```dart
this.isPinned = false,
```

- [ ] **Step 2: Modify `calculateScore()` to apply hard penalty multiplier**

Replace lines 130-139:

```dart
double calculateScore(List<Violation> violations) {
  if (!enabled || violations.isEmpty) return 0.0;
  final basePenalty =
      violations.fold(0.0, (sum, v) => sum + v.penaltyScore);
  final multiplier = isPinned ? positionWeight * 1000000.0 : 1.0;
  return switch (mode) {
    ConstraintMode.penalty => -basePenalty.abs() * multiplier,
    ConstraintMode.reward  =>  basePenalty.abs() * multiplier,
    ConstraintMode.dual    =>  basePenalty * multiplier,
  };
}
```

- [ ] **Step 3: Fix `green_day_preference.dart` override**

In `lib/core/solver/constraints/preference/green_day_preference.dart`, replace the `calculateScore()` override (lines 24-29) to call super:

```dart
@override
double calculateScore(List<Violation> violations) {
  if (violations.isEmpty) return 0.0;
  if (isPinned) return super.calculateScore(violations);
  final basePenalty =
      violations.fold(0.0, (sum, v) => sum + v.penaltyScore);
  return basePenalty * (1.0 + sliderBoost);
}
```

- [ ] **Step 4: Commit**

```
feat: add isPinned field to Constraint with hard penalty multiplier
```

---

### Task 2: Data model — `isPinned` on ConstraintGroup

**Files:**
- Modify: `lib/core/solver/constraints/constraint_list.dart:7-19` (ConstraintGroup class)

- [ ] **Step 1: Add `isPinned` field to ConstraintGroup**

In `constraint_list.dart`, add to the `ConstraintGroup` class (after `colorSlot` field, line 10):

```dart
bool isPinned;
```

Update constructor (around line 12):
```dart
this.isPinned = false,
```

- [ ] **Step 2: Add pinned/unpinned helper getters to ConstraintList**

Add after the `items` getter (line 39):

```dart
/// Items split: pinned first, then unpinned. Order within each group preserved.
List<dynamic> get pinnedItems =>
    _items.where((item) => item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned).toList();

List<dynamic> get unpinnedItems =>
    _items.where((item) => item is ConstraintGroup ? !item.isPinned : !(item as Constraint).isPinned).toList();
```

- [ ] **Step 3: Commit**

```
feat: add isPinned to ConstraintGroup with pinned/unpinned helpers
```

---

### Task 3: ConstraintConfig + SolverFeedback + SolverState extension

**Files:**
- Modify: `lib/core/solver/solution/solver_solution.dart:41-57` (ConstraintConfig)
- Modify: `lib/core/solver/solution/solver_solution.dart:105-129` (SolverFeedback)
- Modify: `lib/core/solver/engine/solver_state.dart:1-2` (SolverState)

- [ ] **Step 1: Add `isPinned` to ConstraintConfig**

In `solver_solution.dart`, add to `ConstraintConfig` class (after `parameters` field):

```dart
final bool isPinned;
```

Update constructor:
```dart
this.isPinned = false,
```

- [ ] **Step 2: Add `isPartial` to SolverSolution**

Find the `SolverSolution` class in `solver_solution.dart` and add a **mutable** field (consistent with other mutable fields like `score`, `breakdown`):

```dart
bool isPartial;
```

Constructor:
```dart
this.isPartial = false,
```

- [ ] **Step 3: Add `SolverResult` enum and `InfeasibilityReport` class**

In `solver_state.dart`, add after the `SolverState` enum:

```dart
enum SolverResult { feasible, infeasible }

class InfeasibilityReport {
  final List<String> constraintIds;
  final List<String> constraintNames;
  final String description;

  const InfeasibilityReport({
    required this.constraintIds,
    required this.constraintNames,
    required this.description,
  });
}
```

- [ ] **Step 4: Extend SolverFeedback**

In `solver_solution.dart`, add fields to `SolverFeedback` (after `errorMessage`):

```dart
final SolverResult? result;
final InfeasibilityReport? infeasibilityReport;
```

Update constructor:
```dart
this.result,
this.infeasibilityReport,
```

Add the import in `solver_solution.dart`:
```dart
import '../engine/solver_state.dart';
```

- [ ] **Step 5: Commit**

```
feat: extend ConstraintConfig, SolverFeedback, SolverState for hard constraints
```

---

### Task 4: Persistence — AppDatabase serialization

**Files:**
- Modify: `lib/core/database/app_database.dart:181-184` (serialization)
- Modify: `lib/core/database/app_database.dart:1268-1283` (deserialization)

- [ ] **Step 1: Add `isPinned` to serialization**

In `app_database.dart`, modify the serialization at line 181-184. Add `'isPinned': c.isPinned` to the map:

```dart
box.put(_kSolverConstraints, jsonEncode(_solverConstraints.map((c) => {
  'typeKey': c.typeKey, 'id': c.id, 'positionIndex': c.positionIndex,
  'sliderBoost': c.sliderBoost, 'scope': c.scope, 'parameters': c.parameters,
  'isPinned': c.isPinned,
}).toList())),
```

- [ ] **Step 2: Add `isPinned` to deserialization with backward compat**

In `_parseSolverConstraints()` (lines 1268-1283), add to the `ConstraintConfig` constructor:

```dart
isPinned: (e['isPinned'] as bool?) ?? false,
```

- [ ] **Step 3: Commit**

```
feat: persist isPinned flag in constraint serialization
```

---

### Task 5: Group isPinned propagation in `_saveConstraintsToDB()`

**Files:**
- Modify: `lib/presentation/screens/automation_section.dart:375-421` (_saveConstraintsToDB)

- [ ] **Step 1: Propagate group isPinned to member configs**

In `_saveConstraintsToDB()`, modify the `ConstraintConfig` construction for group members (around line 392). Add `isPinned: item.isPinned` — the GROUP's flag, not the member's:

For group members block (inside `if (item is ConstraintGroup)`):
```dart
configs.add(ConstraintConfig(
  typeKey: c.typeKey,
  id: c.id,
  positionIndex: c.positionIndex,
  scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
  parameters: params,
  isPinned: item.isPinned, // GROUP flag dominates
));
```

For standalone constraints block (inside `else`):
```dart
configs.add(ConstraintConfig(
  typeKey: c.typeKey,
  id: c.id,
  positionIndex: c.positionIndex,
  scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
  parameters: params,
  isPinned: c.isPinned,
));
```

- [ ] **Step 2: Restore `isPinned` for standalone constraints on load**

In `automation_section.dart`, find `_loadConstraintsFromDB()` (around line 314-373). After `ConstraintRegistry.create()` returns a constraint (around line 328-336), add:

```dart
constraint.isPinned = cc.isPinned;
```

This ensures standalone constraints preserve their pin state across app restarts.

- [ ] **Step 3: Persist/restore group `isPinned` via member parameters**

Groups are reconstructed from member parameters on load (existing pattern: `_groupId`, `_groupName`, `_groupColorSlot`). Add `_groupIsPinned`:

**In save** (group member block in `_saveConstraintsToDB()`):
```dart
params['_groupIsPinned'] = item.isPinned;
```

**In load** (group reconstruction in `_loadConstraintsFromDB()`):
```dart
group.isPinned = params['_groupIsPinned'] as bool? ?? false;
```

- [ ] **Step 4: Propagate `isPinned` in `SolutionConverter.buildInput()` path**

In `lib/core/solver/solution/solution_converter.dart`, the `buildInput()` method at line 87 passes `constraints` parameter directly. This path already carries `ConstraintConfig` objects with `isPinned` from `_saveConstraintsToDB()`. Verify no transformation strips the field. If `SolutionConverter` reconstructs configs (unlikely), add `isPinned` there too.

- [ ] **Step 3: Commit**

```
feat: propagate group isPinned through save/load cycle
```

---

### Task 6: Solver engine — isPinned propagation + feasibility verification

**Files:**
- Modify: `lib/core/solver/engine/solver_engine.dart:85-99` (_buildStrategies)
- Modify: `lib/core/solver/engine/solver_engine.dart:217-240` (solve - heuristic phase)

- [ ] **Step 1: Propagate `isPinned` in `_buildStrategies()`**

After `ConstraintRegistry.create()` (line 98), set `isPinned`. Use dynamic access consistent with surrounding code (NOT a cast):

```dart
if (constraint != null) {
  constraint.isPinned = (cc.isPinned as bool?) ?? false;
  _constraints.add(constraint);
}
```

- [ ] **Step 2: Extract local search into reusable method**

The existing Phase 2 local search (lines 243-361 in `solve()`) is a monolithic `while` loop. Extract it into a callable method so it can be invoked both for infeasibility detection AND normal optimization:

```dart
/// Run local search on current _bestSolution. Returns when termination condition met.
Future<void> _runLocalSearch() async {
  // Move the existing while(!_shouldStop()) loop (lines 250-361) here
  // No changes to the loop logic itself
}
```

Then in `solve()`, replace lines 243-361 with `await _runLocalSearch();`.

- [ ] **Step 3: Add feasibility verification between heuristic and local search**

After the heuristic completes (around line 240) and BEFORE `_runLocalSearch()`, add:

```dart
// ── Feasibility verification: check hard constraints ──────────────────
final pinnedConstraints = _constraints.where((c) => c.isPinned && c.enabled).toList();
if (pinnedConstraints.isNotEmpty) {
  bool hasPinnedViolation = false;
  for (final pc in pinnedConstraints) {
    final violations = pc.evaluate(_bestSolution!, input);
    if (violations.isNotEmpty) {
      hasPinnedViolation = true;
      break;
    }
  }

  if (hasPinnedViolation) {
    // Run local search to optimize (isPinned multiplier in calculateScore
    // ensures high penalty). This determines which hards are truly infeasible.
    await _runLocalSearch();

    // Re-check pinned constraints after optimization
    final infeasibleIds = <String>[];
    final infeasibleNames = <String>[];
    for (final pc in pinnedConstraints) {
      final violations = pc.evaluate(_bestSolution!, input);
      if (violations.isNotEmpty) {
        infeasibleIds.add(pc.id);
        infeasibleNames.add(pc.displayName);
      }
    }

    if (infeasibleIds.isNotEmpty) {
      // Sort as pairs by positionIndex descending (lowest priority = violated first)
      final infeasiblePairs = <({String id, String name, int posIdx})>[];
      for (final id in infeasibleIds) {
        final pc = pinnedConstraints.firstWhere((c) => c.id == id);
        infeasiblePairs.add((id: id, name: pc.displayName, posIdx: pc.positionIndex));
      }
      infeasiblePairs.sort((a, b) => b.posIdx.compareTo(a.posIdx));

      _sendFeedback(SolverState.completed,
        result: SolverResult.infeasible,
        infeasibilityReport: InfeasibilityReport(
          constraintIds: infeasiblePairs.map((p) => p.id).toList(),
          constraintNames: infeasiblePairs.map((p) => p.name).toList(),
          description: '${infeasiblePairs.length} rögzített szabály nem teljesíthető egyszerre.',
        ),
      );
      return; // Solver stops, UI decides via bottom sheet
    }
    // All pinned constraints satisfied after optimization → send feasible + done
    _sendFeedback(SolverState.completed, result: SolverResult.feasible);
    return;
  }
}

// No pinned constraints OR all satisfied after heuristic → normal Phase 2
await _runLocalSearch();
```

- [ ] **Step 3: Update `_sendFeedback` to support new fields**

Add optional `result` and `infeasibilityReport` parameters to `_sendFeedback`:

```dart
void _sendFeedback(SolverState state, {
  SolverResult? result,
  InfeasibilityReport? infeasibilityReport,
}) {
  // ... existing code ...
  final feedback = SolverFeedback(
    // ... existing fields ...
    result: result,
    infeasibilityReport: infeasibilityReport,
  );
  // ... send ...
}
```

- [ ] **Step 4: Commit**

```
feat: two-phase solver with feasibility verification and infeasibility detection
```

---

### Task 7: UI — Section headers ("Rögzített szabályok" / "Ajánlott szabályok")

**Files:**
- Modify: `lib/presentation/screens/automation_section.dart:502-530` (_filteredItems)
- Modify: `lib/presentation/screens/automation_section.dart:602` (Szabályok label)

- [ ] **Step 1: Replace "Szabályok" label with two section headers**

Find the "Szabályok" label at line 602. Replace it with dynamic section headers. The headers must be part of the AnimatedPositioned stack, positioned like constraint items.

Create a `_SectionHeader` enum or constant:
```dart
const _kHardHeader = '__hard_section_header__';
const _kSoftHeader = '__soft_section_header__';
```

- [ ] **Step 2: Modify `_filteredItems()` to insert section headers**

Replace the return logic to produce: `[hard_header (if pinned exist), ...pinned items, soft_header, ...unpinned items]`:

```dart
List<dynamic> _filteredItems() {
  final q = _searchText.trim().toLowerCase();
  final items = _constraintList.items;

  bool matchesConstraint(Constraint c) {
    // ... existing filter logic unchanged ...
  }

  final filtered = items.where((item) {
    if (item is ConstraintGroup) return item.members.any(matchesConstraint);
    return matchesConstraint(item as Constraint);
  }).toList();

  // Split into pinned/unpinned
  final pinned = filtered.where((item) =>
    item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned).toList();
  final unpinned = filtered.where((item) =>
    item is ConstraintGroup ? !item.isPinned : !(item as Constraint).isPinned).toList();

  return [
    if (pinned.isNotEmpty) _kHardHeader,
    ...pinned,
    _kSoftHeader,
    ...unpinned,
  ];
}
```

- [ ] **Step 3: Render section headers in the AnimatedPositioned stack**

In the build method where items are positioned (around lines 699+), handle the header sentinel values. When the item is `_kHardHeader` or `_kSoftHeader`, render a simple label widget:

```dart
if (item == _kHardHeader || item == _kSoftHeader) {
  final label = item == _kHardHeader ? 'Rögzített szabályok' : 'Ajánlott szabályok';
  return AnimatedPositioned(
    duration: const Duration(milliseconds: 200),
    curve: Curves.easeInOut,
    top: top,
    left: 0, right: 0,
    height: 36,
    child: Padding(
      padding: const EdgeInsets.only(left: 16, top: 16, bottom: 4),
      child: Text(label,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600,
          color: AppColors.textSecondary)),
    ),
  );
}
```

Register fixed height for headers in `_measuredHeights`:
```dart
_measuredHeights[_kHardHeader] = 36;
_measuredHeights[_kSoftHeader] = 36;
```

- [ ] **Step 4: Fix ID extraction loop for sentinel values**

The `_targetTops` and `_measuredHeights` keying at line ~613 extracts ID via `item.id`. The sentinel strings are not `Constraint`/`ConstraintGroup`, so the ID extraction must handle them. Find the ID extraction code and add a guard:

```dart
String _itemId(dynamic item) {
  if (item == _kHardHeader) return _kHardHeader;
  if (item == _kSoftHeader) return _kSoftHeader;
  if (item is Constraint) return item.id;
  return (item as ConstraintGroup).id;
}
```

Replace all `item.id` / `(item as Constraint).id` / `(item as ConstraintGroup).id` usages in the positioning loop with `_itemId(item)`.

- [ ] **Step 5: Commit**

```
feat: split automation body into Rögzített/Ajánlott sections
```

---

### Task 8: UI — Pin icon on constraint cards and group headers

**Files:**
- Modify: `lib/presentation/screens/automation_section.dart:1516-1657` (constraint card Row)
- Modify: `lib/presentation/screens/automation_section.dart:1183-1222` (group header Row)

- [ ] **Step 1: Add `onPinToggle` callback parameter to `_ConstraintCard`**

`_ConstraintCard` is a `StatelessWidget` — it cannot call `setState()` or `_saveConstraintsToDB()` directly. Add a callback parameter:

```dart
// In _ConstraintCard class definition
final VoidCallback? onPinToggle;
final bool isPinned;
final bool pinEnabled; // false when inside a group
```

- [ ] **Step 2: Render pin icon in `_ConstraintCard.build()`**

In the constraint card header Row (around line 1547, where drag_indicator is), add pin icon BEFORE drag indicator:

```dart
// Pin icon — before drag indicator
if (pinEnabled)
  GestureDetector(
    onTap: onPinToggle,
    child: Padding(
      padding: const EdgeInsets.all(8),
      child: Icon(
        LucideIcons.pin,
        size: 16,
        color: isPinned
            ? const Color(0xFFE53935) // red when pinned
            : const Color(0xFFBBBBBB), // grey when not
      ),
    ),
  )
else
  Padding(
    padding: const EdgeInsets.all(8),
    child: Icon(LucideIcons.pin, size: 16, color: Colors.grey.shade300),
  ),
```

- [ ] **Step 3: Pass pin callback from parent `_buildConstraintItem()`**

In `_buildConstraintItem()` (the parent method on `_AutomationSectionState`), pass the callback:

```dart
_ConstraintCard(
  // ... existing parameters ...
  isPinned: constraint.isPinned,
  pinEnabled: !isInsideGroup, // false when card is inside a group
  onPinToggle: isInsideGroup ? null : () {
    setState(() {
      constraint.isPinned = !constraint.isPinned;
      _constraintList.moveToSection(constraint);
    });
    _saveConstraintsToDB();
  },
)
```

- [ ] **Step 4: Add pin icon to group headers**

Group headers are built inside `_buildGroupContainer()` which IS a method on `_AutomationSectionState`, so `setState()` is accessible. In the group header Row (around line 1191, after drag_indicator):

```dart
GestureDetector(
  onTap: () {
    setState(() {
      group.isPinned = !group.isPinned;
      _constraintList.moveToSection(group);
    });
    _saveConstraintsToDB();
  },
  child: Padding(
    padding: const EdgeInsets.all(4),
    child: Icon(
      LucideIcons.pin,
      size: 14,
      color: group.isPinned
          ? const Color(0xFFE53935)
          : const Color(0xFFBBBBBB),
    ),
  ),
),
```

- [ ] **Step 4: Ensure lucide_icons import exists**

Check that `automation_section.dart` already imports `lucide_icons` (it does per earlier check: `import 'package:lucide_icons/lucide_icons.dart';`). Verify this is present.

- [ ] **Step 5: Commit**

```
feat: add pin icon to constraint cards and group headers
```

---

### Task 9: UI — Pin/unpin animated slide + drag across sections

**Files:**
- Modify: `lib/presentation/screens/automation_section.dart` (pin tap handler, drag logic)

- [ ] **Step 1: Implement animated pin/unpin position change**

When pin icon is tapped, the item needs to move from soft → hard section (or vice versa). The AnimatedPositioned already handles position changes — the key is to re-sort `_constraintList.items` so pinned items are at the top:

In the pin tap handler (from Task 8), after toggling `isPinned`, reorder the item in the list:

```dart
onTap: () {
  setState(() {
    constraint.isPinned = !constraint.isPinned;
    // Move item in the list: pinned → end of pinned section, unpinned → start of unpinned
    final idx = _constraintList.items.indexOf(constraint);
    if (idx < 0) return;
    // Access internal _items list via a new method on ConstraintList
    _constraintList.moveToSection(constraint);
  });
  _saveConstraintsToDB();
},
```

- [ ] **Step 2: Add `moveToSection()` to ConstraintList**

In `constraint_list.dart`, add method:

```dart
/// Move item to correct section: pinned items before unpinned items.
/// Pinned → end of pinned section. Unpinned → start of unpinned section.
void moveToSection(dynamic item) {
  _items.remove(item);
  final isPinned = item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned;
  if (isPinned) {
    // Insert at end of pinned section (before first unpinned item)
    final firstUnpinnedIdx = _items.indexWhere((i) =>
      i is ConstraintGroup ? !i.isPinned : !(i as Constraint).isPinned);
    if (firstUnpinnedIdx < 0) {
      _items.add(item); // all pinned
    } else {
      _items.insert(firstUnpinnedIdx, item);
    }
  } else {
    // Insert at start of unpinned section (after last pinned item)
    final lastPinnedIdx = _items.lastIndexWhere((i) =>
      i is ConstraintGroup ? i.isPinned : (i as Constraint).isPinned);
    _items.insert(lastPinnedIdx + 1, item);
  }
  _reindex();
}
```

- [ ] **Step 3: Handle drag across section boundary**

In `_onConstraintDragEnd()` or equivalent, after reorder is applied, detect section crossing by comparing the item's new position to the first unpinned item:

```dart
// After reorder: check if item crossed sections
final item = draggedItem;
final allItems = _constraintList.items;
final itemIdx = allItems.indexOf(item);
// Find boundary: index of first unpinned item
final firstUnpinnedIdx = allItems.indexWhere((i) =>
  i is ConstraintGroup ? !i.isPinned : !(i as Constraint).isPinned);
// If all pinned: boundary is at end. If none pinned: boundary is at 0.
final boundary = firstUnpinnedIdx < 0 ? allItems.length : firstUnpinnedIdx;

final wasPinned = item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned;
final shouldBePinned = itemIdx < boundary;

if (wasPinned != shouldBePinned) {
  if (item is ConstraintGroup) item.isPinned = shouldBePinned;
  else (item as Constraint).isPinned = shouldBePinned;
}
```

- [ ] **Step 4: Commit**

```
feat: animated pin/unpin slide and drag across section boundary
```

---

### Task 10: UI — Bottom sheet for infeasibility

**Files:**
- Modify: `lib/presentation/screens/automation_section.dart` (solver feedback listener)

- [ ] **Step 1: Find where SolverFeedback is listened to**

Search in `automation_section.dart` for where `SolverFeedback` / `SolverState.completed` is handled. This is where the bottom sheet should be triggered.

- [ ] **Step 2: Add infeasibility bottom sheet**

When feedback has `result == SolverResult.infeasible`, show bottom sheet:

```dart
void _showInfeasibilitySheet(InfeasibilityReport report) {
  showModalBottomSheet(
    context: context,
    isDismissible: false,
    enableDrag: false,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
    ),
    builder: (ctx) => Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            const Icon(Icons.warning_amber_rounded, color: Color(0xFFE53935), size: 24),
            const SizedBox(width: 8),
            const Text('Rögzített szabályok ütközése',
              style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          ]),
          const SizedBox(height: 12),
          const Text('A következő rögzített szabályokat nem lehet egyszerre betartani:',
            style: TextStyle(fontSize: 13, color: Colors.black87)),
          const SizedBox(height: 8),
          ...report.constraintNames.map((name) => Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Row(children: [
              const Icon(Icons.circle, size: 6, color: Color(0xFFE53935)),
              const SizedBox(width: 8),
              Expanded(child: Text(name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
            ]),
          )),
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: Colors.grey.shade100,
                foregroundColor: Colors.black87,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              onPressed: () {
                Navigator.pop(ctx);
                _savePartialSolution();
              },
              child: const Text('Félbehagyott beosztás mentése'),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFFE53935),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(vertical: 14),
              ),
              onPressed: () {
                Navigator.pop(ctx);
                _restartWithRelaxedConstraints(report.constraintIds);
              },
              child: const Text('Szabályok feloldásával folytatás'),
            ),
          ),
        ],
      ),
    ),
  );
}
```

- [ ] **Step 3: Modify `_SolverGlobals._onGlobalSolverUpdate()` to handle infeasibility**

Find `_SolverGlobals._onGlobalSolverUpdate()` (around line 437). Currently it writes the solution to DB unconditionally on `SolverState.completed`. Add a check: if `feedback.result == SolverResult.infeasible`, do NOT write to DB. Instead, trigger the bottom sheet:

```dart
void _onGlobalSolverUpdate() {
  final feedback = controller.lastFeedback;
  if (feedback == null) return;

  if (feedback.state == SolverState.completed) {
    if (feedback.result == SolverResult.infeasible) {
      // Do NOT write to DB — show infeasibility dialog instead
      _pendingInfeasibilityReport = feedback.infeasibilityReport;
      _pendingPartialSolution = feedback.bestSolution;
      notifyListeners(); // UI picks up and shows bottom sheet
      return;
    }
    // Normal completion: write to DB as before
    // ... existing code ...
  }
}
```

Add fields to `_SolverGlobals`:
```dart
InfeasibilityReport? _pendingInfeasibilityReport;
SolverSolution? _pendingPartialSolution;
```

- [ ] **Step 4: Implement `_savePartialSolution()`**

In `_AutomationSectionState`:

```dart
void _savePartialSolution() {
  final solution = _SolverGlobals._pendingPartialSolution;
  if (solution == null) return;
  solution.isPartial = true;
  // Use existing solution write path (same as normal completion)
  SolutionConverter.writeToDB(solution);
  _SolverGlobals._pendingInfeasibilityReport = null;
  _SolverGlobals._pendingPartialSolution = null;
  ScaffoldMessenger.of(context).showSnackBar(
    const SnackBar(content: Text('Félbehagyott beosztás mentve')),
  );
}
```

- [ ] **Step 5: Implement `_restartWithRelaxedConstraints()`**

```dart
void _restartWithRelaxedConstraints(List<String> relaxIds) {
  _SolverGlobals._pendingInfeasibilityReport = null;
  _SolverGlobals._pendingPartialSolution = null;
  // Build configs with relaxed constraints (isPinned = false for relaxed IDs)
  // Reuse _saveConstraintsToDB() structure but override isPinned for relaxIds
  final configs = _buildConstraintConfigs(relaxIds: relaxIds);
  // Get month key and config from the same place the normal solver start uses them
  // (check _SolverGlobals or the existing startSolverExternal() method for the
  //  correct field names — likely _SolverGlobals.lastMonthKey and
  //  AppDatabase.instance.solverConfig or SolverDefaults.defaultConfig)
  final db = AppDatabase.instance;
  final input = SolutionConverter.buildInput(
    monthKey: _SolverGlobals.lastMonthKey, // verify exact field name
    config: db.solverConfig ?? SolverDefaults.defaultConfig,
    constraints: configs,
  );
  _SolverGlobals.controller.start(input);
}

/// Build ConstraintConfig list from _constraintList, optionally relaxing specific IDs.
List<ConstraintConfig> _buildConstraintConfigs({List<String>? relaxIds}) {
  final configs = <ConstraintConfig>[];
  for (final item in _constraintList.items) {
    if (item is ConstraintGroup) {
      final groupPinned = (relaxIds?.contains(item.id) ?? false) ? false : item.isPinned;
      for (final c in item.members) {
        final scopesMap = <String, List<String>>{};
        for (final entry in c.scope.scopes.entries) {
          if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
            scopesMap[entry.key.name] = entry.value.toList();
          }
        }
        final params = Map<String, dynamic>.from(c.parameters);
        params['_groupId'] = item.id;
        params['_groupName'] = item.name;
        params['_groupColorSlot'] = item.colorSlot;
        params['_groupIsPinned'] = groupPinned;
        configs.add(ConstraintConfig(
          typeKey: c.typeKey, id: c.id, positionIndex: c.positionIndex,
          scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
          parameters: params, isPinned: groupPinned,
        ));
      }
    } else {
      final c = item as Constraint;
      final pinned = (relaxIds?.contains(c.id) ?? false) ? false : c.isPinned;
      final scopesMap = <String, List<String>>{};
      for (final entry in c.scope.scopes.entries) {
        if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
          scopesMap[entry.key.name] = entry.value.toList();
        }
      }
      final params = Map<String, dynamic>.from(c.parameters);
      params.remove('_groupId'); params.remove('_groupName');
      params.remove('_groupColorSlot'); params.remove('_groupIsPinned');
      configs.add(ConstraintConfig(
        typeKey: c.typeKey, id: c.id, positionIndex: c.positionIndex,
        scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
        parameters: params, isPinned: pinned,
      ));
    }
  }
  return configs;
}
```

**Note:** Verify exact field names for month key and solver config by checking `startSolverExternal()` in `automation_section.dart` — the same values that the normal solver start path uses.

- [ ] **Step 5: Commit**

```
feat: bottom sheet for hard constraint infeasibility with user choice
```

---

### Task 11: Integration — Solver controller + isolate communication

**Files:**
- Modify: `lib/core/solver/engine/solver_controller.dart` (feedback handling)
- Modify: `lib/core/solver/engine/solver_isolate.dart` (if SolverFeedback serialization needs update)

- [ ] **Step 1: Verify SolverFeedback passes through isolate**

Check `solver_isolate.dart` to confirm `SolverFeedback` is sent via `SendPort`. The new `result` and `infeasibilityReport` fields must be serializable across isolate boundary.

If `SolverFeedback` is sent as-is (object reference in same isolate memory), no changes needed.
If it's serialized to Map, add the new fields to serialization/deserialization.

- [ ] **Step 2: Handle infeasible result in SolverController**

In `solver_controller.dart`, where feedback is received and forwarded to listeners, ensure `SolverResult.infeasible` is propagated. The controller should NOT automatically restart — the UI decides.

- [ ] **Step 3: Commit**

```
feat: pass infeasibility report through solver isolate communication
```

---

### Task 12: End-to-end verification

- [ ] **Step 1: Manual test — pin a constraint**

1. Open automation section
2. Tap pin icon on any constraint
3. Verify it slides to "Rögzített szabályok" section
4. Verify pin icon turns red
5. Close and reopen app — verify pin state persists

- [ ] **Step 2: Manual test — pin a group**

1. Create a group with 2+ constraints
2. Tap pin on group header
3. Verify group slides to hard section
4. Verify individual member pins are disabled (grey)

- [ ] **Step 3: Manual test — solver with hard constraint**

1. Pin a constraint that's easy to satisfy
2. Run solver
3. Verify solution doesn't violate the pinned constraint

- [ ] **Step 4: Manual test — infeasible hard constraint**

1. Pin two contradictory constraints (or one impossible constraint)
2. Run solver
3. Verify bottom sheet appears with constraint names
4. Test both buttons: "Félbehagyott beosztás mentése" and "Szabályok feloldásával folytatás"

- [ ] **Step 5: Manual test — drag across sections**

1. Drag an unpinned item above the "Ajánlott szabályok" header
2. Verify it becomes pinned
3. Drag a pinned item below the header
4. Verify it becomes unpinned

- [ ] **Step 6: Final commit**

```
feat: hard constraint pin system — complete
```
