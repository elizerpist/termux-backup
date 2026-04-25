# Constraint Solver Motor — Implementation Plan

> **[2026-03-24 UPDATE]** A yellow_day_avoidance.dart törölve, a Task ami létrehozta elavult. DayCard: 2 típus (green/red), yellow megszűnt.

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a complete, maximally customizable constraint solver engine for shift scheduling with Strategy Pattern architecture, Dart Isolate execution, and 34 constraint types.

**Architecture:** Strategy Pattern Engine — every component (acceptor, heuristic, move, forager, termination) is a pluggable interface. The solver runs in a Dart Isolate with SendPort/ReceivePort communication. Wrapper models (SolverColumn/SolverBlock) keep solver state separate from UI models. Plugin-based constraint registry allows easy add/remove.

**Tech Stack:** Flutter/Dart 3.x, Hive (persistence), ChangeNotifier (state), Dart Isolate (background processing)

**Design Spec:** `docs/superpowers/specs/2026-03-16-constraint-solver-motor-design.md`

**Base path:** `/data/data/com.termux/files/usr/var/lib/proot-distro/installed-rootfs/ubuntu/home/flutteruser/flutterapps/schedee/`

**FONTOS:** NE futtass `flutter` parancsokat. A user futtatja egy külön Termux ablakban. Csak fájlokat írj/szerkessz.

---

## Chunk 1: Foundation — Enums, Models, Interfaces, Config

### Task 1: Enums és SolverState

**Files:**
- Create: `lib/core/solver/engine/solver_state.dart`

- [ ] **Step 1: Create solver_state.dart with all enums**

```dart
// lib/core/solver/engine/solver_state.dart

enum SolverState { idle, running, paused, completed, error }
enum SolverMode { monthly, daily }
enum HeuristicType { ffd, weakestFit, strongestFit, regretBased, combined }
enum AcceptorType { hillClimbing, simulatedAnnealing, tabuSearch, lateAcceptance, greatDeluge }
enum MoveType { change, swap, pillar, multiDay }
enum ScoreCalcMode { full, delta }
enum TerminationType { time, stepCount, scoreLimit, manual, composite }
enum ForagerStrategy { bestOfAccepted, firstAccepted }
enum FeedbackLevel { minimal, detailed, full }
enum ScopeType { global, perShift, perWorker, perSkill, perRole, perTeam, perDayType }
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/engine/solver_state.dart
git commit -m "feat(solver): add solver enums and state definitions"
```

---

### Task 2: Score model + Violation + ScoreBreakdown

**Files:**
- Create: `lib/core/solver/score/score.dart`

- [ ] **Step 1: Create score.dart**

```dart
// lib/core/solver/score/score.dart

class Violation {
  final String constraintId;
  final String constraintName;
  final String? workerId;
  final String? dayKey;
  final String? columnId;
  final double penaltyScore;
  final String description;

  const Violation({
    required this.constraintId,
    required this.constraintName,
    this.workerId,
    this.dayKey,
    this.columnId,
    required this.penaltyScore,
    required this.description,
  });
}

class Score {
  final Map<String, double> constraintScores;
  final double total;

  const Score({required this.constraintScores, required this.total});

  factory Score.empty() => const Score(constraintScores: {}, total: 0.0);

  bool isBetterThan(Score other) => total > other.total;

  Score operator +(Score other) {
    final merged = Map<String, double>.from(constraintScores);
    for (final entry in other.constraintScores.entries) {
      merged[entry.key] = (merged[entry.key] ?? 0) + entry.value;
    }
    return Score(
      constraintScores: merged,
      total: merged.values.fold(0.0, (sum, s) => sum + s),
    );
  }

  @override
  String toString() => 'Score($total, ${constraintScores.length} constraints)';
}

class ScoreBreakdown {
  final Map<String, List<Violation>> violationsByConstraint;
  final Map<String, Map<String, int>> violationsByWorker;
  final Map<String, Map<String, int>> violationsByDay;

  const ScoreBreakdown({
    required this.violationsByConstraint,
    required this.violationsByWorker,
    required this.violationsByDay,
  });

  factory ScoreBreakdown.empty() => const ScoreBreakdown(
    violationsByConstraint: {},
    violationsByWorker: {},
    violationsByDay: {},
  );

  int get totalViolations =>
      violationsByConstraint.values.fold(0, (sum, list) => sum + list.length);
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/score/score.dart
git commit -m "feat(solver): add Score, Violation, ScoreBreakdown models"
```

---

### Task 3: SolverBlock + SolverColumn

**Files:**
- Create: `lib/core/solver/solution/solver_block.dart`
- Create: `lib/core/solver/solution/solver_column.dart`

- [ ] **Step 1: Create solver_block.dart**

```dart
// lib/core/solver/solution/solver_block.dart

class SolverBlock {
  final String id;
  final String? skillId;
  final String? roleId;
  final String? tagId;
  final String name;
  final int startMins;
  final int endMins;
  final int colorSlot;
  final String entityType;
  final int sourceDropIndex;
  final Set<String> requiredCompetencyIds;

  const SolverBlock({
    required this.id,
    this.skillId,
    this.roleId,
    this.tagId,
    required this.name,
    required this.startMins,
    required this.endMins,
    required this.colorSlot,
    required this.entityType,
    required this.sourceDropIndex,
    required this.requiredCompetencyIds,
  });

  int get durationMins => endMins - startMins;

  bool overlapsWith(SolverBlock other) =>
      startMins < other.endMins && other.startMins < endMins;
}
```

