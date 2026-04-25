import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Penalises columns that appear on isolated days with no adjacent occupancy.
class OrphanColumnPenalty extends Constraint {
  OrphanColumnPenalty({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'orphan_column_penalty';

  @override
  String get displayName => 'Árva oszlop büntetés';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
