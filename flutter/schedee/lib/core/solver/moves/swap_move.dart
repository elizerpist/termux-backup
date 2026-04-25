import 'move.dart';
import '../solution/solver_solution.dart';

class SwapMove implements IMove {
  final String dayKeyA;
  final String columnIdA;
  final String dayKeyB;
  final String columnIdB;
  Set<String> _cachedWorkerIds = {};

  SwapMove({required this.dayKeyA, required this.columnIdA, required this.dayKeyB, required this.columnIdB});

  void cacheWorkerIds(String? a, String? b) {
    _cachedWorkerIds = {if (a != null) a, if (b != null) b};
  }

  @override
  void execute(SolverSolution solution) {
    final colA = solution.days[dayKeyA]!.findColumn(columnIdA);
    final colB = solution.days[dayKeyB]!.findColumn(columnIdB);
    final temp = colA.assignedWorkerId;
    colA.assignedWorkerId = colB.assignedWorkerId;
    colB.assignedWorkerId = temp;
  }

  @override
  void undo(SolverSolution solution) => execute(solution);  // swap twice = original

  @override
  bool isReverseOf(IMove other) =>
      other is SwapMove &&
      ((other.dayKeyA == dayKeyA && other.columnIdA == columnIdA &&
        other.dayKeyB == dayKeyB && other.columnIdB == columnIdB) ||
       (other.dayKeyA == dayKeyB && other.columnIdA == columnIdB &&
        other.dayKeyB == dayKeyA && other.columnIdB == columnIdA));

  @override
  bool isDoable(SolverSolution solution) {
    final colA = solution.days[dayKeyA]!.findColumn(columnIdA);
    final colB = solution.days[dayKeyB]!.findColumn(columnIdB);
    if (colA.workerLocked || colB.workerLocked) return false;
    if (colA.assignedWorkerId == colB.assignedWorkerId) return false;
    return true;
  }

  @override
  Set<String> get affectedWorkerIds => _cachedWorkerIds;

  @override
  Set<String> get affectedDayKeys => {dayKeyA, dayKeyB};

  @override
  String get description => 'Swap $columnIdA@$dayKeyA ↔ $columnIdB@$dayKeyB';

  @override
  String get tabuKey {
    // Canonical order so A↔B and B↔A produce the same key
    final a = '$dayKeyA:$columnIdA';
    final b = '$dayKeyB:$columnIdB';
    return a.compareTo(b) < 0 ? 'S:$a:$b' : 'S:$b:$a';
  }
}
