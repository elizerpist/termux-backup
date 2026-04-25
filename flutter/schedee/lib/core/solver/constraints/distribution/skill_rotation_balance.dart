import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Balances the assignment of skill-specific roles across eligible workers.
class SkillRotationBalance extends Constraint {
  SkillRotationBalance({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'skill_rotation_balance';

  @override
  String get displayName => 'Készség rotáció egyensúly';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
