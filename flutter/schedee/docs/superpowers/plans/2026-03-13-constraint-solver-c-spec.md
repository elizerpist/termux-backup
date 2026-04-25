# Constraint Solver C Spec — Implementációs terv

**Date:** 2026-03-13
**Depends on:** `2026-03-13-constraint-solver-b-spec.md` (B spec teljes implementáció)
**Status:** Draft

---

## Összefoglaló

A C spec a B spec-re épül. Nem cserél le semmit — bővíti a meglévő motort:

- **Új acceptor-ok:** Tabu Search, Late Acceptance
- **Új move típusok:** PillarMove, Multi-day move
- **User-controlled futásidő:** indít/leállít gomb (teljes mód bővítés)
- **Haladottabb Construction Heuristic variánsok**
- **Részletesebb score vizualizáció**

---

## 1. Új acceptor-ok

### 1.1 Tabu Search

A Tabu Search megjegyzi az utolsó N move-ot és nem engedi hogy a solver visszalépjen rájuk. Ez megakadályozza a körbejárást (A→B→A→B→...).

```dart
class TabuSearchAcceptor extends Acceptor {
  final int tabuTenure; // hány move-ig marad a tiltólistán
  final Queue<Move> _tabuList;

  @override
  bool isAccepted(SolverScore currentScore, SolverScore newScore, Move move) {
    // Ha a move a tiltólistán van → elutasítva
    // KIVÉVE ha a legjobb score-t adná (aspiration criteria)
    if (_isTabu(move)) {
      return newScore.isBetterThan(bestScoreEver);
    }
    // Egyébként: elfogadja ha nem romlik sokat
    return newScore.isBetterThan(currentScore) ||
           (currentScore.totalScore - newScore.totalScore) < threshold;
  }

  void recordMove(Move move) {
    _tabuList.add(move);
    if (_tabuList.length > tabuTenure) _tabuList.removeFirst();
  }

  bool _isTabu(Move move) {
    // ChangeMove tabu: ugyanaz a worker + oszlop kombináció
    // SwapMove tabu: ugyanaz a két oszlop
    return _tabuList.any((m) => m.isReverseOf(move));
  }
}
```

**Motor beállítások bővítés:**
```
Acceptor: Simulated Annealing / Tabu Search / Late Acceptance
  └── Ha Tabu Search:
        └── Slider: Tabu tenure (5-50 move)
```

### 1.2 Late Acceptance

A Late Acceptance összehasonlítja az aktuális score-t az N lépéssel korábbi score-ral. Ha jobb mint az N-edik → elfogadja. Ez lehetővé teszi a lassú „felfelé mászást" anélkül hogy túl sokat rontana.

```dart
class LateAcceptanceAcceptor extends Acceptor {
  final int lateAcceptanceSize; // hány lépést néz vissza
  final List<SolverScore> _scoreHistory;

  @override
  bool isAccepted(SolverScore currentScore, SolverScore newScore, Move move) {
    // Elfogadja ha:
    // 1. Jobb mint a jelenlegi, VAGY
    // 2. Jobb mint az N lépéssel korábbi
    final lateScore = _scoreHistory[_stepIndex % lateAcceptanceSize];
    return newScore.isBetterThan(currentScore) ||
           newScore.isBetterThan(lateScore);
  }

  void recordScore(SolverScore score) {
    _scoreHistory[_stepIndex % lateAcceptanceSize] = score;
    _stepIndex++;
  }
}
```

**Motor beállítások bővítés:**
```
Acceptor: Simulated Annealing / Tabu Search / Late Acceptance
  └── Ha Late Acceptance:
        └── Slider: History size (100-5000 lépés)
```

---

## 2. Új move típusok

### 2.1 PillarMove

A PillarMove több napot egyszerre cserél. Ha egy worker egész héten ugyanabban a pozícióban van, az egész hetet egyszerre átadja valaki másnak.

```dart
class PillarMove extends Move {
  final String workerId;
  final String newWorkerId;
  final List<ColumnRef> columns; // [(dateKey, columnId), ...]

  @override
  Move execute(Solution solution) {
    // Minden oszlopban egyszerre cseréli a workert
    for (final ref in columns) {
      solution.days[ref.dateKey]!.columns
        .firstWhere((c) => c.id == ref.columnId)
        .assignedWorkerId = newWorkerId;
    }
    return PillarMove(
      workerId: newWorkerId,
      newWorkerId: workerId,
      columns: columns,
    );
  }

  @override
  Set<String> affectedWorkerIds() => {workerId, newWorkerId};

  @override
  Set<String> affectedDateKeys() => columns.map((c) => c.dateKey).toSet();
}

class ColumnRef {
  final String dateKey;
  final String columnId;
}
```

