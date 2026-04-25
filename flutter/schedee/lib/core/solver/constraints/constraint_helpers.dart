import '../solution/solver_solution.dart';

// ---------------------------------------------------------------------------
// constraint_helpers.dart — Utility functions for constraint evaluate() methods
// ---------------------------------------------------------------------------

// ── Date helpers ─────────────────────────────────────────────────────────────

/// Returns true if [dateKeyB] is exactly one calendar day after [dateKeyA].
bool isConsecutive(String dateKeyA, String dateKeyB) {
  final a = DateTime.parse(dateKeyA);
  final b = DateTime.parse(dateKeyB);
  return b.difference(a).inDays == 1;
}

/// Returns true if the date represented by [dateKey] falls on a weekend
/// (Saturday or Sunday).
bool isWeekend(String dateKey) {
  final d = DateTime.parse(dateKey);
  return d.weekday == DateTime.saturday || d.weekday == DateTime.sunday;
}

/// Returns the week number for the date represented by [dateKey].
int weekNumber(String dateKey) {
  final d = DateTime.parse(dateKey);
  final jan1 = DateTime(d.year, 1, 1);
  return ((d.difference(jan1).inDays + jan1.weekday - 1) / 7).ceil();
}

/// Groups [dateKeys] into weekend pairs (Saturday + optional Sunday).
///
/// Returns a list of groups where each group is either [saturday, sunday]
/// or [sunday] (if Saturday is not in the list).
List<List<String>> getWeekends(List<String> dateKeys) {
  final sorted = dateKeys.toList()..sort();
  final weekends = <List<String>>[];
  final visited = <String>{};

  for (final dk in sorted) {
    if (visited.contains(dk)) continue;
    final d = DateTime.parse(dk);
    if (d.weekday == DateTime.saturday) {
      final sun = d.add(const Duration(days: 1));
      final sunKey =
          '${sun.year}-${sun.month.toString().padLeft(2, '0')}-${sun.day.toString().padLeft(2, '0')}';
      weekends.add([dk, if (sorted.contains(sunKey)) sunKey]);
      visited.addAll([dk, sunKey]);
    } else if (d.weekday == DateTime.sunday && !visited.contains(dk)) {
      weekends.add([dk]);
      visited.add(dk);
    }
  }
  return weekends;
}

// ── Scope helpers (free-function versions for existing constraints) ────────────

/// Returns all days in [solution] as a sorted list.
List<DaySolution> scopedDays(SolverSolution solution, dynamic input) {
  return solution.days.values.toList()
    ..sort((a, b) => a.dateKey.compareTo(b.dateKey));
}

/// Returns true if [workerId] is within the given [targetIds] scope.
/// When [targetIds] is null or empty, all workers are considered in scope.
bool isWorkerInScope(String workerId, dynamic input,
    {Set<String>? targetIds}) {
  if (targetIds == null || targetIds.isEmpty) return true;
  return targetIds.contains(workerId);
}
