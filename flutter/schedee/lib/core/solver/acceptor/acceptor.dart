import 'dart:math';
import '../score/score.dart';
import '../moves/move.dart';

abstract class IAcceptor {
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random);
  void recordMove(IMove move, Score scoreAfter);
  void recordScore(Score score);
  void reset();
  void stepEnded(int stepIndex, int totalSteps);
  String get name;
}