- [ ] **Step 2: Create solver_column.dart**

```dart
// lib/core/solver/solution/solver_column.dart

import 'solver_block.dart';

class SolverColumn {
  final String id;
  final String dayKey;
  final List<SolverBlock> blocks;
  String? assignedWorkerId;
  final String? parentShiftId;
  final String name;
  final int? customColorSlot;
  final int sourceDropIndex;
  final bool skillLocked;
  bool workerLocked;

  // Shadow variables
  int totalMins = 0;
  int blockCount = 0;
  Set<String> skillIds = {};
  Set<String> tagIds = {};

  SolverColumn({
    required this.id,
    required this.dayKey,
    required this.blocks,
    this.assignedWorkerId,
    this.parentShiftId,
    required this.name,
    this.customColorSlot,
    required this.sourceDropIndex,
    required this.skillLocked,
    required this.workerLocked,
  });

  void recalcShadows() {
    totalMins = blocks.fold(0, (sum, b) => sum + b.durationMins);
    blockCount = blocks.length;
    skillIds = blocks.map((b) => b.skillId).whereType<String>().toSet();
    tagIds = blocks.map((b) => b.tagId).whereType<String>().toSet();
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/solution/solver_block.dart lib/core/solver/solution/solver_column.dart
git commit -m "feat(solver): add SolverBlock and SolverColumn wrapper models"
```

---

### Task 4: SolverSolution + DaySolution + SolverInput + SolverFeedback + SolverCommand

**Files:**
- Create: `lib/core/solver/solution/solver_solution.dart`

- [ ] **Step 1: Create solver_solution.dart**

Tartalmazza: `DaySolution`, `SolverSolution`, `DayColumnRef`, `SingleAssignment`, `SolverInput`, `SolverFeedback`, `SolverCommand`, `SolverCommandType`, `SolverDiff`.

A DaySolution.findColumn() helper method is kell a move-oknak.

```dart
// lib/core/solver/solution/solver_solution.dart

import 'dart:math';
import 'solver_column.dart';
import 'solver_block.dart';
import '../score/score.dart';
import '../engine/solver_state.dart';
import '../../models/worker.dart';
import '../../models/skill.dart';
import '../../models/tag.dart';
import '../../models/role_group.dart';
import '../../models/shift_group.dart';
import '../../models/rr_constraint.dart';
import '../../models/day_card.dart';

class DaySolution {
  final String dateKey;
  final List<SolverColumn> columns;

  DaySolution({required this.dateKey, required this.columns});

  SolverColumn findColumn(String columnId) =>
      columns.firstWhere((c) => c.id == columnId);
}

class SolverSolution {
  final String monthKey;
  final Map<String, DaySolution> days;
  Score score;
  ScoreBreakdown breakdown;

  SolverSolution({
    required this.monthKey,
    required this.days,
    required this.score,
    required this.breakdown,
  });
}

class DayColumnRef {
  final String dayKey;
  final String columnId;
  const DayColumnRef({required this.dayKey, required this.columnId});
}

class SingleAssignment {
  final String dayKey;
  final String columnId;
  final String? workerId;
  const SingleAssignment({required this.dayKey, required this.columnId, this.workerId});
}

class ConstraintConfig {
  final String typeKey;
  final String id;
  final int positionIndex;
  final double sliderBoost;
  final Map<String, dynamic> scope;
  final Map<String, dynamic> parameters;

  const ConstraintConfig({
    required this.typeKey,
    required this.id,
    required this.positionIndex,
    this.sliderBoost = 0.0,
    this.scope = const {},
    this.parameters = const {},
  });
}

class SolverInput {
  final Map<String, DaySolution> initialSolution;
  final List<Worker> workers;
  final List<Skill> skills;
  final List<Tag> tags;
  final List<RoleGroup> roles;
  final List<ShiftGroup> shifts;
  final List<RRConstraint> rrConstraints;
  final Map<String, String> skillTagMap;
  final Map<String, String> skillRoleMap;
  final Map<String, String> skillShiftMap;
  final Map<String, String> roleShiftMap;
  final Map<String, String> workerTeamMap;
  final Map<String, Map<String, String>> workerDayCards;
  final Map<String, Map<String, double>> workerCardConfigs;
  final List<DayCard> dayCards;
  final List<ConstraintConfig> constraints;
  final SolverConfig config; // forward reference — will import from config/

  const SolverInput({
    required this.initialSolution,
    required this.workers,
    required this.skills,
    required this.tags,
    required this.roles,
    required this.shifts,
    required this.rrConstraints,
    required this.skillTagMap,
    required this.skillRoleMap,
    required this.skillShiftMap,
    required this.roleShiftMap,
    required this.workerTeamMap,
    required this.workerDayCards,
    required this.workerCardConfigs,
    required this.dayCards,
    required this.constraints,
    required this.config,
  });
}

enum SolverCommandType { start, pause, resume, stop, updateConfig }

class SolverCommand {
  final SolverCommandType type;
  final SolverConfig? config;
  final SolverInput? input;

  const SolverCommand({required this.type, this.config, this.input});
}

class SolverFeedback {
  final SolverState state;
  final Score currentScore;
  final Score? bestScore;
  final ScoreBreakdown? breakdown;
  final SolverSolution? bestSolution;
  final int elapsedMs;
  final int movesEvaluated;
  final int movesAccepted;
  final int stepCount;
  final String? errorMessage;

  const SolverFeedback({
    required this.state,
    required this.currentScore,
    this.bestScore,
    this.breakdown,
    this.bestSolution,
    required this.elapsedMs,
    required this.movesEvaluated,
    required this.movesAccepted,
    required this.stepCount,
    this.errorMessage,
  });
}

class SolverDiff {
  final String dateKey;
  final String columnId;
  final String? fromWorkerId;
  final String? toWorkerId;

  const SolverDiff({
    required this.dateKey,
    required this.columnId,
    this.fromWorkerId,
    this.toWorkerId,
  });
}
```

