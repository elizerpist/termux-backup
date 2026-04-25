import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Guarantees a minimum number of free days per week for each worker.
///
/// Uses a 7-day sliding window across sorted day keys. Within each window of
/// 7 consecutive calendar days, the number of rest days (days with no
/// assignment) must be >= [freeDaysPerWeek].
class WeeklyRestGuarantee extends Constraint {
  final int freeDaysPerWeek;

  WeeklyRestGuarantee({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : freeDaysPerWeek = (parameters['freeDaysPerWeek'] as num?)?.toInt() ?? 1,
        super(parameters: parameters);

  @override
  String get typeKey => 'weekly_rest_guarantee';

  @override
  String get displayName => 'Heti pihenőnap garancia';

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
    if (sortedDayKeys.isEmpty) return violations;

    // Sliding window of 7 consecutive calendar days
    for (final entry in workerWorkDays.entries) {
      final wId = entry.key;
      final workDays = entry.value;

      // Find all 7-day windows within the month's days
      final reported = <String>{};
      for (int i = 0; i < sortedDayKeys.length; i++) {
        final windowStart = DateTime.parse(sortedDayKeys[i]);
        final windowEnd = windowStart.add(const Duration(days: 6));

        // Collect all days in this 7-day window
        final windowDays = sortedDayKeys
            .where((dk) {
              final d = DateTime.parse(dk);
              return !d.isBefore(windowStart) && !d.isAfter(windowEnd);
            })
            .toList();

        if (windowDays.length < 7) continue; // incomplete window, skip

        final restDays =
            windowDays.where((dk) => !workDays.contains(dk)).length;

        if (restDays < freeDaysPerWeek) {
          // Report at most once per window start to avoid duplicates
          final windowKey = sortedDayKeys[i];
          if (!reported.contains(windowKey)) {
            reported.add(windowKey);
            violations.add(Violation(
              constraintId: id,
              constraintName: displayName,
              workerId: wId,
              dayKey: windowKey,
              penaltyScore: (freeDaysPerWeek - restDays).toDouble(),
              description:
                  'Worker $wId: only $restDays rest day(s) in 7-day window '
                  'starting $windowKey (required: $freeDaysPerWeek)',
            ));
          }
        }
      }
    }

    return violations;
  }
}
