import 'dart:convert';
import 'package:hive_flutter/hive_flutter.dart';
import '../models/worker.dart';
import '../models/team.dart';
import '../models/skill.dart';
import '../models/role_group.dart';
import '../models/shift_group.dart';
import '../utils/id_generator.dart';

// In-memory + Hive persistence.
class AppDatabase {
  static final AppDatabase instance = AppDatabase._();
  AppDatabase._();

  List<Worker> _workers = [];
  List<Team> _teams = [];
  List<Skill> _skills = [];
  List<RoleGroup> _roles = [];
  List<ShiftGroup> _shifts = [];

  Map<String, String> _workerTeamMap = {}; // workerId → teamId
  Map<String, String> _skillRoleMap = {};  // skillId → roleId
  Map<String, String> _skillShiftMap = {}; // skillId → shiftId
  Map<String, String> _roleShiftMap = {};  // roleId → shiftId
  Map<String, List<String>> _dayAssignments = {}; // "yyyy-MM-dd" → [unitId, ...]

  static const _kWorkers    = 'db_workers';
  static const _kTeams      = 'db_teams';
  static const _kSkills     = 'db_skills';
  static const _kRoles      = 'db_roles';
  static const _kShifts     = 'db_shifts';
  static const _kWorkerTeams  = 'db_worker_teams';
  static const _kSkillRoles   = 'db_skill_roles';
  static const _kSkillShifts  = 'db_skill_shifts';
  static const _kRoleShifts      = 'db_role_shifts';
  static const _kDayAssignments  = 'db_day_assignments';

  Future<void> init() async {
    final box = await Hive.openBox<String>('schedee_db');
    _workers = _parseWorkers(box.get(_kWorkers));
    _teams   = _parseTeams(box.get(_kTeams));
    _skills  = _parseSkills(box.get(_kSkills));
    _roles   = _parseRoles(box.get(_kRoles));
    _shifts  = _parseShifts(box.get(_kShifts));
    _workerTeamMap = _parseMap(box.get(_kWorkerTeams));
    _skillRoleMap  = _parseMap(box.get(_kSkillRoles));
    _skillShiftMap = _parseMap(box.get(_kSkillShifts));
    _roleShiftMap     = _parseMap(box.get(_kRoleShifts));
    _dayAssignments   = _parseDayAssignments(box.get(_kDayAssignments));
  }

  Future<void> _save() async {
    final box = Hive.box<String>('schedee_db');
    await Future.wait([
      box.put(_kWorkers,   jsonEncode(_workers.map((w) => w.toJson()).toList())),
      box.put(_kTeams,     jsonEncode(_teams.map((t) => t.toJson()).toList())),
      box.put(_kSkills,    jsonEncode(_skills.map((s) => s.toJson()).toList())),
      box.put(_kRoles,     jsonEncode(_roles.map((r) => r.toJson()).toList())),
      box.put(_kShifts,    jsonEncode(_shifts.map((s) => s.toJson()).toList())),
      box.put(_kWorkerTeams, jsonEncode(_workerTeamMap)),
      box.put(_kSkillRoles,  jsonEncode(_skillRoleMap)),
      box.put(_kSkillShifts, jsonEncode(_skillShiftMap)),
      box.put(_kRoleShifts,     jsonEncode(_roleShiftMap)),
      box.put(_kDayAssignments, jsonEncode(
        _dayAssignments.map((k, v) => MapEntry(k, v)),
      )),
    ]);
  }

  // ── Workers ──────────────────────────────────────────────────────

  List<Worker> get workers => List.unmodifiable(_workers);

  Worker? getWorkerById(String id) {
    try { return _workers.firstWhere((w) => w.id == id); } catch (_) { return null; }
  }

  Future<Worker> createWorker({
    String? firstName,
    String? lastName,
    required int colorSlot,
    required int iconSlot,
    String? photoDataUrl,
    List<String> competencyIds = const [],
    int maxMonthlyHours = 160,
    double vacationPercentage = 1.0,
    bool overtimeAllowed = false,
    int maxOvertimeHours = 0,
  }) async {
    final worker = Worker(
      id: generateId(),
      firstName: firstName,
      lastName: lastName,
      colorSlot: colorSlot,
      iconSlot: iconSlot,
      photoDataUrl: photoDataUrl,
      competencyIds: competencyIds,
      maxMonthlyHours: maxMonthlyHours,
      vacationPercentage: vacationPercentage,
      overtimeAllowed: overtimeAllowed,
      maxOvertimeHours: maxOvertimeHours,
    );
    _workers = [..._workers, worker];
    await _save();
    return worker;
  }