**Megjegyzés:** A `SolverConfig` import-ot a Task 5 után kell hozzáadni (forward reference).

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/solution/solver_solution.dart
git commit -m "feat(solver): add SolverSolution, DaySolution, SolverInput, SolverFeedback models"
```

---

### Task 5: SolverConfig + SolverDefaults

**Files:**
- Create: `lib/core/solver/config/solver_config.dart`
- Create: `lib/core/solver/config/solver_defaults.dart`

- [ ] **Step 1: Create solver_config.dart**

Teljes SolverConfig PODO a design spec Section 3 alapján. Minden mező final, copyWith support, toJson/fromJson a Hive persistence-hez.

- [ ] **Step 2: Create solver_defaults.dart**

Default config factory-k: `SolverDefaults.lite()`, `SolverDefaults.full()`, `SolverDefaults.daily()`.

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/config/solver_config.dart lib/core/solver/config/solver_defaults.dart
git commit -m "feat(solver): add SolverConfig and default presets"
```

---

### Task 6: Összes interfész (7 db)

**Files:**
- Create: `lib/core/solver/heuristic/heuristic.dart`
- Create: `lib/core/solver/acceptor/acceptor.dart`
- Create: `lib/core/solver/moves/move.dart`
- Create: `lib/core/solver/moves/move_selector.dart`
- Create: `lib/core/solver/forager/forager.dart`
- Create: `lib/core/solver/score/score_engine.dart`
- Create: `lib/core/solver/termination/termination.dart`

- [ ] **Step 1: Create heuristic.dart** — IHeuristic interface

- [ ] **Step 2: Create acceptor.dart** — IAcceptor interface (isAccepted, recordMove, recordScore, reset, stepEnded)

- [ ] **Step 3: Create move.dart** — IMove interface (execute, undo, isReverseOf, isDoable, affectedWorkerIds, affectedDayKeys)

- [ ] **Step 4: Create move_selector.dart** — IMoveSelector interface

- [ ] **Step 5: Create forager.dart** — IForager interface

- [ ] **Step 6: Create score_engine.dart** — IScoreEngine interface (calculateFull, calculateDelta, calculate, getBreakdown)

- [ ] **Step 7: Create termination.dart** — ITermination interface + TerminationContext class

- [ ] **Step 8: Commit**

```bash
git add lib/core/solver/heuristic/heuristic.dart lib/core/solver/acceptor/acceptor.dart lib/core/solver/moves/move.dart lib/core/solver/moves/move_selector.dart lib/core/solver/forager/forager.dart lib/core/solver/score/score_engine.dart lib/core/solver/termination/termination.dart
git commit -m "feat(solver): add all strategy interfaces (IHeuristic, IAcceptor, IMove, IMoveSelector, IForager, IScoreEngine, ITermination)"
```

---

## Chunk 2: Moves + Score Engines

### Task 7: ChangeMove + SwapMove

**Files:**
- Create: `lib/core/solver/moves/change_move.dart`
- Create: `lib/core/solver/moves/swap_move.dart`

- [ ] **Step 1: Create change_move.dart** — execute/undo/isReverseOf/isDoable/affectedWorkerIds/affectedDayKeys a design spec alapján

- [ ] **Step 2: Create swap_move.dart** — swap undo = swap again, cacheWorkerIds helper

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/moves/change_move.dart lib/core/solver/moves/swap_move.dart
git commit -m "feat(solver): add ChangeMove and SwapMove implementations"
```

---

### Task 8: PillarMove + MultiDayMove

**Files:**
- Create: `lib/core/solver/moves/pillar_move.dart`
- Create: `lib/core/solver/moves/multi_day_move.dart`

- [ ] **Step 1: Create pillar_move.dart** — List<DayColumnRef> columns, bulk worker change, _previousWorkerIds undo-hoz

- [ ] **Step 2: Create multi_day_move.dart** — List<SingleAssignment> assignments, _originals undo-hoz

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/moves/pillar_move.dart lib/core/solver/moves/multi_day_move.dart
git commit -m "feat(solver): add PillarMove and MultiDayMove implementations"
```

---

### Task 9: Move Selector-ok + UnionMoveSelector

**Files:**
- Create: `lib/core/solver/moves/union_move_selector.dart`

- [ ] **Step 1: Create union_move_selector.dart**

Tartalmazza: `WeightedSelector`, `UnionMoveSelector`, `ChangeMoveSelector`, `SwapMoveSelector`, `PillarMoveSelector`, `MultiDayMoveSelector`.

Minden selector `sync*` generátorral adja a move-okat. A `_getCompatibleWorkers` és `_hasCompetency` helper-ek is ide kerülnek.

