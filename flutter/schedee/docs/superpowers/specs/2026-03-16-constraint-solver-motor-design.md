# Constraint Solver Motor — Teljes Design Spec

> **[2026-03-24 UPDATE]** A yellow_day_avoidance constraint törölve, a fájl nem létezik. DayCard rendszer: 2 típus (green/red), yellow megszűnt. Preference kategória: 2 constraint (green_day_preference, shift_type_preference).

**Dátum:** 2026-03-16
**Alapul szolgál:** B Spec, C Spec, Engine Design, Constraint Rules, OptaPlanner architektúra
**Státusz:** Approved
**Megjegyzés:** Ez a spec supersedes a B Spec, C Spec és Engine Design interfész definícióit. Az itt definiált interfészek az irányadóak.

---

## 1. Architektúra összefoglaló

**Strategy Pattern Engine** — minden komponens cserélhető strategy, bármilyen kombinációban összerakható a settings menüből.

```
SolverEngine
├── config: SolverConfig
├── constructionHeuristic: IHeuristic
├── acceptor: IAcceptor
├── moveSelector: IMoveSelector (UnionMoveSelector, súlyozott)
├── forager: IForager (acceptedCountLimit, best-of-N)
├── scoreEngine: IScoreEngine (Full / Delta)
├── termination: ITermination (Time / Step / Score / Manual / Composite)
└── constraints: List<Constraint> (flat lista, plugin rendszer)
```

**Wrapper approach:** A solver saját modelleket használ (SolverColumn, SolverBlock) — nem nyúl az UI modellekhez. Konverzió: `DaySchedule ↔ SolverSolution`.

**Isolate:** A solver Dart Isolate-ban fut. SendPort/ReceivePort kommunikáció. Teljes élő feedback (score + violations + solution + state).

---

## 2. Fájlstruktúra

```
lib/core/solver/                              (58 fájl)
├── engine/
│   ├── solver_engine.dart                    — fő loop (Isolate-ban fut)
│   ├── solver_isolate.dart                   — Isolate spawn/kommunikáció
│   ├── solver_controller.dart                — UI-oldali ChangeNotifier
│   └── solver_state.dart                     — enum-ok
│
├── config/
│   ├── solver_config.dart                    — PODO minden beállítással
│   ├── solver_defaults.dart                  — default értékek
│   └── rule_pack.dart                        — mentett constraint set-ek
│
├── solution/
│   ├── solver_solution.dart                  — SolverSolution + DaySolution
│   ├── solver_column.dart                    — SolverColumn + shadow vars
│   ├── solver_block.dart                     — SolverBlock + competency
│   ├── solution_converter.dart               — DaySchedule ↔ Solver konverzió
│   └── solution_cloner.dart                  — deep copy
│
├── score/
│   ├── score.dart                            — Score + ScoreBreakdown + Violation
│   ├── score_engine.dart                     — IScoreEngine interfész
│   ├── full_score_engine.dart
│   └── delta_score_engine.dart
│
├── moves/
│   ├── move.dart                             — IMove interfész
│   ├── change_move.dart
│   ├── swap_move.dart
│   ├── pillar_move.dart
│   ├── multi_day_move.dart
│   ├── move_selector.dart                    — IMoveSelector interfész
│   └── union_move_selector.dart
│
├── heuristic/
│   ├── heuristic.dart                        — IHeuristic interfész
│   ├── first_fit_decreasing.dart
│   ├── weakest_fit.dart
│   ├── strongest_fit.dart
│   ├── regret_based.dart
│   └── combined_heuristic.dart
│
├── acceptor/
│   ├── acceptor.dart                         — IAcceptor interfész
│   ├── hill_climbing.dart
│   ├── simulated_annealing.dart
│   ├── tabu_search.dart
│   ├── late_acceptance.dart
│   └── great_deluge.dart
│
├── forager/
│   ├── forager.dart                          — IForager interfész
│   └── default_forager.dart
│
├── termination/
│   ├── termination.dart                      — ITermination interfész
│   ├── time_termination.dart
│   ├── step_termination.dart
│   ├── score_termination.dart
│   ├── manual_termination.dart
│   └── composite_termination.dart
│
├── constraints/
│   ├── constraint.dart                       — abstract base class
│   ├── constraint_definition.dart            — metadata + ParameterDef
│   ├── constraint_registry.dart              — register/create/fromJson
│   ├── constraint_list.dart                  — rendezés, slider, rule pack
│   ├── constraint_helpers.dart               — shared util functions
│   ├── register_all.dart                     — EGY HELYEN regisztrál mindent
│   ├── fixed/
│   │   ├── mandatory_rest.dart
│   │   ├── no_time_overlap.dart
│   │   └── red_card_block.dart           — szabadság + betegség (bármely piros DayCard)
│   ├── work_time/
│   │   ├── max_daily_hours.dart
│   │   ├── max_consecutive_days.dart
│   │   ├── weekly_rest_guarantee.dart
│   │   ├── night_shift_monthly_limit.dart
│   │   ├── night_to_morning_ban.dart
│   │   ├── shift_sequence_ban.dart
│   │   └── max_overtime.dart
│   ├── distribution/
│   │   ├── even_hours.dart
│   │   ├── even_overtime.dart
│   │   ├── global_overtime_limit.dart
│   │   ├── weekend_fairness.dart
│   │   ├── skill_rotation_balance.dart
│   │   ├── weekly_hours_balance.dart
│   │   └── consecutive_weekend_off.dart
│   ├── preference/
│   │   ├── green_day_preference.dart
│   │   ├── yellow_day_avoidance.dart
│   │   └── shift_type_preference.dart
│   ├── worker_relations/
│   │   ├── worker_pair_ban.dart
│   │   ├── worker_pair_preference.dart
│   │   ├── work_together.dart
│   │   └── minimum_workers.dart
│   ├── layout/
│   │   ├── user_skill_lock.dart
│   │   ├── user_worker_lock.dart
│   │   ├── column_continuity.dart
│   │   ├── tag_chain_continuation.dart
│   │   ├── minimize_columns.dart
│   │   ├── orphan_column_penalty.dart
│   │   └── column_gap_penalty.dart
│   ├── round_robin/
│   │   ├── rr_pattern.dart
│   │   └── rr_scope.dart
│   └── reoptimize/
│       └── minimize_changes.dart
│
└── preview/
    ├── preview_manager.dart                  — current vs proposed + accept/reject
    └── preview_state.dart                    — diff tracking
```

