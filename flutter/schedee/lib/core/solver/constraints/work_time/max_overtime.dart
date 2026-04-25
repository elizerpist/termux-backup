import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Limits overtime based on each worker's individual [maxOvertimeHours] field.
///
/// OT for a worker = totalMins - (contractedHours * 60), clamped to >= 0.
/// A violation is raised if OT > worker.maxOvertimeHours * 60.
///
/// Worker objects in [input.workers] are expected to expose:
///   - id: String
///   - maxMonthlyHours: num  (contracted hours per month)
///   - maxOvertimeHours: num (OT cap, per-worker)
class MaxOvertime extends Constraint {
  MaxOvertime({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'max_overtime';

  @override
  String get displayName => 'Max túlóra';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    final workers = input.workers as List? ?? [];
    if (workers.isEmpty) return violations;

    // Build worker data map
    final workerData = <String, _WorkerOtData>{};
    for (final w in workers) {
      final wId = w.id as String?;
      if (wId == null || !isWorkerInScope(wId)) continue;
      final contractedMins =
          ((w.maxMonthlyHours as num?)?.toInt() ?? 0) * 60;
      final maxOtMins =
          ((w.maxOvertimeHours as num?)?.toInt() ?? 0) * 60;
      workerData[wId] =
          _WorkerOtData(contractedMins: contractedMins, maxOtMins: maxOtMins);
    }

    // Accumulate total minutes per worker
    final workerTotalMins = <String, int>{};
    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !workerData.containsKey(wId)) continue;
        workerTotalMins[wId] = (workerTotalMins[wId] ?? 0) + col.totalMins;
      }
    }

    for (final entry in workerTotalMins.entries) {
      final wId = entry.key;
      final data = workerData[wId];
      if (data == null) continue;

      final otMins = entry.value - data.contractedMins;
      if (otMins <= 0) continue;

      if (otMins > data.maxOtMins) {
        final excess = otMins - data.maxOtMins;
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          workerId: wId,
          penaltyScore: excess.toDouble(),
          description: 'Worker $wId: ${otMins}min overtime exceeds '
              'allowed ${data.maxOtMins}min '
              '(contracted ${data.contractedMins}min, '
              'total ${entry.value}min)',
        ));
      }
    }

    return violations;
  }
}

class _WorkerOtData {
  final int contractedMins;
  final int maxOtMins;
  const _WorkerOtData(
      {required this.contractedMins, required this.maxOtMins});
}