A UnionMoveSelector súlyozott random alapján választ selector-t, majd annak a move-jait yield-eli.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/moves/union_move_selector.dart
git commit -m "feat(solver): add UnionMoveSelector with all 4 move selector implementations"
```

---

### Task 10: FullScoreEngine

**Files:**
- Create: `lib/core/solver/score/full_score_engine.dart`

- [ ] **Step 1: Create full_score_engine.dart**

`calculateFull`: iterál minden constraint-en, `evaluate()` → `calculateScore()`.
`getBreakdown`: violation-öket csoportosítja constraintId/workerId/dayKey szerint.
`calculateDelta`: fallback → `calculateFull` (full engine nem optimalizál).

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/score/full_score_engine.dart
git commit -m "feat(solver): add FullScoreEngine implementation"
```

---

### Task 11: DeltaScoreEngine

**Files:**
- Create: `lib/core/solver/score/delta_score_engine.dart`

- [ ] **Step 1: Create delta_score_engine.dart**

`_cachedViolations` map a cache-hez. `_isAffected` szűri melyik constraint-eket kell újraszámolni. `calculateDelta` csak az érintetteket számolja újra, a többi score-t megtartja.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/score/delta_score_engine.dart
git commit -m "feat(solver): add DeltaScoreEngine with incremental scoring"
```

---

## Chunk 3: Heuristics + Acceptors + Forager + Termination

### Task 12: FFD + WeakestFit + CombinedHeuristic

**Files:**
- Create: `lib/core/solver/heuristic/first_fit_decreasing.dart`
- Create: `lib/core/solver/heuristic/weakest_fit.dart`
- Create: `lib/core/solver/heuristic/combined_heuristic.dart`

- [ ] **Step 1: Create first_fit_decreasing.dart** — rendez nehézség szerint (kevés kompatibilis worker = nehezebb), első illeszkedőt assignol

- [ ] **Step 2: Create weakest_fit.dart** — workerLoad tracker, legkevésbé terhelt compatible worker-t választja

- [ ] **Step 3: Create combined_heuristic.dart** — FFD rendezés + WeakestFit assignment

- [ ] **Step 4: Commit**

```bash
git add lib/core/solver/heuristic/first_fit_decreasing.dart lib/core/solver/heuristic/weakest_fit.dart lib/core/solver/heuristic/combined_heuristic.dart
git commit -m "feat(solver): add FFD, WeakestFit, Combined heuristic implementations"
```

---

### Task 13: StrongestFit + RegretBased

**Files:**
- Create: `lib/core/solver/heuristic/strongest_fit.dart`
- Create: `lib/core/solver/heuristic/regret_based.dart`

- [ ] **Step 1: Create strongest_fit.dart** — minden worker-t kipróbál és score-ol, legjobbat választja

- [ ] **Step 2: Create regret_based.dart** — regret = best - 2nd best score, legnagyobb regret-ű oszlopot priorizálja

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/heuristic/strongest_fit.dart lib/core/solver/heuristic/regret_based.dart
git commit -m "feat(solver): add StrongestFit and RegretBased heuristic implementations"
```

---

### Task 14: HillClimbing + SimulatedAnnealing

**Files:**
- Create: `lib/core/solver/acceptor/hill_climbing.dart`
- Create: `lib/core/solver/acceptor/simulated_annealing.dart`

- [ ] **Step 1: Create hill_climbing.dart** — csak javító move-ok + azonos score

- [ ] **Step 2: Create simulated_annealing.dart** — `exp(delta / temperature)` probability, `stepEnded` → `temperature *= coolingRate`

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/acceptor/hill_climbing.dart lib/core/solver/acceptor/simulated_annealing.dart
git commit -m "feat(solver): add HillClimbing and SimulatedAnnealing acceptors"
```

---

### Task 15: TabuSearch + LateAcceptance + GreatDeluge

**Files:**
- Create: `lib/core/solver/acceptor/tabu_search.dart`
- Create: `lib/core/solver/acceptor/late_acceptance.dart`
- Create: `lib/core/solver/acceptor/great_deluge.dart`

- [ ] **Step 1: Create tabu_search.dart** — FIFO queue + Set lookup, aspiration criteria, `isTabu()` és `shouldOverrideTabu()` public methods (forager hívja)

- [ ] **Step 2: Create late_acceptance.dart** — fix méretű score queue, circular buffer `_cursor`-ral

- [ ] **Step 3: Create great_deluge.dart** — vízszint emelkedik `rainSpeed`-del lépésenként, initial water level = első score

- [ ] **Step 4: Commit**

```bash
git add lib/core/solver/acceptor/tabu_search.dart lib/core/solver/acceptor/late_acceptance.dart lib/core/solver/acceptor/great_deluge.dart
git commit -m "feat(solver): add TabuSearch, LateAcceptance, GreatDeluge acceptors"
```

---

### Task 16: DefaultForager

**Files:**
- Create: `lib/core/solver/forager/default_forager.dart`

- [ ] **Step 1: Create default_forager.dart**

Tabu-aware forager: ha az acceptor `TabuSearch`, a `isTabu()` check-et végez. `acceptedCountLimit` és `ForagerStrategy` (bestOfAccepted / firstAccepted) kezelés. `lastEvaluatedCount` / `lastAcceptedCount` statisztika.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/forager/default_forager.dart
git commit -m "feat(solver): add DefaultForager with Tabu-aware move selection"
```

