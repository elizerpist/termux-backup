import 'dart:math';
import 'heuristic.dart';
import 'heuristic_helpers.dart';
import '../solution/solver_solution.dart';
import '../score/score_engine.dart';

class StrongestFit implements IHeuristic {
  @override
  SolverSolution build(SolverSolution initial, dynamic input, IScoreEngine scoreEngine, Random random) {
    for (final day in initial.days.values) {
      final usedToday = <String>{};
      for (final col in day.columns) {
        if (col.assignedWorkerId != null) usedToday.add(col.assignedWorkerId!);
      }
      final unassigned = day.columns.where((c) => !c.workerLocked && c.assignedWorkerId == null).toList();

      for (final col in unassigned) {
        final compatible = getCompatible(col, input).where((w) => !usedToday.contains(w.id)).toList();
        if (compatible.isEmpty) continue;

        dynamic bestWorker;
        double bestScoreTotal = double.negativeInfinity;

        for (final worker in compatible) {
          col.assignedWorkerId = worker.id as String;
          col.recalcShadows();
          final score = scoreEngine.calculateFull(initial, input);
          if (score.total > bestScoreTotal) {
            bestScoreTotal = score.total;
            bestWorker = worker;
          }
        }

        if (bestWorker != null) {
          col.assignedWorkerId = bestWorker.id as String;
          col.recalcShadows();
          usedToday.add(bestWorker.id as String);
        } else {
          col.assignedWorkerId = null;
        }
      }
    }
    return initial;
  }

  @override
  String get name => 'Strongest Fit';
}
