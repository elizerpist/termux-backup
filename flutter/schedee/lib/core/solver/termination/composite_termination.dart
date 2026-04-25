import 'termination.dart';

class CompositeTermination implements ITermination {
  final List<ITermination> conditions;
  CompositeTermination(this.conditions);

  @override
  bool shouldTerminate(TerminationContext ctx) =>
      conditions.any((t) => t.shouldTerminate(ctx));  // OR logic

  @override String get name => 'Composite (${conditions.map((c) => c.name).join(" OR ")})';
}
