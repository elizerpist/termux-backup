/// Represents a single constraint violation in the schedule.
class Violation {
  final String constraintId;
  final String constraintName;
  final String? workerId;
  final String? dayKey;
  final String? columnId;
  final double penaltyScore;
  final String description;

  const Violation({
    required this.constraintId,
    required this.constraintName,
    this.workerId,
    this.dayKey,
    this.columnId,
    required this.penaltyScore,
    required this.description,
  });
}

/// Represents the overall score of a schedule solution.
///
/// [constraintScores] maps each constraintId to its cumulative score.
/// [total] is the sum of all constraint scores (negative = penalty).
/// Higher total is better; 0.0 is a perfect score.
class Score {
  final Map<String, double> constraintScores;
  final double total;

  const Score({required this.constraintScores, required this.total});

  factory Score.empty() => const Score(constraintScores: {}, total: 0.0);

  /// Returns true if this score is better than [other] (higher total wins).
  bool isBetterThan(Score other) => total > other.total;

  /// Merges two scores by summing constraint scores from both.
  Score operator +(Score other) {
    final merged = Map<String, double>.from(constraintScores);
    for (final entry in other.constraintScores.entries) {
      merged[entry.key] = (merged[entry.key] ?? 0) + entry.value;
    }
    final newTotal = merged.values.fold(0.0, (sum, s) => sum + s);
    return Score(constraintScores: merged, total: newTotal);
  }

  @override
  String toString() => 'Score($total, ${constraintScores.length} constraints)';
}

/// A detailed breakdown of all violations in a scored schedule solution.
///
/// - [violationsByConstraint] maps each constraintId to its list of violations.
/// - [violationsByWorker]     maps workerId → {constraintId → violation count}.
/// - [violationsByDay]        maps dateKey  → {constraintId → violation count}.
class ScoreBreakdown {
  final Map<String, List<Violation>> violationsByConstraint;
  final Map<String, Map<String, int>> violationsByWorker;
  final Map<String, Map<String, int>> violationsByDay;

  const ScoreBreakdown({
    required this.violationsByConstraint,
    required this.violationsByWorker,
    required this.violationsByDay,
  });

  factory ScoreBreakdown.empty() => const ScoreBreakdown(
        violationsByConstraint: {},
        violationsByWorker: {},
        violationsByDay: {},
      );

  /// Total number of individual violations across all constraints.
  int get totalViolations =>
      violationsByConstraint.values.fold(0, (sum, list) => sum + list.length);
}
