import 'dart:math';
import 'heuristic.dart';
import 'heuristic_helpers.dart';
import '../solution/solver_solution.dart';
import '../score/score_engine.dart';

class CombinedHeuristic implements IHeuristic {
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

    final sortedDayKeys = initial.days.keys.toList()..sort();
    for (final dayKey in sortedDayKeys) {
      final day = initial.days[dayKey]!;
      final usedToday = <String>{};
      for (final col in day.columns) {
        if (col.assignedWorkerId != null) {
          usedToday.add(col.assignedWorkerId!);
          workerLoad[col.assignedWorkerId!] =
              (workerLoad[col.assignedWorkerId!] ?? 0) + col.totalMins;
        }
      }

      // FFD sort: hardest columns (fewest compatible workers) first
      final unassigned = day.columns
          .where((c) => !c.workerLocked && c.assignedWorkerId == null)
          .toList()
        ..sort((a, b) =>
            compatibleCount(a, input).compareTo(compatibleCount(b, input)));

      // WeakestFit assignment
      for (final col in unassigned) {
        final allCompatible = getCompatible(col, input);
        final available = allCompatible
            .where((w) => !usedToday.contains(w.id as String))
            .toList()
          ..shuffle(random)
          ..sort((a, b) =>
              (workerLoad[a.id as String] ?? 0).compareTo(workerLoad[b.id as String] ?? 0));

        if (available.isEmpty) continue;
        final worker = available.first;
        col.assignedWorkerId = worker.id as String;
        usedToday.add(worker.id as String);
        workerLoad[worker.id as String] =
            (workerLoad[worker.id as String] ?? 0) + col.totalMins;
      }
    }
    return initial;
  }

  @override
  String get name => 'Combined (FFD + Weakest Fit)';
}
