import 'dart:math';
import 'heuristic.dart';
import 'heuristic_helpers.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../score/score_engine.dart';

class RegretBased implements IHeuristic {
  @override
  SolverSolution build(SolverSolution initial, dynamic input, IScoreEngine scoreEngine, Random random) {
    // Collect all unassigned columns across all days
    final allUnassigned = <_ColRef>[];
    for (final day in initial.days.values) {
      for (final col in day.columns) {
        if (!col.workerLocked && col.assignedWorkerId == null) {
          allUnassigned.add(_ColRef(day.dateKey, col));
        }
      }
    }

    final usedPerDay = <String, Set<String>>{};
    for (final day in initial.days.values) {
      usedPerDay[day.dateKey] = {};
      for (final col in day.columns) {
        if (col.assignedWorkerId != null) usedPerDay[day.dateKey]!.add(col.assignedWorkerId!);
      }
    }

    while (allUnassigned.isNotEmpty) {
      _ColRef? highestRegretRef;
      dynamic bestWorkerForHighest;
      double highestRegret = double.negativeInfinity;

      for (final ref in allUnassigned) {
        final used = usedPerDay[ref.dayKey]!;
        final compatible = getCompatible(ref.col, input).where((w) => !used.contains(w.id)).toList();
        if (compatible.isEmpty) continue;

        // Score every compatible worker
        final scores = <dynamic, double>{};
        for (final worker in compatible) {
          ref.col.assignedWorkerId = worker.id as String;
          ref.col.recalcShadows();
          scores[worker] = scoreEngine.calculateFull(initial, input).total;
        }
        ref.col.assignedWorkerId = null;

        // Sort descending by score
        final sorted = scores.entries.toList()..sort((a, b) => b.value.compareTo(a.value));

        final bestScore = sorted[0].value;
        final secondBest = sorted.length > 1 ? sorted[1].value : double.negativeInfinity;
        final regret = bestScore - secondBest;

        if (regret > highestRegret) {
          highestRegret = regret;
          highestRegretRef = ref;
          bestWorkerForHighest = sorted[0].key;
        }
      }

      if (highestRegretRef == null) break;

      highestRegretRef.col.assignedWorkerId = bestWorkerForHighest.id as String;
      highestRegretRef.col.recalcShadows();
      usedPerDay[highestRegretRef.dayKey]!.add(bestWorkerForHighest.id as String);
      allUnassigned.remove(highestRegretRef);
    }

    return initial;
  }

  @override
  String get name => 'Regret-based';
}

class _ColRef {
  final String dayKey;
  final SolverColumn col;
  _ColRef(this.dayKey, this.col);
}
