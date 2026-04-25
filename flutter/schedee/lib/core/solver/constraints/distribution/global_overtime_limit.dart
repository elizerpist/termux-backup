import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Caps the total overtime percentage across all workers.
class GlobalOvertimeLimit extends Constraint {
  final double maxPercentage;

  GlobalOvertimeLimit({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : maxPercentage = (parameters['maxPercentage'] as num?)?.toDouble() ?? 15.0,
        super(parameters: parameters);

  @override
  String get typeKey => 'global_overtime_limit';

  @override
  String get displayName => 'Globális túlóra korlát';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
