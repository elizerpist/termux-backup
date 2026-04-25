# Hard Constraint (Rögzített Szabályok) Pin Rendszer

## Összefoglaló

Pin-alapú hard constraint rendszer az automation szekcióban. A user bármely constraint-et vagy group-ot pin-elheti, ami "Rögzített szabály"-ként a solver számára abszolút betartandó feltétellé válik. Több hard constraint is lehet, köztük a pozíció határozza meg a hierarchiát: ha nem teljesíthető mind, az alsóbb pozíciójú hard-ot szegi meg a solver először.

A solver kétfázisú: először hard constraint-ekkel teljes megoldás + feasibility verification, ha nem teljesíthető, bottom sheet figyelmeztetés a usernek — dönthet a félbehagyott beosztás mentéséről vagy a szabályok feloldásával folytatásról.

---

## 1. Adatmodell

### Constraint bővítés

```dart
// constraint.dart — Constraint base class
bool isPinned = false; // default: false, persisted to DB
```

### ConstraintGroup bővítés

`ConstraintGroup` NEM a `Constraint` alosztálya (külön class: `id`, `name`, `colorSlot`, `members`), ezért saját `isPinned` mező kell:

```dart
// constraint_list.dart — ConstraintGroup class
bool isPinned = false; // default: false, persisted to DB
```

**Szemantika:** Ha egy group `isPinned = true`, minden member-e hard-ként értékelődik a solverben. Az egyedi member-ek `isPinned` flagje irreleváns amíg group-ban vannak — a group flag dominál.

### isPinned és enabled interakció

| isPinned | enabled | Solver viselkedés |
|----------|---------|-------------------|
| true | true | Hard constraint (abszolút betartandó) |
| true | false | **Disabled wins** — solver figyelmen kívül hagyja |
| false | true | Soft constraint (normál penalty) |
| false | false | Solver figyelmen kívül hagyja |

A UI-ban disabled+pinned állapot megengedett: a pin ikon megmarad, de a card vizuálisan halványított (mint eddig disabled-nál). Ha a user enable-öli, újra hard-ként viselkedik.

### Beépített fixed constraint-ek (`isFixed: true`)

A 3 beépített fixed constraint (`mandatory_rest`, `no_time_overlap`, `red_card_block`) NEM automatikusan pinelt. A user ugyanúgy pin-elheti/unpin-elheti mint bármely más constraint-et. Az `isFixed` flag jelenlegi viselkedése változatlan marad (csak metadata).

### ConstraintConfig bővítés

A `ConstraintConfig` class (jelenleg `solver_solution.dart`-ban) explicit `isPinned` mezőt kap:

```dart
class ConstraintConfig {
  final String typeKey;
  final String id;
  final int positionIndex;
  final double sliderBoost;
  final Map<String, dynamic> parameters;
  final Map<String, dynamic> scope;
  final bool enabled;
  final int mode;
  final bool isPinned; // ÚJ mező

  const ConstraintConfig({
    // ... meglévő paraméterek ...
    this.isPinned = false,
  });
}
```

### Persistálás

- Szerializáció: `'isPinned': constraint.isPinned` hozzáadása a config map-hez
- Deszerializáció backward compatibility: `isPinned: (e['isPinned'] as bool?) ?? false`
- `AppDatabase.saveSolverConstraints()` menti, `_parseSolverConstraints()` tölti

### Group isPinned → member ConstraintConfig propagálás

A solver csak `ConstraintConfig` objektumokat lát, nem `ConstraintGroup`-ot. A group `isPinned` flag-je a **buildInput path-ban** (automation_section `_saveConstraintsToDB()` / `SolutionConverter.buildInput()`) kerül propagálásra az egyedi member config-okba:

```dart
// _saveConstraintsToDB() vagy SolutionConverter.buildInput() path-ban:
for (final item in constraintList.items) {
  if (item is ConstraintGroup) {
    for (final member in item.members) {
      configs.add(ConstraintConfig(
        // ... meglévő mezők ...
        isPinned: item.isPinned, // GROUP flag dominál
      ));
    }
  } else if (item is Constraint) {
    configs.add(ConstraintConfig(
      // ... meglévő mezők ...
      isPinned: item.isPinned,
    ));
  }
}
```

