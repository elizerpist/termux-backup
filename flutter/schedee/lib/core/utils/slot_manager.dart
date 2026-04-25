import 'package:flutter/material.dart';
import '../data/worker_color_slots.dart';
import '../data/team_color_slots.dart';
import '../data/skill_color_slots.dart';
import '../data/role_color_slots.dart';
import '../data/shift_color_slots.dart';
import '../data/event_color_slots.dart';
import '../data/column_color_slots.dart';
import '../data/tag_color_slots.dart';
import '../data/constraint_color_slots.dart';
import '../data/day_card_color_slots.dart';
import '../data/icon_slots.dart';

// ─── Worker ───────────────────────────────────────────────────────────────────

List<Color> getWorkerGradient(int slot) {
  final s = kWorkerColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kWorkerColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getWorkerColorA(int slot) => getWorkerGradient(slot)[0];
List<Map<String, dynamic>> getAllWorkerColorSlots() => kWorkerColorSlots;

// ─── Team ─────────────────────────────────────────────────────────────────────

List<Color> getTeamGradient(int slot) {
  final s = kTeamColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kTeamColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getTeamColorA(int slot) => getTeamGradient(slot)[0];
List<Map<String, dynamic>> getAllTeamColorSlots() => kTeamColorSlots;

// ─── Skill ────────────────────────────────────────────────────────────────────

Color getSkillColor(int slot) {
  final s = kSkillColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kSkillColorSlots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllSkillColorSlots() => kSkillColorSlots;

List<Color> getSkillAvatarGradient(int slot) {
  final s = kSkillColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kSkillColorSlots[0],
  );
  return [Color(s['gradientA'] as int), Color(s['gradientB'] as int)];
}

// ─── Role folder ──────────────────────────────────────────────────────────────

Color getRoleColor(int slot) {
  final s = kRoleColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kRoleColorSlots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllRoleColorSlots() => kRoleColorSlots;

List<Color> getRoleAvatarGradient(int slot) {
  final s = kRoleColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kRoleColorSlots[0],
  );
  return [Color(s['gradientA'] as int), Color(s['gradientB'] as int)];
}

// ─── Shift folder ─────────────────────────────────────────────────────────────

Color getShiftColor(int slot) {
  final s = kShiftColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kShiftColorSlots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllShiftColorSlots() => kShiftColorSlots;

List<Color> getShiftAvatarGradient(int slot) {
  final s = kShiftColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kShiftColorSlots[0],
  );
  return [Color(s['gradientA'] as int), Color(s['gradientB'] as int)];
}

// ─── Icon ─────────────────────────────────────────────────────────────────────

IconData getIconData(int slot) {
  final s = kIconSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kIconSlots[0],
  );
  return s['icon'] as IconData;
}

List<Map<String, dynamic>> getAllIconSlots() => kIconSlots;

// ─── Tag ──────────────────────────────────────────────────────────────────────

List<Color> getTagGradient(int slot) {
  final s = kTagColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kTagColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getTagColorA(int slot) => getTagGradient(slot)[0];
List<Map<String, dynamic>> getAllTagColorSlots() => kTagColorSlots;

// ─── Column ──────────────────────────────────────────────────────────────────

List<Color> getColumnGradient(int slot) {
  final s = kColumnColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kColumnColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getColumnColorA(int slot) => getColumnGradient(slot)[0];
List<Map<String, dynamic>> getAllColumnColorSlots() => kColumnColorSlots;

// ─── Constraint group ────────────────────────────────────────────────────────

List<Color> getConstraintGradient(int slot) {
  final s = kConstraintColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kConstraintColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getConstraintColorA(int slot) => getConstraintGradient(slot)[0];
List<Map<String, dynamic>> getAllConstraintColorSlots() => kConstraintColorSlots;

// ── Event color slots (egyszínű, nincs gradiens) ─────────────────────────────

Color getEventColor(int slot) {
  final s = kEventColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kEventColorSlots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllEventColorSlots() => kEventColorSlots;

// ─── DayCard color slots ─────────────────────────────────────────────────────

Color getDayCardSlotColor(String type, int slot) {
  final slots = type == 'red' ? kDayCardRedSlots : kDayCardGreenSlots;
  final s = slots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => slots[0],
  );
  return Color(s['color'] as int);
}

List<Map<String, dynamic>> getAllDayCardColorSlots(String type) =>
    type == 'red' ? kDayCardRedSlots : kDayCardGreenSlots;
