import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Penalises unnecessary extra columns in the schedule layout.
class MinimizeColumns extends Constraint {
  MinimizeColumns({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'minimize_columns';

  @override
  String get displayName => 'Oszlopok minimalizálása';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
