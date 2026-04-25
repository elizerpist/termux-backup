# Daily Breakdown Menu Redesign

**Date:** 2026-03-15
**Status:** Approved

---

## Overview

A daily breakdown overlay vizuális és interakciós átdolgozása: shift/role containerek vizuális hierarchiával, tag badge-ek a skill blokkokon, bővített drag mechanika (role/shift drag egységként), tag-alapú oszlop szabályok manuális customizálással.

## Érintett fájlok

| Fájl | Változás |
|------|----------|
| `lib/presentation/screens/daily_breakdown_overlay.dart` | Vizuális redesign, drag mechanika, ghost méretezés, `_isColumnCompatible` skillId-only fix |
| `lib/core/utils/day_column_engine.dart` | Role skill tagId: null fix (KÉSZ) |
| `lib/core/database/app_database.dart` | `moveScheduleBlock` adjacent-only korlát lazítás, `moveRoleBlocks`, `moveShiftColumns` |

---

## 1. Vizuális hierarchia — Shift/Role/Skill rétegek

### Shift container

- **Háttér**: `getShiftGradient(colorSlot)[0].withOpacity(0.10)` — azonos a role section shift body-val
- **Border**: `gradient[0].withOpacity(0.25)`, 1px
- **BorderRadius**: 10
- **Méretezés**: lefedi az összes shift oszlopot, teljes időtartamukban
- **Label elhelyezés**: `Positioned` a container **felett** — a container `top` padding-gel (20px) helyet hagy a labelnek felül. A label a container belsejében van, de a border vonal felett `Positioned(top: -labelHeight)` módon
- **Ha role van benne**: a shift container extra top paddingot kap (role label magassága, ~20px), hogy a role label + role border is belülre férjen. Tehát a container magassága **növekszik felfelé**, nem mozog — a skill blokkok pozíciója változatlan marad

### Role container

- **Háttér**: `getRoleGradient(colorSlot)[0].withOpacity(0.10)` — azonos opacity mint shift
- **Border**: `gradient[0].withOpacity(0.25)`, 1px
- **BorderRadius**: 8
- **Label elhelyezés**: ugyanaz mint shift — container felett, extra top padding
- **Ha shiftben van**: a role container a shift containeren belül helyezkedik el
- **Role skill blokkok**: max opacity-vel látszanak a role containeren belül

### Label widget (közös shift és role)

```dart
// Pseudo-kód — a label a container felett, Positioned-del
Stack(
  clipBehavior: Clip.none, // label kilóghat
  children: [
    // Container (háttér + border) — top padding-gel
    Positioned(
      top: labelHeight, // 20px label magasság
      child: Container(/* háttér + border */),
    ),
    // Label strip — a container tetejéhez igazítva
    Positioned(
      top: 0,
      left: 0,
      child: Row(
        children: [
          Icon(Icons.drag_indicator, size: 12, color: Colors.white54),
          SizedBox(width: 4),
          Text(name, style: TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: Colors.white)),
        ],
      ),
    ),
  ],
)
```

### Layout példák

```
Shift box (role nélkül):
  shift label                     ← label a border felett
┌───────────────────────────────┐  ← shift border
│  [skill blokkok]               │
└───────────────────────────────┘

Shift box (role-lal):
  shift label                     ← shift label a shift border felett
┌───────────────────────────────┐  ← shift border (magasabb, extra padding)
│                                │
│    role label                  │  ← role label a role border felett
│  ┌────────────────────────────┐│  ← role border
│  │  [skill blokkok]           ││
│  └────────────────────────────┘│
│                                │
└───────────────────────────────┘
```

### Skill blokkok

