import 'package:flutter/material.dart';
import '../database/app_database.dart';
import '../models/day_schedule.dart';
import 'slot_manager.dart';

/// Type of a menu item in the role/skill/shift hierarchy.
enum MenuItemType { skill, role, shift }

/// A flat representation of a skill, role, or shift with all visual properties.
/// The [depth] indicates nesting level: 0 = top-level, 1 = inside shift/role, 2 = inside shift→role.
/// The [parentId] is the containing role/shift id, or null for top-level items.
class MenuItemEntry {
  final String id;
  final String name;
  final MenuItemType type;
  final Color color;
  final List<Color> avatarGradient;
  final IconData icon;
  final String? parentId;
  final int depth;

  const MenuItemEntry({
    required this.id,
    required this.name,
    required this.type,
    required this.color,
    required this.avatarGradient,
    required this.icon,
    this.parentId,
    this.depth = 0,
  });
}

/// Builds a flat, ordered list of [MenuItemEntry] objects from the current DB state.
///
/// Nesting order:
///   1. Shifts (depth 0)
///      └─ Roles inside shift (depth 1)
///         └─ Skills inside that role (depth 2)
///      └─ Skills directly in shift, not via a role (depth 1)
///   2. Roles not in any shift (depth 0)
///      └─ Skills in that role (depth 1)
///   3. Skills not in any role or shift (depth 0)
///
/// No skill is counted more than once.
List<MenuItemEntry> buildMenuItems(AppDatabase db) {
  final items = <MenuItemEntry>[];
  final countedSkillIds = <String>{};

  // ── 1. Shifts ──────────────────────────────────────────────────────────────
  for (final shift in db.shifts) {
    items.add(MenuItemEntry(
      id: shift.id,
      name: shift.name,
      type: MenuItemType.shift,
      color: getShiftColor(shift.colorSlot),
      avatarGradient: getShiftAvatarGradient(shift.colorSlot),
      icon: Icons.folder_outlined,
      depth: 0,
    ));

    // Roles inside this shift
    for (final role in db.getShiftRoles(shift.id)) {
      items.add(MenuItemEntry(
        id: role.id,
        name: role.name,
        type: MenuItemType.role,
        color: getRoleColor(role.colorSlot),
        avatarGradient: getRoleAvatarGradient(role.colorSlot),
        icon: Icons.folder_outlined,
        parentId: shift.id,
        depth: 1,
      ));
      // Skills inside this role (which is inside the shift)
      for (final skill in db.getRoleSkills(role.id)) {
        items.add(MenuItemEntry(
          id: skill.id,
          name: skill.name,
          type: MenuItemType.skill,
          color: getSkillColor(skill.colorSlot),
          avatarGradient: getSkillAvatarGradient(skill.colorSlot),
          icon: getIconData(skill.iconSlot),
          parentId: role.id,
          depth: 2,
        ));
        countedSkillIds.add(skill.id);
      }
    }

    // Skills directly in this shift (not via a role)
    for (final skill in db.getShiftSkills(shift.id)) {
      if (!countedSkillIds.contains(skill.id)) {
        items.add(MenuItemEntry(
          id: skill.id,
          name: skill.name,
          type: MenuItemType.skill,
          color: getSkillColor(skill.colorSlot),
          avatarGradient: getSkillAvatarGradient(skill.colorSlot),
          icon: getIconData(skill.iconSlot),
          parentId: shift.id,
          depth: 1,
        ));
        countedSkillIds.add(skill.id);
      }
    }
  }

  // ── 2. Roles not in any shift ───────────────────────────────────────────────
  final shiftedRoleIds = db.shifts
      .expand((s) => db.getShiftRoles(s.id).map((r) => r.id))
      .toSet();

  for (final role in db.roles) {
    if (shiftedRoleIds.contains(role.id)) continue;
    items.add(MenuItemEntry(
      id: role.id,
      name: role.name,
      type: MenuItemType.role,
      color: getRoleColor(role.colorSlot),
      avatarGradient: getRoleAvatarGradient(role.colorSlot),
      icon: Icons.folder_outlined,
      depth: 0,
    ));
    for (final skill in db.getRoleSkills(role.id)) {
      items.add(MenuItemEntry(
        id: skill.id,
        name: skill.name,
        type: MenuItemType.skill,
        color: getSkillColor(skill.colorSlot),
        avatarGradient: getSkillAvatarGradient(skill.colorSlot),
        icon: getIconData(skill.iconSlot),
        parentId: role.id,
        depth: 1,
      ));
      countedSkillIds.add(skill.id);
    }
  }

  // ── 3. Skills not in any role or shift ─────────────────────────────────────
  for (final skill in db.skills) {
    if (!countedSkillIds.contains(skill.id)) {
      items.add(MenuItemEntry(
        id: skill.id,
        name: skill.name,
        type: MenuItemType.skill,
        color: getSkillColor(skill.colorSlot),
        avatarGradient: getSkillAvatarGradient(skill.colorSlot),
        icon: getIconData(skill.iconSlot),
        depth: 0,
      ));
    }
  }

  return items;
}

// ── Centralized unit helpers (used by kanban, list, daily breakdown, etc.) ────

/// Returns the set of top-level unit IDs (depth 0 in buildMenuItems).
Set<String> getTopLevelUnitIds(AppDatabase db) {
  return {
    for (final item in buildMenuItems(db))
      if (item.depth == 0) item.id,
  };
}

/// Determine which top-level unitId a ScheduleColumn belongs to.
/// Returns null for orphan columns (no matching unit in the hierarchy).
String? getColumnUnitId(DaySchedule schedule, ScheduleColumn col) {
  // Shifts set parentShiftId directly
  if (col.parentShiftId != null) return col.parentShiftId;
  // For non-shift units, look up via dropHistory
  if (col.sourceDropIndex < schedule.dropHistory.length) {
    final drop = schedule.dropHistory[col.sourceDropIndex];
    if (drop.unitType != 'migration') return drop.unitId;
  }
  return null; // orphan
}
