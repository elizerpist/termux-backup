import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Ensures a minimum number of workers are present in specified units/shifts.
class MinimumWorkers extends Constraint {
  final int minCount;
  final List<dynamic> unitIds;
  final String unitType;

  MinimumWorkers({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : minCount = (parameters['minCount'] as num?)?.toInt() ?? 2,
        unitIds = (parameters['unitIds'] as List<dynamic>?) ?? [],
        unitType = (parameters['unitType'] as String?) ?? 'shift',
        super(parameters: parameters);

  @override
  String get typeKey => 'minimum_workers';

  @override
  String get displayName => 'Minimum dolgozók';

  // ── Scope matching ─────────────────────────────────────────────────────────

  bool _columnMatchesScope(dynamic col) {
    switch (unitType) {
      case 'shift':
        final shiftId = col.parentShiftId as String?;
        return shiftId != null && unitIds.contains(shiftId);

      case 'skill':
        // col.skillIds is a Set<String> populated by recalcShadows().
        final skillIds = col.skillIds as Set<String>;
        return skillIds.any((sid) => unitIds.contains(sid));

      case 'role':
        // Check each block for a matching roleId.
        for (final block in col.blocks as List) {
          final roleId = block.roleId as String?;
          if (roleId != null && unitIds.contains(roleId)) return true;
        }
        return false;

      default:
        return false;
    }
  }

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    for (final dayEntry in solution.days.entries) {
      final dateKey = dayEntry.key;
      final daySolution = dayEntry.value;

      int filledCount = 0;
      for (final col in daySolution.columns) {
        if (col.assignedWorkerId != null && _columnMatchesScope(col)) {
          filledCount++;
        }
      }

      if (filledCount < minCount) {
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          dayKey: dateKey,
          penaltyScore: (minCount - filledCount).toDouble(),
          description:
              'Only $filledCount/$minCount workers assigned for $unitType scope on $dateKey',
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

    for (final dateKey in affectedDayKeys) {
      final daySolution = solution.days[dateKey];
      if (daySolution == null) continue;

      int filledCount = 0;
      for (final col in daySolution.columns) {
        if (col.assignedWorkerId != null && _columnMatchesScope(col)) {
          filledCount++;
        }
      }

      if (filledCount < minCount) {
        violations.add(Violation(
          constraintId: id,
          constraintName: displayName,
          dayKey: dateKey,
          penaltyScore: (minCount - filledCount).toDouble(),
          description:
              'Only $filledCount/$minCount workers assigned for $unitType scope on $dateKey',
        ));
      }
    }

    return violations;
  }
}
