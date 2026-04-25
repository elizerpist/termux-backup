# Column Editor & Color Propagation Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Oszlop szerkesztő menü (név, szín, törlés, beszúrás), egyedi oszlopszín propagálás minden scheduling módba (list, kanban, worker), tag badge megjelenítés, tagolt nézetben worker drag.

**Architecture:** Központi oszlopszín-feloldó függvény (`resolveColumnColor`) amit minden mód használ. Oszlop szerkesztő dialog a tag szerkesztő mintájára. Oszlop színek = team színek (21 slot).

**Tech Stack:** Flutter/Dart, Hive, existing slot_manager.dart color system

**Spec:** `docs/superpowers/specs/2026-03-14-daily-breakdown-menu-design.md`

---

## File Structure

### New files
| File | Responsibility |
|------|---------------|
| `lib/core/utils/column_color_resolver.dart` | Központi oszlopszín feloldó — resolveColumnColor(), resolveColumnName() |
| `lib/presentation/screens/column_editor_dialog.dart` | Oszlop szerkesztő popup (név, szín, törlés, beszúrás) |

### Modified files
| File | Changes |
|------|---------|
| `lib/core/utils/slot_manager.dart` | `getColumnGradient(int slot)` hozzáadása (team slot reuse) |
| `lib/presentation/screens/daily_breakdown_overlay.dart` | _ColumnNameStrip tap → column editor dialog, tag badge, insert column button |
| `lib/presentation/screens/daily_breakdown_tagolt.dart` | Worker DragTarget hozzáadása, tag badge, oszlop szín használata |
| `lib/presentation/widgets/list_mode_grid.dart` | Pill szín: resolveColumnColor() használata |
| `lib/presentation/screens/worker_schedule_section.dart` | Pill szín: resolveColumnColor() használata |
| `lib/presentation/widgets/kanban_mode_grid.dart` | Slot border szín: resolveColumnColor() használata |

---

## Chunk 1: Központi szín rendszer

### Task 1: getColumnGradient() — slot_manager.dart

**Files:**
- Modify: `lib/core/utils/slot_manager.dart`

- [ ] **Step 1:** Hozzáadni `getColumnGradient(int slot)` ami a `kTeamColorSlots`-ot használja (pontosan úgy mint `getTagGradient`):

```dart
List<Color> getColumnGradient(int slot) {
  final s = kTeamColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kTeamColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

List<Map<String, dynamic>> getAllColumnColorSlots() => kTeamColorSlots;
```

- [ ] **Step 2:** Commit

---

### Task 2: column_color_resolver.dart — központi feloldó

**Files:**
- Create: `lib/core/utils/column_color_resolver.dart`

- [ ] **Step 1:** Központi függvények amik eldöntik egy oszlop megjelenítési színét és nevét:

```dart
import 'package:flutter/material.dart';
import '../models/day_schedule.dart';
import 'slot_manager.dart';

/// Resolves the display color for a column.
/// Priority: customColorSlot > first block's color > default gray.
/// Returns [colorA, colorB] gradient.
List<Color> resolveColumnColor(ScheduleColumn col) {
  // 1. Custom color set by user
  if (col.customColorSlot != null) {
    return getColumnGradient(col.customColorSlot!);
  }
  // 2. First block's color
  if (col.blocks.isNotEmpty) {
    final b = col.blocks.first;
    return getSkillGradient(b.colorSlot);
  }
  // 3. Default gray
  return [const Color(0xFFADB5BD), const Color(0xFF6C757D)];
}

/// Resolves display name for a column.
/// Priority: col.name > worker name > "C{index+1}"
String resolveColumnName(ScheduleColumn col, {String? workerName, int? index}) {
  if (col.name.isNotEmpty) return col.name;
  if (workerName != null && workerName.isNotEmpty) return workerName;
  if (index != null) return 'C${index + 1}';
  return '—';
}

/// Returns the primary (first) color of a column for flat usage (borders, pills).
Color resolveColumnPrimaryColor(ScheduleColumn col) {
  return resolveColumnColor(col)[0];
}

/// Whether this column has a user-defined custom appearance.
bool hasCustomAppearance(ScheduleColumn col) {
  return col.customColorSlot != null || col.name.isNotEmpty;
}
```

- [ ] **Step 2:** Commit

---

## Chunk 2: Oszlop szerkesztő dialog

### Task 3: column_editor_dialog.dart

