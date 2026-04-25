import 'termination.dart';

class ManualTermination implements ITermination {
  @override
  bool shouldTerminate(TerminationContext ctx) => ctx.manualStopRequested;

  @override String get name => 'Manual stop';
}
