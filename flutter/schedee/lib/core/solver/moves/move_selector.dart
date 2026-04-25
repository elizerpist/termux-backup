import 'dart:math';
import 'move.dart';
import '../solution/solver_solution.dart';

abstract class IMoveSelector {
  Iterable<IMove> generateMoves(SolverSolution solution, dynamic input, Random random);
  String get name;
}
