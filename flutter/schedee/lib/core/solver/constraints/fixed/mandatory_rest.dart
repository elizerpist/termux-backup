import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';

/// Enforces a minimum rest period between consecutive shifts for a worker.
///
/// For each worker, for every pair of consecutive work days, the gap between
/// the end of today's last shift and the start of tomorrow's first shift must
/// be at least [restHours] * 60 minutes.
///
/// Gap = (1440 - todayEndMins) + tomorrowStartMins
class MandatoryRest extends Constraint {
  final int restHours;

  MandatoryRest({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  })  : restHours = (parameters['restHours'] as num?)?.toInt() ?? 11,
        super(parameters: parameters);

  @override
  String get typeKey => 'mandatory_rest';

  @override
  String get displayName => 'Kötelező pihenőidő';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];
    final requiredRestMins = restHours * 60;

    // Build map: workerId → sorted list of (dateKey, endMins, startMins)
    // endMins = latest block end on that day; startMins = earliest block start
    final workerDayTimes = <String, Map<String, _DayTimes>>{};

    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;
        if (col.blocks.isEmpty) continue;

        final startMins =
            col.blocks.map((b) => b.startMins).reduce((a, b) => a < b ? a : b);
        final endMins =
            col.blocks.map((b) => b.endMins).reduce((a, b) => a > b ? a : b);

        workerDayTimes.putIfAbsent(wId, () => {});
        final existing = workerDayTimes[wId]![day.dateKey];
        if (existing == null) {
          workerDayTimes[wId]![day.dateKey] =
              _DayTimes(start: startMins, end: endMins);
        } else {
          workerDayTimes[wId]![day.dateKey] = _DayTimes(
            start: startMins < existing.start ? startMins : existing.start,
            end: endMins > existing.end ? endMins : existing.end,
          );
        }
      }
    }

    for (final entry in workerDayTimes.entries) {
      final wId = entry.key;
      final dayMap = entry.value;
      final sortedDays = dayMap.keys.toList()..sort();

      for (int i = 0; i < sortedDays.length - 1; i++) {
        final todayKey = sortedDays[i];
        final tomorrowKey = sortedDays[i + 1];

        // Check that these are truly consecutive calendar days
        final today = DateTime.parse(todayKey);
        final tomorrow = DateTime.parse(tomorrowKey);
        if (tomorrow.difference(today).inDays != 1) continue;

        final todayEnd = dayMap[todayKey]!.end;
        final tomorrowStart = dayMap[tomorrowKey]!.start;
        final restMins = (1440 - todayEnd) + tomorrowStart;

        if (restMins < requiredRestMins) {
          final missingMins = requiredRestMins - restMins;
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: wId,
            dayKey: tomorrowKey,
            penaltyScore: missingMins.toDouble(),
            description: 'Worker $wId: only ${restMins}min rest between '
                '$todayKey and $tomorrowKey (required: ${requiredRestMins}min)',
          ));
        }
      }
    }

    return violations;
  }
}

class _DayTimes {
  final int start;
  final int end;
  const _DayTimes({required this.start, required this.end});
}
