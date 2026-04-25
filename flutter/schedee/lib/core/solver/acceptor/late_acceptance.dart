import 'dart:math';
import 'acceptor.dart';
import '../score/score.dart';
import '../moves/move.dart';

class LateAcceptance implements IAcceptor {
  final int queueSize;
  final List<double> _scoreHistory;
  int _cursor = 0;
  bool _filled = false;

  LateAcceptance({required this.queueSize})
      : _scoreHistory = List.filled(queueSize, double.negativeInfinity);

  @override
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random) {
    if (moveScore.isBetterThan(currentScore)) return true;
    final lateScore = _scoreHistory[_cursor];
    return moveScore.total >= lateScore;
  }

  @override
  void recordScore(Score score) {
    _scoreHistory[_cursor] = score.total;
    _cursor = (_cursor + 1) % queueSize;
    if (_cursor == 0) _filled = true;
  }

  @override void recordMove(IMove move, Score scoreAfter) {}
  @override void stepEnded(int stepIndex, int totalSteps) {}
  @override void reset() {
    _scoreHistory.fillRange(0, queueSize, double.negativeInfinity);
    _cursor = 0;
    _filled = false;
  }
  @override String get name => 'Late Acceptance';
}
