import '../solution/solver_solution.dart';

abstract class IMove {
  void execute(SolverSolution solution);
  void undo(SolverSolution solution);
  bool isReverseOf(IMove other);
  bool isDoable(SolverSolution solution);
  Set<String> get affectedWorkerIds;
  Set<String> get affectedDayKeys;
  String get description;

  /// Content-based key for Tabu search (not identity hashCode).
  /// Two moves with the same effect produce the same tabuKey.
  String get tabuKey;
}
