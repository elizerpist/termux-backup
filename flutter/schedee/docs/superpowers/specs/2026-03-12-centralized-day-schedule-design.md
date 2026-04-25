# Centralized DaySchedule Design Spec

**Date:** 2026-03-12
**Status:** Approved

---

## Problem

The three editing modes (Shift/List/Worker) and the Daily Breakdown overlay currently use fragmented data sources:

| Mode | Unit drop | Column calc | Worker-column assign | Persisted? |
|------|-----------|-------------|---------------------|------------|
| Shift mode (calendar) | `addUnitToDay()` → DB | `calculateDayColumns()` | — | Yes |
| Daily breakdown | — | `calculateDayColumns()` | `setState()` local | **No** |
| List mode | `addUnitToDay()` → DB | — (not used) | `_colAss` in-memory | **No** |
| Worker mode | — | `calculateDayColumns()` | `assignWorkerToColumn()` → DB | Yes |

Worker assignments in the daily breakdown and list mode are lost on mode switch. The list mode doesn't use `calculateDayColumns()` at all. There is no single source of truth.

---

## Solution

A single `DaySchedule` model with snapshot columns, read and written by all modes through shared functions in `AppDatabase`.

---

## Data Model

### DaySchedule

```dart
class DaySchedule {
  final String dateKey;           // "yyyy-MM-dd"
  final List<ScheduleColumn> columns;
  final List<DropEntry> dropHistory;
}
```

### ScheduleColumn

```dart
class ScheduleColumn {
  final String id;                // stable, generated via generateId()
  final List<ScheduleBlock> blocks;
  String? assignedWorkerId;
  final String? parentShiftId;
}
```

Column `id` is generated at creation time (during `addUnitToDay()` or migration) via the existing `generateId()` utility. It survives serialization and never changes. All API methods reference columns by this ID, not by list index.

### ScheduleBlock

```dart
class ScheduleBlock {
  final String id;                // stable, generated via generateId()
  final String? skillId;          // non-null if skill
  final String? roleId;           // non-null if role (single block)
  final String name;
  final int startMins;            // 0–1440+ (supports 24h+ overnight)
  final int endMins;
  final int colorSlot;            // slot index — resolved at render time via slot_manager
  final String entityType;        // "skill" | "role" — for color slot lookup
  final int sourceDropIndex;      // index into DaySchedule.dropHistory
}
```

Block `id` is generated at creation time. Colors are NOT stored as snapshots — instead `colorSlot` + `entityType` are stored, and actual colors are resolved at render time via `slot_manager.dart`. This preserves the CLAUDE.md rule: "If a user changes a color, ALL UI components must automatically reflect the change."

Role blocks are atomic — a role is always a single `ScheduleBlock`. Individual skills within a role cannot be deleted from the DaySchedule; only the entire role block can be removed.

### DropEntry

```dart
class DropEntry {
  final String unitId;            // shift/role/skill ID
  final String unitType;          // "shift" | "role" | "skill"
  final int timestamp;
}
```

### Time Handling

- `startMins` and `endMins` use a 0–1440+ range (minutes from midnight).
- An overnight shift 20:00–08:00 = `startMins=1200, endMins=1920`.
- No date break — the daily breakdown renders a continuous timeline.
- The DaySchedule belongs to the date it was dropped on, regardless of overnight overflow.
- **Cross-day conflict detection is NOT implemented in this phase.** If a worker is assigned to Monday's overnight column (20:00–08:00) and also to Tuesday's morning column (06:00–12:00), the system does not detect the physical overlap. This will be handled by the constraint solver (H5/H6 rest period rules) in a future phase.

### Snapshot vs. Live Data

- `ScheduleBlock` stores `colorSlot` + `entityType` (resolved at render time) — colors stay live.
- `ScheduleBlock` stores `name`, `startMins`, `endMins` as snapshots from drop time.
- **If a Skill/Role/Shift entity is edited or deleted from the master list after being dropped onto a day, the existing DaySchedule blocks are NOT automatically updated.** This is intentional — the schedule represents "what was planned at drop time." The user can delete and re-drop if they want updated definitions.

### 24-Hour Skills

