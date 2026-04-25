import 'score.dart';
import '../solution/solver_solution.dart';
import '../moves/move.dart';

abstract class IScoreEngine {
  Score calculateFull(SolverSolution solution, dynamic input);
  Score calculateDelta(SolverSolution solution, dynamic input, IMove lastMove, Score previousScore);
  Score calculate(SolverSolution solution, IMove? move);
  ScoreBreakdown getBreakdown(SolverSolution solution, dynamic input);
}
