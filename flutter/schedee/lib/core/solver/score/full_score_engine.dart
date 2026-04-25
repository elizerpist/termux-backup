import 'score.dart';
import 'score_engine.dart';
import '../solution/solver_solution.dart';
import '../moves/move.dart';
import '../constraints/constraint.dart';

class FullScoreEngine implements IScoreEngine {
  final List<Constraint> constraints;
  final dynamic input;  // SolverInput (typed as dynamic to avoid circular deps)
  Score _lastScore = Score.empty();

  FullScoreEngine(this.constraints, this.input);

  @override
  Score calculateFull(SolverSolution solution, dynamic input) {
    final constraintScores = <String, double>{};

    for (final constraint in constraints) {
      if (!constraint.enabled) continue;
      final violations = constraint.evaluate(solution, input);
      constraintScores[constraint.id] = constraint.calculateScore(violations);
    }

    final total = constraintScores.values.fold(0.0, (sum, s) => sum + s);
    _lastScore = Score(constraintScores: constraintScores, total: total);
    return _lastScore;
  }

  @override
  Score calculateDelta(SolverSolution solution, dynamic input, IMove lastMove, Score previousScore) {
    // Full engine has no delta optimization — always recalculates everything
    return calculateFull(solution, input);
  }

  @override
  Score calculate(SolverSolution solution, IMove? move) {
    return calculateFull(solution, input);
  }

  @override
  ScoreBreakdown getBreakdown(SolverSolution solution, dynamic input) {
    final violationsByConstraint = <String, List<Violation>>{};
    final violationsByWorker = <String, Map<String, int>>{};
    final violationsByDay = <String, Map<String, int>>{};

    for (final constraint in constraints) {
      if (!constraint.enabled) continue;
      final violations = constraint.evaluate(solution, input);
      violationsByConstraint[constraint.id] = violations;

      for (final v in violations) {
        if (v.workerId != null) {
          violationsByWorker
              .putIfAbsent(v.workerId!, () => {})
              .update(constraint.id, (c) => c + 1, ifAbsent: () => 1);
        }
        if (v.dayKey != null) {
          violationsByDay
              .putIfAbsent(v.dayKey!, () => {})
              .update(constraint.id, (c) => c + 1, ifAbsent: () => 1);
        }
      }
    }

    return ScoreBreakdown(
      violationsByConstraint: violationsByConstraint,
      violationsByWorker: violationsByWorker,
      violationsByDay: violationsByDay,
    );
  }
}
