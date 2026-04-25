# Daily Breakdown Menu Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Átdolgozni a Daily Breakdown overlay-t: oszlop modell bővítés (név, szín, lock), shift-határ érvényesítés a deploy logikában, Role átdolgozás (atomi blokk → keret + egyedi skillek), oszlop műveletek UI, és tagolt nézeti mód.

**Architecture:** Alulról felfelé építkezés: először a data model bővítés, aztán a column engine átírása shift-határ és role refaktorral, majd az RR solver frissítés, végül a UI átdolgozás (overlay + tagolt mode). Minden chunk önálló, tesztelhető egység.

**Tech Stack:** Flutter/Dart, Hive (local persistence), existing app architecture (core/models, core/utils, core/database, presentation/screens)

**Spec:** `docs/superpowers/specs/2026-03-14-daily-breakdown-menu-design.md`
**Brainstorming vizualizációk:** `docs/superpowers/brainstorming-daily-breakdown.html`, `docs/superpowers/brainstorming-daily-breakdown-layout.html`

---

## File Structure

### Modified files
| File | Changes |
|------|---------|
| `lib/core/models/day_schedule.dart` | ScheduleColumn: `name`, `customColorSlot`, `locked` fields. ScheduleBlock: kiegészítés `roleId`-vel standalone skill blokkokra Role-on belül. |
| `lib/core/utils/day_column_engine.dart` | `_unitToBlocks()` Role refaktor: egyedi skill blokkok roleId-vel. `_greedySchedule()` shift-context-aware tag csoportosítás. Új `calculateDayDeploy()` top-level függvény ami shift-határokat kezel. |
| `lib/core/utils/rr_solver.dart` | `applyPerSlotRR()` frissítés: roleId-s blokkok kezelése, column-fixed viselkedés (tag nélküli skill Role oszlopában marad). |
| `lib/core/database/app_database.dart` | Migration: ScheduleColumn új mezők default értékekkel. Új CRUD: oszlopnév, szín, lock update. |
| `lib/presentation/screens/daily_breakdown_overlay.dart` | Teljes UI átdolgozás: oszlop header (lock + név + szín + worker), Role keret renderelés, oszlop műveletek (beszúrás, mozgatás, törlés), drag szabályok frissítés. |
| `lib/core/theme/app_colors.dart` | Esetleg új oszlop szín paletták |

### New files
| File | Responsibility |
|------|---------------|
| `lib/core/models/breakdown_page.dart` | Tagolt mode oldal modell (oldalak + blokk→oldal hozzárendelés) |
| `lib/presentation/screens/daily_breakdown_tagolt.dart` | Tagolt mode UI widget (oldalak, blokk sávok, tag alignment) |

---

## Chunk 1: Data Model Bővítés

### Task 1: ScheduleColumn — name, customColorSlot, locked mezők

**Files:**
- Modify: `lib/core/models/day_schedule.dart:60-92`

- [ ] **Step 1: Három új mező hozzáadása a ScheduleColumn-hoz**

Nyisd meg `lib/core/models/day_schedule.dart`. A `ScheduleColumn` class-ba add hozzá:

```dart
class ScheduleColumn {
  final String id;
  final List<ScheduleBlock> blocks;
  String? assignedWorkerId;
  final String? parentShiftId;
  final int sourceDropIndex;
  String name;                    // ← NEW: user-defined column name
  int? customColorSlot;           // ← NEW: user-defined color (independent of skill/tag colors)
  bool locked;                    // ← NEW: lock state for constraint solver

  ScheduleColumn({
    required this.id,
    required this.blocks,
    this.assignedWorkerId,
    this.parentShiftId,
    this.sourceDropIndex = 0,
    this.name = '',               // ← NEW: default empty
    this.customColorSlot,         // ← NEW: default null (no custom color)
    this.locked = false,          // ← NEW: default unlocked
  });
```

- [ ] **Step 2: toJson/fromJson frissítés**