- `Skill` model gets `is24h: bool` field.
- When `is24h == true`: `startMins=0, endMins=1440`.
- Add/Edit Skill screen: "24 órás" checkbox. When active, only start time is shown (defaults to 00:00).

---

## Architecture Note

Column calculation logic (`calculateDayColumns()`) remains in `core/utils/day_column_engine.dart` as a pure utility function. `AppDatabase.addUnitToDay()` calls this utility — the business logic stays in utils, the data access stays in the database class. This preserves the CLAUDE.md separation: "Services/utils contain reusable business logic" vs. "Repositories handle data access."

### JSON Serialization

`ScheduleBlock.colorSlot` is stored as `int`. Colors are resolved at render time via `getSkillGradient(colorSlot)` / `getRoleGradient(colorSlot)` from `slot_manager.dart`. No `Color` objects are serialized.

---

## Central Schedule API (AppDatabase)

### Storage

```dart
Map<String, DaySchedule> _daySchedules;  // "yyyy-MM-dd" → DaySchedule
```

Replaces both `_dayAssignments` and `_columnAssignments`.

Hive key: `db_day_schedules`.

### Unit Drop (shared, all modes call this)

```dart
Future<void> addUnitToDay(String dateKey, String unitId)
```

1. Resolve `unitId` → skills (shift → roles + skills, role → skills, skill → skill).
2. Run column calculation (`calculateDayColumns()`) ONLY on the new unit's elements.
3. Append resulting column(s) to the existing `DaySchedule.columns`.
4. Append `DropEntry` to `dropHistory`.
5. `_save()` + `notifyListeners()`.

Previous columns are never recalculated. Each unit drop appends independently.

### Worker Assignment (shared, all modes call this)

```dart
Future<bool> assignWorkerToColumn(String dateKey, String columnId, String workerId)
```

1. Competency check: worker must have all competencies for all blocks in the column.
2. If competent → `column.assignedWorkerId = workerId`.
3. `_save()` + `notifyListeners()`.
4. Returns `false` if not competent.

```dart
Future<void> unassignWorkerFromColumn(String dateKey, String columnId)
```

1. `column.assignedWorkerId = null`.
2. `_save()` + `notifyListeners()`.

### Deletion (daily breakdown only)

```dart
Future<void> removeBlockFromColumn(String dateKey, String columnId, String blockId)
```

