import 'dart:math';
import 'heuristic.dart';
import 'heuristic_helpers.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../score/score_engine.dart';

class WeakestFit implements IHeuristic {
  @override
  SolverSolution build(
    SolverSolution initial,
    dynamic input,
    IScoreEngine scoreEngine,
    Random random,
  ) {
    final workerLoad = <String, int>{};
    for (final w in (input.workers as List)) {
      workerLoad[w.id as String] = 0;
    }

    // Count existing assignments
    for (final day in initial.days.values) {
      for (final col in day.columns) {
        if (col.assignedWorkerId != null) {
          workerLoad[col.assignedWorkerId!] =
              (workerLoad[col.assignedWorkerId!] ?? 0) + col.totalMins;
        }
      }
    }

    for (final day in initial.days.values) {
      final usedToday = <String>{};
      for (final col in day.columns) {
        if (col.assignedWorkerId != null) {
          usedToday.add(col.assignedWorkerId!);
        }
      }

      final unassigned = day.columns
          .where((c) => !c.workerLocked && c.assignedWorkerId == null)
          .toList();

      for (final col in unassigned) {
        final compatible = getCompatible(col, input)
            .where((w) => !usedToday.contains(w.id))
            .toList()
          ..sort((a, b) =>
              (workerLoad[a.id] ?? 0).compareTo(workerLoad[b.id] ?? 0));
        if (compatible.isEmpty) continue;
        final worker = compatible.first;
        col.assignedWorkerId = worker.id as String;
        usedToday.add(worker.id as String);
        workerLoad[worker.id as String] =
            (workerLoad[worker.id as String] ?? 0) + col.totalMins;
      }
    }
    return initial;
  }

  @override
  String get name => 'Weakest Fit';
}