---

### Task 17: Termination implementációk (5 db)

**Files:**
- Create: `lib/core/solver/termination/time_termination.dart`
- Create: `lib/core/solver/termination/step_termination.dart`
- Create: `lib/core/solver/termination/score_termination.dart`
- Create: `lib/core/solver/termination/manual_termination.dart`
- Create: `lib/core/solver/termination/composite_termination.dart`

- [ ] **Step 1: Create all 5 termination files** — mindegyik egyszerű, `shouldTerminate(TerminationContext)` implementáció. Composite = OR logika a children listán.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/termination/
git commit -m "feat(solver): add all termination implementations (Time, Step, Score, Manual, Composite)"
```

---

## Chunk 4: Engine + Isolate + Controller + Preview + Converter

### Task 18: SolutionConverter + SolutionCloner

**Files:**
- Create: `lib/core/solver/solution/solution_converter.dart`
- Create: `lib/core/solver/solution/solution_cloner.dart`

- [ ] **Step 1: Create solution_converter.dart**

3 fő metódus:
- `buildInput()` — AppDatabase → SolverInput (hónapra, összes adat snapshot)
- `_convertDay()` — DaySchedule → DaySolution (ScheduleColumn → SolverColumn, lock derivation)
- `writeToDB()` — SolverSolution → AppDatabase (csak worker assignment-eket frissít)

Importálja: `AppDatabase`, `DaySchedule`, `ScheduleColumn`, `ScheduleBlock`, `SolverConfig`.

Lock konverzió logika:
```dart
skillLocked: col.locked,
workerLocked: col.locked && col.assignedWorkerId != null,
```

- [ ] **Step 2: Create solution_cloner.dart**

`deepCopy(SolverSolution)` — days map klónozás, SolverColumn klónozás (blocks immutable → nem kell deep copy), `recalcShadows()` hívás.

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/solution/solution_converter.dart lib/core/solver/solution/solution_cloner.dart
git commit -m "feat(solver): add SolutionConverter (DB ↔ Solver) and SolutionCloner"
```

---

### Task 19: SolverEngine (fő solver loop)

**Files:**
- Create: `lib/core/solver/engine/solver_engine.dart`

- [ ] **Step 1: Create solver_engine.dart**

Ez a központi fájl. Tartalmazza:
- `_buildStrategies()` — config alapján összerakja a strategy-ket switch expression-ökkel
- `solve()` — Phase 1 (heuristic) + Phase 2 (local search loop)
- `_updateShadows(IMove)` — shadow variables frissítése az érintett napokon
- `_sendFeedback()` — feedbackPort.send() a feedbackIntervalMs alapján
- `_checkCommands()` — pause/stop/updateConfig command-ok kezelése ReceivePort-ról
- `_shouldSendFeedback()` — throttle: utolsó feedback óta eltelt idő check
- `handleCommand(SolverCommand)` — command dispatcher

**Referencia:** Design spec Section 4 (SolverEngine lifecycle) és a brainstorm session 4. szekciója.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/engine/solver_engine.dart
git commit -m "feat(solver): add SolverEngine with full 2-phase solving loop"
```

---

### Task 20: SolverIsolate

**Files:**
- Create: `lib/core/solver/engine/solver_isolate.dart`

- [ ] **Step 1: Create solver_isolate.dart**

- `_IsolateSetup` — feedbackPort + input + config (spawn-nak átadva)
- `_isolateEntry` — top-level static function (Isolate entry point), commandPort setup, engine.solve() hívás
- `spawn()` — Isolate.spawn + commandPort handshake
- `feedbackStream` — ReceivePort.cast<SolverFeedback>()
- `send()`, `pause()`, `resume()`, `stop()` — command küldés
- `dispose()` — Isolate.kill + port close

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/engine/solver_isolate.dart
git commit -m "feat(solver): add SolverIsolate with Dart Isolate spawn/communication"
```

---

### Task 21: SolverController (UI-oldali ChangeNotifier)

**Files:**
- Create: `lib/core/solver/engine/solver_controller.dart`

- [ ] **Step 1: Create solver_controller.dart**

Extends `ChangeNotifier`. Tárolja: `_isolate`, `_state`, `_lastFeedback`, `_config`.
Metódusok: `start(SolverInput)`, `pause()`, `resume()`, `stop()`, `updateConfig()`.
A feedbackStream listener-ben: state update + notifyListeners.
Nem kezeli a preview-t — az a PreviewManager dolga.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/engine/solver_controller.dart
git commit -m "feat(solver): add SolverController (UI-side ChangeNotifier)"
```

---

### Task 22: PreviewManager + PreviewState

**Files:**
- Create: `lib/core/solver/preview/preview_manager.dart`
- Create: `lib/core/solver/preview/preview_state.dart`

- [ ] **Step 1: Create preview_manager.dart**

Extends `ChangeNotifier`. Tartalmazza: `setProposal()`, `toggle()`, `accept()`, `reject()`, `getColumnsForDay()` (SolverColumn → ScheduleColumn konverzió UI-hoz), `getDiffs()`.

- [ ] **Step 2: Create preview_state.dart**

Simple state holder: `showingProposed`, `hasProposal`, `diffCount`.

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/preview/preview_manager.dart lib/core/solver/preview/preview_state.dart
git commit -m "feat(solver): add PreviewManager with current/proposed toggle and accept/reject"
```

