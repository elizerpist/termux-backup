import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Limits how many consecutive working days a worker can have.
///
/// Uses a streak counter: increments when a worker has any assignment on a day,
/// resets when they have no assignment. Each consecutive day beyond [maxDays]
/// generates a violation.
class MaxConsecutiveDays extends Constraint {
  final int maxDays;

  MaxConsecutiveDays({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : maxDays = (parameters['maxDays'] as num?)?.toInt() ?? 6,
        super(parameters: parameters);

  @override
  String get typeKey => 'max_consecutive_days';

  @override
  String get displayName => 'Max egymást követő napok';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    // Build set of work days per worker
    final workerWorkDays = <String, Set<String>>{};
    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        workerWorkDays.putIfAbsent(wId, () => {}).add(day.dateKey);
      }
    }

    final sortedDayKeys = solution.days.keys.toList()..sort();

    for (final entry in workerWorkDays.entries) {
      final wId = entry.key;
      final workDays = entry.value;

      int streak = 0;
      String? streakStart;

      for (int i = 0; i < sortedDayKeys.length; i++) {
        final dk = sortedDayKeys[i];
        final worked = workDays.contains(dk);

        if (worked) {
          streak++;
          streakStart ??= dk;

          // If previous day was not a work day, we already reset streak there
          // Check if this day continues a streak from previous day
          if (i > 0) {
            final prevDk = sortedDayKeys[i - 1];
            final prevDay = DateTime.parse(prevDk);
            final currDay = DateTime.parse(dk);
            if (currDay.difference(prevDay).inDays != 1) {
              // Non-consecutive calendar days — reset streak
              streak = 1;
              streakStart = dk;
            }
          }

          if (streak > maxDays) {
            violations.add(Violation(
              constraintId: id,
              constraintName: displayName,
              workerId: wId,
              dayKey: dk,
              penaltyScore: 1.0,
              description: 'Worker $wId: $streak consecutive work days '
                  '(started $streakStart, max is $maxDays)',
            ));
          }
        } else {
          streak = 0;
          streakStart = null;
        }
      }
    }

    return violations;
  }
}
