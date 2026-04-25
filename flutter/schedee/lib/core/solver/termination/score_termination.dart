import 'termination.dart';

class ScoreTermination implements ITermination {
  final double targetScore;
  ScoreTermination({required this.targetScore});

  @override
  bool shouldTerminate(TerminationContext ctx) =>
      ctx.bestScore.total >= targetScore || ctx.manualStopRequested;

  @override String get name => 'Score target';
}