---

## 3. Core Modellek

### SolverConfig

```dart
class SolverConfig {
  // Mód
  final SolverMode mode;                    // monthly / daily
  final String? targetMonth;                // "2026-03"
  final String? targetDate;                 // "2026-03-16"
  final List<String> excludedWorkerIds;

  // Termination
  final TerminationType terminationType;
  final int timeLimitSeconds;               // default: 30
  final int stepCountLimit;                 // default: 10000
  final double scoreLimitTarget;            // default: 0.0

  // Construction Heuristic
  final HeuristicType heuristicType;        // ffd / weakestFit / strongestFit / regretBased / combined
  final ScoreCalcMode heuristicScoreMode;

  // Local Search
  final AcceptorType acceptorType;          // hillClimbing / sa / tabu / lateAcceptance / greatDeluge
  final ScoreCalcMode searchScoreMode;

  // Acceptor paraméterek
  final double saStartTemp;                 // default: 1.0
  final double saCoolingRate;               // default: 0.999
  final int tabuSize;                       // default: 7
  final bool tabuAspiration;                // default: true
  final int lateAcceptanceSize;             // default: 400
  final double greatDelugeRainSpeed;        // default: 0.01

  // Move selector
  final Map<MoveType, double> moveWeights;
  final Set<MoveType> enabledMoves;

  // Forager
  final int acceptedCountLimit;             // default: 800
  final ForagerStrategy foragerStrategy;    // bestOfAccepted / firstAccepted

  // Reprodukálhatóság
  final int? randomSeed;

  // Feedback
  final int feedbackIntervalMs;             // default: 250
  final FeedbackLevel feedbackLevel;        // minimal / detailed / full
}
```

### SolverColumn + SolverBlock (Wrapper modellek)

