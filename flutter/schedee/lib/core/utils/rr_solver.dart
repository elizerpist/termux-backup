import '../database/app_database.dart';
import '../models/day_schedule.dart';
import '../models/rr_constraint.dart';
import 'id_generator.dart';

/// Round-Robin solver.
/// Takes columns and applies RR rotation based on active constraints.
class RRSolver {
  RRSolver._();

  /// Finds shared time boundaries across all blocks in the given tag groups.
  /// A shared boundary must appear in EVERY participating tag's boundary set.
  static List<int> findSharedBoundaries(
    List<ScheduleColumn> columns,
    List<String> tagIds,
  ) {
    final tagBoundaries = <String, Set<int>>{};
    for (final tagId in tagIds) {
      tagBoundaries[tagId] = {};
    }

    for (final col in columns) {
      for (final block in col.blocks) {
        if (block.tagId != null && tagIds.contains(block.tagId)) {
          tagBoundaries[block.tagId]!.add(block.startMins);
          tagBoundaries[block.tagId]!.add(block.endMins);
        }
      }
    }

    if (tagBoundaries.values.any((s) => s.isEmpty)) return [];

    Set<int> shared = tagBoundaries.values.first;
    for (final s in tagBoundaries.values.skip(1)) {
      shared = shared.intersection(s);
    }

    return shared.toList()..sort();
  }

  /// Checks if per-slot RR is possible for this constraint.
  /// Need at least 3 boundaries (start + 1 internal + end) for 2 swap slots.
  static bool canDoPerSlot(
    List<ScheduleColumn> columns,
    RRConstraint constraint,
  ) {
    final boundaries = findSharedBoundaries(
      columns,
      constraint.participatingTagIds,
    );
    return boundaries.length >= 3;
  }

  /// Applies per-slot round-robin rotation.
  /// For each time slot, rotates tagged blocks between columns.
  static List<ScheduleColumn> applyPerSlotRR(
    List<ScheduleColumn> columns,
    RRConstraint constraint,
  ) {
    final tagIds = constraint.participatingTagIds;
    final boundaries = findSharedBoundaries(columns, tagIds);

    if (boundaries.length < 3) return columns;

    // Build time slots from boundaries
    final slots = <List<int>>[];
    for (int i = 0; i < boundaries.length - 1; i++) {
      slots.add([boundaries[i], boundaries[i + 1]]);
    }

    // Deep copy columns
    final result = columns.map((col) => ScheduleColumn(
      id: col.id,
      blocks: List<ScheduleBlock>.from(col.blocks),
      assignedWorkerId: col.assignedWorkerId,
      parentShiftId: col.parentShiftId,
      sourceDropIndex: col.sourceDropIndex,
    )).toList();

    // Find which column index each tag belongs to
    final tagToColIndex = <String, int>{};
    for (int ci = 0; ci < result.length; ci++) {
      for (final block in result[ci].blocks) {
        if (block.tagId != null &&
            tagIds.contains(block.tagId) &&
            !tagToColIndex.containsKey(block.tagId)) {
          tagToColIndex[block.tagId!] = ci;
        }
      }
    }

    final participatingCols = tagIds
        .where((t) => tagToColIndex.containsKey(t))
        .map((t) => tagToColIndex[t]!)
        .toSet()
        .toList();

    if (participatingCols.length < 2) return columns;

    // For each slot after the first, rotate blocks
    for (int si = 1; si < slots.length; si++) {
      final slotStart = slots[si][0];
      final slotEnd = slots[si][1];
      final rotateBy = si % participatingCols.length;

      if (rotateBy == 0) continue;

      // Collect tagged blocks in this time slot
      final blocksPerCol = <int, List<ScheduleBlock>>{};
      for (final ci in participatingCols) {
        blocksPerCol[ci] = result[ci].blocks
            .where((b) =>
                b.tagId != null &&
                tagIds.contains(b.tagId) &&
                b.startMins >= slotStart &&
                b.endMins <= slotEnd)
            .toList();
      }

      // Remove these blocks
      for (final ci in participatingCols) {
        result[ci].blocks.removeWhere((b) =>
            b.tagId != null &&
            tagIds.contains(b.tagId) &&
            b.startMins >= slotStart &&
            b.endMins <= slotEnd);
      }

      // Re-insert with rotation
      for (int i = 0; i < participatingCols.length; i++) {
        final sourceIdx = participatingCols[i];
        final targetIdx =
            participatingCols[(i + rotateBy) % participatingCols.length];
        result[targetIdx].blocks.addAll(blocksPerCol[sourceIdx] ?? []);
      }
    }

    return result;
  }

  /// Per-day rotation index: which column shift to apply for this day.
  static int getDayRotationIndex(
    RRConstraint constraint,
    int dayIndex,
  ) {
    return dayIndex % constraint.participatingTagIds.length;
  }

  /// Applies all active RR constraints to columns.
  /// Per-day/per-week rotations are handled at the monthly planner level.
  static List<ScheduleColumn> applyAllConstraints(
    List<ScheduleColumn> columns,
  ) {
    final db = AppDatabase.instance;
    var result = columns;

    for (final constraint in db.rrConstraints) {
      if (constraint.mode == RRMode.perSlot) {
        result = applyPerSlotRR(result, constraint);
      }
    }

    return result;
  }
}