**Files:**
- Create: `lib/presentation/screens/column_editor_dialog.dart`

- [ ] **Step 1:** Oszlop szerkesztő a `_showEditTagDialog` mintájára (role_section.dart:85-179):

```dart
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';

Future<void> showColumnEditorDialog(
  BuildContext context, {
  required String dateKey,
  required String columnId,
  required int columnIndex,
  required VoidCallback onChanged,
}) async {
  final db = AppDatabase.instance;
  final schedule = db.getDaySchedule(dateKey);
  if (schedule == null) return;
  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;

  final nameCtrl = TextEditingController(text: col.name);
  int? colorSlot = col.customColorSlot;

  await showDialog(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setDlgState) => AlertDialog(
        backgroundColor: AppColors.surface,
        title: const Text('Oszlop szerkesztése',
            style: TextStyle(color: AppColors.text, fontSize: 16)),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            // Name field
            TextField(
              controller: nameCtrl,
              style: const TextStyle(color: AppColors.text),
              decoration: InputDecoration(
                hintText: 'Oszlop neve',
                hintStyle: const TextStyle(color: AppColors.textSecondary),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(8),
                  borderSide: BorderSide(color: AppColors.border),
                ),
              ),
            ),
            const SizedBox(height: 12),

            // Color picker
            const Align(
              alignment: Alignment.centerLeft,
              child: Text('Szín',
                  style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.text)),
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                // "No color" option
                GestureDetector(
                  onTap: () => setDlgState(() => colorSlot = null),
                  child: Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: AppColors.surface,
                      border: Border.all(
                        color: colorSlot == null ? Colors.white : AppColors.border,
                        width: colorSlot == null ? 2.5 : 1,
                      ),
                    ),
                    child: Icon(
                      colorSlot == null ? Icons.check : Icons.block,
                      size: 14,
                      color: colorSlot == null ? Colors.white : AppColors.textSecondary,
                    ),
                  ),
                ),
                // Color slots (team colors)
                ...getAllColumnColorSlots().map((s) {
                  final slot = s['slot'] as int;
                  final colors = getColumnGradient(slot);
                  final selected = colorSlot == slot;

                  return GestureDetector(
                    onTap: () => setDlgState(() => colorSlot = slot),
                    child: Container(
                      width: 32,
                      height: 32,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: colors,
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        border: selected
                            ? Border.all(color: Colors.white, width: 2.5)
                            : null,
                      ),
                      child: selected
                          ? const Icon(Icons.check, size: 16, color: Colors.white)
                          : null,
                    ),
                  );
                }),
              ],
            ),
          ],
        ),
        actions: [
          // Cancel
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Mégse'),
          ),

          // Delete column
          TextButton(
            onPressed: () async {
              Navigator.pop(ctx);
              if (!context.mounted) return;
              final confirm = await showDialog<bool>(
                context: context,
                builder: (c) => AlertDialog(
                  backgroundColor: AppColors.surface,
                  title: const Text('Oszlop törlése',
                      style: TextStyle(color: AppColors.text)),
                  content: const Text('Biztosan törlöd ezt az oszlopot?',
                      style: TextStyle(color: AppColors.textSecondary)),
                  actions: [
                    TextButton(
                        onPressed: () => Navigator.pop(c, false),
                        child: const Text('Mégse')),
                    TextButton(
                        onPressed: () => Navigator.pop(c, true),
                        child: const Text('Törlés',
                            style: TextStyle(color: Colors.red))),
                  ],
                ),
              );
              if (confirm == true && context.mounted) {
                await db.removeScheduleColumn(dateKey, columnId);
                onChanged();
              }
            },
            child: const Text('Törlés', style: TextStyle(color: Colors.red)),
          ),

          // Insert new column to the right
          TextButton(
            onPressed: () async {
              await db.insertEmptyColumn(dateKey, columnIndex + 1);
              if (ctx.mounted) Navigator.pop(ctx);
              onChanged();
            },
            child: const Text('+ Új oszlop'),
          ),

          // Save
          TextButton(
            onPressed: () async {
              await db.updateColumnName(dateKey, columnId, nameCtrl.text.trim());
              await db.updateColumnColor(dateKey, columnId, colorSlot);
              if (ctx.mounted) Navigator.pop(ctx);
              onChanged();
            },
            child: const Text('Mentés'),
          ),
        ],
      ),
    ),
  );
}
```

- [ ] **Step 2:** Commit

---

