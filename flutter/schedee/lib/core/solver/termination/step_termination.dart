import 'termination.dart';

class StepTermination implements ITermination {
  final int maxSteps;
  StepTermination({required this.maxSteps});

  @override
  bool shouldTerminate(TerminationContext ctx) =>
      ctx.stepCount >= maxSteps || ctx.manualStopRequested;

  @override String get name => 'Step count limit';
}
