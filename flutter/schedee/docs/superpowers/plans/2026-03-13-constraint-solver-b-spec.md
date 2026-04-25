# Constraint Solver B Spec — Implementációs terv

> **[2026-03-24 UPDATE]** A yellow_day_avoidance constraint törölve. DayCard yellow típus megszűnt.

**Date:** 2026-03-13
**Depends on:** `2026-03-13-constraint-solver-engine-design.md`
**Status:** Draft

---

## Összefoglaló

A B spec a teljes működő constraint solver motor. Tartalmazza:
- Minden constraint típust
- Minden score számítás módot (teljes + delta, minden kombináció)
- Minden Construction Heuristic stratégiát (FFD, Weakest Fit, kombinált)
- Simulated Annealing acceptor
- ChangeMove + SwapMove
- Havi + napi mód
- Lock rendszer
- Preview mód
- Élő feedback
- Motor beállítások menü
- Szabálycsomagok
- Constraint varázsló

---

## Fájlstruktúra

```
lib/
  core/
    solver/
      ├── solver_manager.dart          — solver lifecycle (indít/leállít/preview)
      ├── solver_isolate.dart          — Dart isolate wrapper + kommunikáció
      ├── solver_config.dart           — minden beállítás (user customizable)
      ├── solver_result.dart           — eredmény + score + sértések
      │
      ├── solution/
      │     ├── solution.dart          — havi megoldás reprezentáció
      │     ├── solution_cloner.dart   — deep copy
      │     └── planning_entity.dart   — oszlop+worker assignment entitás
      │
      ├── score/
      │     ├── score.dart             — score modell (pozíció+csúszka alapú)
      │     ├── score_engine.dart      — abstract score engine
      │     ├── full_score_engine.dart  — teljes újraszámítás
      │     └── delta_score_engine.dart — delta-alapú számítás
      │
      ├── moves/
      │     ├── move.dart              — abstract move + undo
      │     ├── change_move.dart       — worker áthelyezés
      │     └── swap_move.dart         — két worker csere
      │
      ├── heuristic/
      │     ├── construction_heuristic.dart    — abstract
      │     ├── first_fit_decreasing.dart      — nehéz oszlopok először
      │     ├── weakest_fit.dart               — legkevésbé leterhelt worker
      │     └── combined_heuristic.dart        — FFD + Weakest Fit együtt
      │
      ├── acceptor/
      │     ├── acceptor.dart                  — abstract
      │     └── simulated_annealing.dart       — SA implementáció
      │
      ├── local_search/
      │     ├── local_search.dart              — fő keresési loop
      │     └── move_generator.dart            — move-ok generálása
      │
      └── termination/
            ├── termination.dart               — abstract
            ├── time_termination.dart           — időkorlát
            └── unimproved_termination.dart     — N move óta nem javult

    constraints/
      ├── constraint.dart              — abstract constraint
      ├── constraint_group.dart        — csoport (egyenrangú elemek)
      ├── constraint_list.dart         — flat lista kezelés (csoportok + egyediek)
      ├── constraint_weight.dart       — pozíció_súly × csúszka_intenzitás
      ├── rule_pack.dart               — szabálycsomag mentés/betöltés
      │
      ├── fixed/                       — nem változtatható típusok
      │     ├── mandatory_rest.dart            — kötelező pihenőidő
      │     ├── no_time_overlap.dart           — időbeli átfedés tiltás
      │     └── red_card_block.dart            — piros kártya blokkolás (régi vacation_block + sick_leave_block összevonva)
      │
      ├── work_time/                   — munkaidő constraint-ek
      │     ├── max_daily_hours.dart           — max napi műszakhossz
      │     ├── max_consecutive_days.dart      — max egymást követő napok
      │     ├── weekly_rest_guarantee.dart     — heti pihenőnap garancia
      │     ├── night_shift_monthly_limit.dart — éjszakás havi limit
      │     ├── night_to_morning_ban.dart      — éjszaka→reggel tiltás
      │     └── shift_sequence_ban.dart        — műszak sorrend tiltás
      │
      ├── distribution/                — elosztás constraint-ek
      │     ├── even_hours.dart                — egyenlő óraelosztás
      │     ├── even_overtime.dart             — egyenlő túlóraelosztás
      │     ├── weekend_fairness.dart          — hétvégi egyenlőség
      │     ├── skill_rotation_balance.dart    — skill rotáció egyensúly
      │     ├── weekly_hours_balance.dart      — heti óraszám egyensúly
      │     └── consecutive_weekend_off.dart   — egymást követő hétvége mentesség
      │
      ├── preference/                  — preferencia constraint-ek
      │     ├── green_day_preference.dart      — zöld nap preferencia
      │     ├── yellow_day_avoidance.dart      — sárga nap elkerülés
      │     └── shift_type_preference.dart     — műszak típus preferencia
      │
      ├── worker_relations/            — worker kapcsolatok
      │     ├── worker_pair_ban.dart           — párosítás tiltás
      │     ├── worker_pair_preference.dart    — párosítás preferencia
      │     ├── work_together.dart             — együtt dolgozás (N worker)
      │     └── minimum_workers.dart           — minimum létszám
      │
      ├── layout/                      — layout constraint-ek
      │     ├── user_skill_lock.dart           — user skill lock
      │     ├── user_worker_lock.dart          — user worker lock
      │     ├── column_continuity.dart         — oszlop folytonosság
      │     ├── tag_chain_continuation.dart    — tag lánc folytonosság
      │     ├── minimize_columns.dart          — minimális oszlopszám
      │     ├── orphan_column_penalty.dart     — árva oszlop büntetés
      │     └── column_gap_penalty.dart        — oszlop gap büntetés
      │
      ├── round_robin/                 — RR constraint-ek
      │     ├── rr_pattern.dart                — tag cserék
      │     └── rr_scope.dart                  — perSlot/perDay/perWeek
      │
      └── reoptimize/                  — napi újraoldás
            └── minimize_changes.dart          — minimális beavatkozás

  presentation/
    screens/
      ├── solver_settings_screen.dart          — motor beállítások menü
      ├── constraint_wizard_screen.dart        — constraint varázsló
      ├── constraint_list_screen.dart          — constraint lista kezelés
      ├── rule_pack_screen.dart                — szabálycsomagok
      └── solver_progress_screen.dart          — futás közbeni feedback
    widgets/
      ├── constraint_card.dart                 — egy constraint megjelenítése
      ├── constraint_group_card.dart           — csoport megjelenítése
      ├── constraint_slider.dart               — intenzitás csúszka
      ├── score_chart.dart                     — élő score grafikon
      ├── violation_list.dart                  — sértés lista
      └── preview_toggle.dart                  — preview mód toggle gomb
```

