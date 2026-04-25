import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Bans specific sequences of consecutive shift types for a worker.
///
/// [bannedSequences] is a list of lists of shift IDs (parentShiftId).
/// For example: [["night", "morning"], ["late", "early"]] bans
/// a night shift followed by a morning shift on the next day.
///
/// A "shift type" is identified by a column's [parentShiftId].
class ShiftSequenceBan extends Constraint {
  final List<List<String>> bannedSequences;

  ShiftSequenceBan({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : bannedSequences = _parseBannedSequences(
            parameters['bannedSequences'] as List<dynamic>?),
        super(parameters: parameters);

  static List<List<String>> _parseBannedSequences(List<dynamic>? raw) {
    if (raw == null) return [];
    return raw
        .whereType<List<dynamic>>()
        .map((seq) => seq.whereType<String>().toList())
        .where((seq) => seq.length >= 2)
        .toList();
  }

  @override
  String get typeKey => 'shift_sequence_ban';

  @override
  String get displayName => 'Műszaksorrend tiltás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];
    if (bannedSequences.isEmpty) return violations;

    // Build per-worker, per-day: list of parentShiftIds assigned
    final workerDayShiftIds = <String, Map<String, Set<String>>>{};
    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        final shiftId = col.parentShiftId;
        if (shiftId == null) continue;
        workerDayShiftIds
            .putIfAbsent(wId, () => {})
            .putIfAbsent(day.dateKey, () => {})
            .add(shiftId);
      }
    }

    final sortedDayKeys = solution.days.keys.toList()..sort();

    for (final workerEntry in workerDayShiftIds.entries) {
      final wId = workerEntry.key;
      final dayShifts = workerEntry.value;

      for (final bannedSeq in bannedSequences) {
        // Check each consecutive day pair for the first two elements of the
        // banned sequence (extend to longer sequences if needed)
        for (int i = 0; i < sortedDayKeys.length - 1; i++) {
          final dk = sortedDayKeys[i];
          final nextDk = sortedDayKeys[i + 1];

          final today = DateTime.parse(dk);
          final tomorrow = DateTime.parse(nextDk);
          if (tomorrow.difference(today).inDays != 1) continue;

          // For a 2-element sequence: [A, B] — check A on day i, B on day i+1
          if (bannedSeq.length == 2) {
            final todayShifts = dayShifts[dk] ?? {};
            final tomorrowShifts = dayShifts[nextDk] ?? {};
            if (todayShifts.contains(bannedSeq[0]) &&
                tomorrowShifts.contains(bannedSeq[1])) {
              violations.add(Violation(
                constraintId: id,
                constraintName: displayName,
                workerId: wId,
                dayKey: nextDk,
                penaltyScore: 1.0,
                description: 'Worker $wId: banned shift sequence '
                    '${bannedSeq.join(" → ")} on $dk → $nextDk',
              ));
            }
          }
        }
      }
    }

    return violations;
  }
}
