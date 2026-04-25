import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Prevents scheduling a morning shift immediately after a night shift.
///
/// A column is considered a "night shift" if its latest block ends before
/// [nightEndBefore] (wrapping around midnight — e.g. 360 means ends before 6:00
/// meaning it runs into the early hours).
///
/// A column is a "morning shift" if its earliest block starts before
/// [morningStartBefore] (e.g. 720 = before 12:00 noon).
///
/// If a worker has a night shift on day N and a morning shift on day N+1,
/// that is a violation.
class NightToMorningBan extends Constraint {
  final int nightEndBefore;
  final int morningStartBefore;

  NightToMorningBan({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : nightEndBefore = (parameters['nightEndBefore'] as num?)?.toInt() ?? 360,
        morningStartBefore =
            (parameters['morningStartBefore'] as num?)?.toInt() ?? 720,
        super(parameters: parameters);

  @override
  String get typeKey => 'night_to_morning_ban';

  @override
  String get displayName => 'Éjszaka utáni reggeli tiltás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    // Build per-worker, per-day: whether it's a night shift / morning shift
    // nightShift: column with latest block end < nightEndBefore (early-morning end)
    // morningShift: column with earliest block start < morningStartBefore
    final workerNightDays = <String, Set<String>>{};
    final workerMorningDays = <String, Set<String>>{};

    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        if (col.blocks.isEmpty) continue;

        final maxEnd =
            col.blocks.map((b) => b.endMins).reduce((a, b) => a > b ? a : b);
        final minStart = col.blocks
            .map((b) => b.startMins)
            .reduce((a, b) => a < b ? a : b);

        // Night shift: ends early in the morning (wraps past midnight)
        if (maxEnd <= nightEndBefore) {
          workerNightDays.putIfAbsent(wId, () => {}).add(day.dateKey);
        }

        // Morning shift: starts before morningStartBefore
        if (minStart < morningStartBefore) {
          workerMorningDays.putIfAbsent(wId, () => {}).add(day.dateKey);
        }
      }
    }

    final sortedDayKeys = solution.days.keys.toList()..sort();

    for (int i = 0; i < sortedDayKeys.length - 1; i++) {
      final todayKey = sortedDayKeys[i];
      final tomorrowKey = sortedDayKeys[i + 1];

      final today = DateTime.parse(todayKey);
      final tomorrow = DateTime.parse(tomorrowKey);
      if (tomorrow.difference(today).inDays != 1) continue;

      // Find workers with night shift today AND morning shift tomorrow
      final nightWorkers = <String>{};
      for (final entry in workerNightDays.entries) {
        if (entry.value.contains(todayKey)) nightWorkers.add(entry.key);
      }

      for (final wId in nightWorkers) {
        if (!isWorkerInScope(wId)) continue;
        if (workerMorningDays[wId]?.contains(tomorrowKey) ?? false) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: wId,
            dayKey: tomorrowKey,
            penaltyScore: 1.0,
            description: 'Worker $wId: night shift on $todayKey '
                'followed by morning shift on $tomorrowKey',
          ));
        }
      }
    }

    return violations;
  }
}