```dart
class SolverBlock {
  final String id;
  final String? skillId, roleId, tagId;
  final String name;                       // megjelenítéshez (writeback-nél is kell)
  final int startMins, endMins;
  final int colorSlot;                     // writeback-hez megőrizzük
  final String entityType;                 // "skill" / "role"
  final int sourceDropIndex;               // writeback-hez megőrizzük
  final Set<String> requiredCompetencyIds; // denormalizált: Skill → competencyIds lookup
  int get durationMins => endMins - startMins;
}

class SolverColumn {
  final String id, dayKey;
  final List<SolverBlock> blocks;
  String? assignedWorkerId;          // mutable — solver változtatja
  final String? parentShiftId;
  final String name;                 // writeback-hez megőrizzük
  final int? customColorSlot;       // writeback-hez
  final int sourceDropIndex;        // writeback-hez
  final bool skillLocked;
  bool workerLocked;

  // Shadow variables (auto-frissül recalcShadows()-ban)
  int totalMins = 0;
  int blockCount = 0;
  Set<String> skillIds = {};
  Set<String> tagIds = {};

  void recalcShadows() { ... }
}

// Lock konverzió (SolutionConverter-ben):
// skillLocked = column.locked
// workerLocked = column.locked && column.assignedWorkerId != null
```

### Score

```dart
class Score {
  final Map<String, double> constraintScores;  // constraintId → score
  final double total;                           // Σ (negatív = penalty)
  bool isBetterThan(Score other) => total > other.total;
}
```

### Isolate kommunikáció

```dart
// UI → Isolate
class SolverCommand { type: start/pause/resume/stop/updateConfig }

// Isolate → UI
class SolverFeedback {
  state, currentScore, bestScore, breakdown,
  bestSolution,     // teljes élő solution
  elapsedMs, movesEvaluated, movesAccepted, stepCount
}

// Solver indításhoz
class SolverInput {
  initialSolution, workers, skills, tags, roles, shifts,
  rrConstraints, skillTagMap, skillRoleMap, skillShiftMap,
  roleShiftMap, workerTeamMap, workerDayCards, workerCardConfigs,
  dayCards, constraints, config
}
```

---

## 4. Interfészek

### IHeuristic
```dart
SolverSolution build(SolverSolution initial, SolverInput input, IScoreEngine scoreEngine, Random random);
```
Implementációk: FFD, WeakestFit, StrongestFit, RegretBased, Combined

### IAcceptor
```dart
bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random);
void recordMove(IMove move, Score scoreAfter);
void recordScore(Score score);
void reset();
void stepEnded(int stepIndex, int totalSteps);
```
Implementációk: HillClimbing, SimulatedAnnealing, TabuSearch, LateAcceptance, GreatDeluge

### IMove
```dart
void execute(SolverSolution solution);
void undo(SolverSolution solution);
bool isReverseOf(IMove other);
bool isDoable(SolverSolution solution);
Set<String> get affectedWorkerIds;
Set<String> get affectedDayKeys;
```
Implementációk: ChangeMove, SwapMove, PillarMove, MultiDayMove

### IMoveSelector
```dart
Iterable<IMove> generateMoves(SolverSolution solution, SolverInput input, Random random);
```
UnionMoveSelector: súlyozott random kiválasztás a selector-ok között

### IForager
```dart
IMove? selectMove(candidates, solution, scoreEngine, acceptor, currentScore, bestScore, random);
```
DefaultForager algoritmus:
1. A generált move-ok közül sorban halad
2. Minden doable move-ot execute → score → undo ciklussal értékel
3. Ha az acceptor elfogadja: eltárolja mint jelölt
4. `bestOfAccepted`: összegyűjti az összes elfogadottat, a legjobb score-út adja vissza
5. `firstAccepted`: az első elfogadott move-ot azonnal visszaadja
6. `acceptedCountLimit` (default: 800): max ennyi elfogadott move után leáll (nem az összes generáltat próbálja)
7. Tabu-aware: ha az acceptor TabuSearch, a tabu listán lévő move-okat kihagyja (kivéve aspiration: ha jobb a global best-nél)

