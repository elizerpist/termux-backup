import 'dart:math';
import '../solution/solver_solution.dart';
import '../score/score_engine.dart';

abstract class IHeuristic {
  SolverSolution build(
    SolverSolution initial,
    // SolverInput will be passed as dynamic for now
    dynamic input,
    IScoreEngine scoreEngine,
    Random random,
  );
  String get name;
}
