import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// During reoptimisation, penalises deviations from the existing schedule.
class MinimizeChanges extends Constraint {
  MinimizeChanges({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'minimize_changes';

  @override
  String get displayName => 'Változások minimalizálása';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
