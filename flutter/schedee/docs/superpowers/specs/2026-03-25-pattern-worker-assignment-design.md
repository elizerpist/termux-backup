# Pattern Worker Assignment + Custom Oszlopkiosztás

## Összefoglaló

A pattern szerkesztőben (add/edit pattern) a user unit soronként testreszabhatja az oszlopkiosztást és fix worker assignment-eket rendelhet az oszlopokhoz. Inline expand megjelenítéssel: a sor kinyílik és megjelennek az oszlopok, skill drag & drop-pal átszervezhetők, worker popup-pal assignelhetők. Ha nincs testreszabás, a default `calculateScheduleColumns()` logika fut.

---

## 1. Adatmodell

### PatternRow bővítés

```dart
class PatternRow {
  String unitId;
  String unitType;       // 'shift' | 'role' | 'skill'
  int sortOrder;
  List<bool> slots;      // nap toggle-ök (változatlan)

  // ÚJ — null = default (calculateScheduleColumns fut apply-kor)
  List<PatternColumn>? customColumns;
}
```

### Új osztályok

```dart
class PatternColumn {
  List<PatternBlock> blocks;   // skill block-ok ebben az oszlopban
  String? assignedWorkerId;    // fix worker assignment (null = üres slot)
}

class PatternBlock {
  String skillId;
  String? roleId;        // ha role-ból származik
}
```

**Fontos:** A `PatternBlock` szándékosan minimális — csak `skillId` + opcionális `roleId`. Az összes többi adat (name, startMins, endMins, colorSlot, tagId) az apply-kor a `Skill` modelből kerül feloldásra az `AppDatabase`-ből. Ez biztosítja, hogy a pattern mindig a skill aktuális állapotát tükrözze.

### Szemantika

- `customColumns == null` → apply-kor a `calculateScheduleColumns(unitId)` fut (jelenlegi viselkedés, nincs változás)
- `customColumns != null` → a tárolt oszlopstruktúra íródik be közvetlenül, worker assignment-ekkel együtt. A `_greedySchedule` teljesen kimarad — a user kézi elrendezése érvényes.
- A user az inline expand-ben szerkeszti a `customColumns`-t
- Ha a user megnyitja a kiosztás szerkesztőt, a `customColumns` azonnal inicializálódik a `calculateScheduleColumns()` eredményéből (nem lazy — elkerüli az ambiguitást, hogy mi számít "módosításnak")
- **"Visszaállítás alapértelmezettre" gomb** az expand-ben → `customColumns = null`

### Edge case-ek

**Törölt skill:** Ha egy `PatternBlock.skillId` már nem létezik az adatbázisban apply-kor, az adott block kimarad (skip). Ha az oszlop minden blockja kimarad, az oszlop is kimarad. A pattern szerkesztőben vizuális figyelmeztetés: a törölt skill pirossal jelölve "Törölt skill" felirattal.

**Módosított unit:** Ha a pattern-hez tartozó unit (shift/role) skill-összetétele megváltozott a custom columns mentése óta, a kiosztás szerkesztőben egy figyelmeztető banner jelenik meg: "Az eredeti kiosztás megváltozott. [Frissítés]" gombbal ami újrafuttatja a `calculateScheduleColumns()`-t és mergelni próbálja a meglévő worker assignment-eket (skillId egyezés alapján).

**Sor duplikálás:** `customColumns` deep-copy szükséges — új lista instance-ek a columns, blocks, és workerIds számára. Shallow copy referencia-megosztás bugot okozna.

---

## 2. UI — Inline expand a pattern sorban

### Trigger

A pattern grid-ben minden sor jobb szélén 3 gomb: törlés, duplikálás, **kiosztás szerkesztés** (új gomb).

### Expand viselkedés

Kiosztás gomb tap → a sor kinyílik alul és megjelennek az oszlopok.

**Első megnyitáskor:** ha `customColumns == null`, a `calculateScheduleColumns()` eredménye töltődik be és a `customColumns` azonnal inicializálódik (nem lazy). A user a default kiosztást látja amit testreszabhat. A "Visszaállítás alapértelmezettre" gombbal `customColumns` visszaállítható null-ra.

### Oszlop megjelenítés

Oszlopok egymás mellett, horizontálisan scrollolható ha sok van. Mindegyik oszlop tartalmaz:

- **Skill block-ok** — az oszlopban lévő skill-ek, egymás alatt, drag & drop-pal mozgathatók
- **Worker slot** alul — avatar kör (ha van worker) vagy üres placeholder
- **Oszlop fejléc** — opcionális, az oszlop neve vagy sorszáma

Jobb szélen: **"+" gomb** új üres oszlop létrehozásához.

Üres oszlop (minden skill áthúzva máshova) törölhető.

---

## 3. Skill drag & drop

Ugyanaz a pattern mint a daily breakdown-ban:

- Skill block megfogása (long press) → drag ghost → áthúzás másik oszlopba
- Drop target: meglévő oszlop (skill bekerül) vagy "+" terület (új oszlop jön létre)
- Drag közben az eredeti oszlopból eltűnik a skill (placeholder marad)
- Elengedés → skill átkerül a cél oszlopba
- Az oszlop composíció változása azonnal frissíti a kompatibilis workerek listáját — ha az oszlop tartalma változik, a hozzárendelt worker kompatibilitása újra ellenőrzendő (ha már nem kompatibilis, vizuális figyelmeztetés vagy automatikus eltávolítás)

