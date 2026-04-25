import 'dart:math';
import '../database/app_database.dart';
import '../models/day_schedule.dart';
import 'id_generator.dart';
import 'rr_solver.dart';

// ── Helpers ────────────────────────────────────────────────────────────────────
int timeToMins(String t) {
  final p = t.split(':');
  return (int.tryParse(p[0]) ?? 0) * 60 + (int.tryParse(p.length > 1 ? p[1] : '0') ?? 0);
}

String minsToTime(int m) =>
    '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';

// ── ScheduleColumn production (snapshot-based) ──────────────────────────────

/// Converts a single unit into ScheduleBlocks for snapshot storage.
List<ScheduleBlock> _unitToBlocks(String unitId, int dropIndex) {
  final db = AppDatabase.instance;

  if (db.shifts.any((s) => s.id == unitId)) {
    final blocks = <ScheduleBlock>[];
    // Skills directly in shift (not via role)
    for (final s in db.getShiftSkills(unitId)) {
      if (db.getSkillRole(s.id) != null) continue;
      blocks.add(ScheduleBlock(
        id: generateId(),
        skillId: s.id,
        tagId: db.getSkillTagId(s.id),
        name: s.name,
        startMins: s.is24h ? 0 : timeToMins(s.startTime),
        endMins: s.is24h ? 1440 : timeToMins(s.endTime),
        colorSlot: s.colorSlot,
        entityType: 'skill',
        sourceDropIndex: dropIndex,
      ));
    }
    // Roles in shift — expand each role into individual skill blocks
    // tagId preserved for display (badge), but _greedySchedule ignores it for role blocks
    for (final r in db.getShiftRoles(unitId)) {
      for (final s in db.getRoleSkills(r.id)) {
        blocks.add(ScheduleBlock(
          id: generateId(),
          skillId: s.id,
          roleId: r.id,
          tagId: db.getSkillTagId(s.id),
          name: s.name,
          startMins: s.is24h ? 0 : timeToMins(s.startTime),
          endMins: s.is24h ? 1440 : timeToMins(s.endTime),
          colorSlot: s.colorSlot,
          entityType: 'skill',
          sourceDropIndex: dropIndex,
        ));
      }
    }
    return blocks;
  }

  if (db.roles.any((r) => r.id == unitId)) {
    final r = db.roles.firstWhere((r) => r.id == unitId);
    final skills = db.getRoleSkills(r.id);
    // tagId preserved for display, _greedySchedule ignores for role blocks
    return skills.map((s) => ScheduleBlock(
      id: generateId(),
      skillId: s.id,
      roleId: r.id,
      tagId: db.getSkillTagId(s.id),
      name: s.name,
      startMins: s.is24h ? 0 : timeToMins(s.startTime),
      endMins: s.is24h ? 1440 : timeToMins(s.endTime),
      colorSlot: s.colorSlot,
      entityType: 'skill',
      sourceDropIndex: dropIndex,
    )).toList();
  }

  if (db.skills.any((s) => s.id == unitId)) {
    final s = db.skills.firstWhere((s) => s.id == unitId);
    return [ScheduleBlock(
      id: generateId(),
      skillId: s.id,
      tagId: db.getSkillTagId(s.id),
      name: s.name,
      startMins: s.is24h ? 0 : timeToMins(s.startTime),
      endMins: s.is24h ? 1440 : timeToMins(s.endTime),
      colorSlot: s.colorSlot,
      entityType: 'skill',
      sourceDropIndex: dropIndex,
    )];
  }

  return [];
}

/// Tag-aware greedy column scheduler.
/// 1. Pre-groups blocks by tag (same tag → same column)
/// 2. Allows overlap within same tag or same roleId
/// 3. Falls back to greedy interval coloring for untagged blocks
List<ScheduleColumn> _greedySchedule(List<ScheduleBlock> blocks, {String? shiftId, int dropIndex = 0}) {
  if (blocks.isEmpty) return [];

  // Separate tagged and untagged blocks
  final tagged = <String, List<ScheduleBlock>>{};
  final untagged = <ScheduleBlock>[];

  for (final b in blocks) {
    if (b.tagId != null && b.roleId == null) {
      // Only standalone (non-role) blocks participate in tag grouping
      tagged.putIfAbsent(b.tagId!, () => []).add(b);
    } else {
      untagged.add(b);
    }
  }

  final cols = <List<ScheduleBlock>>[];

  // Phase 1: Each tag group gets its own column
  for (final entry in tagged.entries) {
    final tagBlocks = entry.value
      ..sort((a, b) => a.startMins.compareTo(b.startMins));
    cols.add(tagBlocks);
  }

  // Phase 2: Separate role and non-role blocks
  final roleGroups = <String, List<ScheduleBlock>>{};
  final plainBlocks = <ScheduleBlock>[];

  for (final b in untagged) {
    if (b.roleId != null) {
      roleGroups.putIfAbsent(b.roleId!, () => []).add(b);
    } else {
      plainBlocks.add(b);
    }
  }

  // Phase 2a: Each role group gets its own column (role blocks can overlap freely)
  for (final entry in roleGroups.entries) {
    entry.value.sort((a, b) => a.startMins.compareTo(b.startMins));
    cols.add(entry.value);
  }

  // Phase 2b: Place plain (non-role) blocks via greedy — never into role columns
  final sortedPlain = [...plainBlocks]
    ..sort((a, b) => a.startMins.compareTo(b.startMins));

  for (final b in sortedPlain) {
    bool placed = false;
    for (final c in cols) {
      if (c.any((x) => x.roleId != null)) continue; // skip role columns
      final hasConflict = c.any((x) => x.overlapsWith(b));
      if (!hasConflict) {
        c.add(b);
        placed = true;
        break;
      }
    }
    if (!placed) cols.add([b]);
  }

  return cols
      .map((c) => ScheduleColumn(
            id: generateId(),
            blocks: c,
            parentShiftId: shiftId,
            sourceDropIndex: dropIndex,
          ))
      .toList();
}

/// Calculate schedule columns for a SINGLE unit (used at drop time).
/// Returns new columns to append to existing DaySchedule.columns.
List<ScheduleColumn> calculateScheduleColumns(String unitId, int dropIndex) {
  final db = AppDatabase.instance;

  String? shiftId;
  if (db.shifts.any((s) => s.id == unitId)) shiftId = unitId;

  final blocks = _unitToBlocks(unitId, dropIndex);
  final columns = _greedySchedule(blocks, shiftId: shiftId, dropIndex: dropIndex);

  // Apply per-slot round-robin rotations
  return RRSolver.applyAllConstraints(columns);
}
