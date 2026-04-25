import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Limits the number of night shifts a worker can have per month.
///
/// A shift is considered a "night shift" if any of its blocks starts at or
/// after [nightStartMins] (default: 1320 = 22:00).
///
/// Each worker may not exceed [maxNightShifts] night shifts per month.
class NightShiftMonthlyLimit extends Constraint {
  final int maxNightShifts;
  final int nightStartMins;

  NightShiftMonthlyLimit({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : maxNightShifts = (parameters['maxNightShifts'] as num?)?.toInt() ?? 8,
        nightStartMins =
            (parameters['nightStartMins'] as num?)?.toInt() ?? 1320,
        super(parameters: parameters);

  @override
  String get typeKey => 'night_shift_monthly_limit';

  @override
  String get displayName => 'Éjszakai műszak havi korlát';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    // Count night shifts per worker across the whole month
    final workerNightCount = <String, int>{};

    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;

        final isNightShift =
            col.blocks.any((b) => b.startMins >= nightStartMins);
        if (isNightShift) {
          workerNightCount[wId] = (workerNightCount[wId] ?? 0) + 1;
        }
      }
    }

    for (final entry in workerNightCount.entries) {
      if (entry.value > maxNightShifts) {
        final excess = entry.value - maxNightShifts;
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          workerId: entry.key,
          penaltyScore: excess.toDouble(),
          description: 'Worker ${entry.key}: ${entry.value} night shifts '
              'this month (max: $maxNightShifts)',
        ));
      }
    }

    return violations;
  }
}
