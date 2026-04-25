import 'dart:collection';
import 'dart:math';
import 'acceptor.dart';
import '../score/score.dart';
import '../moves/move.dart';

class TabuSearch implements IAcceptor {
  final int tabuSize;
  final bool aspiration;
  final Queue<String> _tabuList = Queue<String>();
  final Set<String> _tabuSet = {};

  TabuSearch({required this.tabuSize, required this.aspiration});

  @override
  bool isAccepted(Score moveScore, Score currentScore, Score bestScore, Random random) {
    // Tabu search accepts non-improving moves too (that's the point —
    // escape local optima by exploring). Only reject if move makes things
    // significantly worse. Use a threshold: accept if within 10% of current.
    if (moveScore.isBetterThan(currentScore)) return true;
    // Accept sideways and slightly worsening moves to enable exploration
    final delta = moveScore.total - currentScore.total;
    return delta.abs() < (currentScore.total.abs() * 0.1 + 1.0);
  }

  /// Public: forager checks this before evaluating a move.
  /// Uses content-based tabuKey (not identity hashCode).
  bool isTabu(IMove move) => _tabuSet.contains(move.tabuKey);

  /// Public: aspiration override — accept tabu move if it beats global best
  bool shouldOverrideTabu(Score moveScore, Score bestScore) {
    return aspiration && moveScore.isBetterThan(bestScore);
  }

  @override
  void recordMove(IMove move, Score scoreAfter) {
    final key = move.tabuKey;
    _tabuList.addLast(key);
    _tabuSet.add(key);
    while (_tabuList.length > tabuSize) {
      final removed = _tabuList.removeFirst();
      _tabuSet.remove(removed);
    }
  }

  @override void recordScore(Score score) {}
  @override void stepEnded(int stepIndex, int totalSteps) {}
  @override void reset() { _tabuList.clear(); _tabuSet.clear(); }
  @override String get name => 'Tabu Search';
}