---

### Task 22b: RulePack

**Files:**
- Create: `lib/core/solver/config/rule_pack.dart`

- [ ] **Step 1: Create rule_pack.dart**

```dart
class RulePack {
  final String id;
  final String name;
  final List<ConstraintConfig> constraints;
  final DateTime createdAt;

  // toJson/fromJson for Hive persistence
}
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/config/rule_pack.dart
git commit -m "feat(solver): add RulePack for saving/loading constraint sets"
```

---

## Chunk 5: Constraint System + Fixed + Work Time

### Task 23: Constraint base class + ConstraintScope + helpers

**Files:**
- Create: `lib/core/solver/constraints/constraint.dart`
- Create: `lib/core/solver/constraints/constraint_helpers.dart`

- [ ] **Step 1: Create constraint.dart**

Abstract base class a design spec alapján:
- `typeKey`, `id`, `name`, `description`, `category`, `iconName`
- `positionIndex` (mutable), `sliderBoost` (mutable)
- `scope: ConstraintScope`
- `parameters: Map<String, dynamic>`
- `positionWeight` getter: `1000.0 / (positionIndex + 1)`
- `effectiveWeight` getter: `positionWeight + sliderBoost`
- `calculateScore(violations)` — default: `-effectiveWeight * violations.length`
- `evaluate()` — abstract
- `evaluateDelta()` — default: `evaluate()` (subclass overrides for optimization)
- `scopedDays()`, `scopedColumns()`, `isWorkerInScope()` — helper methods
- `toJson()` — serialization

`ConstraintScope` class + `ScopeType` enum is ide kerül.

- [ ] **Step 2: Create constraint_helpers.dart**

Top-level helpers: `isConsecutive()`, `isWeekend()`, `weekNumber()`, `getWeekends()`.

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/constraints/constraint.dart lib/core/solver/constraints/constraint_helpers.dart
git commit -m "feat(solver): add Constraint base class, ConstraintScope, and helper functions"
```

---

### Task 24: ConstraintDefinition + ConstraintRegistry

**Files:**
- Create: `lib/core/solver/constraints/constraint_definition.dart`
- Create: `lib/core/solver/constraints/constraint_registry.dart`

- [ ] **Step 1: Create constraint_definition.dart**

`ConstraintDefinition` (typeKey, name, description, category, iconName, isFixed, parameterDefs, factory function) + `ParameterDef` (key, label, type, defaultValue, min, max, options) + `ParameterType` enum.

- [ ] **Step 2: Create constraint_registry.dart**

Static `Map<String, ConstraintDefinition>`. Methods: `register()`, `all`, `byCategory()`, `categories`, `create()`, `fromJson()`.

- [ ] **Step 3: Commit**

```bash
git add lib/core/solver/constraints/constraint_definition.dart lib/core/solver/constraints/constraint_registry.dart
git commit -m "feat(solver): add ConstraintDefinition, ConstraintRegistry plugin system"
```

---

### Task 25: ConstraintList

**Files:**
- Create: `lib/core/solver/constraints/constraint_list.dart`

- [ ] **Step 1: Create constraint_list.dart**

Rendezett lista: `add()`, `remove()`, `reorder()` (drag), `_reindex()`, `setSlider()`, `toRulePack()`, `loadRulePack()`.

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/constraints/constraint_list.dart
git commit -m "feat(solver): add ConstraintList with reorder, slider, and rule pack support"
```

---

### Task 26: Fixed constraints (3 db)

**Files:**
- Create: `lib/core/solver/constraints/fixed/mandatory_rest.dart`
- Create: `lib/core/solver/constraints/fixed/no_time_overlap.dart`
- Create: `lib/core/solver/constraints/fixed/red_card_block.dart`

- [ ] **Step 1: Create mandatory_rest.dart** — parameter: `restHours` (default 11). Egymás utáni napok endMins→startMins gap ellenőrzés per worker.

- [ ] **Step 2: Create no_time_overlap.dart** — Azon a napon ugyanaz a worker két oszlopban → block-szintű overlap check.

- [ ] **Step 3: Create red_card_block.dart** — Bármely piros DayCard típusú kártya (szabadság, betegség, stb.) → worker ne legyen beosztva aznap.

- [ ] **Step 4: Commit**

```bash
git add lib/core/solver/constraints/fixed/
git commit -m "feat(solver): add Fixed constraints (MandatoryRest, NoTimeOverlap, RedCardBlock)"
```

---

### Task 27: Work Time constraints (7 db)

**Files:**
- Create: `lib/core/solver/constraints/work_time/max_daily_hours.dart`
- Create: `lib/core/solver/constraints/work_time/max_consecutive_days.dart`
- Create: `lib/core/solver/constraints/work_time/weekly_rest_guarantee.dart`
- Create: `lib/core/solver/constraints/work_time/night_shift_monthly_limit.dart`
- Create: `lib/core/solver/constraints/work_time/night_to_morning_ban.dart`
- Create: `lib/core/solver/constraints/work_time/shift_sequence_ban.dart`
- Create: `lib/core/solver/constraints/work_time/max_overtime.dart`

- [ ] **Step 1: Create max_daily_hours.dart** — param: maxHours (12). Napi worker perc összeg check.

- [ ] **Step 2: Create max_consecutive_days.dart** — param: maxDays (6). Streak counter egymás utáni munkanapokra.

