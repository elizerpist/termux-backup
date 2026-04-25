import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Encourages equal distribution of overtime hours across workers.
class EvenOvertime extends Constraint {
  EvenOvertime({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'even_overtime';

  @override
  String get displayName => 'Egyenlő túlóra elosztás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