- Marad mint eddig (gradient chip, szöveg, 6px borderRadius)
- Role-beli skilleknél: NEM kap fehér bordert (a role container adja a vizuális csoportosítást)
- **Tag badge**: jobb felső sarok, minden **egyes** skill blokkon külön-külön
  - Design: azonos a role section `SkillCard` badge-ével (`skill_card.dart` line 65-83)
  - 20px kör, gradient (`getTagGradient(tag.colorSlot)`), tag ikon (`Icons.local_offer`, 9px), fehér 1.5px border
  - Egy `ScheduleBlock`-nak egy `tagId`-je van → egy badge. "Multi-tag" azt jelenti, hogy egy **oszlop** vagy **role box** több különböző tagű skill blokkot tartalmaz, mindegyiken saját badge
  - Ha a block height < 24px (nagyon rövid idő): a badge `Positioned(top: -5, right: -5)` kilóg, `clipBehavior: Clip.none` a szülőn
- Column header-ből a tag badge **eltávolítva**

### Rétegezés (alulról felfelé)

1. Grid vonalak (órás beosztás)
2. Shift container (10% opacity háttér + label)
3. Role container (10% opacity háttér + label, shiften belül)
4. Skill blokkok (max opacity) + tag badge-ek rajtuk

---

## 2. Drag mechanika

### Drag payload típusok

```dart
// Meglévő
class _BlockDrag {
  final int colIdx;
  final String colId;
  final ScheduleBlock block;
}

// ÚJ: Role drag
class _RoleDrag {
  final String roleId;
  final String roleName;
  final int sourceColIdx;
  final List<ScheduleBlock> blocks; // az összes role block
}

// ÚJ: Shift drag
class _ShiftDrag {
  final String shiftId;
  final String shiftName;
  final List<int> columnIndices; // a shift összes oszlopának indexei
}
```

### Skill block drag

- Marad `LongPressDraggable<_BlockDrag>`, 400ms delay
- **Ghost méret**: azonos az eredeti block méretével (zoom-szinttel skálázódik)
  - Height: `max(block.durationMins * _kPxPerMin, 22)` — ugyanaz mint az eredeti
  - Width: `_kColW` (86px)
  - 85% opacity, `Material` wrapper
- **Drop szabályok** (`_canDrop` újraírva):
  ```dart
  bool _canDrop(_BlockDrag drag, int targetIdx) {
    final sourceCol = _cols[drag.colIdx];
    final targetCol = _cols[targetIdx];
    // 1. Shift boundary: marad
    if (sourceCol.parentShiftId != targetCol.parentShiftId) return false;
    // 2. Adjacent-only: ELTÁVOLÍTVA (shiften belül bármelyik oszlop)
    // 3. Overlap check:
    return !targetCol.blocks.any((b) =>
      b.id != drag.block.id &&
      b.overlapsWith(drag.block) &&
      !(b.roleId != null && b.roleId == drag.block.roleId) && // role kivétel (meglévő)
      !(b.tagId != null && b.tagId == drag.block.tagId)        // tag kivétel (ÚJ)
    );
  }
  ```
- Role-beli skillek kidobhatók/bedobhatók a role-ba:
  - Ki: drag a role-on kívüli oszlopba → block `roleId` nullázódik
  - Be: drag role-os oszlopba → block `roleId` beállítódik

### Role container drag

- `LongPressDraggable<_RoleDrag>` a role **label** widgetre
- Drag ikon a label bal szélén (`Icons.drag_indicator`, 12px, fehér54)
- **Drop target**: minden oszlop `DragTarget<_RoleDrag>`-ot is fogad
- **Drop logika**: a role összes blokkja áthelyeződik a cél oszlopba
  - DB hívás: `moveRoleBlocks(dateKey, roleId, fromColId, toColId)` (ÚJ metódus)
  - Validáció: target oszlop `parentShiftId` == source oszlop `parentShiftId` (shiften belül marad)
  - Ha target oszlopban van assigned worker → competencia újra-ellenőrzés
- Ghost: a teljes role container másolata (label + összes skill blokk), 85% opacity

### Shift container drag

- `LongPressDraggable<_ShiftDrag>` a shift **label** widgetre
- Drag ikon a label bal szélén
- **Drop target**: a timeline háttér `DragTarget<_ShiftDrag>`-ot fogad
- **Drop logika**: a shift összes oszlopa együtt mozog (sorrend-változtatás)
  - DB hívás: `moveShiftColumns(dateKey, shiftId, newStartIndex)` (ÚJ metódus)
  - A shift oszlopai egyben kerülnek az új pozícióba
