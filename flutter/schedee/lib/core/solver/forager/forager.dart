import 'dart:math';
import '../moves/move.dart';
import '../solution/solver_solution.dart';
import '../score/score_engine.dart';
import '../score/score.dart';
import '../acceptor/acceptor.dart';

abstract class IForager {
  IMove? selectMove(
    Iterable<IMove> candidateMoves,
    SolverSolution solution,
    IScoreEngine scoreEngine,
    IAcceptor acceptor,
    Score currentScore,
    Score bestScore,
    Random random,
  );
  int get lastEvaluatedCount;
  int get lastAcceptedCount;
}
