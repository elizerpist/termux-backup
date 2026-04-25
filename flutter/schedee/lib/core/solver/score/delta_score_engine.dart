import 'score.dart';
import 'score_engine.dart';
import '../solution/solver_solution.dart';
import '../moves/move.dart';
import '../constraints/constraint.dart';
import '../engine/solver_state.dart';

class DeltaScoreEngine implements IScoreEngine {
  final List<Constraint> constraints;
  final dynamic input;
  Score _lastScore = Score.empty();

  // Per-constraint, per-day score cache (only for isDayLocal constraints).
  final Map<String, Map<String, double>> _dayScores = {};

  // Per-constraint total score.
  final Map<String, double> _constraintTotals = {};

  // Full violation cache for non-day-local constraints.
  final Map<String, List<Violation>> _cachedViolations = {};

  // Reusable single-day solution to avoid per-step allocation.
  late final SolverSolution _tempSingleDay = SolverSolution(
    monthKey: '',
    days: _tempDayMap,
    score: Score.empty(),
    breakdown: ScoreBreakdown.empty(),
  );
  final Map<String, DaySolution> _tempDayMap = {};

  // Reusable score map to avoid Map.from() per delta call.
  final Map<String, double> _reuseScoreMap = {};

  DeltaScoreEngine(this.constraints, this.input);

  /// Evaluate a single day using the reusable temp solution (zero allocation).
  List<Violation> _evalDay(Constraint c, String dayKey, DaySolution day) {
    _tempDayMap.clear();
    _tempDayMap[dayKey] = day;
    return c.evaluate(_tempSingleDay, input);
  }

  @override
  Score calculateFull(SolverSolution solution, dynamic input) {
    final constraintScores = <String, double>{};
    _dayScores.clear();
    _constraintTotals.clear();
    _cachedViolations.clear();

    for (final constraint in constraints) {
      if (!constraint.enabled) continue;

      if (constraint.isDayLocal) {
        double total = 0;
        final perDay = <String, double>{};

        for (final entry in solution.days.entries) {
          final violations = _evalDay(constraint, entry.key, entry.value);
          final dayScore = constraint.calculateScore(violations);
          perDay[entry.key] = dayScore;
          total += dayScore;
        }

        _dayScores[constraint.id] = perDay;
        _constraintTotals[constraint.id] = total;
        constraintScores[constraint.id] = total;
      } else {
        final violations = constraint.evaluate(solution, input);
        _cachedViolations[constraint.id] = violations;
        final score = constraint.calculateScore(violations);
        _constraintTotals[constraint.id] = score;
        constraintScores[constraint.id] = score;
      }
    }

    final total = constraintScores.values.fold(0.0, (sum, s) => sum + s);
    _lastScore = Score(constraintScores: constraintScores, total: total);
    return _lastScore;
  }

  @override
  Score calculateDelta(
    SolverSolution solution,
    dynamic input,
    IMove lastMove,
    Score previousScore,
  ) {
    final affectedDays = lastMove.affectedDayKeys;
    final affectedWorkers = lastMove.affectedWorkerIds;

    // Reuse map instead of Map.from() allocation.
    _reuseScoreMap.clear();
    _reuseScoreMap.addAll(previousScore.constraintScores);

    for (final constraint in constraints) {
      if (!constraint.enabled) continue;

      if (constraint.isDayLocal) {
        final perDay = _dayScores[constraint.id];
        if (perDay == null) continue;

        var total = _constraintTotals[constraint.id] ?? 0;

        for (final dayKey in affectedDays) {
          total -= perDay[dayKey] ?? 0;

          final day = solution.days[dayKey];
          if (day == null) {
            perDay.remove(dayKey);
            continue;
          }

          final violations = _evalDay(constraint, dayKey, day);
          final newDayScore = constraint.calculateScore(violations);
          perDay[dayKey] = newDayScore;
          total += newDayScore;
        }

        _constraintTotals[constraint.id] = total;
        _reuseScoreMap[constraint.id] = total;
      } else {
        if (!_isAffected(constraint, affectedWorkers, affectedDays)) continue;

        final violations = constraint.evaluateDelta(
          solution, input, affectedWorkers, affectedDays,
        );
        _cachedViolations[constraint.id] = violations;
        final score = constraint.calculateScore(violations);
        _constraintTotals[constraint.id] = score;
        _reuseScoreMap[constraint.id] = score;
      }
    }

    final total = _reuseScoreMap.values.fold(0.0, (sum, s) => sum + s);
    _lastScore = Score(
      constraintScores: Map.unmodifiable(_reuseScoreMap),
      total: total,
    );
    return _lastScore;
  }

  @override
  Score calculate(SolverSolution solution, IMove? move) {
    if (move != null && _lastScore.constraintScores.isNotEmpty) {
      return calculateDelta(solution, input, move, _lastScore);
    }
    return calculateFull(solution, input);
  }

  bool _isAffected(
    Constraint constraint,
    Set<String> affectedWorkers,
    Set<String> affectedDays,
  ) {
    if (constraint.scope.isGlobal) return true;

    // Multi-scope: check ALL active scope types (AND logic).
    // If ANY scope type doesn't intersect with affected entities → not affected.
    for (final entry in constraint.scope.scopes.entries) {
      final type = entry.key;
      final ids = entry.value;
      if (ids.isEmpty || type == ScopeType.global) continue;

      final affected = switch (type) {
        ScopeType.perWorker => affectedWorkers.any((w) => ids.contains(w)),
        ScopeType.perDayType => affectedDays.any((d) => ids.contains(d)),
        // For shift/skill/role/tag scopes, we can't cheaply determine
        // if the affected columns intersect, so conservatively return true.
        _ => true,
      };
      if (!affected) return false;
    }
    return true;
  }

  @override
  ScoreBreakdown getBreakdown(SolverSolution solution, dynamic input) {
    final violationsByConstraint = <String, List<Violation>>{};
    final byWorker = <String, Map<String, int>>{};
    final byDay = <String, Map<String, int>>{};

    for (final constraint in constraints) {
      if (!constraint.enabled) continue;
      final violations = constraint.evaluate(solution, input);
      violationsByConstraint[constraint.id] = violations;

      for (final v in violations) {
        if (v.workerId != null) {
          byWorker
              .putIfAbsent(v.workerId!, () => {})
              .update(constraint.id, (c) => c + 1, ifAbsent: () => 1);
        }
        if (v.dayKey != null) {
          byDay
              .putIfAbsent(v.dayKey!, () => {})
              .update(constraint.id, (c) => c + 1, ifAbsent: () => 1);
        }
      }
    }

    return ScoreBreakdown(
      violationsByConstraint: violationsByConstraint,
      violationsByWorker: byWorker,
      violationsByDay: byDay,
    );
  }
}
