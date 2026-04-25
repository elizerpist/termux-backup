import 'dart:math';
import 'acceptor.dart';
import '../score/score.dart';
import '../moves/move.dart';

class GreatDeluge implements IAcceptor {
  final double rainSpeed;
  double _waterLevel;
  bool _initialized = false;

  GreatDeluge({required this.rainSpeed}) : _waterLevel = double.negativeInfinity;

  @override
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random) {
    if (!_initialized) {
      _waterLevel = currentScore.total;
      _initialized = true;
    }
    return moveScore.total >= _waterLevel;
  }

  @override
  void stepEnded(int stepIndex, int totalSteps) {
    _waterLevel += rainSpeed;
  }

  @override void recordMove(IMove move, Score scoreAfter) {}
  @override void recordScore(Score score) {}
  @override void reset() { _waterLevel = double.negativeInfinity; _initialized = false; }
  @override String get name => 'Great Deluge';
}
