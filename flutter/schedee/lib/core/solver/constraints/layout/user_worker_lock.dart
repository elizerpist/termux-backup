import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Locks a user-defined worker assignment so the solver cannot change it.
class UserWorkerLock extends Constraint {
  UserWorkerLock({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'user_worker_lock';

  @override
  String get displayName => 'Felhasználói dolgozó rögzítés';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    // TODO: implement
    return [];
  }
}