---

## Implementációs lépések

### 1. Alapmodellek

#### 1.1 Score modell
```dart
class SolverScore implements Comparable<SolverScore> {
  /// Constraint sértések listája, pozíció szerint rendezve
  /// Minden entry: (constraintId, pozícióSúly × csúszka × sértésszám)
  final Map<String, double> constraintScores;
  final double totalScore;

  bool isBetterThan(SolverScore other);
  SolverScore applyDelta(ScoreDelta delta);
}

class ScoreDelta {
  final Map<String, double> changes; // constraintId → score változás
}
```

#### 1.2 Solution modell
```dart
class Solution {
  final String monthKey; // "yyyy-MM"
  final Map<String, DaySolution> days; // dateKey → napi megoldás

  Solution deepCopy();
}

class DaySolution {
  final String dateKey;
  final List<SolverColumn> columns;
}

class SolverColumn {
  final String id;
  final List<SolverBlock> blocks;
  String? assignedWorkerId;
  final bool isSkillLocked;   // lock gomb aktív
  final bool isWorkerLocked;  // lock gomb aktív + volt worker
}

class SolverBlock {
  final String id;
  final String skillId;
  final String? roleId;
  final String? tagId;
  final int startMins;
  final int endMins;
  final String competencyId;
}
```

#### 1.3 Solver config
```dart
class SolverConfig {
  // Mód
  final SolverMode mode; // lite / full
  final SolverScope scope; // monthly / daily
  final int? timeLimitSeconds; // lite módban

  // Score
  final ScoreMode constructionScoreMode; // full / delta
  final ScoreMode localSearchScoreMode;  // full / delta

  // Heuristic
  final HeuristicType heuristicType; // ffd / weakestFit / combined

  // Acceptor
  final AcceptorType acceptorType; // simulatedAnnealing (B spec)

  // Move-ok
  final Set<MoveType> enabledMoves; // {change, swap}

  // Hatókör (napi módban)
  final String? targetDateKey; // melyik nap kiesése triggerelte
  final Set<String>? excludedWorkerIds; // beteg workerek
}

enum SolverMode { lite, full }
enum SolverScope { monthly, daily }
enum ScoreMode { full, delta }
enum HeuristicType { firstFitDecreasing, weakestFit, combined }
enum AcceptorType { simulatedAnnealing }
enum MoveType { change, swap }
```

### 2. Constraint rendszer

#### 2.1 Abstract constraint
```dart
abstract class Constraint {
  final String id;
  final String name;
  final String typeId;
  final ConstraintCategory category; // fixed / movable
  final double sliderIntensity; // 0.0 - 1.0
  final Map<String, dynamic> parameters;

  /// Teljes kiértékelés
  double evaluate(Solution solution, List<Worker> workers);

  /// Delta kiértékelés — csak az érintett részeket
  ScoreDelta evaluateDelta(Solution solution, List<Worker> workers, Move move);

  /// Mely workereket érinti ez a move
  Set<String> affectedWorkers(Move move);

  /// Mely napokat érinti ez a move
  Set<String> affectedDays(Move move);
}
```