### Solver engine `isPinned` propagálás

A `SolverEngine._buildStrategies()` metódusban, miután a `ConstraintRegistry.create()` létrehozza a constraint instance-t, a `isPinned` flag ráállítandó:

```dart
final constraint = ConstraintRegistry.create(...);
if (constraint != null) {
  constraint.isPinned = cc.isPinned; // propagate from config
  _constraints.add(constraint);
}
```

---

## 2. UI — Automation Section szekció tagolás

### Fejlécek

A jelenlegi egyetlen "Szabályok" felirat helyett két szekció fejléc:

| Szekció | Felirat | Megjelenés |
|---------|---------|------------|
| Felső | **"Rögzített szabályok"** | Csak ha van pinelt elem |
| Alsó | **"Ajánlott szabályok"** | Mindig látható |

- Ha nincs pinelt elem → csak "Ajánlott szabályok" fejléc jelenik meg (viselkedés mint eddig)
- A fejlécek az AnimatedPositioned rendszerben pozícionálódnak, mint a constraint card-ok
- A fejlécek `_measuredHeights`-ba is bekerülnek (fix magassággal, pl. 36px)

### Lista sorrend

```
[Rögzített szabályok fejléc]    ← csak ha van pinelt
  pinned elem #1 (legmagasabb prioritás)
  pinned elem #2
  pinned elem #3 (legalsó hard → első megszegendő)
[Ajánlott szabályok fejléc]
  soft elem #1
  soft elem #2
  ...
```

A pinelt elemek egymás között drag-gel átrendezhetők. A pozíció = hierarchia.

### Szekció határ definíció

A határ az **"Ajánlott szabályok" fejléc pozíciója**. Ez a fejléc mindig jelen van a pozíció-listában:
- Ha van pinelt elem: az utolsó pinelt elem alatt
- Ha nincs pinelt elem: a lista tetején (position 0)

Drag közben: ha egy elem közepe az "Ajánlott szabályok" fejléc fölé kerül → pinelt lesz; ha alá kerül → unpinelt. A fejléc maga nem mozog drag közben, csak az elemek csúsznak át rajta.

---

## 3. UI — Pin ikon

### Elhelyezés

Constraint card bal szélén, a drag indicator **előtt**.

### Állapotok

| Állapot | Ikon | Szín | Interakció |
|---------|------|------|------------|
| Nem pinelt | Pin outline (LucideIcons.pin) | Halvány szürke (Colors.grey.shade400) | Tap → pin |
| Pinelt | Pin filled (LucideIcons.pin) | Piros/hangsúlyos | Tap → unpin |
| Group-ban lévő card | Pin outline | Disabled szürke (Colors.grey.shade300) | Nem tap-elhető |
| Group header | Aktív pin (fenti logika) | Fenti logika | Tap → pin/unpin |

### Pin animáció

**Pin (soft → hard):**
1. Tap → `isPinned = true`
2. Card animáltan felslide-ol a "Rögzített szabályok" szekció aljára
3. Többi elem AnimatedPositioned-del arrébb csúszik (mint manuális drag reorder)
4. DB persist

**Unpin (hard → soft):**
1. Tap → `isPinned = false`
2. Card visszaslide-ol az "Ajánlott szabályok" szekció tetejére
3. Többi elem reorder animáció
4. DB persist

### Drag szekciók között

Ha egy nem-pinelt elemet drag-gel a "Rögzített szabályok" zónába húznak (a fejléc fölé):
- A szokásos reorder highlight jelenik meg (nem speciális)
- Az elem automatikusan pinelt lesz ha elengedik a hard szekcióban
- Fordítva: ha pinelt elemet az "Ajánlott" szekcióba húznak (a fejléc alá), unpin-elődik
- Az "Ajánlott szabályok" fejléc pozíciója frissül minden swap után (követi az elemek mozgását)

---

## 4. Solver Engine — Kétfázisú rendszer

### Jelenlegi állapot

- Nincs hard/soft megkülönböztetés
- `positionWeight = 1000/(index+1)` létezik, de nem használt a scoring-ban
- Minden constraint egyforma soft penalty
- A heurisztika greedy (nem backtrack-el), nap-ról napra épít

