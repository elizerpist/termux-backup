import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';
import '../../../models/day_card.dart';

/// Prefers scheduling workers on days they marked as preferred (green card).
class GreenDayPreference extends Constraint {
  GreenDayPreference({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'green_day_preference';

  @override
  String get displayName => 'Preferencia nap';

  // Override to use per-violation penaltyScore weighting.
  @override
  double calculateScore(List<Violation> violations) {
    if (violations.isEmpty) return 0.0;
    if (isPinned) return super.calculateScore(violations);
    final basePenalty =
        violations.fold(0.0, (sum, v) => sum + v.penaltyScore);
    return basePenalty * (1.0 + sliderBoost);
  }

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    // Collect IDs of all green day cards.
    final greenCardIds = <String>{};
    for (final dc in input.dayCards as List) {
      if ((dc as DayCard).type == DayCardType.green) {
        greenCardIds.add(dc.id);
      }
    }
    if (greenCardIds.isEmpty) return violations;

    final workerDayCards =
        input.workerDayCards as Map<String, Map<String, String>>;
    final workerCardConfigs =
        input.workerCardConfigs as Map<String, Map<String, double>>;

    for (final workerEntry in workerDayCards.entries) {
      final workerId = workerEntry.key;
      final dayCardMap = workerEntry.value;

      for (final dayEntry in dayCardMap.entries) {
        final dateKey = dayEntry.key;
        final cardId = dayEntry.value;

        if (!greenCardIds.contains(cardId)) continue;

        final daySolution = solution.days[dateKey];
        if (daySolution == null) continue;

        final isAssigned = daySolution.columns
            .any((col) => col.assignedWorkerId == workerId);

        if (!isAssigned) {
          final weight = workerCardConfigs[workerId]?[cardId] ?? 1.0;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerId,
            dayKey: dateKey,
            penaltyScore: weight,
            description:
                'Worker $workerId not assigned on green card day $dateKey',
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

    final greenCardIds = <String>{};
    for (final dc in input.dayCards as List) {
      if ((dc as DayCard).type == DayCardType.green) {
        greenCardIds.add(dc.id);
      }
    }
    if (greenCardIds.isEmpty) return violations;

    final workerDayCards =
        input.workerDayCards as Map<String, Map<String, String>>;
    final workerCardConfigs =
        input.workerCardConfigs as Map<String, Map<String, double>>;

    for (final workerId in affectedWorkerIds) {
      final dayCardMap = workerDayCards[workerId];
      if (dayCardMap == null) continue;

      for (final dateKey in affectedDayKeys) {
        final cardId = dayCardMap[dateKey];
        if (cardId == null || !greenCardIds.contains(cardId)) continue;

        final daySolution = solution.days[dateKey];
        if (daySolution == null) continue;

        final isAssigned = daySolution.columns
            .any((col) => col.assignedWorkerId == workerId);

        if (!isAssigned) {
          final weight = workerCardConfigs[workerId]?[cardId] ?? 1.0;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerId,
            dayKey: dateKey,
            penaltyScore: weight,
            description:
                'Worker $workerId not assigned on green card day $dateKey',
          ));
        }
      }
    }

    return violations;
  }
}