**PillarMove generálás:**
```dart
Iterable<PillarMove> _generatePillarMoves(Solution solution, List<Worker> workers) sync* {
  // 1. Workerenként: mely napokon van azonos pozícióban (skill összetétel)?
  // 2. Egymást követő napok csoportosítása → "pillar"
  // 3. Minden pillar-re: mely más workerek kompetensek az összes napra?
  // 4. Generál PillarMove-ot minden kompetens worker-rel
}
```

### 2.2 Multi-day move

A Multi-day move összetett csere: egy worker-t kivesz egy napról és másik napra teszi, vagy két worker napjait cseréli meg.

```dart
class MultiDayMove extends Move {
  final List<SingleChange> changes;

  @override
  Move execute(Solution solution) {
    final undoChanges = <SingleChange>[];
    for (final change in changes) {
      final col = solution.days[change.dateKey]!.columns
        .firstWhere((c) => c.id == change.columnId);
      undoChanges.add(SingleChange(
        dateKey: change.dateKey,
        columnId: change.columnId,
        workerId: col.assignedWorkerId,
      ));
      col.assignedWorkerId = change.workerId;
    }
    return MultiDayMove(changes: undoChanges);
  }
}

class SingleChange {
  final String dateKey;
  final String columnId;
  final String? workerId;
}
```

**Multi-day move generálás:**
```dart
Iterable<MultiDayMove> _generateMultiDayMoves(Solution solution, List<Worker> workers) sync* {
  // 1. Worker-ek akik constraint-et sértenek (pl. max consecutive days)
  // 2. Szomszédos napok vizsgálata: melyik nap elhagyása oldaná a sértést?
  // 3. Az elhagyott nap oszlopához: ki más kompetens?
  // 4. Generál MultiDayMove-ot: worker kivétele napról + csere worker berakása
}
```

**Motor beállítások bővítés:**
```
Move típusok:
  ├── Checkbox: ChangeMove ✓
  ├── Checkbox: SwapMove ✓
  ├── Checkbox: PillarMove ✓    ← C spec
  └── Checkbox: MultiDayMove ✓  ← C spec
```

---

## 3. User-controlled futásidő

A B spec-ben a "teljes mód" már létezik, de a C spec részletesebb kontrollt ad:

### 3.1 Futás közbeni kontroll

```dart
class SolverControlPanel {
  // Indítás
  void start();

  // Szüneteltetés — solver megáll, de állapot megmarad
  void pause();

  // Folytatás — solver folytatja ahol abbahagyta
  void resume();

  // Leállítás — solver visszaadja az eddigi legjobb megoldást
  void stop();

  // Újraindítás — solver nulláról indul, más beállításokkal
  void restart(SolverConfig newConfig);
}
```

### 3.2 Futás közbeni beállítás módosítás

A C spec-ben a user **futás közben** is módosíthat:
- Acceptor típus váltás (SA → Tabu → Late Acceptance)
- Hőmérséklet reset (SA)
- Move típusok be/kikapcsolása

```dart
// Isolate-nak küldött üzenetek:
class ChangeAcceptorMessage {
  final AcceptorType newAcceptor;
  final Map<String, dynamic> params;
}

class ToggleMoveTypeMessage {
  final MoveType moveType;
  final bool enabled;
}
```

### 3.3 UI bővítés

```
Solver Progress Screen (C spec bővítés):
  ├── Score grafikon (élő)
  ├── Constraint sértések csoportonként
  ├── Infó: "45 mp | 340.000 move"
  ├── Kontroll gombok:
  │     ├── ▶ Folytatás / ⏸ Szünet
  │     ├── ⏹ Leállítás → preview
  │     └── ↻ Újraindítás
  ├── Futás közbeni módosítás:
  │     ├── Acceptor váltás dropdown
  │     └── Move típus toggle-ök
  └── Elfogadás gomb (ha szüneteltetve)
```

---

## 4. Haladottabb Construction Heuristic variánsok

### 4.1 Strongest Fit

A legkorlátozottabb értékre oszt be — azt az oszlopot választja ahol a worker a legtöbb constraint-et teljesíti.

```dart
class StrongestFit extends ConstructionHeuristic {
  @override
  Solution build(...) {
    // 1. Oszlopok felépítése
    // 2. Minden oszlophoz: score-t számol minden kompetens worker-re
    // 3. A legjobb score-ú workert választja
    // Lassabb mint FFD/Weakest, de jobb kiindulást adhat
  }
}
```

### 4.2 Regret-based