```dart
  Map<String, dynamic> toJson() => {
    'id': id,
    'blocks': blocks.map((b) => b.toJson()).toList(),
    'assignedWorkerId': assignedWorkerId,
    'parentShiftId': parentShiftId,
    'sourceDropIndex': sourceDropIndex,
    'name': name,                           // ← NEW
    'customColorSlot': customColorSlot,     // ← NEW
    'locked': locked,                       // ← NEW
  };

  factory ScheduleColumn.fromJson(Map<String, dynamic> j) => ScheduleColumn(
    id: j['id'] as String? ?? generateId(),
    blocks: (j['blocks'] as List?)
        ?.map((b) => ScheduleBlock.fromJson(b as Map<String, dynamic>))
        .toList() ?? [],
    assignedWorkerId: j['assignedWorkerId'] as String?,
    parentShiftId: j['parentShiftId'] as String?,
    sourceDropIndex: (j['sourceDropIndex'] as num?)?.toInt() ?? 0,
    name: j['name'] as String? ?? '',                       // ← NEW
    customColorSlot: (j['customColorSlot'] as num?)?.toInt(),  // ← NEW
    locked: j['locked'] as bool? ?? false,                  // ← NEW
  );
```

- [ ] **Step 3: Hot-restart, ellenőrizd hogy az app indul (meglévő adatok migration: hiányzó mezők default értékeket kapnak a fromJson-ben)**

- [ ] **Step 4: Commit**

```bash
git add lib/core/models/day_schedule.dart
git commit -m "feat: add name, customColorSlot, locked fields to ScheduleColumn"
```

---

### Task 2: AppDatabase — oszlop tulajdonság CRUD

**Files:**
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Oszlop név update metódus**

A schedule CRUD szekció után add hozzá:

```dart
// ── Column Properties ─────────────────────────────────────────────────────

Future<void> updateColumnName(String dateKey, String columnId, String name) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;
  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;
  col.name = name;
  await _save();
  notifyListeners();
}

Future<void> updateColumnColor(String dateKey, String columnId, int? colorSlot) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;
  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;
  col.customColorSlot = colorSlot;
  await _save();
  notifyListeners();
}

Future<void> toggleColumnLock(String dateKey, String columnId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;
  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;
  col.locked = !col.locked;
  await _save();
  notifyListeners();
}
```

- [ ] **Step 2: Hot-restart, ellenőrizd compile**

- [ ] **Step 3: Commit**

```bash
git add lib/core/database/app_database.dart
git commit -m "feat: add column name/color/lock CRUD methods"
```

---

## Chunk 2: Column Engine — Shift-Határ + Role Refaktor

### Task 3: Role refaktor — egyedi skill blokkok roleId-vel

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart:19-97`

A jelenlegi `_unitToBlocks()` Role-hoz EGY atomi blokkot hoz létre (`entityType: 'role'`). Ezt át kell írni, hogy a benne lévő skilleket **egyenként** hozza létre, mindegyiket `roleId`-vel megjelölve.

- [ ] **Step 1: Shift-on belüli role blokkok átírása**

A `_unitToBlocks()` függvényben (kb. line 40-57) cseréld ki a role kezelést:

```dart
    // Roles in shift — create INDIVIDUAL skill blocks with roleId
    for (final r in db.getShiftRoles(unitId)) {
      final skills = db.getRoleSkills(r.id);
      for (final s in skills) {
        blocks.add(ScheduleBlock(
          id: generateId(),
          skillId: s.id,
          roleId: r.id,                          // ← Role binding
          tagId: db.getSkillTagId(s.id),          // ← Tag preserved per skill
          name: s.name,
          startMins: s.is24h ? 0 : timeToMins(s.startTime),
          endMins: s.is24h ? 1440 : timeToMins(s.endTime),
          colorSlot: s.colorSlot,
          entityType: 'skill',                    // ← skill, not role
          sourceDropIndex: dropIndex,
        ));
      }
    }
```

- [ ] **Step 2: Standalone role blokkok átírása**

A standalone role kezelést (kb. line 61-78) ugyanígy:

```dart
  if (db.roles.any((r) => r.id == unitId)) {
    final r = db.roles.firstWhere((r) => r.id == unitId);
    final skills = db.getRoleSkills(r.id);
    return skills.map((s) => ScheduleBlock(
      id: generateId(),
      skillId: s.id,
      roleId: r.id,                            // ← Role binding
      tagId: db.getSkillTagId(s.id),            // ← Tag preserved
      name: s.name,
      startMins: s.is24h ? 0 : timeToMins(s.startTime),
      endMins: s.is24h ? 1440 : timeToMins(s.endTime),
      colorSlot: s.colorSlot,
      entityType: 'skill',                      // ← skill, not role
      sourceDropIndex: dropIndex,
    )).toList();
  }