### Új fázis-struktúra

#### 1. fázis: Heurisztika + Feasibility Verification

A heurisztika NEM módosul — továbbra is greedy módon épít megoldást. A hard constraint check a teljes megoldás elkészülte UTÁN történik:

```
1. Heurisztika lefut normálisan → teljes megoldás (SolverSolution)
2. Feasibility verification: minden pinelt (és enabled) constraint evaluate()-je
   fut a teljes megoldásra
3. Ha NINCS violation egyetlen pinelt constraint-nél sem → feasible → 2. fázis
4. Ha VAN violation → infeasibility detektálás
```

Ez azért szükséges, mert sok constraint (pl. `max_consecutive_days`, `weekly_rest_guarantee`, `even_hours`) cross-day jellegű — csak a teljes megoldáson értékelhető, nem egyedi assignment szinten. A greedy heurisztika nem tud backtrack-elni.

#### Infeasibility detektálás (O(1) solver futás)

**Architektúra:** A detektálás a `SolverEngine.solve()` metóduson BELÜL történik, nem külön engine instance. A `solve()` flow:

```
1. Heurisztika lefut → teljes megoldás
2. Feasibility verification: pinelt+enabled constraint-ek evaluate()
3. Ha VAN violation →
   a. A MEGLÉVŐ megoldáson (heurisztika output) lefuttatja a local search-öt
      MINDEN pinelt constraint-tel mint magas-penalty soft
      (isPinned szorzó: positionWeight * 1000000.0)
   b. A local search végén újra evaluate() a pinelt constraint-ekre
   c. Amelyiknek TOVÁBBRA IS van violation-je → nem teljesíthető
   d. InfeasibilityReport-ba kerülnek, hierarchia szerint rendezve
      (magasabb positionIndex = alacsonyabb prioritás = elsőként megszegendő)
   e. SolverFeedback.result = infeasible, megoldás megáll, UI-ra vár
4. Ha NINCS violation → feasible → 2. fázis normálisan
```

Nincs ismételt solver futás — egyetlen heurisztika + local search run megmutatja melyek a konfliktusos hard-ok. A solver MEGÁLL az infeasibility report után és vár a UI válaszára (bottom sheet döntés).

#### 2. fázis: Optimalizáció (local search)

```
Ha feasible megoldás létezik:
- Pinelt constraint-ek MAGAS penalty szorzóval futnak a local search-ben
  → a local search nem ront rajtuk (a penalty túl magas bármely javításhoz)
- Soft constraint-ek a jelenlegi scoring-gal futnak

Ha user "szabályok feloldásával" döntött:
- A feloldott hard-ok normál soft penalty-vel futnak (szorzó nélkül)
- A többi hard marad max-penalty szorzóval
- Az "Ajánlott" constraint-ek normálisan futnak
- Teljes solver restart új SolverInput-tal (nem mid-run módosítás)
```

### Hard penalty szorzó implementáció

A szorzó a `Constraint.calculateScore()` metódusban kerül alkalmazásra. A `positionWeight` biztosítja a hierarchiát a hard constraint-ek között: magasabb pozíciójú (kisebb index) hard = nagyobb penalty = nehezebben szeghető meg.

```dart
// constraint.dart
double calculateScore(List<Violation> violations) {
  if (!enabled || violations.isEmpty) return 0.0;
  final basePenalty = violations.fold(0.0, (sum, v) => sum + v.penaltyScore);
  // positionWeight = 1000.0 / (positionIndex + 1)
  // Hard #0: 1000 * 10^6 = 10^9, Hard #1: 500 * 10^6 = 5*10^8, stb.
  final multiplier = isPinned ? positionWeight * 1000000.0 : 1.0;
  return switch (mode) {
    ConstraintMode.penalty => -basePenalty.abs() * multiplier,
    ConstraintMode.reward  =>  basePenalty.abs() * multiplier,
    ConstraintMode.dual    =>  basePenalty * multiplier,
  };
}
```