#### 2.2 Constraint lista
```dart
class ConstraintList {
  final List<ConstraintListItem> items; // flat lista

  /// Pozíciós súly kiszámítása
  /// Felül = legnagyobb súly, lefelé csökken
  /// Csoporton belüli elemek azonos súlyt kapnak
  Map<String, double> calculatePositionWeights();

  /// Score kiszámítása: pozíció_súly × csúszka × sértések
  SolverScore evaluateAll(Solution solution, List<Worker> workers);

  /// Delta score
  ScoreDelta evaluateDelta(Solution solution, List<Worker> workers, Move move);
}

/// Egy elem a flat listában: vagy csoport, vagy egyedi
sealed class ConstraintListItem {}

class SingleConstraintItem extends ConstraintListItem {
  final Constraint constraint;
}

class ConstraintGroupItem extends ConstraintListItem {
  final String name;
  final List<Constraint> constraints; // egyenrangúak
}
```

#### 2.3 Szabálycsomagok
```dart
class RulePack {
  final String id;
  final String name;
  final List<ConstraintListItem> items; // teljes lista snapshot
  final SolverConfig solverConfig; // motor beállítások snapshot

  Map<String, dynamic> toJson();
  factory RulePack.fromJson(Map<String, dynamic> json);
}
```

### 3. Constraint implementációk (minden típus)

#### 3.1 Nem változtatható (fixed/) — mindig lista tetején

**MandatoryRest:**
```dart
class MandatoryRest extends Constraint {
  // Paraméterei: restHours, afterShiftIds, forWorkerIds
  // Evaluate: megnézi hogy a shift vége és a következő nap shift kezdete
  // között van-e legalább restHours óra
  // Delta: csak az érintett worker szomszédos napjait nézi
}
```

**NoTimeOverlap:**
```dart
class NoTimeOverlap extends Constraint {
  // Nincs paraméter
  // Evaluate: egy oszlopon belül átfedő blokkok (kivéve same tag/role)
  // Delta: csak az érintett oszlopot nézi
}
```

**RedCardBlock (régi VacationBlock + SickLeaveBlock összevonva):**
```dart
class RedCardBlock extends Constraint {
  // Nincs paraméter — bármely piros típusú DayCard triggereli
  // Evaluate: worker napjához piros DayCard van rendelve ÉS be van osztva → sértés (−∞)
  // A konkrét kártya típust (szabadság/táppénz/stb.) a DayCard.name határozza meg
  // Delta: csak az érintett worker + nap
  // Lásd: docs/superpowers/specs/2026-03-13-day-card-system-design.md
}
```

#### 3.2 Változtatható — munkaidő (work_time/)

**MaxDailyHours:**
```dart
class MaxDailyHours extends Constraint {
  // Paraméter: maxHours (pl. 12)
  // Evaluate: worker oszlopának teljes időtartama > maxHours → sértés
  // Delta: csak érintett worker + nap
}
```

**MaxConsecutiveDays:**
```dart
class MaxConsecutiveDays extends Constraint {
  // Paraméter: maxDays (pl. 5)
  // Evaluate: worker egymást követő beosztott napjai > maxDays → sértés
  // Delta: érintett worker, ±maxDays nap ablak
}
```

**WeeklyRestGuarantee:**
```dart
class WeeklyRestGuarantee extends Constraint {
  // Nincs extra paraméter
  // Evaluate: 7 napos csúszóablakban van-e legalább 1 pihenőnap
  // Delta: érintett worker, ±7 nap ablak
}
```

**NightShiftMonthlyLimit:**
```dart
class NightShiftMonthlyLimit extends Constraint {
  // Paraméterek: maxCount, nightSkillIds (melyek számítanak éjszakásnak)
  // Evaluate: worker havi éjszakás műszakjai > maxCount → sértés
  // Delta: érintett worker, egész hónap (de csak éjszakás skill-eket számolja)
}
```

**NightToMorningBan:**
```dart
class NightToMorningBan extends Constraint {
  // Paraméterek: nightSkillIds, morningSkillIds
  // Evaluate: worker éjszakás után másnap reggeli → sértés
  // Delta: érintett worker, szomszédos napok
}
```

**ShiftSequenceBan:**
```dart
class ShiftSequenceBan extends Constraint {
  // Paraméter: bannedPairs [(shiftTypeA, shiftTypeB), ...]
  // Evaluate: tiltott sorrend előfordul → sértés
  // Delta: érintett worker, szomszédos napok
}
```

#### 3.3 Változtatható — elosztás (distribution/)

**EvenHours:**
```dart
class EvenHours extends Constraint {
  // Nincs extra paraméter
  // Evaluate: workerek havi óraszámának szórása → minél kisebb, annál jobb
  // score = szórás × -1 × intenzitás
  // Delta: érintett workerek havi összegének újraszámítása
}
```

**EvenOvertime:**
```dart
class EvenOvertime extends Constraint {
  // Nincs extra paraméter
  // Evaluate: workerek túlóráinak szórása
  // Delta: érintett workerek túlóra összegének újraszámítása
}
```