```

- [ ] **Step 3: Ellenőrizd, hogy a ScheduleBlock model-ben a `roleId` mező létezik (day_schedule.dart:7) — igen, már van.**

- [ ] **Step 4: Hot-restart, dobj egy shift-et amiben van role → ellenőrizd a daily breakdown-ban hogy a role skilljei egyenként jelennek meg (bár a renderelés még nem változott, az adatstruktúra igen)**

- [ ] **Step 5: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: Role creates individual skill blocks with roleId instead of one atomic block"
```

---

### Task 4: _greedySchedule — shift-context-aware tag csoportosítás

**Files:**
- Modify: `lib/core/utils/day_column_engine.dart:99-154`

A jelenlegi `_greedySchedule()` globálisan csoportosít tag alapján. Át kell írni, hogy a `parentShiftId`-t figyelembe vegye: azonos tag + azonos shift (vagy mindkettő standalone) → egy oszlop, különben külön.

- [ ] **Step 1: shiftId paraméter átadása a blokkokba**

A `_unitToBlocks()` végén jelöld meg a blokkokat a shiftId-vel. Ehhez adj hozzá egy `shiftId` paramétert:

Módosítsd a `_unitToBlocks` szignatúráját:

```dart
List<ScheduleBlock> _unitToBlocks(String unitId, int dropIndex, {String? shiftId})
```

És a shift skill blokkok létrehozásánál (line 26-37 és a role blokk résznél) nincs extra teendő, mert a `parentShiftId` a `ScheduleColumn`-ra kerül, nem a `ScheduleBlock`-ra.

Valójában a tag csoportosítás a `_greedySchedule()`-ban történik. A shift-context-awareness-t a **hívó oldalon** kell megoldani.

- [ ] **Step 2: Új top-level függvény: calculateDayDeploy()**

A `calculateScheduleColumns()` jelenleg **egy unitot** dolgoz fel. Szükség van egy magasabb szintű függvényre, ami az **egész napot** átlátja és shift-határokat érvényesít:

```dart
/// Calculates columns for a FULL DAY, respecting shift boundaries.
/// Groups blocks by shift context: blocks within the same shift share
/// tag grouping. Blocks outside any shift share tag grouping separately.
/// Each shift group is scheduled independently, then results are concatenated.
List<ScheduleColumn> calculateDayDeploy(List<ScheduleBlock> allBlocks, List<String?> shiftIds) {
  // Group blocks by their shift context
  final groups = <String?, List<ScheduleBlock>>{};
  for (int i = 0; i < allBlocks.length; i++) {
    final sid = (i < shiftIds.length) ? shiftIds[i] : null;
    groups.putIfAbsent(sid, () => []).add(allBlocks[i]);
  }

  // Schedule each group independently
  final allCols = <ScheduleColumn>[];
  for (final entry in groups.entries) {
    final cols = _greedySchedule(
      entry.value,
      shiftId: entry.key,
    );
    allCols.addAll(cols);
  }

  return allCols;
}
```

Megjegyzés: Ez a megközelítés egyszerű, de a pontos integrációt az `addUnitToDaySchedule()` hívás környezetében kell átgondolni. A jelenlegi append-logika (minden unit drop külön column calculation) megmarad, de a tag csoportosítás shift-kontextusú lesz, mert a `_greedySchedule()` már csak egy shift blokkjait kapja egyszerre.

- [ ] **Step 3: _greedySchedule Role overlap szabály frissítés**

A Phase 2 (untagged blocks) overlap check-ben a `roleId` ellenőrzés marad (azonos roleId → overlap megengedett). Ez most az egyedi skill blokkoknál is működik, mert mindegyik kapja a `roleId`-t:

```dart
      final hasConflict = c.any((x) =>
        x.overlapsWith(b) &&
        !(b.roleId != null && b.roleId == x.roleId));  // ← same role = overlap OK
```

Ez már helyes a refaktor után is.

- [ ] **Step 4: Hot-restart, tesztelés: dobj egy shiftet (tag1+tag2 skillekkel) és egy standalone tag1 skillt ugyanarra a napra → ellenőrizd hogy a shift-beli tag1 és a kinti tag1 KÜLÖN oszlopba kerül**

- [ ] **Step 5: Commit**

```bash
git add lib/core/utils/day_column_engine.dart
git commit -m "feat: shift-context-aware tag grouping — same tag in different shifts = separate columns"
```

---

## Chunk 3: RR Solver Frissítés

### Task 5: RR solver — roleId-s blokkok + column-fixed

**Files:**
- Modify: `lib/core/utils/rr_solver.dart`

A Role refaktor után a Role skilljei egyedi ScheduleBlock-ok lesznek `roleId`-vel és saját `tagId`-vel. Az RR solver-t frissíteni kell:

1. Tages skillek roleId-vel → részt vesznek az RR-ben (tag-jüket követik)
2. Tag nélküli skillek roleId-vel → column-fixed (NEM mozdulnak az RR során)

- [ ] **Step 1: applyPerSlotRR — column-fixed blokkok kizárása a rotációból**

A `applyPerSlotRR()` függvényben, a blokk gyűjtés résznél (kb. line 112-126) a feltétel már jó: `b.tagId != null && tagIds.contains(b.tagId)` — ez automatikusan kizárja a tag nélküli (column-fixed) blokkokat.

A Role refaktor után:
- `roleId != null, tagId != null` → részt vesz az RR-ben ✓
- `roleId != null, tagId == null` → column-fixed, NEM mozdul ✓
- `roleId == null, tagId != null` → standalone tages skill, részt vesz ✓

Ellenőrizd, hogy a jelenlegi kód valóban így működik. Ha igen, nincs kód változtatás, csak verifikáció.

- [ ] **Step 2: Tesztelés — Role {Fekteto(tag1), Admin(no tag)}, RR tag1↔tag2**

1. Hozz létre Role-t: Fekteto(tag1) + Admin(no tag)
2. Hozz létre standalone Vizsgalo(tag2)
3. Hozz létre RR constraint: tag1 ↔ tag2, perSlot
4. Dobj mindent egy napra
5. Ellenőrizd a daily breakdown-ban:
   - Slot 0: Fekteto + Admin col1-ben, Vizsgalo col2-ben
   - Slot 1: Fekteto ↔ Vizsgalo csere, Admin MARAD col1-ben
   - Slot 2: vissza eredeti

- [ ] **Step 3: Ha a teszt nem sikerül, debugold az RR solver-t és javítsd**

- [ ] **Step 4: Commit**

```bash
git add lib/core/utils/rr_solver.dart
git commit -m "feat: RR solver handles roleId blocks — tagged rotate, untagged stay fixed"
```

---

## Chunk 4: Daily Breakdown Overlay UI

### Task 6: Oszlop header átdolgozás — lock + név + szín

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:378-529`

- [ ] **Step 1: _WorkerHeader átnevezése → _ColumnHeader, bővítés**

A jelenlegi `_WorkerHeader` widget csak worker slot-ot mutat. Bővítsd ki az oszlop fejlécét: lock gomb felül, oszlop név + szín középen, worker slot alul.

Töröld a jelenlegi `_WorkerHeader` class-t és írd újra:

```dart
class _ColumnHeader extends StatelessWidget {
  final List<ScheduleColumn> cols;
  final String dateKey;
  final VoidCallback onChanged;

