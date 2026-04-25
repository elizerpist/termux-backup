import 'termination.dart';

class TimeTermination implements ITermination {
  final int timeLimitMs;
  TimeTermination({required int timeLimitSeconds}) : timeLimitMs = timeLimitSeconds * 1000;

  @override
  bool shouldTerminate(TerminationContext ctx) =>
      ctx.elapsedMs >= timeLimitMs || ctx.manualStopRequested;

  @override String get name => 'Time limit';
}