A `positionWeight * 1000000.0` szorzó biztosítja:
- Minden hard constraint penalty-je nagyságrendekkel meghaladja bármely soft constraint-ét
- A hard-ok egymás közötti hierarchiája megmarad: a lista tetején lévő hard-nak nagyobb a penalty-je
- A solver a legalsó hard-ot szegi meg először (legkisebb penalty → legkevesebb score-vesztés)
- Max érték: 1000 * 10^6 * 10000 (worst penalty) = 10^13, bőven `double` precision-ön belül

### Solver API bővítés

```dart
// solver_state.dart
enum SolverResult {
  feasible,      // megoldás hard constraint-ekkel
  infeasible,    // hard constraint-ek nem teljesíthetők
}

class InfeasibilityReport {
  final List<String> constraintIds;    // melyik hard-ok ütköznek
  final List<String> constraintNames;  // nevek a UI-hoz
  final String description;            // emberi leírás
}

// SolverFeedback bővítés
class SolverFeedback {
  // ... meglévő mezők ...
  SolverResult? result;
  InfeasibilityReport? infeasibilityReport;
}
```

### "Szabályok feloldásával folytatás" — solver restart

A user döntése után a UI új `SolverInput`-ot épít:
- A feloldandó constraint-ek `isPinned` flagje `false`-ra állítva CSAK az input-ban (DB nem változik)
- `SolverController.start()` hívás az új input-tal
- A solver frissen indul (nem mid-run módosítás)

---

## 5. Bottom Sheet — Figyelmeztetés

### Megjelenés feltétele

Solver `infeasible` result-ot ad vissza.

### Tartalom

```
┌─────────────────────────────────────────────┐
│  ⚠️  Rögzített szabályok ütközése           │
│                                             │
│  A következő rögzített szabályokat nem      │
│  lehet egyszerre betartani:                 │
│                                             │
│  • [Constraint neve #1]                     │
│  • [Constraint neve #2]                     │
│                                             │
│  ┌─────────────────────────────────────┐    │
│  │  Félbehagyott beosztás mentése      │    │
│  └─────────────────────────────────────┘    │
│  ┌─────────────────────────────────────┐    │
│  │  Szabályok feloldásával folytatás   │    │
│  └─────────────────────────────────────┘    │
└─────────────────────────────────────────────┘
```

### Gombok viselkedése

**"Félbehagyott beosztás mentése":**
- A solver az aktuális legjobb részleges megoldást menti DB-be
- A megoldás `isPartial: true` flag-gel jelölt (`SolverSolution` bővítés)
- A user eldöntheti elfogadja-e vagy elveti
- Persistálás: `isPartial` mentése a solution-nel együtt az AppDatabase-ben

**"Szabályok feloldásával folytatás":**
- A felsorolt hard-ok CSAK erre a futásra válnak soft-tá
- DB-ben az `isPinned` flag NEM változik
- Solver újraindul új SolverInput-tal (restart, nem mid-run)
- A 2. fázis normálisan lefut

---

## 6. Érintett fájlok

### Adatmodell
- `lib/core/solver/constraints/constraint.dart` — `isPinned` mező, `calculateScore()` szorzó
- `lib/core/solver/constraints/constraint_list.dart` — `ConstraintGroup.isPinned`, szekció szétválasztás (pinned/unpinned)

### UI
- `lib/presentation/screens/automation_section.dart` — szekció fejlécek, pin ikon, pin animáció, drag logika bővítés (szekció-határ), bottom sheet

### Solver
- `lib/core/solver/engine/solver_engine.dart` — kétfázisú logika, feasibility verification, infeasibility detektálás
- `lib/core/solver/engine/solver_state.dart` — `SolverResult`, `InfeasibilityReport`, `SolverFeedback` bővítés
- `lib/core/solver/score/full_score_engine.dart` — nincs módosítás (a szorzó a Constraint.calculateScore()-ban van)
- `lib/core/solver/score/delta_score_engine.dart` — nincs módosítás (ugyanaz)
- `lib/core/solver/solution/solver_solution.dart` — `isPartial` flag a SolverSolution-ön

### Persistálás
- `lib/core/database/app_database.dart` — `isPinned` mentés/töltés (`saveSolverConstraints`, `_parseSolverConstraints`), backward compat: `(e['isPinned'] as bool?) ?? false`
- `lib/core/solver/solution/solution_converter.dart` — `isPinned` átadás SolverInput-ba, `isPartial` kezelés
