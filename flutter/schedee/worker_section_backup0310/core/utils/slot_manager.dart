import 'package:flutter/material.dart';
import '../data/worker_color_slots.dart';
import '../data/team_color_slots.dart';
import '../data/skill_color_slots.dart';
import '../data/role_color_slots.dart';
import '../data/shift_color_slots.dart';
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

List<Color> getSkillGradient(int slot) {
  final s = kSkillColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kSkillColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getSkillColorA(int slot) => getSkillGradient(slot)[0];
List<Map<String, dynamic>> getAllSkillColorSlots() => kSkillColorSlots;

// ─── Role folder ──────────────────────────────────────────────────────────────

List<Color> getRoleGradient(int slot) {
  final s = kRoleColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kRoleColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getRoleColorA(int slot) => getRoleGradient(slot)[0];
List<Map<String, dynamic>> getAllRoleColorSlots() => kRoleColorSlots;

// ─── Shift folder ─────────────────────────────────────────────────────────────

List<Color> getShiftGradient(int slot) {
  final s = kShiftColorSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kShiftColorSlots[0],
  );
  return [Color(s['colorA'] as int), Color(s['colorB'] as int)];
}

Color getShiftColorA(int slot) => getShiftGradient(slot)[0];
List<Map<String, dynamic>> getAllShiftColorSlots() => kShiftColorSlots;

// ─── Icon ─────────────────────────────────────────────────────────────────────

IconData getIconData(int slot) {
  final s = kIconSlots.firstWhere(
    (e) => e['slot'] == slot,
    orElse: () => kIconSlots[0],
  );
  return s['icon'] as IconData;
}

List<Map<String, dynamic>> getAllIconSlots() => kIconSlots;