### IScoreEngine
```dart
Score calculateFull(SolverSolution solution, SolverInput input);
Score calculateDelta(SolverSolution solution, SolverInput input, IMove lastMove, Score previousScore);
ScoreBreakdown getBreakdown(SolverSolution solution, SolverInput input);
```
FullScoreEngine: minden constraint újraszámolás
DeltaScoreEngine: csak érintett constraint-ek (affectedWorkerIds, affectedDayKeys)

### ITermination
```dart
bool shouldTerminate(TerminationContext context);
```
Time, StepCount, ScoreLimit, Manual, Composite (OR)

---

## 5. Solver Engine Lifecycle

```
1. SolverController.start(input)
2. SolverIsolate.spawn(input, config)
3. Isolate-ban: SolverEngine._buildStrategies()
4. Phase 1: IHeuristic.build() → kezdő solution
5. Phase 2: Local Search loop:
   a. MoveSelector.generateMoves()
   b. Forager.selectMove() (execute → score → undo, N-szer)
   c. Best move execute + shadow update
   d. Acceptor.recordMove() + recordScore() + stepEnded()
   e. Best solution tracking (deepCopy ha javult)
   f. Feedback küldés (feedbackIntervalMs)
   g. Termination check + command check (pause/stop)
6. Completed → final feedback bestSolution-nel
7. PreviewManager.setProposal(bestSolution)
8. FAB megjelenik: Accept / Reject
9. Accept → SolutionConverter.writeToDB()
```

---

## 6. Scoring rendszer (Schedee-specifikus)

### 6.1 Score formula

```
Total score = Σ penalties (negatív) + Σ rewards (pozitív)

Penalty: -position_weight × violation_count
Reward:  +position_weight × satisfaction_count

position_weight = 1000.0 / (positionIndex + 1)
  → index 0 = 1000.0, index 1 = 500.0, index 2 = 333.3, ...
  → soha nem kollapszál, bármennyi constraint-tel működik

Solver célja: MAXIMALIZÁLJA a total score-t
  → Csökkenti a penalty-ket (violation-ök javítása)
  → Növeli a reward-okat (jó döntések aktív keresése)
```

### 6.2 Constraint mód (penalty / reward / dual)

Minden constraint 3 módban működhet (constraint típus határozza meg melyiket támogatja):

| Mód | Score irány | Mikor |
|---|---|---|
| 🔴 Penalty only | Negatív ha sérül | No time overlap, szabadság tiltás, max napi óra |
| 🟢 Reward only | Pozitív ha teljesül | (ritka, legtöbb dual) |
| 🟢🔴 Dual | Negatív ha sérül + Pozitív ha teljesül | Zöld nap pref, even hours, min létszám, worker pár pref |

### 6.3 Csoportok

Constraint-ek csoportba rendezhetők. Csoporttagok **azonos position_weight**-et kapnak.

```
1. ┌ Csoport "Tiltások" ──────────────────────┐
   │  Szabadság tiltás         — weight: 1000  │  ← azonos, solver szabadon
   │  Betegség tiltás          — weight: 1000  │     választhat melyiket javítja
   └───────────────────────────────────────────┘
2. Max napi óraszám             — weight: 500
3. ┌ Csoport "Preferencia" ───────────────────┐
   │  Zöld nap pref 🟢🔴       — weight: 333  │  ← egyenrangúak
   │  Hétvégi egyenlőség 🟢🔴  — weight: 333  │
   └───────────────────────────────────────────┘
```

Csoport célja: ne kényszeríts a solverre hamis prioritáskülönbséget egyenrangú szabályok között.

### 6.4 Nincs slider

A korábbi slider_boost rendszer **eltávolítva**. A lista sorrend önmagában meghatározza a prioritást.
Csoporton belül a tagok egyenrangúak — nincs szükség finomhangolásra.

### 6.5 Drag műveletek

```
1. KÁRTYA drag        → mozgatás listában fel/le
2. KÁRTYA drag CSOPORTBA → csatlakozás csoporthoz
3. KÁRTYA drag CSOPORTBÓL KI → kilépés, egyedi kártya lesz
4. CSOPORT drag       → az egész blokk mozog fel/le (mint egység)
```

### 6.6 Enable/Disable

Minden kártyán toggle — constraint kikapcsolása törlés nélkül. Kikapcsolt constraint: score-ba nem számít, de a kártya megmarad a listában.

