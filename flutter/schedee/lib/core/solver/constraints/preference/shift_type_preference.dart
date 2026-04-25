import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Respects per-worker shift-type preferences when assigning shifts.
class ShiftTypePreference extends Constraint {
  final Map<String, dynamic> workerShiftPrefs;

  ShiftTypePreference({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : workerShiftPrefs =
            (parameters['workerShiftPrefs'] as Map<String, dynamic>?) ?? {},
        super(parameters: parameters);

  @override
  String get typeKey => 'shift_type_preference';

  @override
  String get displayName => 'Műszak típus preferencia';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    for (final dayEntry in solution.days.entries) {
      final dateKey = dayEntry.key;
      final daySolution = dayEntry.value;

      for (final col in daySolution.columns) {
        final workerId = col.assignedWorkerId;
        if (workerId == null) continue;

        final rawPrefs = workerShiftPrefs[workerId];
        if (rawPrefs == null) continue;

        // Accept both List<dynamic> and List<String>.
        final prefs = (rawPrefs as List).map((e) => e as String).toList();

        final shiftId = col.parentShiftId;
        if (shiftId == null) continue;

        if (!prefs.contains(shiftId)) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerId,
            dayKey: dateKey,
            columnId: col.id,
            penaltyScore: 1.0,
            description:
                'Worker $workerId assigned to non-preferred shift $shiftId on $dateKey',
          ));
        }
      }
    }

    return violations;
  }

  @override
  List<Violation> evaluateDelta(
    SolverSolution solution,
    dynamic input,
    Set<String> affectedWorkerIds,
    Set<String> affectedDayKeys,
  ) {
    final violations = <Violation>[];

    for (final dateKey in affectedDayKeys) {
      final daySolution = solution.days[dateKey];
      if (daySolution == null) continue;

      for (final col in daySolution.columns) {
        final workerId = col.assignedWorkerId;
        if (workerId == null || !affectedWorkerIds.contains(workerId)) continue;

        final rawPrefs = workerShiftPrefs[workerId];
        if (rawPrefs == null) continue;

        final prefs = (rawPrefs as List).map((e) => e as String).toList();

        final shiftId = col.parentShiftId;
        if (shiftId == null) continue;

        if (!prefs.contains(shiftId)) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerId,
            dayKey: dateKey,
            columnId: col.id,
            penaltyScore: 1.0,
            description:
                'Worker $workerId assigned to non-preferred shift $shiftId on $dateKey',
          ));
        }
      }
    }

    return violations;
  }
}
