import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Promotes fair distribution of weekend shifts among workers.
class WeekendFairness extends Constraint {
  WeekendFairness({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'weekend_fairness';

  @override
  String get displayName => 'Hétvégi igazságosság';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
