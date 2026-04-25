import 'package:flutter/material.dart';
import '../database/app_database.dart';
import '../models/day_schedule.dart';
import 'slot_manager.dart';

/// Resolves the display color for a column.
///
/// Priority:
/// 1. Custom color (user-defined in breakdown) → customColorSlot
/// 2. Pure single role (all blocks share same roleId) → role color
/// 3. Pure single skill (1 block with no roleId, or all blocks same skillId without roleId) → skill color
/// 4. Mixed in shift → shift color
/// 5. Mixed outside shift → gray
Color resolveColumnColor(ScheduleColumn col) {
  // 1. Custom color
  if (col.customColorSlot != null) {
    return getColumnGradient(col.customColorSlot!)[0];
  }

  if (col.blocks.isEmpty) return const Color(0xFFADB5BD);

  // 2. Pure single role — role takes priority over skill
  final pureRoleId = _getPureRoleId(col);
  if (pureRoleId != null) {
    final role = AppDatabase.instance.roles
        .where((r) => r.id == pureRoleId)
        .firstOrNull;
    if (role != null) return getSkillColor(role.colorSlot);
  }

  // 3. Pure single skill (only if no common roleId)
  if (_isPureSingleSkillNoRole(col)) {
    return getSkillColor(col.blocks.first.colorSlot);
  }

  // 4. Mixed in shift → shift color
  if (col.parentShiftId != null) {
    final shift = AppDatabase.instance.shifts
        .where((s) => s.id == col.parentShiftId)
        .firstOrNull;
    if (shift != null) return getSkillColor(shift.colorSlot);
  }

  // 5. Mixed outside shift → gray
  return const Color(0xFFADB5BD);
}

/// Alias for backwards compatibility.
Color resolveColumnPrimaryColor(ScheduleColumn col) => resolveColumnColor(col);

/// Resolves display name.
///
/// Priority:
/// 1. Custom name (user-defined in breakdown)
/// 2. Pure single role → role name
/// 3. Pure single skill (no roleId) → skill name
/// 4. Mixed in shift → shift name (e.g. "Nővér1")
/// 5. Mixed outside shift → C{index+1}
String resolveColumnName(ScheduleColumn col, {String? workerName, int? index}) {
  // 1. Custom name
  if (col.name.isNotEmpty) return col.name;

  if (col.blocks.isEmpty) {
    if (index != null) return 'C${index + 1}';
    return '—';
  }

  // 2. Pure single role
  final pureRoleId = _getPureRoleId(col);
  if (pureRoleId != null) {
    final role = AppDatabase.instance.roles
        .where((r) => r.id == pureRoleId)
        .firstOrNull;
    if (role != null) return role.name;
  }

  // 3. Pure single skill (no roleId)
  if (_isPureSingleSkillNoRole(col)) {
    return col.blocks.first.name;
  }

  // 4. Mixed in shift → shift name
  if (col.parentShiftId != null) {
    final shift = AppDatabase.instance.shifts
        .where((s) => s.id == col.parentShiftId)
        .firstOrNull;
    if (shift != null) {
      if (index != null) return '${shift.name}${index + 1}';
      return shift.name;
    }
  }

  // 5. Mixed outside shift
  if (workerName != null && workerName.isNotEmpty) return workerName;
  if (index != null) return 'C${index + 1}';
  return '—';
}

/// Whether this column has user-defined custom appearance.
bool hasCustomAppearance(ScheduleColumn col) {
  return col.customColorSlot != null || col.name.isNotEmpty;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/// Returns the roleId if all blocks share the same non-null roleId, else null.
String? _getPureRoleId(ScheduleColumn col) {
  if (col.blocks.isEmpty) return null;
  final firstRoleId = col.blocks.first.roleId;
  if (firstRoleId == null) return null;
  if (col.blocks.every((b) => b.roleId == firstRoleId)) return firstRoleId;
  return null;
}

/// True if column is a pure single skill WITHOUT a roleId.
/// (If it has a roleId, the role check already handled it.)
bool _isPureSingleSkillNoRole(ScheduleColumn col) {
  if (col.blocks.isEmpty) return false;
  // If any block has a roleId, this is not a "standalone skill" column
  if (col.blocks.any((b) => b.roleId != null)) return false;
  if (col.blocks.length == 1) return true;
  final firstSkillId = col.blocks.first.skillId;
  if (firstSkillId == null) return false;
  return col.blocks.every((b) => b.skillId == firstSkillId);
}