---

## 4. Worker assignment — popup

### Trigger

Az oszlop alján a worker slot-ra tap.

### Popup megjelenés

- Megjelenik az oszlop fölött/mellett
- Tartalom: kompatibilis workerek listája, scrollozható
- Max méret korláttal — ha sok worker van, nem tölti ki az egész screent, hanem görgethetők
- Szűrés: az aktuális oszlop összes block-jának `skillId`-je alapján → `worker.competencyIds` tartalmazza az összeset

### Worker sor megjelenítés

- Bal oldalon: avatar kör (gradient háttér + ikon, vagy profilkép)
- Avatar méret: ugyanakkora mint a header card worker mode-okban
- Mellette: worker neve
- Egy soros lista elemek, vertikálisan scrollolható

### Interakció

- **Tap a workerre** → assign, popup bezárul, worker avatar megjelenik a slot-ban
- **Kitap a popup-ból** → bezárul mentés nélkül (nincs OK/Mégse gomb)
- **Tap a már hozzárendelt workerre** (a slot-ban) → popup újra megnyílik (csere vagy eltávolítás)
- **"Eltávolítás" opció** a popup tetején ha már van worker assignelve

### Kompatibilitás számítás

```
oszlop.blocks → összegyűjt minden skillId-t → required skill set
workers.where(w => required.every(id => w.competencyIds.contains(id)))
```

Ha nincs kompatibilis worker → "Nincs kompatibilis munkavállaló" felirat a popup-ban.

Az oszlop-összetétel módosítása (skill drag & drop) után a kompatibilitás újraszámolódik — a popup mindig az aktuális állapot alapján szűr.

---

## 5. Pattern apply logika

### `applyPatternToMonth()` bővítés

```
Minden PatternRow-ra:
  Minden aktív nap slot-ra:
    final dropIndex = daySchedule.dropHistory.length;

    HA row.customColumns == null:
      → calculateScheduleColumns(unitId, dropIndex) — jelenlegi viselkedés
      → oszlopok hozzáadása a DaySchedule-hoz
      → DropEntry hozzáadása

    HA row.customColumns != null:
      → customColumns-ból közvetlenül ScheduleColumn-ok építése:
        Minden PatternColumn-ból:
          - PatternBlock-okból ScheduleBlock-ok:
            · skill = AppDatabase.instance.getSkillById(block.skillId)
            · HA skill == null → skip (törölt skill)
            · ScheduleBlock(skillId, roleId, name: skill.name,
                startMins: skill.startMins, endMins: skill.endMins,
                colorSlot: skill.colorSlot, tagId: skill.tagId,
                entityType: block.roleId != null ? 'role' : 'skill',
                sourceDropIndex: dropIndex)
          - ScheduleColumn(
              id: generateId(),
              blocks: [builtBlocks],
              assignedWorkerId: patternColumn.assignedWorkerId,
              parentShiftId: row.unitType == 'shift' ? row.unitId : null,
              sourceDropIndex: dropIndex,
              locked: patternColumn.assignedWorkerId != null,
            )
      → üres oszlopok (minden block skippelve) kihagyása
      → oszlopok hozzáadása a DaySchedule-hoz
      → DropEntry hozzáadása a dropHistory-hoz
```

**locked = true** ha a user explicit worker-t rendelt → a solver nem írja felül.

Az idő adatok (startMins, endMins, colorSlot, tagId) a skill modelből jönnek az apply pillanatában, nem a pattern-ből. Így mindig az aktuális skill definíciót tükrözik.

---

## 6. Persistálás

### PatternRow serialization bővítés

```json
{
  "unitId": "shift_123",
  "unitType": "shift",
  "sortOrder": 0,
  "slots": [true, true, false, true, true, false, false],
  "customColumns": [
    {
      "blocks": [
        {"skillId": "skill_a", "roleId": null},
        {"skillId": "skill_b", "roleId": "role_1"}
      ],
      "assignedWorkerId": "worker_42"
    },
    {
      "blocks": [
        {"skillId": "skill_c", "roleId": "role_1"}
      ],
      "assignedWorkerId": null
    }
  ]
}
```

**Backward compat:** ha nincs `customColumns` kulcs a JSON-ban → `null` (default viselkedés, nincs custom kiosztás).

### PatternColumn + PatternBlock serialization

Egyszerű `toJson()` / `fromJson()` a `pattern.dart`-ban. Kis osztályok, nincs ciklikus referencia.

---

## 7. Érintett fájlok

### Adatmodell
- `lib/core/models/pattern.dart` — `PatternRow` bővítés, `PatternColumn`, `PatternBlock` osztályok

### UI
- `lib/presentation/screens/add_pattern_screen.dart` — kiosztás gomb, inline expand, skill drag & drop, worker popup
- `lib/presentation/screens/edit_pattern_screen.dart` — ugyanaz

### Apply logika
- `lib/core/database/app_database.dart` — `applyPatternToMonth()` bővítés custom column ágra
- `lib/core/utils/day_column_engine.dart` — nincs módosítás (a default ág változatlan)

### Persistálás
- `lib/core/database/app_database.dart` — pattern serialization/deserialization bővítés `customColumns`-szal