A regret-based heuristic azt nézi: mennyit veszítünk ha NEM most osztjuk be ezt az oszlopot.

```dart
class RegretBasedHeuristic extends ConstructionHeuristic {
  @override
  Solution build(...) {
    // 1. Minden oszlopra: legjobb és 2. legjobb worker score-ja
    // 2. Regret = legjobb - 2. legjobb
    // 3. Legnagyobb regret-ű oszlop → első (mert ott veszítünk legtöbbet ha nem most döntünk)
    // 4. Legjobb worker berakása
    // Még lassabb, de a leginkább "gondolkodó" heuristic
  }
}
```

**Motor beállítások bővítés:**
```
Construction Heuristic:
  ├── First Fit Decreasing
  ├── Weakest Fit
  ├── Kombinált (FFD + Weakest)
  ├── Strongest Fit          ← C spec
  └── Regret-based           ← C spec
```

---

## 5. Részletesebb score vizualizáció

### 5.1 Score breakdown chart

```
Score részletezés screen:
  ├── Összesítő kártya:
  │     "Összesített score: -42"
  │     "Sértett constraint-ek: 8/30"
  │
  ├── Csoport szintű breakdown (bar chart):
  │     Kötelező:    ████████████████████ 0 (nincs sértés)
  │     Pihenőidő:   ████████████░░░░░░░ -12
  │     Elosztás:    █████████░░░░░░░░░░ -18
  │     Preferencia: ████████████████░░░ -8
  │     Layout:      ██████████████████░ -4
  │
  ├── Constraint szintű breakdown (expandable):
  │     ▼ Pihenőidő (-12):
  │       Kötelező pihenőidő 8h:  -8 (2 sértés)
  │       Éjszaka→reggel tiltás:  -4 (1 sértés)
  │     ▼ Elosztás (-18):
  │       Egyenlő óraelosztás:    -10 (szórás: 6.2h)
  │       Hétvégi egyenlőség:     -8 (szórás: 1.5)
  │
  ├── Worker szintű breakdown (ki mennyire sérül):
  │     Anna:  3 sértés, score: -15
  │     Béla:  5 sértés, score: -22
  │     Cili:  0 sértés, score: 0
  │
  └── Időbeli score evolúció (line chart):
        X: idő (mp)
        Y: score
        Jelölők: "Legjobb megtalálva: 8.3 mp-nél"
```

### 5.2 Constraint sértés drill-down

```
Sértés részletezés (egy constraint-re tap):
  ├── Constraint neve + típusa + csúszka értéke
  ├── Sértések listája:
  │     1. Béla: Hétfő→Kedd, pihenőidő 6h (min 8h)
  │     2. Anna: Csütörtök→Péntek, pihenőidő 7h (min 8h)
  ├── Érintett napok kiemelése a naptárban
  └── Javaslat: "Ha Béla hétfői műszakját Cilinek adod, a sértés megszűnik"
```

### 5.3 Heatmap nézet

```
Havi heatmap (worker × nap mátrix):
  ├── Szín: zöld (nincs sértés) → piros (sok sértés)
  ├── Tap egy cellára → mely constraint-ek sérülnek ott
  └── Segít vizuálisan azonosítani a problémás napokat/workereket
```

---

## 6. Fájlstruktúra bővítés (csak C spec fájlok)

```
lib/
  core/
    solver/
      acceptor/
        ├── acceptor.dart                  — (B-ből)
        ├── simulated_annealing.dart       — (B-ből)
        ├── tabu_search.dart               — ÚJ
        └── late_acceptance.dart           — ÚJ

      moves/
        ├── move.dart                      — (B-ből)
        ├── change_move.dart               — (B-ből)
        ├── swap_move.dart                 — (B-ből)
        ├── pillar_move.dart               — ÚJ
        └── multi_day_move.dart            — ÚJ

      heuristic/
        ├── construction_heuristic.dart    — (B-ből)
        ├── first_fit_decreasing.dart      — (B-ből)
        ├── weakest_fit.dart               — (B-ből)
        ├── combined_heuristic.dart        — (B-ből)
        ├── strongest_fit.dart             — ÚJ
        └── regret_based.dart              — ÚJ

      solver_control.dart                  — ÚJ (pause/resume/restart)

  presentation/
    screens/
      └── score_breakdown_screen.dart      — ÚJ
    widgets/
      ├── score_breakdown_chart.dart       — ÚJ
      ├── violation_drilldown.dart         — ÚJ
      ├── solver_heatmap.dart              — ÚJ
      └── solver_control_panel.dart        — ÚJ
```

---

## 7. B spec bővítések (visszamenőleges)

A C spec néhány helyen bővíti a B spec meglévő osztályait:

