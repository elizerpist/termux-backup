import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Prevents two specified workers from being scheduled on the same shift.
class WorkerPairBan extends Constraint {
  final List<dynamic> pairs;

  WorkerPairBan({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : pairs = (parameters['pairs'] as List<dynamic>?) ?? [],
        super(parameters: parameters);

  @override
  String get typeKey => 'worker_pair_ban';

  @override
  String get displayName => 'Dolgozópár tiltás';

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

        if (assignedWorkers.contains(workerA) &&
            assignedWorkers.contains(workerB)) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerA,
            dayKey: dateKey,
            penaltyScore: 1.0,
            description:
                'Banned pair ($workerA, $workerB) both assigned on $dateKey',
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

    // Only check pairs involving at least one affected worker.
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

        if (assignedWorkers.contains(workerA) &&
            assignedWorkers.contains(workerB)) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: workerA,
            dayKey: dateKey,
            penaltyScore: 1.0,
            description:
                'Banned pair ($workerA, $workerB) both assigned on $dateKey',
          ));
        }
      }
    }

    return violations;
  }
}
