import '../solution/solver_column.dart';

/// Returns workers compatible with a column, checking:
/// 1. Required competencies
/// 2. Max daily hours constraints (global and per-worker scope)
List<dynamic> getCompatible(SolverColumn col, dynamic input) {
  // Empty columns (no blocks) — no worker should be assigned
  if (col.blocks.isEmpty) return [];

  // Collect all required competencies from blocks
  final required = <String>{};
  for (final block in col.blocks) {
    required.addAll(block.requiredCompetencyIds);
  }

  final colMins = col.totalMins > 0
      ? col.totalMins
      : col.blocks.fold(0, (int sum, b) => sum + b.durationMins);

  // Parse max_daily_hours constraints from input
  // Build: global max and per-worker max map
  int? globalMaxMins;
  final perWorkerMaxMins = <String, int>{};

  final constraints = input.constraints as List?;
  if (constraints != null) {
    for (final cc in constraints) {
      if ((cc.typeKey as String) != 'max_daily_hours') continue;
      final params = cc.parameters as Map<String, dynamic>? ?? {};
      final maxH = params['maxHours'];
      if (maxH == null) continue;
      final maxMins = (maxH as num).toInt() * 60;

      final scope = cc.scope as Map<String, dynamic>? ?? {};
      final scopeType = scope['type'] as String? ?? 'global';
      final targetIds = (scope['targetIds'] as List?)?.cast<String>();

      if (scopeType == 'global' || targetIds == null || targetIds.isEmpty) {
        if (globalMaxMins == null || maxMins < globalMaxMins) {
          globalMaxMins = maxMins;
        }
      } else if (scopeType == 'perWorker') {
        for (final wId in targetIds) {
          if (!perWorkerMaxMins.containsKey(wId) || maxMins < perWorkerMaxMins[wId]!) {
            perWorkerMaxMins[wId] = maxMins;
          }
        }
      }
    }
  }

  return (input.workers as List).where((worker) {
    final wId = worker.id as String;

    // Competency check
    if (required.isNotEmpty) {
      final competencyIds = worker.competencyIds as List;
      if (!required.every((skillId) => competencyIds.contains(skillId))) return false;
    }

    // Max daily hours check
    final workerMax = perWorkerMaxMins[wId] ?? globalMaxMins;
    if (workerMax != null && colMins > workerMax) return false;

    return true;
  }).toList();
}

int compatibleCount(SolverColumn col, dynamic input) =>
    getCompatible(col, input).length;
