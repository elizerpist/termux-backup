import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Penalises large time gaps between consecutive shifts within a column.
class ColumnGapPenalty extends Constraint {
  final int maxGapMins;

  ColumnGapPenalty({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : maxGapMins = (parameters['maxGapMins'] as num?)?.toInt() ?? 60,
        super(parameters: parameters);

  @override
  String get typeKey => 'column_gap_penalty';

  @override
  String get displayName => 'Oszlop hézag büntetés';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