### Task 4: _ColumnNameStrip — tap megnyitja az editort

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1:** Read the file, find `_ColumnNameStrip` widget
- [ ] **Step 2:** Import `column_editor_dialog.dart` at the top
- [ ] **Step 3:** Update `_showColumnEditor` method to call `showColumnEditorDialog()`:

```dart
void _showColumnEditor(BuildContext context) {
  showColumnEditorDialog(
    context,
    dateKey: dateKey,
    columnId: col.id,
    columnIndex: columnIndex,
    onChanged: onChanged,
  );
}
```

- [ ] **Step 4:** _ColumnNameStrip needs `columnIndex` parameter — add it
- [ ] **Step 5:** _ColumnHeader needs to pass `columnIndex: i` to _ColumnNameStrip
- [ ] **Step 6:** Use `resolveColumnColor()` for the name strip background color instead of the current direct `getWorkerGradient` call
- [ ] **Step 7:** Import `column_color_resolver.dart`
- [ ] **Step 8:** Commit

---

### Task 5: Tag badge megjelenítés oszlopokon

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1:** A _ColumnHeader-ben, minden oszlop blokk listájából gyűjtsük ki a tagId-ket
- [ ] **Step 2:** Ha van tagId, jelenítsünk meg egy kis tag badge-et (szines pont + tag név) az oszlop header-ben, a name strip felett vagy mellett:

```dart
// Inside _ColumnHeader column builder, after lock button:
// Collect unique tags in this column
final tagIds = col.blocks
    .where((b) => b.tagId != null)
    .map((b) => b.tagId!)
    .toSet();
if (tagIds.isNotEmpty) {
  final tagId = tagIds.first;
  final tag = AppDatabase.instance.tags
      .where((t) => t.id == tagId).firstOrNull;
  if (tag != null) {
    final tagColors = getTagGradient(tag.colorSlot);
    // Small tag indicator dot + name
    Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(width: 6, height: 6,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: tagColors[0],
          ),
        ),
        SizedBox(width: 2),
        Text(tag.name, style: TextStyle(fontSize: 7, color: tagColors[0])),
      ],
    );
  }
}
```

- [ ] **Step 3:** Commit

---

## Chunk 3: Szín propagálás scheduling módokba

### Task 6: List mode — pill szín resolveColumnColor()

**Files:**
- Modify: `lib/presentation/widgets/list_mode_grid.dart`

- [ ] **Step 1:** Import `column_color_resolver.dart`
- [ ] **Step 2:** Find `_colBody()` method (~line 1226-1243) where `Color color` is resolved
- [ ] **Step 3:** Replace the color resolution logic with:

```dart
Color color = resolveColumnPrimaryColor(col);
```

Ez egyszerűen: ha van `customColorSlot` → az, egyébként → első blokk színe, egyébként → szürke.

- [ ] **Step 4:** Find `_ColCard._chip()` (~line 1293-1313) — verify it uses the `color` variable from above
- [ ] **Step 5:** Commit

---

### Task 7: Worker mode — pill szín resolveColumnColor()

**Files:**
- Modify: `lib/presentation/screens/worker_schedule_section.dart`

- [ ] **Step 1:** Import `column_color_resolver.dart`
- [ ] **Step 2:** Find `_DayCell.build()` (~line 605-627) where `blockColor` is resolved:

```dart
Color blockColor = AppColors.primary;
if (col.blocks.isNotEmpty) {
  final b = col.blocks.first;
  final gradient = b.entityType == 'role'
      ? getRoleGradient(b.colorSlot)
      : getSkillGradient(b.colorSlot);
  blockColor = gradient[0];
}
```

- [ ] **Step 3:** Replace with:

```dart
Color blockColor = resolveColumnPrimaryColor(col);
```

- [ ] **Step 4:** Commit

---

### Task 8: Kanban mode — slot border szín resolveColumnColor()

**Files:**
- Modify: `lib/presentation/widgets/kanban_mode_grid.dart`

- [ ] **Step 1:** Import `column_color_resolver.dart`
- [ ] **Step 2:** A kanban mode a `_KanbanCol.gradient` field-et használja ami a `MenuItemEntry.colors`-ból jön — ez a **unit (shift/role/skill) színe**, ami a fő kártya színe marad.

- [ ] **Step 3:** A slot (oszlop) border-jéhez kell a column szín. Find `_buildSlots()` (~line 707-741). Az empty slot border-jét módosítsd:

A slot-ok a DaySchedule oszlopaiból jönnek. Keresendő: hol vannak a schedule oszlopok elérve a kanban kártyában. Ha a kanban mode nem tárolja közvetlenül a ScheduleColumn referenciát a slot-oknál, akkor a slot border szín nem változtatható anélkül, hogy a ScheduleColumn-t is átadnánk.

**Megközelítés:** A kanban slot-oknál (instance tabs, slot pills) ha van ScheduleColumn referencia, használjuk `resolveColumnPrimaryColor(col)`. Ha nincs közvetlen referencia (mert a kanban a unit/instance szinten csoportosít, nem oszlop szinten), akkor a slot index alapján ki kell keresni a ScheduleColumn-t a DaySchedule-ból.

- [ ] **Step 4:** Ha a kanban mode nem ad közvetlen hozzáférést a ScheduleColumn-hoz a slot rendereléskor, a border szín marad a jelenlegi (unit szín). Ez elfogadható alapértelmezett — a kanban mode a unit-okról szól, nem az oszlopokról. Az egyedi oszlopszín a daily breakdown, list, és worker módban releváns.

- [ ] **Step 5:** Commit

---

## Chunk 4: Tagolt nézet kiegészítések

### Task 9: Tagolt view — worker DragTarget + oszlop szín

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_tagolt.dart`

- [ ] **Step 1:** Import `column_color_resolver.dart` és `column_editor_dialog.dart`
- [ ] **Step 2:** A `_ShiftBlock` worker header résznél cseréljük ki a sima Text widget-et DragTarget-ra:

```dart
// Replace the static worker name Container with a DragTarget<String>
DragTarget<String>(
  onWillAcceptWithDetails: (d) =>
    col.assignedWorkerId == null,  // only accept if empty
  onAcceptWithDetails: (d) {
    AppDatabase.instance
        .assignWorkerToScheduleColumn(dateKey, col.id, d.data)
        .then((_) => onChanged());
  },
  builder: (_, candidates, __) {
    final hovering = candidates.isNotEmpty;
    return Container(
      height: 30,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: hovering ? AppColors.primary.withValues(alpha: 0.15) : null,
        borderRadius: BorderRadius.circular(6),
        border: hovering ? Border.all(color: AppColors.primary) : null,
      ),
      child: Text(
        worker?.name ?? (col.name.isNotEmpty ? col.name : '—'),
        style: TextStyle(
          fontSize: 9, fontWeight: FontWeight.w600,
          color: hovering ? AppColors.primary : AppColors.text,
        ),
      ),
    );
  },
)
```

- [ ] **Step 3:** Oszlop szín használata a blokk területen: ha `hasCustomAppearance(col)`, az oszlop háttere legyen halvány egyedi színű:

```dart
// In blocks area Container decoration:
color: hasCustomAppearance(col)
    ? resolveColumnPrimaryColor(col).withValues(alpha: 0.05)
    : null,
```

- [ ] **Step 4:** Oszlop header-re tap → `showColumnEditorDialog()` megnyitás
- [ ] **Step 5:** Tag badge hozzáadása a tagolt nézetben is (ugyanaz a logika mint Task 5)
- [ ] **Step 6:** Commit

---

## Összefoglaló

| Task | Chunk | File | Leírás |
|------|-------|------|--------|
| 1 | Szín rendszer | slot_manager.dart | `getColumnGradient()` + `getAllColumnColorSlots()` |
| 2 | Szín rendszer | column_color_resolver.dart (NEW) | Központi `resolveColumnColor/Name/PrimaryColor()` |
| 3 | Editor | column_editor_dialog.dart (NEW) | Oszlop szerkesztő popup (név, szín, törlés, beszúrás) |
| 4 | Editor | daily_breakdown_overlay.dart | _ColumnNameStrip tap → editor dialog |
| 5 | Editor | daily_breakdown_overlay.dart | Tag badge az oszlop headerben |
| 6 | Propagálás | list_mode_grid.dart | Pill szín → resolveColumnPrimaryColor() |
| 7 | Propagálás | worker_schedule_section.dart | Pill szín → resolveColumnPrimaryColor() |
| 8 | Propagálás | kanban_mode_grid.dart | Slot border → resolveColumnPrimaryColor() (ha lehetséges) |
| 9 | Tagolt | daily_breakdown_tagolt.dart | Worker DragTarget + oszlop szín + tag badge + editor tap |
