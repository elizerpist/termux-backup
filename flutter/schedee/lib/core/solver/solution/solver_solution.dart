import 'solver_column.dart';
import '../score/score.dart';
import '../engine/solver_state.dart';

// ---------------------------------------------------------------------------
// DaySolution
// ---------------------------------------------------------------------------

class DaySolution {
  final String dateKey;
  final List<SolverColumn> columns;

  DaySolution({required this.dateKey, required this.columns});

  SolverColumn findColumn(String columnId) =>
      columns.firstWhere((c) => c.id == columnId);
}

// ---------------------------------------------------------------------------
// SolverSolution
// ---------------------------------------------------------------------------

class SolverSolution {
  final String monthKey;
  final Map<String, DaySolution> days;
  Score score;           // mutable — updated as solver improves
  ScoreBreakdown breakdown; // mutable — updated together with score
  bool isPartial;        // mutable — true if solver stopped due to infeasible hard constraints

  SolverSolution({
    required this.monthKey,
    required this.days,
    required this.score,
    required this.breakdown,
    this.isPartial = false,
  });
}

// ---------------------------------------------------------------------------
// ConstraintConfig — user-configured constraint data passed to solver
// ---------------------------------------------------------------------------

class ConstraintConfig {
  final String typeKey;
  final String id;
  final int positionIndex;
  final double sliderBoost;
  final Map<String, dynamic> scope;
  final Map<String, dynamic> parameters;
  final bool isPinned;

  const ConstraintConfig({
    required this.typeKey,
    required this.id,
    required this.positionIndex,
    this.sliderBoost = 0.0,
    this.scope = const {},
    this.parameters = const {},
    this.isPinned = false,
  });
}

// ---------------------------------------------------------------------------
// DayColumnRef — lightweight reference to a specific column on a day
// ---------------------------------------------------------------------------

class DayColumnRef {
  final String dayKey;
  final String columnId;

  const DayColumnRef({required this.dayKey, required this.columnId});
}

// ---------------------------------------------------------------------------
// SingleAssignment — one worker-to-column assignment
// ---------------------------------------------------------------------------

class SingleAssignment {
  final String dayKey;
  final String columnId;
  final String? workerId;

  const SingleAssignment({
    required this.dayKey,
    required this.columnId,
    this.workerId,
  });
}

// ---------------------------------------------------------------------------
// SolverCommandType + SolverCommand — UI → Isolate
// ---------------------------------------------------------------------------

enum SolverCommandType { start, pause, resume, stop, updateConfig }

class SolverCommand {
  final SolverCommandType type;
  // config and input are dynamic — will be typed when SolverConfig is available
  final dynamic config;
  final dynamic input;

  const SolverCommand({required this.type, this.config, this.input});
}

// ---------------------------------------------------------------------------
// SolverFeedback — Isolate → UI
// ---------------------------------------------------------------------------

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
  final SolverResult? result;
  final InfeasibilityReport? infeasibilityReport;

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
    this.result,
    this.infeasibilityReport,
  });
}

// ---------------------------------------------------------------------------
// SolverDiff — describes a single assignment change between two solutions
// ---------------------------------------------------------------------------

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
