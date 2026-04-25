import '../../score/score.dart';
import '../../solution/solver_solution.dart';
import '../constraint.dart';
import '../../../models/day_card.dart';

/// Blocks scheduling a worker on days they have a red DayCard (vacation/sick).
///
/// Reads [input.dayCards] to determine which card IDs represent red cards
/// (type == 'red' or similar), then checks [input.workerDayCards] per worker
/// per day. Any assigned column on a red-card day is a hard violation.
class RedCardBlock extends Constraint {
  RedCardBlock({
    required super.id,
    required super.positionIndex,
    required super.scope,
    required super.sliderBoost,
    required Map<String, dynamic> parameters,
  }) : super(parameters: parameters);

  @override
  String get typeKey => 'red_card_block';

  @override
  bool get isDayLocal => true;

  @override
  String get displayName => 'Piros kártya tiltás';

  @override
  List<Violation> evaluate(SolverSolution solution, dynamic input) {
    final violations = <Violation>[];

    // Determine which dayCard IDs are "red" (unavailable/blocking)
    final Set<String> redCardIds = _redCardIds(input);
    if (redCardIds.isEmpty) return violations;

    // workerDayCards: Map<workerId, Map<dateKey, cardId>>
    final workerDayCards = _workerDayCards(input);
    if (workerDayCards.isEmpty) return violations;

    for (final day in solution.days.values) {
      for (final col in day.columns) {
        final wId = col.assignedWorkerId;
        if (wId == null || !isWorkerInScope(wId)) continue;

        final cardId = workerDayCards[wId]?[day.dateKey];
        if (cardId != null && redCardIds.contains(cardId)) {
          violations.add(Violation(
            constraintId: id,
            constraintName: displayName,
            workerId: wId,
            dayKey: day.dateKey,
            columnId: col.id,
            penaltyScore: 1000.0, // hard constraint — very high penalty
            description: 'Worker $wId has a red card on ${day.dateKey} '
                'but is assigned to column ${col.id}',
          ));
        }
      }
    }

    return violations;
  }

  /// Extracts the set of card IDs that represent red (blocking) cards.
  Set<String> _redCardIds(dynamic input) {
    try {
      final dayCards = input.dayCards as List?;
      if (dayCards == null) return {};
      return dayCards
          .whereType<DayCard>()
          .where((card) => card.type == DayCardType.red)
          .map((card) => card.id)
          .toSet();
    } catch (_) {
      return {};
    }
  }

  /// Extracts workerDayCards: Map<workerId, Map<dateKey, cardId>>.
  Map<String, Map<String, String>> _workerDayCards(dynamic input) {
    try {
      final raw = input.workerDayCards as Map?;
      if (raw == null) return {};
      return raw.map((wId, dayMap) => MapEntry(
            wId as String,
            (dayMap as Map).map((dk, cardId) =>
                MapEntry(dk as String, cardId as String)),
          ));
    } catch (_) {
      return {};
    }
  }
}