**WeekendFairness:**
```dart
class WeekendFairness extends Constraint {
  // Nincs extra paraméter
  // Evaluate: workerek hétvégi műszakjainak szórása
  // Delta: érintett worker hétvégi számának újraszámítása
}
```

**SkillRotationBalance:**
```dart
class SkillRotationBalance extends Constraint {
  // Paraméter: targetSkillIds (mely skill-ekre vonatkozik)
  // Evaluate: worker-skill mátrix → mennyire egyenletes az eloszlás
  // Pl. Anna 10× Fektető, 2× Vizsgáló → nagy szórás → sértés
  // Delta: érintett worker skill-eloszlásának újraszámítása
}
```

**WeeklyHoursBalance:**
```dart
class WeeklyHoursBalance extends Constraint {
  // Nincs extra paraméter
  // Evaluate: worker heti óraszámainak szórása heteken belül
  // Delta: érintett worker érintett heteinek újraszámítása
}
```

**ConsecutiveWeekendOff:**
```dart
class ConsecutiveWeekendOff extends Constraint {
  // Paraméter: maxConsecutiveWeekends (pl. 2)
  // Evaluate: worker egymást követő hétvégéken dolgozik → sértés
  // Delta: érintett worker hétvége szomszédságának ellenőrzése
}
```

#### 3.4 Változtatható — preferencia (preference/)

**GreenDayPreference (kártyaspecifikus pontszámmal):**
```dart
class GreenDayPreference extends Constraint {
  // Paraméter: Map<String, double> cardScores — cardId → pontszám
  // Default: +20 minden zöld DayCard-hoz
  // Evaluate: worker napjához zöld DayCard van rendelve ÉS be van osztva
  //           → reward (az adott kártya pontszáma a cardScores map-ből)
  // Példa: "Szívesen dolgozik" → +20, "Szívesen túlórázik" → +10
  // Delta: érintett worker + nap
  // Constraint varázsló: zöld kártyák listája, mindegyikhez egyedi csúszka
  // Lásd: docs/superpowers/specs/2026-03-13-day-card-system-design.md
}
```

**YellowDayAvoidance (kártyaspecifikus pontszámmal):**
```dart
class YellowDayAvoidance extends Constraint {
  // Paraméter: Map<String, double> cardScores — cardId → pontszám
  // Default: −15 minden sárga DayCard-hoz
  // Evaluate: worker napjához sárga DayCard van rendelve ÉS be van osztva
  //           → penalty (az adott kártya pontszáma a cardScores map-ből)
  // Delta: érintett worker + nap
  // Constraint varázsló: sárga kártyák listája, mindegyikhez egyedi csúszka
  // Lásd: docs/superpowers/specs/2026-03-13-day-card-system-design.md
}
```

**ShiftTypePreference:**
```dart
class ShiftTypePreference extends Constraint {
  // Paraméterek: workerId, preferredShiftTypeIds
  // Evaluate: worker a preferált műszak típusban → reward
  // Delta: érintett worker + nap
}
```

#### 3.5 Változtatható — worker kapcsolatok (worker_relations/)

**WorkerPairBan:**
```dart
class WorkerPairBan extends Constraint {
  // Paraméter: workerIdA, workerIdB
  // Evaluate: mindketten be vannak osztva ugyanarra a napra → sértés
  // Delta: ha move érinti A-t vagy B-t, nézd a másik napi beosztását
}
```

**WorkerPairPreference:**
```dart
class WorkerPairPreference extends Constraint {
  // Paraméter: workerIdA, workerIdB
  // Evaluate: mindketten be vannak osztva ugyanarra a napra → reward
  // Delta: ha move érinti A-t vagy B-t
}
```

**WorkTogether:**
```dart
class WorkTogether extends Constraint {
  // Paraméter: workerIds (N worker)
  // Evaluate: hányan vannak jelen ugyanazon a napon → reward arányosan
  // Delta: ha move érinti bármelyiküket
}
```

**MinimumWorkers:**
```dart
class MinimumWorkers extends Constraint {
  // Paraméterek: minCount, scope (nap/shift)
  // Evaluate: napon/shift-en kevesebb worker mint minCount → sértés
  // Delta: érintett nap worker számának újraszámítása
}
```

#### 3.6 Változtatható — layout (layout/)

**UserSkillLock:**
```dart
class UserSkillLock extends Constraint {
  // Nincs extra paraméter
  // Evaluate: nem lockolt oszlop skill elrendezése eltér az eredetitől → penalty
  // Delta: érintett oszlop összehasonlítása az eredetivel
}
```

**UserWorkerLock:**
```dart
class UserWorkerLock extends Constraint {
  // Nincs extra paraméter
  // Evaluate: nem lockolt oszlop worker-e eltér az eredetitől → penalty
  // Delta: érintett oszlop worker összehasonlítása
}
```

**ColumnContinuity:**
```dart
class ColumnContinuity extends Constraint {
  // Nincs extra paraméter
  // Evaluate: oszlopon belüli gap-ek összege percben → penalty
  // Delta: érintett oszlop gap-jeinek újraszámítása
}
```

