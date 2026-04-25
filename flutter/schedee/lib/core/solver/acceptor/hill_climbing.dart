import 'dart:math';
import 'acceptor.dart';
import '../score/score.dart';
import '../moves/move.dart';

class HillClimbing implements IAcceptor {
  @override
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random) {
    return moveScore.isBetterThan(currentScore) || moveScore.total == currentScore.total;
  }
  @override void recordMove(IMove move, Score scoreAfter) {}
  @override void recordScore(Score score) {}
  @override void reset() {}
  @override void stepEnded(int stepIndex, int totalSteps) {}
  @override String get name => 'Hill Climbing';
}
