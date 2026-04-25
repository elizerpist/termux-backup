import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Limits how many weekends in a row a worker can be scheduled to work.
class ConsecutiveWeekendOff extends Constraint {
  final int maxConsecutiveWorkedWeekends;

  ConsecutiveWeekendOff({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : maxConsecutiveWorkedWeekends =
            (parameters['maxConsecutiveWorkedWeekends'] as num?)?.toInt() ?? 2,
        super(parameters: parameters);

  @override
  String get typeKey => 'consecutive_weekend_off';

  @override
  String get displayName => 'Egymást követő hétvégék korlátja';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
