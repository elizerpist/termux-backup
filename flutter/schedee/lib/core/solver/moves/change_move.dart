import 'move.dart';
import '../solution/solver_solution.dart';

class ChangeMove implements IMove {
  final String dayKey;
  final String columnId;
  final String? newWorkerId;       // null = unassign
  String? _previousWorkerId;       // stored during execute for undo

  ChangeMove({required this.dayKey, required this.columnId, this.newWorkerId});

  @override
  void execute(SolverSolution solution) {
    final col = solution.days[dayKey]!.findColumn(columnId);
    _previousWorkerId = col.assignedWorkerId;
    col.assignedWorkerId = newWorkerId;
  }

  @override
  void undo(SolverSolution solution) {
    final col = solution.days[dayKey]!.findColumn(columnId);
    col.assignedWorkerId = _previousWorkerId;
  }

  @override
  bool isReverseOf(IMove other) =>
      other is ChangeMove &&
      other.dayKey == dayKey &&
      other.columnId == columnId &&
      other.newWorkerId == _previousWorkerId;

  @override
  bool isDoable(SolverSolution solution) {
    final col = solution.days[dayKey]!.findColumn(columnId);
    if (col.workerLocked) return false;
    if (newWorkerId == col.assignedWorkerId) return false;
    return true;
  }

  @override
  Set<String> get affectedWorkerIds =>
      {if (newWorkerId != null) newWorkerId!, if (_previousWorkerId != null) _previousWorkerId!};

  @override
  Set<String> get affectedDayKeys => {dayKey};

  @override
  String get description => 'Change $columnId@$dayKey: $_previousWorkerId → $newWorkerId';

  @override
  String get tabuKey => 'C:$dayKey:$columnId:$newWorkerId';
}