**TagChainContinuation:**
```dart
class TagChainContinuation extends Constraint {
  // Nincs extra paraméter
  // Evaluate: tag lánc megszakad az oszlopon belül → penalty
  // Delta: érintett oszlop tag láncának ellenőrzése
}
```

**MinimizeColumns:**
```dart
class MinimizeColumns extends Constraint {
  // Nincs extra paraméter
  // Evaluate: oszlopok száma → minél kevesebb annál jobb
  // Delta: ha move üres oszlopot hoz létre vagy szüntet meg
}
```

**OrphanColumnPenalty:**
```dart
class OrphanColumnPenalty extends Constraint {
  // Nincs extra paraméter
  // Evaluate: 1 block-os oszlop ami beolvasztható másikba → penalty
  // Delta: érintett oszlop block számának ellenőrzése
}
```

**ColumnGapPenalty:**
```dart
class ColumnGapPenalty extends Constraint {
  // Nincs extra paraméter
  // Evaluate: oszlopon belüli üresjárat percben → penalty
  // Delta: érintett oszlop gap-jeinek újraszámítása
}
```

#### 3.7 Változtatható — round robin (round_robin/)

**RRPattern:**
```dart
class RRPattern extends Constraint {
  // Paraméter: participatingTagIds, mode (perSlot/perDay/perWeek)
  // Evaluate: az adott napon a tagek a helyes rotációs pozícióban vannak-e
  // perSlot: slot határon belül helyes-e a csere
  // perDay: napi szinten helyes-e a rotáció
  // perWeek: heti szinten helyes-e
  // Delta: érintett nap tag pozícióinak ellenőrzése
}
```

#### 3.8 Változtatható — napi újraoldás (reoptimize/)

**MinimizeChanges:**
```dart
class MinimizeChanges extends Constraint {
  // Nincs extra paraméter
  // Evaluate: hány oszlopban változott a worker az eredetihez képest → penalty/változás
  // Delta: érintett oszlop összehasonlítása az eredetivel
}
```

### 4. Score engine

#### 4.1 Abstract
```dart
abstract class ScoreEngine {
  SolverScore calculateFull(Solution solution, List<Worker> workers, ConstraintList constraints);
  SolverScore applyMove(Solution solution, List<Worker> workers, ConstraintList constraints, Move move, SolverScore currentScore);
}
```

#### 4.2 Full score engine
```dart
class FullScoreEngine extends ScoreEngine {
  @override
  SolverScore calculateFull(...) {
    // Végigmegy minden constraint-en, minden napra, minden workerre
    // Összegzi a score-okat
  }

  @override
  SolverScore applyMove(...) {
    // Move végrehajtása
    // Teljes újraszámítás calculateFull()-lal
    // Ha visszavonás → undo move + újraszámítás
  }
}
```

#### 4.3 Delta score engine
```dart
class DeltaScoreEngine extends ScoreEngine {
  @override
  SolverScore calculateFull(...) {
    // Ugyanaz mint FullScoreEngine (első számításhoz kell)
  }

  @override
  SolverScore applyMove(...) {
    // Move-ból meghatározza: affectedWorkers + affectedDays
    // Csak érintett constraint-eket értékeli újra
    // ScoreDelta-t alkalmazza a currentScore-ra
  }
}
```

### 5. Move rendszer

#### 5.1 Abstract move
```dart
abstract class Move {
  bool isDoable(Solution solution);
  Move execute(Solution solution); // végrehajtás, visszaadja az undo move-ot
  Set<String> affectedWorkerIds();
  Set<String> affectedDateKeys();
}
```

#### 5.2 ChangeMove
```dart
class ChangeMove extends Move {
  final String dateKey;
  final String columnId;
  final String? newWorkerId; // null = unassign

  @override
  Move execute(Solution solution) {
    final oldWorkerId = solution.days[dateKey]!.columns
        .firstWhere((c) => c.id == columnId).assignedWorkerId;
    // Beállítja az új worker-t
    return ChangeMove(dateKey: dateKey, columnId: columnId, newWorkerId: oldWorkerId);
  }
}
```

#### 5.3 SwapMove
```dart
class SwapMove extends Move {
  final String dateKeyA;
  final String columnIdA;
  final String dateKeyB;
  final String columnIdB;

  @override
  Move execute(Solution solution) {
    // A két oszlop worker-jét megcseréli
    return SwapMove(dateKeyA: dateKeyB, columnIdA: columnIdB,
                    dateKeyB: dateKeyA, columnIdB: columnIdA);
  }
}
```

#### 5.4 Move generator
```dart
class MoveGenerator {
  final Set<MoveType> enabledMoves;

  /// Az összes lehetséges move generálása az adott solution-re
  Iterable<Move> generateMoves(Solution solution, List<Worker> workers) sync* {
    if (enabledMoves.contains(MoveType.change)) {
      yield* _generateChangeMoves(solution, workers);
    }
    if (enabledMoves.contains(MoveType.swap)) {
      yield* _generateSwapMoves(solution, workers);
    }
  }
}
```