- [ ] **Step 3: Create weekly_rest_guarantee.dart** — param: freeDaysPerWeek (1). 7 napos sliding window.

- [ ] **Step 4: Create night_shift_monthly_limit.dart** — param: maxNightShifts (8), nightStartMins (1320). Havi éjszakai műszak counter.

- [ ] **Step 5: Create night_to_morning_ban.dart** — param: nightEndBefore (360), morningStartBefore (720). Egymás utáni napok: éjszakai→reggeli tiltás.

- [ ] **Step 6: Create shift_sequence_ban.dart** — param: bannedSequences list. Tiltott shift pár egymás után.

- [ ] **Step 7: Create max_overtime.dart** — Worker-specifikus OT limit (worker.maxOvertimeHours).

- [ ] **Step 8: Commit**

```bash
git add lib/core/solver/constraints/work_time/
git commit -m "feat(solver): add Work Time constraints (7 types)"
```

---

## Chunk 6: Distribution + Preference + Worker Relations constraints

### Task 28: Distribution constraints (7 db)

**Files:**
- Create: `lib/core/solver/constraints/distribution/even_hours.dart`
- Create: `lib/core/solver/constraints/distribution/even_overtime.dart`
- Create: `lib/core/solver/constraints/distribution/global_overtime_limit.dart`
- Create: `lib/core/solver/constraints/distribution/weekend_fairness.dart`
- Create: `lib/core/solver/constraints/distribution/skill_rotation_balance.dart`
- Create: `lib/core/solver/constraints/distribution/weekly_hours_balance.dart`
- Create: `lib/core/solver/constraints/distribution/consecutive_weekend_off.dart`

- [ ] **Step 1: Create even_hours.dart** — átlag számítás, >10% eltérés = violation

- [ ] **Step 2: Create even_overtime.dart** — OT = totalMins - maxMonthlyHours*60, átlag eltérés

- [ ] **Step 3: Create global_overtime_limit.dart** — param: maxPercentage (15). Összes OT / összes kapacitás %

- [ ] **Step 4: Create weekend_fairness.dart** — hétvégi műszak count per worker, átlag eltérés

- [ ] **Step 5: Create skill_rotation_balance.dart** — skillId → napok count per worker, túl sok ismétlés

- [ ] **Step 6: Create weekly_hours_balance.dart** — heti percek per worker, hétről hétre kiegyenlítés

- [ ] **Step 7: Create consecutive_weekend_off.dart** — param: maxConsecutiveWorkedWeekends (2). Streak counter.

- [ ] **Step 8: Commit**

```bash
git add lib/core/solver/constraints/distribution/
git commit -m "feat(solver): add Distribution constraints (7 types)"
```

---

### Task 29: Preference constraints (3 db)

**Files:**
- Create: `lib/core/solver/constraints/preference/green_day_preference.dart`
- Create: `lib/core/solver/constraints/preference/yellow_day_avoidance.dart`
- Create: `lib/core/solver/constraints/preference/shift_type_preference.dart`

- [ ] **Step 1: Create green_day_preference.dart** — zöld DayCard napon dolgozzon, card-specifikus scoring (workerCardConfigs), custom `calculateScore()` override

- [ ] **Step 2: Create yellow_day_avoidance.dart** — sárga DayCard napon ne dolgozzon, card-specifikus scoring

- [ ] **Step 3: Create shift_type_preference.dart** — param: workerShiftPrefs map. Worker preferált shift típusai.

- [ ] **Step 4: Commit**

```bash
git add lib/core/solver/constraints/preference/
git commit -m "feat(solver): add Preference constraints (GreenDay, YellowDay, ShiftType)"
```

---

### Task 30: Worker Relations constraints (4 db)

**Files:**
- Create: `lib/core/solver/constraints/worker_relations/worker_pair_ban.dart`
- Create: `lib/core/solver/constraints/worker_relations/worker_pair_preference.dart`
- Create: `lib/core/solver/constraints/worker_relations/work_together.dart`
- Create: `lib/core/solver/constraints/worker_relations/minimum_workers.dart`

- [ ] **Step 1: Create worker_pair_ban.dart** — param: pairs list. Mindkét worker jelen aznap = violation.

- [ ] **Step 2: Create worker_pair_preference.dart** — param: pairs list. Egyik jelen, másik nem = violation.

- [ ] **Step 3: Create work_together.dart** — param: workerIds list, minTogether. Team constraint.

- [ ] **Step 4: Create minimum_workers.dart** — param: minCount, unitIds, unitType. Scope-olt minimum létszám. Unit hierarchy: shift/skill/role.

- [ ] **Step 5: Commit**

```bash
git add lib/core/solver/constraints/worker_relations/
git commit -m "feat(solver): add Worker Relations constraints (4 types)"
```

---

## Chunk 7: Layout + RR + Reoptimize + Registration + Integration

### Task 31: Layout constraints (7 db)

**Files:**
- Create: `lib/core/solver/constraints/layout/user_skill_lock.dart`
- Create: `lib/core/solver/constraints/layout/user_worker_lock.dart`
- Create: `lib/core/solver/constraints/layout/column_continuity.dart`
- Create: `lib/core/solver/constraints/layout/tag_chain_continuation.dart`
- Create: `lib/core/solver/constraints/layout/minimize_columns.dart`
- Create: `lib/core/solver/constraints/layout/orphan_column_penalty.dart`
- Create: `lib/core/solver/constraints/layout/column_gap_penalty.dart`

