import 'dart:math';
import 'acceptor.dart';
import '../score/score.dart';
import '../moves/move.dart';

class SimulatedAnnealing implements IAcceptor {
  final double startTemp;
  final double coolingRate;
  double _temperature;

  SimulatedAnnealing({required this.startTemp, required this.coolingRate})
      : _temperature = startTemp;

  @override
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random) {
    if (moveScore.isBetterThan(currentScore)) return true;

    final delta = moveScore.total - currentScore.total;  // negative (worse)
    if (_temperature <= 0.0001) return false;

    final probability = exp(delta / _temperature);
    return random.nextDouble() < probability;
  }

  @override
  void stepEnded(int stepIndex, int totalSteps) {
    if (totalSteps > 0 && stepIndex > 0) {
      final progress = (stepIndex / totalSteps).clamp(0.0, 1.0);
      // Map coolingRate [0.9..0.9999] to exponent [0.5..2.0] via log scale.
      // Higher coolingRate = stays hot longer = more exploration.
      //   0.9    → exponent 0.5 (fast cooling)
      //   0.99   → exponent 1.0 (linear)
      //   0.999  → exponent 1.5 (gradual)
      //   0.9999 → exponent 2.0 (very gradual)
      final nines = -log(1.0 - coolingRate) / ln10; // count of 9s
      final exponent = (nines * 0.5).clamp(0.3, 3.0);
      _temperature = startTemp * pow(1.0 - progress, exponent);
    } else {
      _temperature *= coolingRate;
    }
  }

  @override void recordMove(IMove move, Score scoreAfter) {}
  @override void recordScore(Score score) {}
  @override void reset() { _temperature = startTemp; }
  @override String get name => 'Simulated Annealing';
}
