import 'dart:math';
import 'heuristic.dart';
import 'heuristic_helpers.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../score/score_engine.dart';

class FirstFitDecreasing implements IHeuristic {
  @override
  SolverSolution build(
    SolverSolution initial,
    dynamic input,
    IScoreEngine scoreEngine,
    Random random,
  ) {
    for (final day in initial.days.values) {
      final unassigned = day.columns
          .where((c) => !c.workerLocked && c.assignedWorkerId == null)
          .toList()
        ..sort((a, b) =>
            compatibleCount(a, input).compareTo(compatibleCount(b, input)));

      final usedWorkerIds = <String>{};
      for (final col in day.columns) {
        if (col.workerLocked && col.assignedWorkerId != null) {
          usedWorkerIds.add(col.assignedWorkerId!);
        }
      }

      for (final col in unassigned) {
        final compatible = getCompatible(col, input)
            .where((w) => !usedWorkerIds.contains(w.id as String))
            .toList();
        if (compatible.isEmpty) continue;
        // Random worker selection — no built-in load balancing
        final worker = compatible[random.nextInt(compatible.length)];
        col.assignedWorkerId = worker.id as String;
        usedWorkerIds.add(worker.id as String);
      }
    }
    return initial;
  }

  @override
  String get name => 'First Fit Decreasing';
}
