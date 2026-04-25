import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Prevents a worker from being assigned to two overlapping columns on the
/// same day.
///
/// For each day, groups columns by assignedWorkerId and checks every pair
/// of columns for time overlap in their blocks.
class NoTimeOverlap extends Constraint {
  NoTimeOverlap({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'no_time_overlap';

  @override
  bool get isDayLocal => true;

  @override
  String get displayName => 'Időátfedés tiltás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    for (final day in solution.days.values) {
      // Group columns by worker
      final workerCols = <String, List<dynamic>>{};
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        workerCols.putIfAbsent(wId, () => []).add(col);
      }

      for (final entry in workerCols.entries) {
        final wId = entry.key;
        final cols = entry.value;
        if (cols.length < 2) continue;

        // Check all pairs of columns for block overlap
        for (int i = 0; i < cols.length; i++) {
          for (int j = i + 1; j < cols.length; j++) {
            final colA = cols[i];
            final colB = cols[j];

            // Find the earliest start and latest end of each column
            if (colA.blocks.isEmpty || colB.blocks.isEmpty) continue;

            final aStart = colA.blocks
                .map((b) => b.startMins)
                .reduce((a, b) => a < b ? a : b);
            final aEnd = colA.blocks
                .map((b) => b.endMins)
                .reduce((a, b) => a > b ? a : b);
            final bStart = colB.blocks
                .map((b) => b.startMins)
                .reduce((a, b) => a < b ? a : b);
            final bEnd = colB.blocks
                .map((b) => b.endMins)
                .reduce((a, b) => a > b ? a : b);

            // Overlap check: [aStart, aEnd) overlaps [bStart, bEnd)
            if (aStart < bEnd && bStart < aEnd) {
              final overlapMins = _overlapMins(aStart, aEnd, bStart, bEnd);
              violations.add(Violation(
                constraintId: id,
                constraintName: displayName,
                workerId: wId,
                dayKey: day.dateKey,
                columnId: colA.id,
                penaltyScore: overlapMins.toDouble(),
                description: 'Worker $wId: columns ${colA.id} and ${colB.id} '
                    'overlap by ${overlapMins}min on ${day.dateKey}',
              ));
            }
          }
        }
      }
    }

    return violations;
  }

  int _overlapMins(int aStart, int aEnd, int bStart, int bEnd) {
    final overlapStart = aStart > bStart ? aStart : bStart;
    final overlapEnd = aEnd < bEnd ? aEnd : bEnd;
    return overlapEnd > overlapStart ? overlapEnd - overlapStart : 0;
  }
}