  Future<Worker> updateWorker(
    String id, {
    String? firstName,
    String? lastName,
    int? colorSlot,
    int? iconSlot,
    Object? photoDataUrl = _sentinel,
    List<String>? competencyIds,
    int? maxMonthlyHours,
    double? vacationPercentage,
    bool? overtimeAllowed,
    int? maxOvertimeHours,
  }) async {
    final idx = _workers.indexWhere((w) => w.id == id);
    if (idx < 0) throw Exception('Worker not found: $id');
    final updated = _workers[idx].copyWith(
      firstName: firstName,
      lastName: lastName,
      colorSlot: colorSlot,
      iconSlot: iconSlot,
      photoDataUrl: photoDataUrl,
      competencyIds: competencyIds,
      maxMonthlyHours: maxMonthlyHours,
      vacationPercentage: vacationPercentage,
      overtimeAllowed: overtimeAllowed,
      maxOvertimeHours: maxOvertimeHours,
    );
    final list = List<Worker>.from(_workers);
    list[idx] = updated;
    _workers = list;
    await _save();
    return updated;
  }

  Future<void> deleteWorker(String id) async {
    _workers = _workers.where((w) => w.id != id).toList();
    _workerTeamMap.remove(id);
    await _save();
  }

  /// Replaces the in-memory worker list with [ordered] and persists.
  /// Call this after any drag-reorder so the order survives app restarts.
  Future<void> persistWorkerOrder(List<Worker> ordered) async {
    _workers = List<Worker>.from(ordered);
    await _save();
  }

  // ── Teams ────────────────────────────────────────────────────────

  List<Team> get teams => List.unmodifiable(_teams);

