import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Enforces a round-robin rotation pattern across workers for shift assignment.
class RrPattern extends Constraint {
  RrPattern({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'rr_pattern';

  @override
  String get displayName => 'Körrotáció minta';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
