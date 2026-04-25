import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Limits the total minutes a worker can be scheduled in a single day.
///
/// Sums all column.totalMins assigned to a worker per day.
/// Any excess beyond [maxHours] * 60 is penalised.
class MaxDailyHours extends Constraint {
  final int maxHours;

  MaxDailyHours({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : maxHours = (parameters['maxHours'] as num?)?.toInt() ?? 12,
       super(parameters: parameters);

  @override
  String get typeKey => 'max_daily_hours';

  @override
  bool get isDayLocal => true;

  @override
  String get displayName => 'Max napi óraszám';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];
    final maxMins = maxHours * 60;

    for (final day in solution.days.values) {
      // Accumulate minutes per worker for this day
      final workerMins = <String, int>{};
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        workerMins[wId] = (workerMins[wId] ?? 0) + col.totalMins;
      }

      for (final entry in workerMins.entries) {
        if (entry.value > maxMins) {
          final excess = entry.value - maxMins;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: entry.key,
            dayKey: day.dateKey,
            penaltyScore: excess.toDouble(),
            description: 'Worker ${entry.key}: ${entry.value}min on '
                '${day.dateKey} exceeds max ${maxMins}min (${maxHours}h)',
          ));
        }
      }
    }

    return violations;
  }
}