- Removes the block. If the column becomes empty, removes the column.
- If the column is removed, its worker assignment is also removed.
- Remaining columns close the gap in the list (the removed column's list position is filled by subsequent columns shifting down — column IDs remain stable).
- If the block belonged to a shift, the shift's visual extent (min/max of remaining blocks with same parentShiftId) adjusts automatically at render time.

```dart
Future<void> removeColumn(String dateKey, String columnId)
```

- Removes the column and its worker assignment.
- Remaining columns close the gap in the list (column IDs remain stable).

```dart
Future<void> removeShiftColumns(String dateKey, String parentShiftId)
```

- Removes all columns with matching `parentShiftId`.
- Worker assignments on those columns are removed.
- Remaining columns close the gap in the list (column IDs remain stable).

### Block Addition to Existing Column (daily breakdown)

```dart
Future<bool> addBlockToColumn(String dateKey, String columnId, String skillId)
```

1. Overlap check against existing blocks in the column.
2. If a worker is assigned → competency check for the new block.
3. If not competent → return `false` (rejected).
4. Add block, adjust parent shift start/end if applicable.
5. `_save()` + `notifyListeners()`.

### Block Move Between Columns (daily breakdown)

```dart
Future<bool> moveBlock(String dateKey, String fromColumnId, String toColumnId, String blockId)
```

1. Overlap check: the block must not overlap with existing blocks in the target column.
2. If the target column has an assigned worker → competency check for the moved block.
3. If not competent → return `false` (rejected).
4. Remove block from source column. If source becomes empty → remove source column + its worker assignment.
5. Add block to target column.
6. `_save()` + `notifyListeners()`.
7. Returns `true` on success.

### Day/Month Clear

```dart
Future<void> clearDay(String dateKey)
```

Removes the entire `DaySchedule` for the given date — all columns, all worker assignments, all drop history.

```dart
Future<void> clearMonth(int year, int month)
```

Removes all `DaySchedule` entries for the given month.

### Queries (all modes read these)

```dart
DaySchedule? getDaySchedule(String dateKey)
List<ScheduleColumn> getDayColumns(String dateKey)
```

Worker mode helper:

```dart
List<ScheduleColumn> getCompatibleColumns(String dateKey, String workerId)
```

Returns columns where the worker is competent AND (no other worker is assigned OR the column is assigned to this same worker). This allows the worker mode UI to show both assignable and already-assigned-to-me columns for toggle behavior.

List mode helper:

```dart
Set<String> getAssignedWorkerIdsForMonth(int year, int month)
```

Returns all worker IDs that have at least one column assignment in the given month. Used for auto-populating the visible worker list.

---

## Mode Behaviors

### Shift Mode (Calendar Grid)

- **Unit drop** on day cell → `addUnitToDay(dateKey, unitId)`.
- Day cell displays colored dots from `getDayColumns(dateKey)`.
- Long-press → opens Daily Breakdown overlay.
- Reads from `DaySchedule`, no local state.

### Daily Breakdown Overlay

- Reads `getDayColumns(dateKey)` → Gantt chart.
- **Worker drag** to column header → `assignWorkerToColumn(dateKey, columnId, workerId)`.
- **Block drag** between columns → `moveBlock()`.
- **Unit drop** from bottom card → `addUnitToDay(dateKey, unitId)`.
- **Deletion**: skill/role/column/shift level → `removeBlockFromColumn()` / `removeColumn()` / `removeShiftColumns()`.
- **Block addition** to existing column → `addBlockToColumn(dateKey, columnId, skillId)`.
- **Timeline**: 0–1440+ minutes (24h+ support, no date break).
- All mutations go through DB → `notifyListeners()` → UI rebuilds.

### List Mode

- Rows = days, right side = container column (unit pills + column pills).
- **Unit drop** on day row → `addUnitToDay(dateKey, unitId)` → column pills appear in container.
- **Column pill drag** → worker column drop → `assignWorkerToColumn(dateKey, columnId, workerId)`.
- **Visible workers** = auto (workers with any assignment in the current month) + manually added by user.
- Worker column removal: if no assignments, disappears. If assignments exist, user "stashes" it (visually hidden, data remains).
- Reads all data from `DaySchedule` — no local `_colAss` map.

### Worker Mode

- Worker list with expandable mini-calendars.
- Pills = columns where worker is competent AND not assigned to another worker (`getCompatibleColumns()`).
- **Pill tap** → `assignWorkerToColumn()` / `unassignWorkerFromColumn()` toggle.
- **No unit drop** — only worker↔column pairing.
- Reads from `DaySchedule`.

### Synchronization

- Every mutation → `_save()` → `notifyListeners()`.
- Every mode uses `ListenableBuilder(AppDatabase.instance)` → instant rebuild.
- One data source, one set of functions, four views.

---

## Column Calculation Rules

- Each unit drop triggers `calculateDayColumns()` ONLY for the new unit's elements.
- The resulting columns are appended to the existing `DaySchedule.columns`.
- Previous columns are NEVER recalculated (neither automatically nor after user modifications).
- Column calculation uses greedy interval coloring (minimum non-overlapping columns).
- Skills within a role form a single block (role's time range = min start to max end of its skills).
- If a worker is already assigned to a column, new blocks can only be added if the worker has competency for them.
- If a block is added to a column inside a shift, the shift's start/end auto-adjusts.
- If a block is removed from a shift column, the shift's start/end auto-adjusts.

---

## Deletion Rules

- Deletion is only available in the Daily Breakdown.
- Supports: single skill block, role block, entire column, entire shift (multi-column).
- When a column is deleted:
  - Its worker assignment is removed.
  - Remaining columns close the gap (no holes).
  - Adjacent columns slide in but do NOT receive auto-assigned workers.
- When a block is removed from a column:
  - If the column becomes empty → column is deleted (same rules as above).
  - If blocks remain → column stays, worker stays (worker is still competent for remaining blocks by definition since the removed block reduced requirements).

---

## Worker Competency Rules

- A worker can only be assigned to a column if they have competencies for ALL skills in that column.
- For role blocks: the worker must have competencies for ALL skills inside the role.
- When a new block is added to a column with an assigned worker: the block is rejected if the worker lacks competency for it.
- When a block is removed: worker stays (fewer requirements = still competent).

---

## Migration Strategy

### On App Start

1. Check if old Hive keys exist (`db_day_assignments`, `db_column_assignments`).
2. If yes: convert to `DaySchedule` format.
   - For each date in `_dayAssignments`: run the OLD `calculateDayColumns()` algorithm (preserved as a migration helper) to generate snapshot columns.
   - Generate `id` fields for each `ScheduleColumn` and `ScheduleBlock` via `generateId()`.
   - Apply `_columnAssignments` worker IDs to the generated columns (matching by integer index).
   - Create a single `DropEntry` per date with unitType="migration".
   - Save as `_daySchedules`.
3. Delete old Hive keys.
4. If no: load `_daySchedules` directly.

Migration is idempotent: step 1 checks for old keys. If they don't exist (already migrated or fresh install), step 4 runs. If the app crashes mid-migration, old keys still exist → migration reruns on next start.

### File Changes

| File | Change |
|------|--------|
| **NEW** `core/models/day_schedule.dart` | `DaySchedule`, `ScheduleColumn`, `ScheduleBlock`, `DropEntry` models + JSON serialization |
| `core/database/app_database.dart` | Replace `_dayAssignments` + `_columnAssignments` with `_daySchedules`. Add all schedule CRUD methods. Migration logic in `init()`. |
| `core/utils/day_column_engine.dart` | `DayBlock`/`DayColumn` → `ScheduleBlock`/`ScheduleColumn`. `calculateDayColumns()` remains as util but produces `ScheduleColumn` objects. |
| `core/models/skill.dart` | Add `is24h: bool` field. |
| `presentation/screens/add_skill_screen.dart` | 24h checkbox + conditional start-time-only field. |
| `presentation/screens/edit_skill_screen.dart` | 24h checkbox + conditional start-time-only field. |
| `presentation/widgets/calendar_grid.dart` | Read from `getDaySchedule()` instead of `getDayUnitIds()`. |
| `presentation/screens/daily_breakdown_overlay.dart` | Replace local `_cols` setState with DB calls. Add unit drop, deletion, block addition, 24h+ timeline. |
| `presentation/widgets/list_mode_grid.dart` | Remove `_colAss` local map. Read from DB. Auto-populate visible workers. Unit drop on day row. |
| `presentation/screens/worker_schedule_section.dart` | Read from `getDayColumns()` instead of calling `calculateDayColumns()`. Migrate from integer colIdx to string columnId in assign/unassign calls. |

### Removed

- `_dayAssignments` map and all related methods.
- `_columnAssignments` map and all related methods.
- Hive keys: `db_day_assignments`, `db_column_assignments`.
- `_colAss` local map in `list_mode_grid.dart`.
- Local `_cols` setState pattern in `daily_breakdown_overlay.dart`.

---

## Key Design Decisions Summary

| # | Decision | Choice |
|---|----------|--------|
| 1 | Column storage | Snapshot (stored, not recalculated) |
| 2 | Schedule granularity | One DaySchedule per day |
| 3 | Unit drop behavior | Always appends, never recalculates previous columns |
| 4 | Deletion scope | Daily breakdown only: skill/role/column/shift level |
| 5 | Deletion gaps | No gaps — columns close up, worker dies with column |
| 6 | Auto-reassignment | None — no automatic worker re-assignment after deletion |
| 7 | Time support | 0–1440+ minutes (24h+ overnight, no date break) |
| 8 | 24h skills | `is24h` flag, checkbox in add/edit screen |
| 9 | List mode visible workers | Auto (assigned workers in month) + manual additions |
| 10 | Worker mode | Pair only, no unit drop |
| 11 | Migration | Auto-convert old keys on app start |
| 12 | Old data structures | Fully replaced by `_daySchedules` |
