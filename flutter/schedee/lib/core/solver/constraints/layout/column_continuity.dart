import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Maintains column continuity so the same worker stays in a column across days.
class ColumnContinuity extends Constraint {
  ColumnContinuity({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'column_continuity';

  @override
  String get displayName => 'Oszlop folyamatosság';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
