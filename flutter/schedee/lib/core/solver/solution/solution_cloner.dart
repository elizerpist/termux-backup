import 'solver_solution.dart';
import 'solver_column.dart';
import '../score/score.dart';

class SolutionCloner {
  static SolverSolution deepCopy(SolverSolution original) {
    return SolverSolution(
      monthKey: original.monthKey,
      days: original.days.map((key, day) => MapEntry(key, _copyDay(day))),
      score: Score(
        constraintScores: Map.from(original.score.constraintScores),
        total: original.score.total,
      ),
      breakdown: original.breakdown,
    );
  }

  static DaySolution _copyDay(DaySolution original) {
    return DaySolution(
      dateKey: original.dateKey,
      columns: original.columns.map(_copyColumn).toList(),
    );
  }

  static SolverColumn _copyColumn(SolverColumn original) {
    final copy = SolverColumn(
      id: original.id,
      dayKey: original.dayKey,
      blocks: original.blocks,  // blocks are immutable — no deep copy needed
      assignedWorkerId: original.assignedWorkerId,
      parentShiftId: original.parentShiftId,
      name: original.name,
      customColorSlot: original.customColorSlot,
      sourceDropIndex: original.sourceDropIndex,
      skillLocked: original.skillLocked,
      workerLocked: original.workerLocked,
    );
    copy.recalcShadows();
    return copy;
  }
}