- Ghost: a teljes shift container másolata, 85% opacity

### Üres oszlop létrehozás

- Meglévő `insertEmptyColumn` funkció megmarad
- Shiften belül is létrehozható: az új oszlop a shift `parentShiftId`-jét kapja → shift automatikusan kitágul

---

## 3. Tag-alapú oszlop szabályok

### Auto-deploy (shift drop a napra)

1. Azonos tagId-jú **standalone** skillek (NEM role-ban lévők) → egy oszlopba kerülnek (`_greedySchedule` Phase 1)
2. Role-beli skillek → `tagId: null` (KÉSZ fix) → role határozza meg az oszlopot, nem a tag
3. Ha egy tag-ből nem minden skill van a shiftben → csak a ténylegesen jelenlévők számítanak

### Manuális customizálás (drag a breakdown menu-ben)

4. Azonos tagű skillek **szétválaszthatók** — user kihúzhat skillt más/üres oszlopba
5. Azonos tagű skillek **visszadobhatók** egy oszlopba — **tag felülírja az overlap szabályt** azonos tagId-jű skilleknél
6. Más tagű vagy untagged skillek → overlap szabály érvényes (fedő blokkok nem egy oszlopba)

### Lock viselkedés

7. User szerkesztései **mindig megmaradnak** — kilépés és visszalépés → layout változatlan
8. Lock jelenleg **előkészítés** a jövőbeli constraint solverhez
9. Amíg nincs constraint solver → semmi nem változtatja meg automatikusan a user layout-ot
10. Majd a constraint solver futásakor: unlocked oszlopokat újrarendezheti, locked oszlopokat nem bántja

---

## 4. Kompetencia és worker beoszthatóság

1. **Mindig az aktuális oszlop layout számít** — worker/list/kanban mode-ok a daily breakdown aktuális oszlop-elrendezését figyelik
2. Worker az oszlop **összes blokkjának** `skillId`-jére kompetens kell legyen
3. **`_isCompatible` (worker_schedule_section.dart)**: KÉSZ — mindig `b.skillId`-t használ
4. **`_isColumnCompatible` (daily_breakdown_overlay.dart line 36-49)**: JAVÍTANDÓ — ugyanúgy `b.skillId`-only logikára:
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
5. Manuális szétválasztás → oszloponként külön kompetencia-értékelés
6. A solver (jövőben) NEM húz szét oszlopokat — warning-ot ad, a user manuálisan fixálja

---

## 5. Constraint solver interakció (jövőbeli)

- Solver NEM szétválaszt oszlopokat — warning-ot ad akcionálható hibaüzenettel
- Warning tartalma: melyik nap, melyik oszlop, melyik skill okozza az inkompatibilitást, javaslat
- Ez a constraint solver implementáció része lesz (külön sub-project)

---

## 6. Új AppDatabase metódusok

### `moveScheduleBlock` módosítás

A meglévő `moveScheduleBlock` metódusból eltávolítandó az adjacent-only korlát. A `parentShiftId` check marad (shiften belül maradás).

### `moveRoleBlocks` (ÚJ)

```dart
/// Moves all blocks of a role from one column to another.
Future<bool> moveRoleBlocks(String dateKey, String roleId, String fromColId, String toColId) async
```

- Az összes `roleId`-vel rendelkező blockot áthelyezi fromCol-ból toCol-ba
- Validálja: parentShiftId egyezés, worker competencia (ha van assigned worker a target-en)
- Ha fromCol üres lesz → eltávolítja

### `moveShiftColumns` (ÚJ)

```dart
/// Moves all columns of a shift to a new position in the column list.
Future<void> moveShiftColumns(String dateKey, String shiftId, int newStartIndex) async
```

- A shift összes oszlopát egyben mozgatja az új index pozícióba
- Más shift/standalone oszlopok pozíciója eltolódik