### 7.1 Acceptor interface bővítés
```dart
// B spec:
abstract class Acceptor {
  bool isAccepted(SolverScore currentScore, SolverScore newScore);
}

// C spec bővítés:
abstract class Acceptor {
  bool isAccepted(SolverScore currentScore, SolverScore newScore, Move move);
  void recordMove(Move move) {} // Tabu-nak kell
  void recordScore(SolverScore score) {} // Late Acceptance-nek kell
  void reset() {} // újraindításhoz
}
```

### 7.2 Move interface bővítés
```dart
// C spec bővítés:
abstract class Move {
  // ... B spec mezők ...
  bool isReverseOf(Move other); // Tabu Search-höz
}
```

### 7.3 SolverConfig bővítés
```dart
// C spec bővítések:
class SolverConfig {
  // ... B spec mezők ...

  // Acceptor
  final AcceptorType acceptorType; // + tabuSearch, lateAcceptance

  // Tabu Search params
  final int? tabuTenure;

  // Late Acceptance params
  final int? lateAcceptanceSize;

  // Move-ok
  final Set<MoveType> enabledMoves; // + pillar, multiDay

  // Heuristic
  final HeuristicType heuristicType; // + strongestFit, regretBased
}

enum AcceptorType { simulatedAnnealing, tabuSearch, lateAcceptance }
enum MoveType { change, swap, pillar, multiDay }
enum HeuristicType { firstFitDecreasing, weakestFit, combined, strongestFit, regretBased }
```

### 7.4 Motor beállítások UI bővítés
```
Solver Settings Screen (C spec bővítés):
  ├── Section: Acceptor
  │     ├── SegmentedButton: SA / Tabu / Late Acceptance
  │     ├── Ha SA: Slider - Start temperature, Cooling rate
  │     ├── Ha Tabu: Slider - Tabu tenure (5-50)
  │     └── Ha Late: Slider - History size (100-5000)
  │
  ├── Section: Move típusok
  │     ├── Checkbox: ChangeMove ✓
  │     ├── Checkbox: SwapMove ✓
  │     ├── Checkbox: PillarMove ✓       ← C spec
  │     └── Checkbox: MultiDayMove ✓     ← C spec
  │
  ├── Section: Construction Heuristic
  │     └── SegmentedButton: FFD / Weakest / Kombinált / Strongest / Regret
  │
  └── Section: Futás kontroll               ← C spec
        ├── Toggle: Szünet/Folytatás engedélyezés
        └── Toggle: Futás közbeni beállítás módosítás
```

---

## 8. Implementációs sorrend (C spec, B spec után)

### Fázis C1: Új acceptor-ok
1. Acceptor interface bővítés (`isReverseOf`, `recordMove`, `recordScore`)
2. Tabu Search implementáció (`tabu_search.dart`)
3. Late Acceptance implementáció (`late_acceptance.dart`)
4. Motor beállítások UI bővítés (acceptor params)

### Fázis C2: Új move típusok
5. Move interface bővítés (`isReverseOf`)
6. PillarMove implementáció + generálás (`pillar_move.dart`)
7. MultiDayMove implementáció + generálás (`multi_day_move.dart`)
8. Motor beállítások UI bővítés (move checkboxok)

### Fázis C3: Solver kontroll
9. SolverControl implementáció (`solver_control.dart`: pause/resume/restart)
10. Isolate kommunikáció bővítés (acceptor/move váltás futás közben)
11. Solver control panel UI (`solver_control_panel.dart`)

### Fázis C4: Haladó heuristic-ek
12. Strongest Fit implementáció (`strongest_fit.dart`)
13. Regret-based implementáció (`regret_based.dart`)
14. Motor beállítások UI bővítés (heuristic opciók)

### Fázis C5: Score vizualizáció
15. Score breakdown chart (`score_breakdown_chart.dart`)
16. Violation drill-down (`violation_drilldown.dart`)
17. Heatmap nézet (`solver_heatmap.dart`)
18. Score breakdown screen (`score_breakdown_screen.dart`)

---

## 9. Tesztelés (C spec)

- Unit tesztek: Tabu Search (tiltólista, aspiration criteria)
- Unit tesztek: Late Acceptance (history, elfogadás logika)
- Unit tesztek: PillarMove + MultiDayMove (execute + undo)
- Integration teszt: solver fut mindhárom acceptor-ral, eredmények összehasonlítása
- Performance teszt: PillarMove/MultiDayMove gyorsabban konvergál mint ChangeMove/SwapMove?
- UI teszt: pause/resume/restart nem veszít adatot
- UI teszt: score breakdown helyesen mutatja a sértéseket
