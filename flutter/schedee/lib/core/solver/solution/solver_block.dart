class SolverBlock {
  final String id;
  final String? skillId;
  final String? roleId;
  final String? tagId;
  final String name;
  final int startMins;
  final int endMins;
  final int colorSlot;
  final String entityType;       // "skill" / "role"
  final int sourceDropIndex;
  final Set<String> requiredCompetencyIds;  // denormalized for fast lookup

  const SolverBlock({
    required this.id,
    this.skillId,
    this.roleId,
    this.tagId,
    required this.name,
    required this.startMins,
    required this.endMins,
    required this.colorSlot,
    required this.entityType,
    required this.sourceDropIndex,
    required this.requiredCompetencyIds,
  });

  /// Duration in minutes. Handles overnight skills (e.g., 20:00→08:00 = 720 mins).
  int get durationMins {
    final diff = endMins - startMins;
    return diff >= 0 ? diff : diff + 1440;
  }

  bool overlapsWith(SolverBlock other) =>
      startMins < other.endMins && other.startMins < endMins;
}