  const _ColumnHeader({
    required this.cols,
    required this.dateKey,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: cols.length * (_kColW + _kColGap),
      height: _kHdrH + 30, // extra height for lock + name
      child: Row(
        children: List.generate(cols.length, (i) {
          final col = cols[i];
          final worker = col.assignedWorkerId != null
              ? AppDatabase.instance.getWorkerById(col.assignedWorkerId!)
              : null;

          return SizedBox(
            width: _kColW + _kColGap,
            child: Padding(
              padding: EdgeInsets.only(right: _kColGap),
              child: Column(
                children: [
                  // Lock button
                  _LockButton(
                    locked: col.locked,
                    onTap: () {
                      AppDatabase.instance
                          .toggleColumnLock(dateKey, col.id)
                          .then((_) => onChanged());
                    },
                  ),
                  // Column name + color strip
                  _ColumnNameStrip(col: col, dateKey: dateKey, onChanged: onChanged),
                  // Worker slot (existing drag target logic)
                  Expanded(
                    child: _WorkerSlot(
                      col: col,
                      dateKey: dateKey,
                      onChanged: onChanged,
                    ),
                  ),
                ],
              ),
            ),
          );
        }),
      ),
    );
  }
}
```

- [ ] **Step 2: _LockButton widget**

```dart
class _LockButton extends StatelessWidget {
  final bool locked;
  final VoidCallback onTap;

  const _LockButton({required this.locked, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        height: 20,
        alignment: Alignment.center,
        child: Icon(
          locked ? Icons.lock : Icons.lock_open,
          size: 14,
          color: locked ? const Color(0xFFFFCC00) : AppColors.textSecondary,
        ),
      ),
    );
  }
}
```

- [ ] **Step 3: _ColumnNameStrip widget**

```dart
class _ColumnNameStrip extends StatelessWidget {
  final ScheduleColumn col;
  final String dateKey;
  final VoidCallback onChanged;

