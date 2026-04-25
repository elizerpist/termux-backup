import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Balances weekly worked hours between workers across the schedule.
class WeeklyHoursBalance extends Constraint {
  WeeklyHoursBalance({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'weekly_hours_balance';

  @override
  String get displayName => 'Heti óra egyensúly';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