---

## 7. Constraint Plugin rendszer

**ConstraintRegistry:** központi nyilvántartás, factory pattern
**ConstraintDefinition:** metadata (typeKey, name, category, parameterDefs, factory)
**register_all.dart:** EGY HELYEN regisztrál mindent

Új constraint = fájl + import + register hívás
Constraint törlése = import és register törlése

### 34 constraint típus (8 kategória)

| Kategória | # | Típusok |
|---|---|---|
| Fixed | 3 | mandatory_rest, no_time_overlap, red_card_block |
| Work Time | 7 | max_daily_hours, max_consecutive_days, weekly_rest_guarantee, night_shift_monthly_limit, night_to_morning_ban, shift_sequence_ban, max_overtime |
| Distribution | 7 | even_hours, even_overtime, global_overtime_limit, weekend_fairness, skill_rotation_balance, weekly_hours_balance, consecutive_weekend_off |
| Preference | 3 | green_day_preference, yellow_day_avoidance, shift_type_preference |
| Worker Relations | 4 | worker_pair_ban, worker_pair_preference, work_together, minimum_workers |
| Layout | 7 | user_skill_lock, user_worker_lock, column_continuity, tag_chain_continuation, minimize_columns, orphan_column_penalty, column_gap_penalty |
| Round Robin | 2 | rr_pattern, rr_scope |
| Reoptimize | 1 | minimize_changes |

---

## 8. UI integrációs pontok

| Elem | Hol | Mit csinál |
|---|---|---|
| Motor settings | Header card dropdown → teljes dialog | Acceptor, moves, heuristic, forager, termination, seed |
| Constraint lista | Bottom Card → Automation szekció | Szabályok hozzáadása, sorrend (drag kártya/csoport), enable/disable, penalty/reward mód, rule packs |
| Solver START | Automation szekció | SolverController.start() |
| Preview FAB | Floating Action Button | Current ↔ Proposed toggle + Accept/Reject |
| Live feedback | Solver futás közben overlay | Score, violations, elapsed, moves, élő solution |

---

## 9. Döntések összefoglalója

| Kérdés | Döntés |
|---|---|
| Solution modellek | Wrapper approach (SolverColumn/SolverBlock) |
| Settings UI | Egyetlen teljes képernyős dialog a header dropdown-ból |
| Motor vs szabályok | Szétválasztva: motor=header, szabályok=automation |
| Preview | FAB (floating action button) |
| Feedback részletesség | Teljes (score + violations + élő solution) |
| B/C spec szétválasztás | Nincs — minden feature egyszerre, minden kombináció |
| Constraint architektúra | Plugin rendszer (registry + factory + register_all.dart) |
| Scoring | Penalty + Reward dual rendszer, nincs slider, lista sorrend = prioritás |
| Constraint lista UI | Drag kártyák/csoportok, enable/disable toggle, penalty/reward mód váltó |
| Csoportok | Egyenrangú constraint-ek, egész blokkként mozgathatók |

---

## 10. Error handling

| Szituáció | Kezelés |
|---|---|
| Isolate crash | SolverController catch-eli, state → error, errorMessage a feedback-ben |
| Nincs feasible solution | Heuristic részlegesen tölti ki, Local Search javít amennyit tud, best solution visszaadás |
| Corrupted input data | SolutionConverter validál konverzió előtt, null/invalid → skip |
| Memory pressure | Isolate.spawn onExit listener, state → error |
| Minden worker incompatible | Heuristic kihagyja az oszlopot, violation marad — user dönt |

---

## 11. Isolate kommunikáció megjegyzés

`Isolate.spawn` használata (nem `Isolate.spawnUri`), így az Isolate ugyanabban az isolate group-ban fut. Ez lehetővé teszi teljes Dart objektumok átadását SendPort-on keresztül konverzió nélkül.

---

## 12. RRConstraint integráció

A meglévő `RRConstraint` modell (participatingTagIds, mode) a `SolverInput.rrConstraints`-ben kerül átadásra. Az `RRPattern` és `RRScope` solver constraint-ek ebből az adatból dolgoznak — nem párhuzamos mechanizmus, hanem a solver constraint rendszeren keresztüli kiértékelés.
