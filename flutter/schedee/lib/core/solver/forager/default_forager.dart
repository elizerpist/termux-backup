import 'dart:math';
import 'forager.dart';
import '../moves/move.dart';
import '../solution/solver_solution.dart';
import '../score/score_engine.dart';
import '../score/score.dart';
import '../acceptor/acceptor.dart';
import '../acceptor/tabu_search.dart';
import '../engine/solver_state.dart';

class DefaultForager implements IForager {
  final int acceptedCountLimit;
  final ForagerStrategy strategy;
  int _lastEvaluated = 0;
  int _lastAccepted = 0;

  DefaultForager({required this.acceptedCountLimit, required this.strategy});

  @override
  IMove? selectMove(
    Iterable<IMove> candidateMoves,
    SolverSolution solution,
    IScoreEngine scoreEngine,
    IAcceptor acceptor,
    Score currentScore,
    Score bestScore,
    Random random,
  ) {
    IMove? bestAccepted;
    Score? bestAcceptedScore;
    _lastEvaluated = 0;
    _lastAccepted = 0;

    for (final move in candidateMoves) {
      if (!move.isDoable(solution)) continue;

      // Tabu check
      if (acceptor is TabuSearch) {
        final tabu = acceptor as TabuSearch;
        if (tabu.isTabu(move)) {
          // Aspiration: only evaluate if might beat best
          move.execute(solution);
          final moveScore = scoreEngine.calculate(solution, move);
          move.undo(solution);
          _lastEvaluated++;

          if (tabu.shouldOverrideTabu(moveScore, bestScore)) {
            _lastAccepted++;
            if (bestAccepted == null || moveScore.isBetterThan(bestAcceptedScore!)) {
              bestAccepted = move;
              bestAcceptedScore = moveScore;
            }
          }
          continue;  // tabu and not aspiration → skip
        }
      }

      move.execute(solution);
      final moveScore = scoreEngine.calculate(solution, move);
      move.undo(solution);
      _lastEvaluated++;

      if (acceptor.isAccepted(moveScore, currentScore, bestScore, random)) {
        _lastAccepted++;
        if (bestAccepted == null || moveScore.isBetterThan(bestAcceptedScore!)) {
          bestAccepted = move;
          bestAcceptedScore = moveScore;
        }
        if (strategy == ForagerStrategy.firstAccepted) return bestAccepted;
        if (_lastAccepted >= acceptedCountLimit) break;
      }
    }

    return bestAccepted;
  }

  @override int get lastEvaluatedCount => _lastEvaluated;
  @override int get lastAcceptedCount => _lastAccepted;
}
