import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Encourages equal distribution of total worked hours across workers.
class EvenHours extends Constraint {
  EvenHours({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'even_hours';

  @override
  String get displayName => 'Egyenlő óraelosztás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
