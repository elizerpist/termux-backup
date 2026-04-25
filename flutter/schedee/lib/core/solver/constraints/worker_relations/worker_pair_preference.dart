import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Prefers scheduling two specified workers together on the same shift.
class WorkerPairPreference extends Constraint {
  final List<dynamic> pairs;

  WorkerPairPreference({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : pairs = (parameters['pairs'] as List<dynamic>?) ?? [],
        super(parameters: parameters);

  @override
  String get typeKey => 'worker_pair_preference';

  @override
  String get displayName => 'Dolgozópár preferencia';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    for (final dayEntry in solution.days.entries) {
      final dateKey = dayEntry.key;
      final daySolution = dayEntry.value;

      final assignedWorkers = daySolution.columns
          .map((col) => col.assignedWorkerId)
          .whereType<String>()
          .toSet();

      for (final pair in pairs) {
        final map = pair as Map<String, dynamic>;
        final workerA = map['workerA'] as String;
        final workerB = map['workerB'] as String;

        final aAssigned = assignedWorkers.contains(workerA);
        final bAssigned = assignedWorkers.contains(workerB);

        // Violation: exactly one is working (XOR).
        if (aAssigned != bAssigned) {
          final working = aAssigned ? workerA : workerB;
          final absent = aAssigned ? workerB : workerA;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: working,
            dayKey: dateKey,
            penaltyScore: 1.0,
            description:
                'Preferred pair: $working is working but $absent is not on $dateKey',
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

    final relevantPairs = pairs.where((pair) {
      final map = pair as Map<String, dynamic>;
      return affectedWorkerIds.contains(map['workerA'] as String) ||
          affectedWorkerIds.contains(map['workerB'] as String);
    }).toList();

    for (final dateKey in affectedDayKeys) {
      final daySolution = solution.days[dateKey];
      if (daySolution == null) continue;

      final assignedWorkers = daySolution.columns
          .map((col) => col.assignedWorkerId)
          .whereType<String>()
          .toSet();

      for (final pair in relevantPairs) {
        final map = pair as Map<String, dynamic>;
        final workerA = map['workerA'] as String;
        final workerB = map['workerB'] as String;

        final aAssigned = assignedWorkers.contains(workerA);
        final bAssigned = assignedWorkers.contains(workerB);

        if (aAssigned != bAssigned) {
          final working = aAssigned ? workerA : workerB;
          final absent = aAssigned ? workerB : workerA;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: working,
            dayKey: dateKey,
            penaltyScore: 1.0,
            description:
                'Preferred pair: $working is working but $absent is not on $dateKey',
          ));
        }
      }
    }

    return violations;
  }
}
