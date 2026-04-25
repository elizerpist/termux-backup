import '../score/score.dart';

class TerminationContext {
  final int elapsedMs;
  final int stepCount;
  final Score currentScore;
  final Score bestScore;
  final bool manualStopRequested;
  const TerminationContext({required this.elapsedMs, required this.stepCount, required this.currentScore, required this.bestScore, required this.manualStopRequested});
}

abstract class ITermination {
  bool shouldTerminate(TerminationContext context);
  String get name;
}
