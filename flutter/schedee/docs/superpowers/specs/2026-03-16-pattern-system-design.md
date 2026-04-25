# Pattern System Design

## Summary

Pattern rendszer a Schedee-hez: ismétlődő beosztási mintázatok definiálása és havi alkalmazása drag & drop-pal.

## Data Model

### SchedulePattern
```dart
class SchedulePattern {
  final String id;
  String name;
  PatternType type; // weekly | continuous
  List<PatternRow> rows;
}

enum PatternType { weekly, continuous }

class PatternRow {
  String unitId;       // top-level unit ID (shift/role/skill)
  String unitType;     // 'shift' | 'role' | 'skill'
  int sortOrder;
  List<bool> slots;    // weekly: 7 elem (H-V), continuous: N elem
}
```

- `PatternRow.unitId` a `buildMenuItems()` depth=0 elemeire mutat.
- Ugyanaz a unit többször is szerepelhet (eltérő sortOrder-rel, eltérő slot mintázattal).
- Tárolás: Hive JSON, `db_patterns` kulcs.

## Pattern alkalmazás logika

### `applyPatternToMonth(pattern, year, month)`

**Weekly mód:**
- Végigmegy a hónap minden napján.
- Meghatározza a nap weekday-jét (0=H, 1=K, ... 6=V).
- Minden PatternRow-ra: ha `row.slots[weekday] == true` → `addUnitToDaySchedule(dateKey, row.unitId)`.

**Continuous mód:**
- Minden PatternRow-ra külön ciklus: `slotCount = row.slots.length`.
- Napok: dayIndex = 0, 1, 2, ...
- Ha `row.slots[dayIndex % slotCount] == true` → `addUnitToDaySchedule(dateKey, row.unitId)`.
- Minden row független ciklust fut.

**Additív:** ha a napon már van layout, az új unit mellé kerül. Nincs yearly opció.

## UI komponensek

### Expanded bottom card — Pattern szekció

- 3. tab a toggle-on: Unit | Worker | Pattern.
- Megjelenés identikus a Worker szekcióval: fade in/out.
- Pattern kártyák listája, üres állapot placeholder.
- Long-press kártya → EditPatternScreen.
- FAB gomb → AddPatternScreen.

### Collapsed bottom card — Pattern chipek

- Horizontális sor, drag-gelhető pattern kártyák.
- Mini preview grid: kis kockák a pattern soraival.
  - Weekly: 7 kocka/sor, unit színnel kitöltve ahol true.
  - Continuous: max 8 kocka/sor, unit színnel.
  - Max 3 sor preview.
  - Szín: `getSkillColor`/`getRoleColor`/`getShiftColor` unitType alapján.
  - Üres kocka: világosszürke.
- Kártya alján a pattern neve (8px, fehér).
- `LongPressDraggable<SchedulePattern>` — drag a naptárra.

### AddPatternScreen / EditPatternScreen

- Teljes képernyős menü (mint AddWorkerScreen).
- Fent: név mező + típus választó (weekly/continuous toggle).
- Középen: unit sorok listája:
  - Sor: unit ikon + név + slot kockák.
  - Weekly: 7 kocka (H K Sz Cs P Sz V felirat), tap toggle.
  - Continuous: N kocka, "+" gomb hozzáadáshoz, tap toggle, long-press törlés.
  - Sor jobb szélén: duplikálás + törlés gomb.
- "+ Unit hozzáadása" gomb → picker overlay depth=0 unit-okkal.
- Alul: OK + Mégse gombok.

## Fájl struktúra

### Új fájlok
| Fájl | Tartalom |
|------|----------|
| `lib/core/models/pattern.dart` | SchedulePattern, PatternRow, PatternType |
| `lib/presentation/screens/pattern_section.dart` | Expanded bottom card pattern tab |
| `lib/presentation/screens/add_pattern_screen.dart` | Add new pattern menü |
| `lib/presentation/screens/edit_pattern_screen.dart` | Edit/delete pattern menü |

### Módosítandó fájlok
| Fájl | Változás |
|------|----------|
| `app_database.dart` | Pattern CRUD + applyPatternToMonth + Hive persist |
| `bottom_card.dart` | 3. tab (Pattern), collapsed pattern chipek drag |
| `main.dart` | Pattern drop handler → applyPatternToMonth |

## Drag & Drop flow

```
Collapsed BottomCard
  → LongPressDraggable<SchedulePattern>
    → User drags to calendar
      → MonthCarousel DragTarget accepts SchedulePattern
        → applyPatternToMonth(pattern.id, year, month)
          → setState → calRefreshToken++
```
