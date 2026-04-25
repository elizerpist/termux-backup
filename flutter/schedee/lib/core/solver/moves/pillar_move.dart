import 'move.dart';
import '../solution/solver_solution.dart';

class PillarMove implements IMove {
  final String workerId;             // original worker
  final String? newWorkerId;         // replacement (null = unassign)
  final List<DayColumnRef> columns;  // affected day+column pairs
  final List<String?> _previousWorkerIds = [];  // for undo

  PillarMove({required this.workerId, this.newWorkerId, required this.columns});

  @override
  void execute(SolverSolution solution) {
    _previousWorkerIds.clear();
    for (final ref in columns) {
      final col = solution.days[ref.dayKey]!.findColumn(ref.columnId);
      _previousWorkerIds.add(col.assignedWorkerId);
      col.assignedWorkerId = newWorkerId;
    }
  }

  @override
  void undo(SolverSolution solution) {
    for (var i = 0; i < columns.length; i++) {
      final col = solution.days[columns[i].dayKey]!.findColumn(columns[i].columnId);
      col.assignedWorkerId = _previousWorkerIds[i];
    }
  }

  @override
  bool isReverseOf(IMove other) =>
      other is PillarMove &&
      other.newWorkerId == workerId &&
      other.workerId == newWorkerId &&
      _sameColumns(other.columns);

  bool _sameColumns(List<DayColumnRef> otherCols) {
    if (otherCols.length != columns.length) return false;
    for (var i = 0; i < columns.length; i++) {
      if (columns[i].dayKey != otherCols[i].dayKey || columns[i].columnId != otherCols[i].columnId) return false;
    }
    return true;
  }

  @override
  bool isDoable(SolverSolution solution) {
    return columns.every((ref) {
      final col = solution.days[ref.dayKey]!.findColumn(ref.columnId);
      return !col.workerLocked && col.assignedWorkerId == workerId;
    });
  }

  @override
  Set<String> get affectedWorkerIds => {workerId, if (newWorkerId != null) newWorkerId!};
  @override
  Set<String> get affectedDayKeys => columns.map((r) => r.dayKey).toSet();
  @override
  String get description => 'Pillar $workerId → $newWorkerId (${columns.length} days)';

  @override
  String get tabuKey => 'P:$workerId:$newWorkerId:${columns.length}';
}
