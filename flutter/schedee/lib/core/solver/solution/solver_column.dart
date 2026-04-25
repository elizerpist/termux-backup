import 'solver_block.dart';

class SolverColumn {
  final String id;
  final String dayKey;
  final List<SolverBlock> blocks;
  String? assignedWorkerId;          // mutable — solver changes this
  final String? parentShiftId;
  final String name;
  final int? customColorSlot;
  final int sourceDropIndex;
  final bool skillLocked;
  bool workerLocked;

  // Shadow variables (auto-refreshed via recalcShadows)
  int totalMins = 0;
  int blockCount = 0;
  Set<String> skillIds = {};
  Set<String> tagIds = {};
  /// All required competency IDs across blocks (cached, avoids per-call rebuild).
  Set<String> allRequiredCompetencyIds = {};

  SolverColumn({
    required this.id,
    required this.dayKey,
    required this.blocks,
    this.assignedWorkerId,
    this.parentShiftId,
    required this.name,
    this.customColorSlot,
    required this.sourceDropIndex,
    required this.skillLocked,
    required this.workerLocked,
  });

  void recalcShadows() {
    totalMins = blocks.fold(0, (sum, b) => sum + b.durationMins);
    blockCount = blocks.length;
    skillIds = blocks.map((b) => b.skillId).whereType<String>().toSet();
    tagIds = blocks.map((b) => b.tagId).whereType<String>().toSet();
    final compIds = <String>{};
    for (final b in blocks) {
      compIds.addAll(b.requiredCompetencyIds);
    }
    allRequiredCompetencyIds = compIds;
  }
}