- [ ] **Step 1: Create user_skill_lock.dart** — összehasonlítás initialSolution-nel, skill-ek változtak-e

- [ ] **Step 2: Create user_worker_lock.dart** — összehasonlítás initialSolution-nel, worker változott-e

- [ ] **Step 3: Create column_continuity.dart** — blokkok közötti time gap keresése oszlopon belül

- [ ] **Step 4: Create tag_chain_continuation.dart** — tag szekvencia törés keresése, RR check exception

- [ ] **Step 5: Create minimize_columns.dart** — betöltött oszlopok count, enyhe penalty (×0.1)

- [ ] **Step 6: Create orphan_column_penalty.dart** — 1-block oszlop, van-e másik ahova beférne

- [ ] **Step 7: Create column_gap_penalty.dart** — param: maxGapMins (60). Összesített idle time oszlopon belül.

- [ ] **Step 8: Commit**

```bash
git add lib/core/solver/constraints/layout/
git commit -m "feat(solver): add Layout constraints (7 types)"
```

---

### Task 32: Round Robin + Reoptimize constraints (3 db)

**Files:**
- Create: `lib/core/solver/constraints/round_robin/rr_pattern.dart`
- Create: `lib/core/solver/constraints/round_robin/rr_scope.dart`
- Create: `lib/core/solver/constraints/reoptimize/minimize_changes.dart`

- [ ] **Step 1: Create rr_pattern.dart** — perSlot mód: participating tag-ek ellenőrzése, ugyanaz a worker két tag-ben = violation

- [ ] **Step 2: Create rr_scope.dart** — perDay: egymás utáni napokon más worker. perWeek: hétről hétre más worker. Meglévő RRConstraint model-ből olvas.

- [ ] **Step 3: Create minimize_changes.dart** — initialSolution vs current: worker assignment eltérések száma. Daily reoptimization módhoz.

- [ ] **Step 4: Commit**

```bash
git add lib/core/solver/constraints/round_robin/ lib/core/solver/constraints/reoptimize/
git commit -m "feat(solver): add RoundRobin (RRPattern, RRScope) and Reoptimize (MinimizeChanges) constraints"
```

---

### Task 33: register_all.dart — összes constraint regisztrálása

**Files:**
- Create: `lib/core/solver/constraints/register_all.dart`

- [ ] **Step 1: Create register_all.dart**

Egyetlen `registerAllConstraints()` function. Importálja mind a 34 constraint fájlt. Minden constraint-hez egy `ConstraintRegistry.register(ConstraintDefinition(...))` hívás.

Minden definition tartalmazza: typeKey, name, description, category, iconName, isFixed, parameterDefs (ahol van), factory function.

**FONTOS:** Ha később constraint-et törölsz vagy adsz hozzá, CSAK EZT A FÁJLT kell szerkeszteni (+ az import).

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/constraints/register_all.dart
git commit -m "feat(solver): add register_all.dart with all 34 constraint registrations"
```

---

### Task 34: Main.dart integration — registerAllConstraints hívás

**Files:**
- Modify: `lib/main.dart` — `registerAllConstraints()` hívás az app induláskor

- [ ] **Step 1: Add import and call**

A `main()` function-ben, az `AppDatabase.instance.init()` után:
```dart
import 'core/solver/constraints/register_all.dart';
// ...
registerAllConstraints();
```

- [ ] **Step 2: Commit**

```bash
git add lib/main.dart
git commit -m "feat(solver): register all constraints on app startup"
```

---

### Task 35: Barrel export fájl

**Files:**
- Create: `lib/core/solver/solver.dart`

- [ ] **Step 1: Create solver.dart barrel file**

Egyetlen import point a solver rendszerhez:
```dart
export 'engine/solver_state.dart';
export 'engine/solver_controller.dart';
export 'config/solver_config.dart';
export 'config/solver_defaults.dart';
export 'config/rule_pack.dart';
export 'solution/solver_solution.dart';
export 'score/score.dart';
export 'constraints/constraint.dart';
export 'constraints/constraint_registry.dart';
export 'constraints/constraint_definition.dart';
export 'constraints/constraint_list.dart';
export 'preview/preview_manager.dart';
```

- [ ] **Step 2: Commit**

```bash
git add lib/core/solver/solver.dart
git commit -m "feat(solver): add barrel export file"
```

---

## Összefoglaló

| Chunk | Tasks | Fájlok | Cél |
|-------|-------|--------|-----|
| 1 | 1-6 | 13 | Foundation: enums, models, interfaces, config |
| 2 | 7-11 | 7 | Moves + Score Engines |
| 3 | 12-17 | 16 | Heuristics + Acceptors + Forager + Termination |
| 4 | 18-22b | 9 | Engine + Isolate + Controller + Preview + Converter |
| 5 | 23-27 | 13 | Constraint system + Fixed + Work Time |
| 6 | 28-30 | 14 | Distribution + Preference + Worker Relations |
| 7 | 31-35 | 13 | Layout + RR + Reoptimize + Registration + Integration |

**Összesen: 35 task, 58 fájl, 7 chunk**

Implementációs sorrend kritikus: Chunk 1→2→3→4 (motor), aztán 5→6→7 (constraints). A constraint-ek egymástól függetlenek, de a motor kell hozzájuk.
