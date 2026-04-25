import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Requires a minimum number of specific workers to be on the same shift.
class WorkTogether extends Constraint {
  final List<dynamic> workerIds;
  final int minTogether;

  WorkTogether({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : workerIds = (parameters['workerIds'] as List<dynamic>?) ?? [],
        minTogether = (parameters['minTogether'] as num?)?.toInt() ?? 2,
        super(parameters: parameters);

  @override
  String get typeKey => 'work_together';

  @override
  String get displayName => 'Együtt dolgozás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];
    final workerSet = workerIds.map((e) => e as String).toSet();

    for (final dayEntry in solution.days.entries) {
      final dateKey = dayEntry.key;
      final daySolution = dayEntry.value;

      final assignedWorkers = daySolution.columns
          .map((col) => col.assignedWorkerId)
          .whereType<String>()
          .toSet();

      final groupCount = assignedWorkers.where(workerSet.contains).length;

      // Violation only if some group members are working but not enough.
      if (groupCount > 0 && groupCount < minTogether) {
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          dayKey: dateKey,
          penaltyScore: (minTogether - groupCount).toDouble(),
          description:
              'Only $groupCount of ${workerIds.length} group workers assigned on $dateKey, minimum is $minTogether',
        ));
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
    final workerSet = workerIds.map((e) => e as String).toSet();

    // Only re-check if at least one affected worker is in the group.
    final groupAffected = affectedWorkerIds.any(workerSet.contains);
    if (!groupAffected) return violations;

    for (final dateKey in affectedDayKeys) {
      final daySolution = solution.days[dateKey];
      if (daySolution == null) continue;

      final assignedWorkers = daySolution.columns
          .map((col) => col.assignedWorkerId)
          .whereType<String>()
          .toSet();

      final groupCount = assignedWorkers.where(workerSet.contains).length;

      if (groupCount > 0 && groupCount < minTogether) {
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          dayKey: dateKey,
          penaltyScore: (minTogether - groupCount).toDouble(),
          description:
              'Only $groupCount of ${workerIds.length} group workers assigned on $dateKey, minimum is $minTogether',
        ));
      }
    }

    return violations;
  }
}