### 6. Construction Heuristic

#### 6.1 Abstract
```dart
abstract class ConstructionHeuristic {
  Solution build(
    Map<String, List<String>> dayUnitIds, // dateKey → unitId-k
    List<Worker> workers,
    ConstraintList constraints,
    ScoreEngine scoreEngine,
    Map<String, List<SolverColumn>> lockedColumns, // lockolt oszlopok
  );
}
```

#### 6.2 First Fit Decreasing
```dart
class FirstFitDecreasing extends ConstructionHeuristic {
  @override
  Solution build(...) {
    // 1. Minden napra: unit-okból oszlopok felépítése (tag-aware greedy)
    //    — lockolt oszlopok érintetlenül átvéve
    // 2. Oszlopok rendezése: kevés kompetens worker → először
    // 3. Minden oszlophoz: első kompetens worker berakása
  }
}
```

#### 6.3 Weakest Fit
```dart
class WeakestFit extends ConstructionHeuristic {
  @override
  Solution build(...) {
    // 1. Oszlopok felépítése (mint FFD)
    // 2. Minden oszlophoz: legkevésbé leterhelt kompetens worker
    //    — leterheltség = eddig beosztott órák összege
  }
}
```

#### 6.4 Combined
```dart
class CombinedHeuristic extends ConstructionHeuristic {
  @override
  Solution build(...) {
    // 1. Oszlopok rendezése: kevés kompetens worker → először (FFD)
    // 2. Worker választás: legkevésbé leterhelt (Weakest Fit)
    // FFD + Weakest Fit együtt
  }
}
```

### 7. Local Search

#### 7.1 Fő loop
```dart
class LocalSearch {
  final MoveGenerator moveGenerator;
  final ScoreEngine scoreEngine;
  final Acceptor acceptor;
  final Termination termination;
  final SolutionCloner cloner;

  Solution run(
    Solution initialSolution,
    SolverScore initialScore,
    List<Worker> workers,
    ConstraintList constraints,
    void Function(SolverProgress) onProgress, // callback UI-nak
  ) {
    var currentSolution = initialSolution;
    var currentScore = initialScore;
    var bestSolution = cloner.deepCopy(currentSolution);
    var bestScore = currentScore;

    while (!termination.shouldStop()) {
      for (final move in moveGenerator.generateMoves(currentSolution, workers)) {
        if (!move.isDoable(currentSolution)) continue;

        // Move végrehajtás
        final undoMove = move.execute(currentSolution);
        final newScore = scoreEngine.applyMove(
          currentSolution, workers, constraints, move, currentScore);

        if (acceptor.isAccepted(currentScore, newScore)) {
          currentScore = newScore;

          // Legjobb megjegyzése
          if (newScore.isBetterThan(bestScore)) {
            bestSolution = cloner.deepCopy(currentSolution);
            bestScore = newScore;
            onProgress(SolverProgress(bestScore: bestScore, ...));
          }
        } else {
          // Visszavonás
          undoMove.execute(currentSolution);
        }
      }
    }

    return bestSolution;
  }
}
```

#### 7.2 Simulated Annealing acceptor
```dart
class SimulatedAnnealingAcceptor extends Acceptor {
  final double startTemperature;
  final double coolingRate;
  double _currentTemperature;

  @override
  bool isAccepted(SolverScore currentScore, SolverScore newScore) {
    if (newScore.isBetterThan(currentScore)) return true;

    // Rosszabb score elfogadási valószínűsége
    final delta = currentScore.totalScore - newScore.totalScore;
    final probability = exp(-delta / _currentTemperature);
    _currentTemperature *= coolingRate;

    return Random().nextDouble() < probability;
  }
}
```

### 8. Solver Manager + Isolate

#### 8.1 Solver Manager
```dart
class SolverManager {
  Isolate? _isolate;
  SendPort? _sendPort;
  Solution? _previewSolution;
  Solution? _originalSolution;

  /// Solver indítás
  Future<void> start(SolverConfig config, ConstraintList constraints) async {
    _originalSolution = _buildSolutionFromDatabase();
    _isolate = await Isolate.spawn(_solverEntry, ...);
  }

  /// Solver leállítás (teljes módban user nyomja)
  void stop() { _sendPort?.send('stop'); }

  /// Preview megoldás lekérése
  Solution? get previewSolution => _previewSolution;

  /// Eredeti megoldás (toggle-hoz)
  Solution? get originalSolution => _originalSolution;

  /// Preview elfogadása → beírás adatbázisba
  Future<void> acceptPreview() async {
    // _previewSolution → AppDatabase DaySchedule-ök
  }

  /// Preview elvetése
  void rejectPreview() {
    _previewSolution = null;
    _originalSolution = null;
  }
}
```

