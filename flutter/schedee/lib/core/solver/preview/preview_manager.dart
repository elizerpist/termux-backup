import 'package:flutter/foundation.dart';
import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../solution/solution_converter.dart';
import '../../database/app_database.dart';
import '../../models/day_schedule.dart';

class PreviewManager extends ChangeNotifier {
  SolverSolution? _proposedSolution;
  bool _showingProposed = false;

  bool get hasProposal => _proposedSolution != null;
  bool get showingProposed => _showingProposed;
  SolverSolution? get proposedSolution => _proposedSolution;

  void setProposal(SolverSolution solution) {
    _proposedSolution = solution;
    _showingProposed = true;
    notifyListeners();
  }

  void toggle() {
    if (!hasProposal) return;
    _showingProposed = !_showingProposed;
    notifyListeners();
  }

  /// Get proposed columns for a day (for UI rendering)
  /// Returns null if not showing proposed or no proposal
  List<SolverColumn>? getColumnsForDay(String dateKey) {
    if (!_showingProposed || _proposedSolution == null) return null;
    return _proposedSolution!.days[dateKey]?.columns;
  }

  /// Accept → write to DB
  Future<void> accept() async {
    if (_proposedSolution == null) return;
    await SolutionConverter.writeToDB(_proposedSolution!);
    _proposedSolution = null;
    _showingProposed = false;
    notifyListeners();
  }

  /// Reject → discard
  void reject() {
    _proposedSolution = null;
    _showingProposed = false;
    notifyListeners();
  }

  /// Get diffs between current and proposed
  List<SolverDiff> getDiffs() {
    if (_proposedSolution == null) return [];
    final diffs = <SolverDiff>[];
    final db = AppDatabase.instance;
    for (final entry in _proposedSolution!.days.entries) {
      final dateKey = entry.key;
      final proposedDay = entry.value;
      final currentSchedule = db.getDaySchedule(dateKey);
      if (currentSchedule == null) continue;
      for (final proposedCol in proposedDay.columns) {
        final currentCol = currentSchedule.columns
            .where((c) => c.id == proposedCol.id)
            .firstOrNull;
        if (currentCol == null) continue;
        if (currentCol.assignedWorkerId != proposedCol.assignedWorkerId) {
          diffs.add(SolverDiff(
            dateKey: dateKey,
            columnId: proposedCol.id,
            fromWorkerId: currentCol.assignedWorkerId,
            toWorkerId: proposedCol.assignedWorkerId,
          ));
        }
      }
    }
    return diffs;
  }

  int get diffCount => getDiffs().length;
}