  Future<Team> createTeam({required String name, required int colorSlot}) async {
    final team = Team(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _teams = [..._teams, team];
    await _save();
    return team;
  }

  Future<Team> updateTeam(String id, {String? name, int? colorSlot}) async {
    final idx = _teams.indexWhere((t) => t.id == id);
    if (idx < 0) throw Exception('Team not found: $id');
    final updated = _teams[idx].copyWith(name: name, colorSlot: colorSlot);
    final list = List<Team>.from(_teams);
    list[idx] = updated;
    _teams = list;
    await _save();
    return updated;
  }

  Future<void> deleteTeam(String id) async {
    _teams = _teams.where((t) => t.id != id).toList();
    _workerTeamMap.removeWhere((_, v) => v == id);
    await _save();
  }

  /// Moves all workers from [sourceTeamId] into [targetTeamId], then deletes the source team.
  Future<void> mergeTeams(String sourceTeamId, String targetTeamId) async {
    final map = Map<String, String>.from(_workerTeamMap);
    for (final w in _workers) {
      if (map[w.id] == sourceTeamId) map[w.id] = targetTeamId;
    }
    _workerTeamMap = map;
    _teams = _teams.where((t) => t.id != sourceTeamId).toList();
    await _save();
  }

  /// Replaces the in-memory team list with [ordered] and persists.
  /// Call this after any drag-reorder so the order survives app restarts.
  Future<void> persistTeamOrder(List<Team> ordered) async {
    _teams = List<Team>.from(ordered);
    await _save();
  }

  Future<void> swapTeamOrder(String id1, String id2) async {
    final i1 = _teams.indexWhere((t) => t.id == id1);
    final i2 = _teams.indexWhere((t) => t.id == id2);
    if (i1 < 0 || i2 < 0) return;
    final list = List<Team>.from(_teams);
    final so1 = list[i1].sortOrder;
    list[i1] = list[i1].copyWith(sortOrder: list[i2].sortOrder);
    list[i2] = list[i2].copyWith(sortOrder: so1);
    _teams = list;
    await _save();
  }

  // ── Worker-Team mapping ──────────────────────────────────────────

  String? getWorkerTeam(String workerId) => _workerTeamMap[workerId];

  Future<void> setWorkerTeam(String workerId, String? teamId) async {
    final map = Map<String, String>.from(_workerTeamMap);
    if (teamId == null) { map.remove(workerId); } else { map[workerId] = teamId; }
    _workerTeamMap = map;
    await _save();
  }

  List<Worker> getTeamWorkers(String teamId) =>
      _workers.where((w) => _workerTeamMap[w.id] == teamId).toList();

  List<Worker> getNoTeamWorkers() =>
      _workers.where((w) => !_workerTeamMap.containsKey(w.id)).toList();

  // ── Skills ───────────────────────────────────────────────────────

  List<Skill> get skills => List.unmodifiable(_skills);

  Skill? getSkillById(String id) {
    try { return _skills.firstWhere((s) => s.id == id); } catch (_) { return null; }
  }

  Future<Skill> createSkill({
    required String name,
    required String startTime,
    required String endTime,
    required int colorSlot,
    required int iconSlot,
    String? groupTag,
  }) async {
    final skill = Skill(
      id: generateId(),
      name: name,
      startTime: startTime,
      endTime: endTime,
      colorSlot: colorSlot,
      iconSlot: iconSlot,
      groupTag: groupTag,
    );
    _skills = [..._skills, skill];
    await _save();
    return skill;
  }

  Future<Skill> updateSkill(
    String id, {
    String? name,
    String? startTime,
    String? endTime,
    int? colorSlot,
    int? iconSlot,
    Object? groupTag = _sentinel,
  }) async {
    final idx = _skills.indexWhere((s) => s.id == id);
    if (idx < 0) throw Exception('Skill not found: $id');
    final updated = _skills[idx].copyWith(
      name: name,
      startTime: startTime,
      endTime: endTime,
      colorSlot: colorSlot,
      iconSlot: iconSlot,
      groupTag: groupTag,
    );
    final list = List<Skill>.from(_skills);
    list[idx] = updated;
    _skills = list;
    await _save();
    return updated;
  }

  Future<void> deleteSkill(String id) async {
    _skills = _skills.where((s) => s.id != id).toList();
    _skillRoleMap.remove(id);
    _skillShiftMap.remove(id);
    // Remove from worker competencies
    _workers = _workers.map((w) => w.copyWith(
      competencyIds: w.competencyIds.where((cid) => cid != id).toList(),
    )).toList();
    await _save();
  }

  // ── RoleGroups ───────────────────────────────────────────────────

  List<RoleGroup> get roles => List.unmodifiable(_roles);

  RoleGroup? getRoleById(String id) {
    try { return _roles.firstWhere((r) => r.id == id); } catch (_) { return null; }
  }

  Future<RoleGroup> createRole({
    required String name,
    required int colorSlot,
  }) async {
    final role = RoleGroup(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _roles = [..._roles, role];
    await _save();
    return role;
  }

  Future<RoleGroup> updateRole(
    String id, {
    String? name,
    int? colorSlot,
  }) async {
    final idx = _roles.indexWhere((r) => r.id == id);
    if (idx < 0) throw Exception('Role not found: $id');
    final updated = _roles[idx].copyWith(name: name, colorSlot: colorSlot);
    final list = List<RoleGroup>.from(_roles);
    list[idx] = updated;
    _roles = list;
    await _save();
    return updated;
  }

  Future<void> deleteRole(String id) async {
    _roles = _roles.where((r) => r.id != id).toList();
    _skillRoleMap.removeWhere((_, v) => v == id);
    _roleShiftMap.remove(id);
    await _save();
  }

  // ── Skill-Role mapping ───────────────────────────────────────────

  String? getSkillRole(String skillId) => _skillRoleMap[skillId];

  Future<void> setSkillRole(String skillId, String? roleId) async {
    final map = Map<String, String>.from(_skillRoleMap);
    if (roleId == null) { map.remove(skillId); } else { map[skillId] = roleId; }
    _skillRoleMap = map;
    await _save();
  }

  List<Skill> getRoleSkills(String roleId) =>
      _skills.where((s) => _skillRoleMap[s.id] == roleId).toList();

  List<Skill> getNoRoleSkills() =>
      _skills.where((s) => !_skillRoleMap.containsKey(s.id)).toList();

  // ── ShiftGroups ──────────────────────────────────────────────────

  List<ShiftGroup> get shifts => List.unmodifiable(_shifts);

  ShiftGroup? getShiftById(String id) {
    try { return _shifts.firstWhere((s) => s.id == id); } catch (_) { return null; }
  }

  Future<ShiftGroup> createShift({
    required String name,
    required int colorSlot,
  }) async {
    final shift = ShiftGroup(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _shifts = [..._shifts, shift];
    await _save();
    return shift;
  }

  Future<ShiftGroup> updateShift(String id, {String? name, int? colorSlot}) async {
    final idx = _shifts.indexWhere((s) => s.id == id);
    if (idx < 0) throw Exception('Shift not found: $id');
    final updated = _shifts[idx].copyWith(name: name, colorSlot: colorSlot);
    final list = List<ShiftGroup>.from(_shifts);
    list[idx] = updated;
    _shifts = list;
    await _save();
    return updated;
  }

  Future<void> deleteShift(String id) async {
    _shifts = _shifts.where((s) => s.id != id).toList();
    _skillShiftMap.removeWhere((_, v) => v == id);
    _roleShiftMap.removeWhere((_, v) => v == id);
    await _save();
  }

  // ── Skill-Shift mapping ──────────────────────────────────────────

  String? getSkillShift(String skillId) => _skillShiftMap[skillId];

  Future<void> setSkillShift(String skillId, String? shiftId) async {
    final map = Map<String, String>.from(_skillShiftMap);
    if (shiftId == null) { map.remove(skillId); } else { map[skillId] = shiftId; }
    _skillShiftMap = map;
    await _save();
  }

  // ── Role-Shift mapping ───────────────────────────────────────────

  String? getRoleShift(String roleId) => _roleShiftMap[roleId];

  Future<void> setRoleShift(String roleId, String? shiftId) async {
    final map = Map<String, String>.from(_roleShiftMap);
    if (shiftId == null) { map.remove(roleId); } else { map[roleId] = shiftId; }
    _roleShiftMap = map;
    await _save();
  }

  List<Skill> getShiftSkills(String shiftId) =>
      _skills.where((s) => _skillShiftMap[s.id] == shiftId).toList();

  List<RoleGroup> getShiftRoles(String shiftId) =>
      _roles.where((r) => _roleShiftMap[r.id] == shiftId).toList();

  // ── Day Assignments ──────────────────────────────────────────────

  Map<String, List<String>> get allDayAssignments =>
      Map.unmodifiable(_dayAssignments);

  List<String> getDayUnitIds(String date) =>
      List.unmodifiable(_dayAssignments[date] ?? []);

  Future<void> addUnitToDay(String date, String unitId) async {
    final map = Map<String, List<String>>.from(_dayAssignments);
    final list = List<String>.from(map[date] ?? []);
    list.add(unitId);
    map[date] = list;
    _dayAssignments = map;
    await _save();
  }

  Future<void> clearMonth(int year, int month) async {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    final map = Map<String, List<String>>.from(_dayAssignments)
      ..removeWhere((k, _) => k.startsWith(prefix));
    _dayAssignments = map;
    await _save();
  }

  Future<void> removeUnitFromDay(String date, String unitId) async {
    final map = Map<String, List<String>>.from(_dayAssignments);
    final list = List<String>.from(map[date] ?? [])..remove(unitId);
    if (list.isEmpty) {
      map.remove(date);
    } else {
      map[date] = list;
    }
    _dayAssignments = map;
    await _save();
  }

  Future<void> clearDay(String date) async {
    final map = Map<String, List<String>>.from(_dayAssignments)
      ..remove(date);
    _dayAssignments = map;
    await _save();
  }

  // ── Auto-calculate role time range from its skills ────────────────

  /// Returns "HH:mm – HH:mm" auto-calculated from skills in this role.
  String getRoleTimeRange(String roleId) {
    final members = getRoleSkills(roleId);
    if (members.isEmpty) return '–';
    int minStart = _toMins(members.first.startTime);
    int maxEnd = _toMins(members.first.endTime);
    for (final s in members) {
      final st = _toMins(s.startTime);
      final en = _toMins(s.endTime);
      if (st < minStart) minStart = st;
      if (en > maxEnd) maxEnd = en;
    }
    return '${_fromMins(minStart)} – ${_fromMins(maxEnd)}';
  }

  static int _toMins(String t) {
    final parts = t.split(':');
    return (int.tryParse(parts[0]) ?? 0) * 60 + (int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0);
  }

  static String _fromMins(int m) =>
      '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';

  // ── Parse helpers ────────────────────────────────────────────────

  static List<Worker> _parseWorkers(String? json) {
    if (json == null) return [];
    try { return (jsonDecode(json) as List).map((e) => Worker.fromJson(e as Map<String, dynamic>)).toList(); }
    catch (_) { return []; }
  }

  static List<Team> _parseTeams(String? json) {
    if (json == null) return [];
    try {
      return (jsonDecode(json) as List).map((e) => Team.fromJson(e as Map<String, dynamic>)).toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    } catch (_) { return []; }
  }

  static List<Skill> _parseSkills(String? json) {
    if (json == null) return [];
    try { return (jsonDecode(json) as List).map((e) => Skill.fromJson(e as Map<String, dynamic>)).toList(); }
    catch (_) { return []; }
  }

  static List<RoleGroup> _parseRoles(String? json) {
    if (json == null) return [];
    try {
      return (jsonDecode(json) as List).map((e) => RoleGroup.fromJson(e as Map<String, dynamic>)).toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    } catch (_) { return []; }
  }

  static List<ShiftGroup> _parseShifts(String? json) {
    if (json == null) return [];
    try {
      return (jsonDecode(json) as List).map((e) => ShiftGroup.fromJson(e as Map<String, dynamic>)).toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    } catch (_) { return []; }
  }

  static Map<String, String> _parseMap(String? json) {
    if (json == null) return {};
    try { return (jsonDecode(json) as Map<String, dynamic>).map((k, v) => MapEntry(k, v as String)); }
    catch (_) { return {}; }
  }

  static Map<String, List<String>> _parseDayAssignments(String? json) {
    if (json == null) return {};
    try {
      final map = jsonDecode(json) as Map<String, dynamic>;
      return map.map((k, v) =>
          MapEntry(k, (v as List).map((e) => e as String).toList()));
    } catch (_) {
      return {};
    }
  }
}

const Object _sentinel = Object();