#### 8.2 Isolate kommunikáció
```dart
/// Isolate → UI üzenetek
class SolverProgress {
  final SolverScore bestScore;
  final int movesEvaluated;
  final Duration elapsed;
  final Map<String, int> violationCounts; // constraintId → sértések száma
}

class SolverComplete {
  final Solution bestSolution;
  final SolverScore bestScore;
  final List<ConstraintViolation> violations;
  final Duration totalTime;
  final int totalMovesEvaluated;
}

class ConstraintViolation {
  final String constraintId;
  final String constraintName;
  final String description; // "Béla, Hétfő-Péntek (5 nap, max 4)"
  final double penaltyAmount;
  final List<String> affectedWorkerIds;
  final List<String> affectedDateKeys;
}
```

### 9. Preview mód

#### 9.1 Preview Manager
```dart
class PreviewManager extends ChangeNotifier {
  bool _isPreviewActive = false;
  bool _showingProposed = true;
  Solution? _proposedSolution;
  Solution? _originalSolution;

  /// Toggle: jelenlegi ↔ javasolt
  void toggle() {
    _showingProposed = !_showingProposed;
    notifyListeners();
  }

  /// Aktív solution (amit a view-ok renderelnek)
  Solution? get activeSolution =>
    _showingProposed ? _proposedSolution : _originalSolution;

  /// Preview-ban szerkesztés
  void editProposed(void Function(Solution) editor) {
    editor(_proposedSolution!);
    notifyListeners();
  }

  /// Elfogadás
  Future<void> accept() async {
    await AppDatabase.instance.applySolution(_proposedSolution!);
    _isPreviewActive = false;
    notifyListeners();
  }

  /// Elvetés
  void reject() {
    _proposedSolution = null;
    _originalSolution = null;
    _isPreviewActive = false;
    notifyListeners();
  }
}
```

### 10. Constraint varázsló

#### 10.1 Constraint típus registry
```dart
class ConstraintTypeRegistry {
  static final types = <ConstraintType>[
    // Nem változtatható
    ConstraintType(id: 'mandatory_rest', name: 'Kötelező pihenőidő',
      category: ConstraintCategory.fixed,
      parameterDefs: [ParamDef.hours('restHours'), ParamDef.shiftSelect('afterShifts'), ParamDef.workerSelect('forWorkers')],
      factory: (params) => MandatoryRest(params)),
    ConstraintType(id: 'no_time_overlap', name: 'Időbeli átfedés tiltás', ...),
    ConstraintType(id: 'vacation_block', name: 'Szabadság blokkolás', ...),
    ConstraintType(id: 'sick_leave_block', name: 'Táppénz blokkolás', ...),

    // Munkaidő
    ConstraintType(id: 'max_daily_hours', name: 'Max napi műszakhossz', ...),
    ConstraintType(id: 'max_consecutive_days', name: 'Max egymást követő napok', ...),
    // ... stb minden típus
  ];
}
```

#### 10.2 Varázsló flow
```
1. FAB gomb → varázsló megnyílik
2. Típus kiválasztás (kategóriánként csoportosítva)
3. Típusnak megfelelő paraméter beállítás
4. Hatály: mely workerekre / shift-ekre / napokra terjed ki
5. Csúszka: intenzitás beállítás
6. Mentés → constraint megjelenik a listában
```

### 11. Motor beállítások UI

#### UI elhelyezés

- **Engine beállítások** → **Header Card fogaskerék dropdown** (solver motor konfigurálás)
- **Constraint szabályok** → **Expanded Bottom Card automatizálás szekció** (constraint lista, varázsló, szabálycsomagok)

#### Engine beállítások (Header Card → fogaskerék dropdown)

```
Solver Settings (fogaskerék dropdown):
  ├── Section: Mód
  │     ├── SegmentedButton: Lite / Teljes
  │     └── Slider: Időkorlát (5-60 mp, ha lite)
  │
  ├── Section: Score számítás
  │     ├── Toggle: Construction Heuristic — Teljes / Delta
  │     └── Toggle: Local Search — Teljes / Delta
  │
  ├── Section: Construction Heuristic
  │     └── SegmentedButton: FFD / Weakest Fit / Kombinált
  │
  ├── Section: Acceptor
  │     └── SegmentedButton: Simulated Annealing (B spec-ben csak ez)
  │
  ├── Section: Move típusok
  │     ├── Checkbox: ChangeMove ✓
  │     └── Checkbox: SwapMove ✓
  │
  └── Section: Hatókör
        └── SegmentedButton: Havi / Napi
```

#### Constraint szabályok (Expanded Bottom Card → automatizálás szekció)

```
Automatizálás szekció:
  ├── Constraint lista (flat lista, drag-and-drop rendezés)
  │     ├── Csoportok + egyedi constraint-ek vegyesen
  │     ├── Minden elemhez: csúszka (intenzitás)
  │     └── Nem változtatható típusok: fix pozíció felül
  ├── FAB gomb → Constraint varázsló megnyitása
  ├── Szabálycsomagok:
  │     ├── Button: Mentés
  │     ├── Button: Betöltés
  │     └── Lista: mentett csomagok
  └── Solver indítás gomb
```

### 12. Solver futás közbeni feedback UI

