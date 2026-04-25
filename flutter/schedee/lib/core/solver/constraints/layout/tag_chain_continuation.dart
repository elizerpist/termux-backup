import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Continues tag-based column chains across consecutive days.
class TagChainContinuation extends Constraint {
  TagChainContinuation({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'tag_chain_continuation';

  @override
  String get displayName => 'Tag lánc folytatás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
