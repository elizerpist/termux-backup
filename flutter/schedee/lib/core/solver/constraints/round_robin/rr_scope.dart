import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Defines the scope boundary for a round-robin rotation group.
class RrScope extends Constraint {
  RrScope({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'rr_scope';

  @override
  String get displayName => 'Körrotáció hatókör';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