```
Solver Progress Screen (overlay):
  ├── Score grafikon (élő, időben)
  ├── Constraint sértések csoportonként:
  │     "Kötelező": 0 sértés ✓
  │     "Pihenőidő": 2 sértés ↓
  │     "Elosztás": 5 sértés ↓
  ├── Infó sor: "12 mp | 84.000 move kipróbálva"
  ├── Button: "Leállítás" (teljes módban)
  └── Automatikus befejezés (lite módban): progress bar
```

### 13. Adatbázis integráció

```dart
// AppDatabase bővítések:

/// Constraint-ek perzisztálása
Map<String, dynamic> _constraints; // Hive key: 'db_constraints'
Map<String, dynamic> _constraintList; // Hive key: 'db_constraint_list'
Map<String, dynamic> _rulePacks; // Hive key: 'db_rule_packs'
Map<String, dynamic> _solverConfig; // Hive key: 'db_solver_config'

/// DayCard definíciók
List<DayCard> _dayCards; // Hive key: 'db_day_cards'

/// Worker kártya óraértékek (csak piros kártyáknál)
Map<String, Map<String, double>> _workerCardConfigs;
// workerId → { cardId → hours }
// Hive key: 'db_worker_card_configs'

/// Worker napi kártya hozzárendelések
Map<String, Map<String, String>> _workerDayCards;
// workerId → { dateKey → cardId }
// Hive key: 'db_worker_day_cards'
// Lásd: docs/superpowers/specs/2026-03-13-day-card-system-design.md

/// Solver eredmény → DaySchedule konverzió
Future<void> applySolution(Solution solution);

/// DaySchedule → Solution konverzió (solver input)
Solution buildSolutionFromSchedules(String monthKey);
```

---

## Implementációs sorrend

### Fázis 1: Alapok
1. Score modell (`score.dart`)
2. Solution modell (`solution.dart`, `solution_cloner.dart`, `planning_entity.dart`)
3. Move rendszer (`move.dart`, `change_move.dart`, `swap_move.dart`)
4. Solver config (`solver_config.dart`)

### Fázis 2: Constraint rendszer
5. Abstract constraint (`constraint.dart`)
6. Constraint lista + csoport (`constraint_list.dart`, `constraint_group.dart`, `constraint_weight.dart`)
7. Nem változtatható constraint-ek (3 db: `mandatory_rest`, `no_time_overlap`, `red_card_block`)
8. Változtatható constraint-ek (26 db, kategóriánként) — GreenDayPreference és YellowDayAvoidance kártyaspecifikus pontszámmal
9. Szabálycsomagok (`rule_pack.dart`)

### Fázis 3: Score engine
10. Full score engine (`full_score_engine.dart`)
11. Delta score engine (`delta_score_engine.dart`)

### Fázis 4: Solver fázisok
12. Construction Heuristic-ek (3 db: `first_fit_decreasing`, `weakest_fit`, `combined_heuristic`)
13. Simulated Annealing acceptor (`simulated_annealing.dart`)
14. Move generator (`move_generator.dart`)
15. Local Search loop (`local_search.dart`)
16. Termination-ök (`time_termination.dart`, `unimproved_termination.dart`)

### Fázis 5: Isolate + Manager
17. Solver isolate (`solver_isolate.dart`)
18. Solver manager (`solver_manager.dart`)
19. Preview manager integráció
20. AppDatabase bővítés (solution konverzió, constraint perzisztálás)

### Fázis 6: UI
21. Constraint varázsló (`constraint_wizard_screen.dart`)
22. Constraint lista UI (`constraint_list_screen.dart`, drag-and-drop rendezés)
23. Motor beállítások (`solver_settings_screen.dart`)
24. Solver progress overlay (`solver_progress_screen.dart`, score grafikon)
25. Preview toggle gomb (`preview_toggle.dart`)
26. Sértés lista (`violation_list.dart`)
27. Szabálycsomagok UI (`rule_pack_screen.dart`)

### Fázis 7: Day Card rendszer
28. DayCard modell + DayCardType enum
29. WorkerCardConfig (per-worker óraérték piros kártyákhoz) + DB
30. WorkerDayCard (napi hozzárendelések) + DB
31. Kártya kezelés UI (Header Card dropdown → "Nap kártyák" szekció)
32. Worker beállítások bővítés (AddWorker/EditWorker → "Kártya órák" szekció)
33. Worker mini naptár: card strip + festés mód
34. List mode vizualizáció (színes badge)
// Részletes spec: docs/superpowers/specs/2026-03-13-day-card-system-design.md

---

## Tesztelés

Minden fázishoz:
- Unit tesztek a constraint kiértékelésekhez
- Unit tesztek a move-okhoz (execute + undo)
- Unit tesztek a score engine-ekhez (full vs delta azonos eredményt ad)
- Integration teszt: solver végigfut egy kis problémán (5 nap, 3 worker)
- Performance teszt: solver 10 mp-en belül elfogadható eredményt ad 25 nap, 10 worker-re