  const _ColumnNameStrip({required this.col, required this.dateKey, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final hasCustomColor = col.customColorSlot != null;
    final colors = hasCustomColor
        ? getWorkerGradient(col.customColorSlot!)  // reuse gradient system
        : [AppColors.surface, AppColors.surface];

    return GestureDetector(
      onTap: () => _showColumnEditor(context),
      child: Container(
        height: 18,
        decoration: BoxDecoration(
          gradient: hasCustomColor
              ? LinearGradient(colors: colors)
              : null,
          color: hasCustomColor ? null : AppColors.surface,
          borderRadius: BorderRadius.circular(4),
          border: Border.all(color: AppColors.border, width: 0.5),
        ),
        alignment: Alignment.center,
        child: Text(
          col.name.isEmpty ? '—' : col.name,
          style: TextStyle(
            fontSize: 8,
            fontWeight: FontWeight.w600,
            color: hasCustomColor ? Colors.white : AppColors.textSecondary,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
      ),
    );
  }

  void _showColumnEditor(BuildContext context) {
    // TODO Task 8: column name/color editor dialog
  }
}
```

- [ ] **Step 4: _kHdrH konstans növelése (70 → 100), és a _buildBody() Positioned top frissítése**

```dart
const double _kHdrH = 100.0;  // was 70.0 — extra space for lock + name
```

- [ ] **Step 5: _buildBody()-ban cseréld ki _WorkerHeader → _ColumnHeader hivatkozást**

- [ ] **Step 6: Hot-restart, ellenőrizd hogy a lock gomb, oszlop név strip és worker slot megjelenik**

- [ ] **Step 7: Commit**

```bash
git add lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: column header with lock button, name strip, and worker slot"
```

---

### Task 7: Role keret renderelés

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:284-341`

A Role refaktor (Task 3) után a Role skilljei egyedi ScheduleBlock-ok `roleId`-vel. A renderelést frissíteni kell: azonos `roleId`-jú blokkok körül **keret** (frame).

- [ ] **Step 1: _buildShiftBoxes() mintájára _buildRoleFrames() hozzáadása**

```dart
List<Widget> _buildRoleFrames() {
  final result = <Widget>[];
  // Collect unique roleIds per column
  for (int i = 0; i < _cols.length; i++) {
    final roleIds = _cols[i].blocks
        .where((b) => b.roleId != null)
        .map((b) => b.roleId!)
        .toSet();

    for (final rid in roleIds) {
      final roleBlocks = _cols[i].blocks.where((b) => b.roleId == rid).toList();
      if (roleBlocks.isEmpty) continue;

      int minS = roleBlocks.map((b) => b.startMins).reduce(min);
      int maxE = roleBlocks.map((b) => b.endMins).reduce(max);

      final left = (i * (_kColW + _kColGap)).toDouble();
      result.add(Positioned(
        left: left - 1,
        top: _minToY(minS) - 4,
        width: _kColW + 2,
        height: (maxE - minS) * _kPxPerMin + 8,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(8),
            border: Border.all(
              color: Colors.white.withValues(alpha: 0.35),
              width: 1.5,
            ),
          ),
        ),
      ));
    }
  }
  return result;
}
```

- [ ] **Step 2: _buildBody() Stack-jébe add hozzá a role frame-eket**

```dart
child: Stack(
  clipBehavior: Clip.none,
  children: [
    ..._buildGridLines(contentW),
    ..._buildShiftBoxes(),
    ..._buildRoleFrames(),          // ← NEW: role keretek
    ..._buildColumnWidgets(),
  ],
),
```

- [ ] **Step 3: Hot-restart, dobj role-t tartalmazó shiftet → ellenőrizd hogy keret jelenik meg a role skilljei körül**

- [ ] **Step 4: Commit**

```bash
git add lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: render Role as frame around its skill blocks in daily breakdown"
```

---

### Task 8: Oszlop műveletek — beszúrás, törlés, mozgatás

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`
- Modify: `lib/core/database/app_database.dart`

- [ ] **Step 1: Üres oszlop beszúrás metódus az AppDatabase-ben**

```dart
Future<void> insertEmptyColumn(String dateKey, int atIndex) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;
  final emptyCol = ScheduleColumn(
    id: generateId(),
    blocks: [],
  );
  schedule.columns.insert(atIndex, emptyCol);
  await _save();
  notifyListeners();
}
```

- [ ] **Step 2: Oszlop mozgatás metódus (shift-határ érvényesítéssel)**

```dart
Future<bool> moveColumn(String dateKey, int fromIndex, int toIndex) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return false;
  final col = schedule.columns[fromIndex];

  // Shift boundary check: shift column can only move within shift
  if (col.parentShiftId != null) {
    final targetCol = schedule.columns[toIndex];
    if (targetCol.parentShiftId != col.parentShiftId) return false;
  }

  schedule.columns.removeAt(fromIndex);
  schedule.columns.insert(toIndex, col);
  await _save();
  notifyListeners();
  return true;
}
```

- [ ] **Step 3: 1 skill törlés, oszlop törlés, role keret törlés (szétbomlik) — ezek részben már léteznek az AppDatabase-ben (removeBlockFromColumn, removeScheduleColumn). Verifikáld, hogy a meglévők megfelelnek.**

A Role keret törlés (szétbomlik) új:

```dart
Future<void> removeRoleBinding(String dateKey, String columnId, String roleId) async {
  final schedule = _daySchedules[dateKey];
  if (schedule == null) return;
  final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
  if (col == null) return;
  // Remove roleId from all blocks in this column with this roleId
  for (int i = 0; i < col.blocks.length; i++) {
    if (col.blocks[i].roleId == roleId) {
      col.blocks[i] = ScheduleBlock(
        id: col.blocks[i].id,
        skillId: col.blocks[i].skillId,
        roleId: null,              // ← Remove role binding
        tagId: col.blocks[i].tagId,
        name: col.blocks[i].name,
        startMins: col.blocks[i].startMins,
        endMins: col.blocks[i].endMins,
        colorSlot: col.blocks[i].colorSlot,
        entityType: col.blocks[i].entityType,
        sourceDropIndex: col.blocks[i].sourceDropIndex,
      );
    }
  }
  await _save();
  notifyListeners();
}
```

- [ ] **Step 4: UI — long-press context menu az oszlopokra és blokkokra**

Az overlay-ban adj hozzá context menüt:
- Oszlop header long-press → "Üres oszlop beszúrása balra/jobbra", "Oszlop törlése", "Oszlop név/szín szerkesztése"
- Blokk long-press (meglévő drag delay mellett) → "Skill törlése", "Role keret törlése" (ha roleId != null)
- Shift keret long-press → "Egész shift törlése"

Ez egy nagyobb UI feladat, az implementáció részleteit a fejlesztő döntse el (showModalBottomSheet vagy PopupMenuButton).

- [ ] **Step 5: Hot-restart, tesztelés**

- [ ] **Step 6: Commit**

```bash
git add lib/core/database/app_database.dart lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: column operations — insert empty, move, delete, remove role binding"
```

---

### Task 9: Drag szabályok frissítés

**Files:**
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart:101-115`

- [ ] **Step 1: _canDrop — shift-határ érvényesítés**

A jelenlegi `_canDrop` csak szomszédos oszlopot enged. Frissítsd:

```dart
bool _canDrop(_BlockDrag drag, int targetIdx) {
  // Adjacent-only rule remains
  if ((drag.colIdx - targetIdx).abs() != 1) return false;

  final sourceCol = _cols[drag.colIdx];
  final targetCol = _cols[targetIdx];

  // Shift boundary: shift column → only within same shift
  if (sourceCol.parentShiftId != null &&
      sourceCol.parentShiftId != targetCol.parentShiftId) {
    return false;
  }
  // Standalone column → cannot drop into shift
  if (sourceCol.parentShiftId == null && targetCol.parentShiftId != null) {
    return false;
  }

  // Overlap check
  return !targetCol.blocks.any(
    (b) => b.id != drag.block.id && b.overlapsWith(drag.block) &&
           !(b.roleId != null && b.roleId == drag.block.roleId),
  );
}
```

- [ ] **Step 2: Hot-restart, tesztelés: shift blokk nem húzható shiften kívüli oszlopba, és fordítva**

- [ ] **Step 3: Commit**

```bash
git add lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: drag rules enforce shift boundaries — blocks stay in their context"
```

---

## Chunk 5: Tagolt Mode

### Task 10: BreakdownPage modell

**Files:**
- Create: `lib/core/models/breakdown_page.dart`

- [ ] **Step 1: Oldal modell létrehozása**

```dart
import 'id_generator.dart';

class BreakdownPage {
  final String id;
  String name;
  final List<String> blockGroupIds;  // shift IDs, standalone column IDs, or "standalone" group IDs

  BreakdownPage({
    required this.id,
    this.name = '',
    required this.blockGroupIds,
  });

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'blockGroupIds': blockGroupIds,
  };

  factory BreakdownPage.fromJson(Map<String, dynamic> j) => BreakdownPage(
    id: j['id'] as String? ?? generateId(),
    name: j['name'] as String? ?? '',
    blockGroupIds: (j['blockGroupIds'] as List?)
        ?.map((e) => e as String)
        .toList() ?? [],
  );
}
```

- [ ] **Step 2: DaySchedule bővítés — pages lista + viewMode**

Modify `lib/core/models/day_schedule.dart`:

```dart
class DaySchedule {
  final String dateKey;
  final List<ScheduleColumn> columns;
  final List<DropEntry> dropHistory;
  String viewMode;                        // ← NEW: 'sum' | 'tagolt'
  final List<BreakdownPage> pages;        // ← NEW: tagolt mode pages

  DaySchedule({
    required this.dateKey,
    required this.columns,
    required this.dropHistory,
    this.viewMode = 'sum',                // ← NEW: default sum
    this.pages = const [],                // ← NEW: default empty
  });
```

Frissítsd a toJson/fromJson-t is.

- [ ] **Step 3: Commit**

```bash
git add lib/core/models/breakdown_page.dart lib/core/models/day_schedule.dart
git commit -m "feat: add BreakdownPage model and viewMode/pages to DaySchedule"
```

---

### Task 11: Tagolt mode UI widget

**Files:**
- Create: `lib/presentation/screens/daily_breakdown_tagolt.dart`
- Modify: `lib/presentation/screens/daily_breakdown_overlay.dart`

- [ ] **Step 1: Mode váltó gomb a _TopBar-ban**

A `_TopBar` widget-be adj hozzá egy toggle gombot:

```dart
IconButton(
  onPressed: onToggleMode,
  icon: Icon(
    viewMode == 'sum' ? Icons.view_agenda : Icons.view_column,
    color: AppColors.text,
    size: 20,
  ),
  padding: EdgeInsets.zero,
),
```

- [ ] **Step 2: DailyBreakdownOverlay — mode-alapú renderelés**

A `_DailyBreakdownState.build()` metódusban:

```dart
Widget build(BuildContext context) {
  final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
  final viewMode = schedule?.viewMode ?? 'sum';

  return Material(
    color: AppColors.background,
    child: Column(
      children: [
        _TopBar(
          dateKey: widget.dateKey,
          onClose: widget.onClose,
          viewMode: viewMode,
          onToggleMode: _toggleMode,
        ),
        Expanded(
          child: viewMode == 'sum'
              ? (_cols.isEmpty ? _emptyState() : _buildBody())
              : DailyBreakdownTagolt(
                  dateKey: widget.dateKey,
                  onChanged: _refreshCols,
                ),
        ),
      ],
    ),
  );
}
```

- [ ] **Step 3: DailyBreakdownTagolt widget — alap implementáció**

A teljes tagolt mode widget implementálása egy nagyobb feladat. Az alap struktúra:

```dart
class DailyBreakdownTagolt extends StatelessWidget {
  final String dateKey;
  final VoidCallback onChanged;

  const DailyBreakdownTagolt({
    super.key,
    required this.dateKey,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final schedule = AppDatabase.instance.getDaySchedule(dateKey);
    if (schedule == null) return const SizedBox();

    // Group columns by parentShiftId (null = standalone)
    final groups = <String?, List<ScheduleColumn>>{};
    for (final col in schedule.columns) {
      groups.putIfAbsent(col.parentShiftId, () => []).add(col);
    }

    // Build block sections
    return ListView(
      children: groups.entries.map((entry) {
        final shiftId = entry.key;
        final cols = entry.value;
        final shiftName = shiftId != null
            ? AppDatabase.instance.shifts
                .where((s) => s.id == shiftId)
                .firstOrNull?.name ?? 'Shift'
            : 'Egyedi';

        return _ShiftBlock(
          name: shiftName,
          shiftId: shiftId,
          columns: cols,
          dateKey: dateKey,
          onChanged: onChanged,
        );
      }).toList(),
    );
  }
}
```

A `_ShiftBlock` widget minden blokk-sávot renderel a saját időtengelyével, standard oszlopszélességgel, tag-ek vertikálisan igazítva.

Ez a widget komplex — a fejlesztő a Gantt-chart renderelés mintáját a sum mode `_buildBody()` metódusából veheti.

- [ ] **Step 4: Oldal kezelés (opcionális, későbbi iteráció)**

Az oldal létrehozás, blokk→oldal drag, PageView navigáció egy következő iterációban implementálható. Az alap tagolt mode (minden blokk egy oldalon, egymás alatt) az első lépés.

- [ ] **Step 5: Hot-restart, tesztelés: mode váltó gomb megjelenik, tagolt mode-ban blokkok egymás alatt jelennek meg**

- [ ] **Step 6: Commit**

```bash
git add lib/presentation/screens/daily_breakdown_tagolt.dart lib/presentation/screens/daily_breakdown_overlay.dart
git commit -m "feat: tagolt mode — shift blocks stacked vertically with mode toggle"
```

---

## Összefoglaló — implementációs sorrend

| Task | Chunk | Függőség | Leírás |
|------|-------|----------|--------|
| 1 | Data Model | — | ScheduleColumn: name, colorSlot, locked |
| 2 | Data Model | 1 | AppDatabase CRUD: oszlop tulajdonságok |
| 3 | Column Engine | — | Role refaktor: egyedi skill blokkok roleId-vel |
| 4 | Column Engine | 3 | Shift-context-aware tag csoportosítás |
| 5 | RR Solver | 3 | RR: roleId blokkok + column-fixed |
| 6 | UI | 1, 2 | Oszlop header: lock + név + szín |
| 7 | UI | 3 | Role keret renderelés |
| 8 | UI | 1, 2 | Oszlop műveletek (beszúrás, törlés, mozgatás) |
| 9 | UI | 4 | Drag szabályok shift-határ |
| 10 | Tagolt | 1 | BreakdownPage modell + DaySchedule bővítés |
| 11 | Tagolt | 10, 6, 7 | Tagolt mode UI widget |
