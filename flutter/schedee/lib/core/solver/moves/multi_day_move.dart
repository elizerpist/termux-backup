import 'move.dart';
import '../solution/solver_solution.dart';

class MultiDayMove implements IMove {
  final List<SingleAssignment> assignments;  // new assignments
  final List<SingleAssignment> _originals = [];  // for undo

  MultiDayMove({required this.assignments});

  @override
  void execute(SolverSolution solution) {
    _originals.clear();
    for (final a in assignments) {
      final col = solution.days[a.dayKey]!.findColumn(a.columnId);
      _originals.add(SingleAssignment(dayKey: a.dayKey, columnId: a.columnId, workerId: col.assignedWorkerId));
      col.assignedWorkerId = a.workerId;
    }
  }

  @override
  void undo(SolverSolution solution) {
    for (final a in _originals) {
      final col = solution.days[a.dayKey]!.findColumn(a.columnId);
      col.assignedWorkerId = a.workerId;
    }
  }

  @override
  bool isReverseOf(IMove other) {
    if (other is! MultiDayMove) return false;
    if (other.assignments.length != assignments.length) return false;
    return other.assignments.every((a) => _originals.any(
      (o) => o.dayKey == a.dayKey && o.columnId == a.columnId && o.workerId == a.workerId));
  }

  @override
  bool isDoable(SolverSolution solution) {
    return assignments.every((a) {
      final col = solution.days[a.dayKey]!.findColumn(a.columnId);
      return !col.workerLocked;
    });
  }

  @override
  Set<String> get affectedWorkerIds =>
      {...assignments.map((a) => a.workerId).whereType<String>(),
       ..._originals.map((a) => a.workerId).whereType<String>()};
  @override
  Set<String> get affectedDayKeys => assignments.map((a) => a.dayKey).toSet();
  @override
  String get description => 'MultiDay (${assignments.length} assignments)';

  @override
  String get tabuKey => 'M:${assignments.map((a) => '${a.dayKey}:${a.columnId}:${a.workerId}').join('|')}';
}
