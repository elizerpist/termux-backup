import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:hive_flutter/hive_flutter.dart';
import '../models/worker.dart';
import '../models/team.dart';
import '../models/skill.dart';
import '../models/role_group.dart';
import '../models/shift_group.dart';
import '../models/tag.dart';
import '../models/rr_constraint.dart';
import '../models/event.dart';
import '../models/day_schedule.dart';
import '../models/day_card.dart';
import '../models/pattern.dart';
import '../models/card_pattern.dart';
import '../utils/id_generator.dart';
import '../utils/day_column_engine.dart' show calculateScheduleColumns, timeToMins;
import '../solver/config/solver_config.dart';
import '../solver/config/solver_defaults.dart';
import '../solver/solution/solver_solution.dart' show ConstraintConfig;
import '../utils/debug_console.dart';

// In-memory + Hive persistence.
// ChangeNotifier: minden _save() után notifyListeners() fut → a UI-ban
// ListenableBuilder(listenable: AppDatabase.instance) automatikusan újraépül.
class AppDatabase with ChangeNotifier {
  static final AppDatabase instance = AppDatabase._();
  AppDatabase._();

  List<Worker> _workers = [];
  List<Team> _teams = [];
  List<Skill> _skills = [];
  List<RoleGroup> _roles = [];
  List<ShiftGroup> _shifts = [];
  List<Tag> _tags = [];
  Map<String, String> _skillTagMap = {}; // skillId → tagId
  List<RRConstraint> _rrConstraints = [];
  List<Event> _events = [];

  Map<String, String> _workerTeamMap = {}; // workerId → teamId
  Map<String, String> _skillRoleMap = {};  // skillId → roleId
  Map<String, String> _skillShiftMap = {}; // skillId → shiftId
  Map<String, String> _roleShiftMap = {};  // roleId → shiftId
  Map<String, DaySchedule> _daySchedules = {}; // "yyyy-MM-dd" → DaySchedule
  List<DayCard> _dayCards = [];
  Map<String, Map<String, double>> _workerCardConfigs = {};
  Map<String, Map<String, String>> _workerDayCards = {};
  List<String> _workerScheduleOrder = [];
  SolverConfig _solverConfig = SolverDefaults.lite();
  List<ConstraintConfig> _solverConstraints = [];
  List<SchedulePattern> _patterns = [];
  List<CardPattern> _cardPatterns = [];

  // Collapsed/expanded UI state (persisted across restarts)
  Set<String> _collapsedRoleIds = {};
  Set<String> _collapsedShiftIds = {};
  Set<String> _shiftCollapsedRoleIds = {};
  Set<String> _collapsedTeamIds = {};

  static const _kWorkers    = 'db_workers';
  static const _kTeams      = 'db_teams';
  static const _kSkills     = 'db_skills';
  static const _kRoles      = 'db_roles';
  static const _kShifts     = 'db_shifts';
  static const _kTags       = 'db_tags';
  static const _kSkillTags  = 'db_skill_tags';
  static const _kWorkerTeams  = 'db_worker_teams';
  static const _kSkillRoles   = 'db_skill_roles';
  static const _kSkillShifts  = 'db_skill_shifts';
  static const _kRoleShifts        = 'db_role_shifts';
  static const _kDaySchedules     = 'db_day_schedules';
  static const _kRrConstraints   = 'db_rr_constraints';
  static const _kEvents          = 'db_events';
  static const _kDayCards          = 'db_day_cards';
  static const _kWorkerCardConfigs = 'db_worker_card_configs';
  static const _kWorkerDayCards    = 'db_worker_day_cards';
  static const _kWorkerScheduleOrder = 'db_worker_schedule_order';
  static const _kSolverConfig = 'db_solver_config';
  static const _kSolverConstraints = 'db_solver_constraints';
  static const _kPatterns = 'db_patterns';
  static const _kCardPatterns = 'db_card_patterns';
  static const _kCollapsedRoles = 'db_collapsed_roles';
  static const _kCollapsedShifts = 'db_collapsed_shifts';
  static const _kShiftCollapsedRoles = 'db_shift_collapsed_roles';
  static const _kCollapsedTeams = 'db_collapsed_teams';

  Future<void> init() async {
    final box = await Hive.openBox<String>('schedee_db');
    // Yield between parse batches to let animations render
    _workers = _parseWorkers(box.get(_kWorkers));
    _teams   = _parseTeams(box.get(_kTeams));
    _skills  = _parseSkills(box.get(_kSkills));
    _roles   = _parseRoles(box.get(_kRoles));
    _shifts  = _parseShifts(box.get(_kShifts));
    await Future<void>.delayed(Duration.zero); // yield for animation frames
    _tags        = _parseTags(box.get(_kTags));
    _skillTagMap = _parseMap(box.get(_kSkillTags));
    _workerTeamMap = _parseMap(box.get(_kWorkerTeams));
    _skillRoleMap  = _parseMap(box.get(_kSkillRoles));
    _skillShiftMap = _parseMap(box.get(_kSkillShifts));
    _roleShiftMap        = _parseMap(box.get(_kRoleShifts));
    await Future<void>.delayed(Duration.zero); // yield
    _rrConstraints = _parseRRConstraints(box.get(_kRrConstraints));
    _events = _parseEvents(box.get(_kEvents));
    _dayCards = _parseDayCards(box.get(_kDayCards));
    _workerCardConfigs = _parseWorkerCardConfigs(box.get(_kWorkerCardConfigs));
    _workerDayCards = _parseWorkerDayCards(box.get(_kWorkerDayCards));
    await Future<void>.delayed(Duration.zero); // yield
    _workerScheduleOrder = _parseStringList(box.get(_kWorkerScheduleOrder));
    _solverConfig = _parseSolverConfig(box.get(_kSolverConfig));
    _solverConstraints = _parseSolverConstraints(box.get(_kSolverConstraints));
    _patterns = _parsePatterns(box.get(_kPatterns));
    _cardPatterns = _parseCardPatterns(box.get(_kCardPatterns));
    _collapsedRoleIds = _parseStringSet(box.get(_kCollapsedRoles));
    _collapsedShiftIds = _parseStringSet(box.get(_kCollapsedShifts));
    _shiftCollapsedRoleIds = _parseStringSet(box.get(_kShiftCollapsedRoles));
    _collapsedTeamIds = _parseStringSet(box.get(_kCollapsedTeams));
    await Future<void>.delayed(Duration.zero); // yield
    // Migration: convert old format → DaySchedule (if old keys exist)
    final oldDayAss = _parseDayAssignments(box.get('db_day_assignments'));
    if (oldDayAss.isNotEmpty) {
      final oldColAss = _parseColumnAssignments(box.get('db_column_assignments'));
      _daySchedules = _migrateToDaySchedules(oldDayAss, oldColAss);
      await box.put(_kDaySchedules, jsonEncode(
        _daySchedules.map((k, v) => MapEntry(k, v.toJson())),
      ));
      await box.delete('db_day_assignments');
      await box.delete('db_column_assignments');
    } else {
      _daySchedules = _parseDaySchedules(box.get(_kDaySchedules));
    }
  }

  /// Lightweight save — only persists day schedules. Use for drag & drop operations.
  /// Debounced: rapid moves batch into one Hive write after 300ms idle.
  Timer? _saveDayScheduleTimer;

  Future<void> _saveDaySchedules() async {
    final box = Hive.box<String>('schedee_db');
    await box.put(_kDaySchedules, jsonEncode(
      _daySchedules.map((k, v) => MapEntry(k, v.toJson())),
    ));
  }

  void _debouncedSaveDaySchedules() {
    _saveDayScheduleTimer?.cancel();
    _saveDayScheduleTimer = Timer(const Duration(milliseconds: 300), () {
      _saveDaySchedules();
    });
  }

  Future<void> _save() async {
    final box = Hive.box<String>('schedee_db');
    await Future.wait([
      box.put(_kWorkers,   jsonEncode(_workers.map((w) => w.toJson()).toList())),
      box.put(_kTeams,     jsonEncode(_teams.map((t) => t.toJson()).toList())),
      box.put(_kSkills,    jsonEncode(_skills.map((s) => s.toJson()).toList())),
      box.put(_kRoles,     jsonEncode(_roles.map((r) => r.toJson()).toList())),
      box.put(_kShifts,    jsonEncode(_shifts.map((s) => s.toJson()).toList())),
      box.put(_kTags,      jsonEncode(_tags.map((t) => t.toJson()).toList())),
      box.put(_kSkillTags, jsonEncode(_skillTagMap)),
      box.put(_kWorkerTeams, jsonEncode(_workerTeamMap)),
      box.put(_kSkillRoles,  jsonEncode(_skillRoleMap)),
      box.put(_kSkillShifts, jsonEncode(_skillShiftMap)),
      box.put(_kRoleShifts,     jsonEncode(_roleShiftMap)),
      box.put(_kDaySchedules, jsonEncode(
        _daySchedules.map((k, v) => MapEntry(k, v.toJson())),
      )),
      box.put(_kRrConstraints, jsonEncode(_rrConstraints.map((c) => c.toJson()).toList())),
      box.put(_kEvents, jsonEncode(_events.map((e) => e.toJson()).toList())),
      box.put(_kDayCards, jsonEncode(_dayCards.map((c) => c.toJson()).toList())),
      box.put(_kWorkerCardConfigs, jsonEncode(
        _workerCardConfigs.map((wId, inner) => MapEntry(wId, inner)),
      )),
      box.put(_kWorkerDayCards, jsonEncode(
        _workerDayCards.map((wId, inner) => MapEntry(wId, inner)),
      )),
      box.put(_kWorkerScheduleOrder, jsonEncode(_workerScheduleOrder)),
      box.put(_kSolverConfig, jsonEncode(_solverConfig.toJson())),
      box.put(_kSolverConstraints, jsonEncode(_solverConstraints.map((c) => {
        'typeKey': c.typeKey, 'id': c.id, 'positionIndex': c.positionIndex,
        'sliderBoost': c.sliderBoost, 'scope': c.scope, 'parameters': c.parameters,
        'isPinned': c.isPinned,
      }).toList())),
      box.put(_kPatterns, jsonEncode(_patterns.map((p) => p.toJson()).toList())),
      box.put(_kCardPatterns, jsonEncode(_cardPatterns.map((p) => p.toJson()).toList())),
    ]);
    notifyListeners();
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
    double dailyWorkHours = 8.0,
    List<String> allowedCardIds = const [],
    Map<String, int> cardMaxDays = const {},
    Map<String, double> cardWorkHours = const {},
    Map<String, double> cardShiftHours = const {},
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
      dailyWorkHours: dailyWorkHours,
      allowedCardIds: allowedCardIds,
      cardMaxDays: cardMaxDays,
      cardWorkHours: cardWorkHours,
      cardShiftHours: cardShiftHours,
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
    double? dailyWorkHours,
    List<String>? allowedCardIds,
    Map<String, int>? cardMaxDays,
    Map<String, double>? cardWorkHours,
    Map<String, double>? cardShiftHours,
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
      dailyWorkHours: dailyWorkHours,
      allowedCardIds: allowedCardIds,
      cardMaxDays: cardMaxDays,
      cardWorkHours: cardWorkHours,
      cardShiftHours: cardShiftHours,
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
    _workerDayCards.remove(id);
    _workerCardConfigs.remove(id);
    _workerScheduleOrder.remove(id);
    await _save();
  }

  /// Replaces the in-memory worker list with [ordered] and persists.
  /// Call this after any drag-reorder so the order survives app restarts.
  Future<void> persistWorkerOrder(List<Worker> ordered) async {
    _workers = List<Worker>.from(ordered);
    await _save();
  }

  /// Returns workers in schedule-view order.
  /// Falls back to default `_workers` order for any workers not in the order list.
  List<Worker> get workersInScheduleOrder {
    if (_workerScheduleOrder.isEmpty) return List.unmodifiable(_workers);
    final byId = {for (final w in _workers) w.id: w};
    final result = <Worker>[];
    for (final id in _workerScheduleOrder) {
      final w = byId.remove(id);
      if (w != null) result.add(w);
    }
    // Append any new workers not yet in the order list
    result.addAll(byId.values);
    return List.unmodifiable(result);
  }

  /// Persists schedule-view worker order.
  Future<void> persistWorkerScheduleOrder(List<String> orderedIds) async {
    _workerScheduleOrder = List<String>.from(orderedIds);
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

  /// Batch: creates a team, assigns memberIds, optionally removes memberIds from
  /// a previous team (and dissolves it if ≤1 member remaining) — all in ONE _save().
  /// Returns the new Team.
  Future<Team> createTeamWithMembers({
    required String name,
    required int colorSlot,
    required List<String> memberIds,
    String? dissolveTeamId,  // remove this team if it ends up with ≤1 member
  }) async {
    final team = Team(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _teams = [..._teams, team];

    final map = Map<String, String>.from(_workerTeamMap);
    for (final id in memberIds) {
      map[id] = team.id;
    }
    _workerTeamMap = map;

    // Dissolve old team if requested and now has ≤1 member
    if (dissolveTeamId != null) {
      final remaining = _workers
          .where((w) => _workerTeamMap[w.id] == dissolveTeamId)
          .toList();
      if (remaining.length <= 1) {
        if (remaining.length == 1) map.remove(remaining.first.id);
        _workerTeamMap = Map<String, String>.from(map);
        _teams = _teams.where((t) => t.id != dissolveTeamId).toList();
      }
    }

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

  /// Batch: removes [workerId] from [fromTeamId]. If the team has ≤1 member
  /// remaining, dissolves it: removes last member mapping, deletes team.
  /// [workerOrder]: if provided, replaces _workers with this order (so the
  /// caller can set exact positions without a second _save()).
  /// Returns true if the team was dissolved.
  Future<bool> removeWorkerFromTeam(
    String workerId,
    String fromTeamId, {
    List<Worker>? workerOrder,
  }) async {
    final map = Map<String, String>.from(_workerTeamMap);
    map.remove(workerId);

    final remaining = _workers
        .where((w) => w.id != workerId && map[w.id] == fromTeamId)
        .toList();
    final dissolve = remaining.length <= 1;

    if (dissolve) {
      if (remaining.length == 1) map.remove(remaining.first.id);
      _teams = _teams.where((t) => t.id != fromTeamId).toList();
    }

    _workerTeamMap = map;
    if (workerOrder != null) _workers = List<Worker>.from(workerOrder);
    await _save();
    return dissolve;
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

  /// Batch: assigns [workerId] to [teamId], moves the worker to the end of
  /// the target team in [_workers] (→ appears last in team grid), and if
  /// [fromTeamId] is provided, dissolves that team if ≤1 member remains.
  /// All mutations in ONE _save().
  Future<void> addWorkerToTeam(String workerId, String teamId, {String? fromTeamId}) async {
    final map = Map<String, String>.from(_workerTeamMap);
    map.remove(workerId);
    map[workerId] = teamId;

    // Move worker to just after the last current member of targetTeam in _workers
    final wi = _workers.indexWhere((w) => w.id == workerId);
    if (wi >= 0) {
      final list = List<Worker>.from(_workers);
      final worker = list.removeAt(wi);
      // Find last member of target team (before re-inserting)
      int insertAt = list.length;
      for (int i = list.length - 1; i >= 0; i--) {
        if (map[list[i].id] == teamId && list[i].id != workerId) {
          insertAt = i + 1;
          break;
        }
      }
      list.insert(insertAt, worker);
      _workers = list;
    }

    // Dissolve old team if needed
    if (fromTeamId != null && fromTeamId != teamId) {
      final remaining = _workers
          .where((w) => w.id != workerId && map[w.id] == fromTeamId)
          .toList();
      if (remaining.length <= 1) {
        if (remaining.length == 1) {
          map.remove(remaining.first.id);
          final ri = _workers.indexWhere((w) => w.id == remaining.first.id);
          if (ri >= 0) {
            final list = List<Worker>.from(_workers);
            final w = list.removeAt(ri);
            list.add(w);
            _workers = list;
          }
        }
        _teams = _teams.where((t) => t.id != fromTeamId).toList();
      }
    }

    _workerTeamMap = map;
    await _save();
  }

  /// Replaces the in-memory skill list with [ordered] and persists.
  Future<void> persistSkillOrder(List<Skill> ordered) async {
    _skills = List<Skill>.from(ordered);
    final noRoleOrder = _skills.where((s) => !_skillRoleMap.containsKey(s.id) && !_skillShiftMap.containsKey(s.id)).map((s) => s.name).join(', ');
    DebugConsole.log('DB persistSkillOrder  noRole=[$noRoleOrder]');
    await _save();
    DebugConsole.log('DB persistSkillOrder SAVED');
  }

  /// Replaces the in-memory team list with [ordered] and persists.
  /// Reassigns sortOrder by index so _parseTeams sort restores this exact order.
  Future<void> persistTeamOrder(List<Team> ordered) async {
    _teams = ordered.asMap().entries
        .map((e) => e.value.copyWith(sortOrder: e.key))
        .toList();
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
    bool is24h = false,
  }) async {
    final skill = Skill(
      id: generateId(),
      name: name,
      startTime: startTime,
      endTime: endTime,
      colorSlot: colorSlot,
      iconSlot: iconSlot,
      groupTag: groupTag,
      is24h: is24h,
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
    bool? is24h,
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
      is24h: is24h,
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
    _skillTagMap.remove(id);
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

  /// Batch: creates a role, assigns skillIds, optionally dissolves old role
  /// (if ≤1 skill remaining) — all in ONE _save().
  Future<RoleGroup> createRoleWithMembers({
    required String name,
    required int colorSlot,
    required List<String> skillIds,
    String? dissolveRoleId,
    String? assignToShiftId,
  }) async {
    final role = RoleGroup(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _roles = [..._roles, role];

    final map = Map<String, String>.from(_skillRoleMap);
    for (final id in skillIds) {
      map[id] = role.id;
    }
    _skillRoleMap = map;

    // Dissolve old role if requested and now has ≤1 skill
    if (dissolveRoleId != null) {
      final remaining = _skills
          .where((s) => _skillRoleMap[s.id] == dissolveRoleId)
          .toList();
      if (remaining.length <= 1) {
        if (remaining.length == 1) map.remove(remaining.first.id);
        _skillRoleMap = Map<String, String>.from(map);
        _roles = _roles.where((r) => r.id != dissolveRoleId).toList();
        _roleShiftMap.remove(dissolveRoleId);
      }
    }

    // Assign role to shift if requested
    if (assignToShiftId != null) {
      final shiftMap = Map<String, String>.from(_roleShiftMap);
      shiftMap[role.id] = assignToShiftId;
      _roleShiftMap = shiftMap;
      // Also clear individual skill-shift mappings (skills belong to role now)
      final sMap = Map<String, String>.from(_skillShiftMap);
      for (final id in skillIds) {
        sMap.remove(id);
      }
      _skillShiftMap = sMap;
    }

    await _save();
    return role;
  }

  /// Reassigns sortOrder by index so _parseRoles sort restores this exact order.
  Future<void> persistRoleOrder(List<RoleGroup> ordered) async {
    _roles = ordered.asMap().entries
        .map((e) => e.value.copyWith(sortOrder: e.key))
        .toList();
    await _save();
  }

  Future<void> deleteRole(String id) async {
    // If this role lives inside a shift, move its skills into that shift (loose)
    final shiftId = _roleShiftMap[id];
    if (shiftId != null) {
      final shiftMap = Map<String, String>.from(_skillShiftMap);
      for (final entry in _skillRoleMap.entries) {
        if (entry.value == id) shiftMap[entry.key] = shiftId;
      }
      _skillShiftMap = shiftMap;
    }
    _roles = _roles.where((r) => r.id != id).toList();
    _skillRoleMap.removeWhere((_, v) => v == id);
    _roleShiftMap.remove(id);
    await _save();
  }

  /// Moves all skills from [sourceRoleId] into [targetRoleId], then deletes the source role.
  /// Single atomic _save() — no intermediate rebuilds.
  Future<void> mergeRoles(String sourceRoleId, String targetRoleId) async {
    final map = Map<String, String>.from(_skillRoleMap);
    for (final s in _skills) {
      if (map[s.id] == sourceRoleId) map[s.id] = targetRoleId;
    }
    _skillRoleMap = map;
    _roles = _roles.where((r) => r.id != sourceRoleId).toList();
    _roleShiftMap.remove(sourceRoleId);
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

  /// Batch: move a skill to a role (or remove from role), dissolving old role
  /// if it becomes singleton — all in ONE _save().
  Future<void> moveSkillToRole(String skillId, String? newRoleId, {String? oldRoleId}) async {
    final roleMap = Map<String, String>.from(_skillRoleMap);
    final shiftMap = Map<String, String>.from(_skillShiftMap);

    // Remove from old role
    roleMap.remove(skillId);

    // Clear shift assignment when assigning to a role
    if (newRoleId != null) shiftMap.remove(skillId);

    // Assign to new role
    if (newRoleId != null) roleMap[skillId] = newRoleId;

    _skillRoleMap = roleMap;
    _skillShiftMap = shiftMap;

    // Dissolve old role if now has ≤1 skill
    if (oldRoleId != null && oldRoleId != newRoleId) {
      final remaining = _skills.where((s) => _skillRoleMap[s.id] == oldRoleId).toList();
      if (remaining.length <= 1) {
        if (remaining.length == 1) {
          final m = Map<String, String>.from(_skillRoleMap);
          m.remove(remaining.first.id);
          _skillRoleMap = m;
        }
        _roles = _roles.where((r) => r.id != oldRoleId).toList();
        _roleShiftMap.remove(oldRoleId);
      }
    }

    await _save();
  }

  /// Batch: move a skill to a shift, dissolving old role if singleton — ONE _save().
  Future<void> moveSkillToShift(String skillId, String shiftId, {String? oldRoleId}) async {
    final roleMap = Map<String, String>.from(_skillRoleMap);
    final shiftMap = Map<String, String>.from(_skillShiftMap);

    // Clear role assignment
    roleMap.remove(skillId);
    // Assign to shift
    shiftMap[skillId] = shiftId;

    _skillRoleMap = roleMap;
    _skillShiftMap = shiftMap;

    // Dissolve old role if now has ≤1 skill
    if (oldRoleId != null) {
      final remaining = _skills.where((s) => _skillRoleMap[s.id] == oldRoleId).toList();
      if (remaining.length <= 1) {
        if (remaining.length == 1) {
          final m = Map<String, String>.from(_skillRoleMap);
          m.remove(remaining.first.id);
          _skillRoleMap = m;
        }
        _roles = _roles.where((r) => r.id != oldRoleId).toList();
        _roleShiftMap.remove(oldRoleId);
      }
    }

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
    List<ShiftBreak> breaks = const [],
  }) async {
    final shift = ShiftGroup(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
      breaks: breaks,
    );
    _shifts = [..._shifts, shift];
    await _save();
    return shift;
  }

  /// Reassigns sortOrder by index so _parseShifts sort restores this exact order.
  Future<void> persistShiftOrder(List<ShiftGroup> ordered) async {
    _shifts = ordered.asMap().entries
        .map((e) => e.value.copyWith(sortOrder: e.key))
        .toList();
    await _save();
  }

  Future<ShiftGroup> updateShift(String id, {
    String? name,
    int? colorSlot,
    List<ShiftBreak>? breaks,
  }) async {
    final idx = _shifts.indexWhere((s) => s.id == id);
    if (idx < 0) throw Exception('Shift not found: $id');
    final updated = _shifts[idx].copyWith(
      name: name,
      colorSlot: colorSlot,
      breaks: breaks,
    );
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

  // ── Tags ─────────────────────────────────────────────────────────

  List<Tag> get tags => List.unmodifiable(_tags);

  Tag? getTagById(String id) {
    try { return _tags.firstWhere((t) => t.id == id); } catch (_) { return null; }
  }

  Future<Tag> createTag({required String name, required int colorSlot}) async {
    final tag = Tag(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _tags = [..._tags, tag];
    await _save();
    return tag;
  }

  Future<Tag> updateTag(String id, {String? name, int? colorSlot}) async {
    final idx = _tags.indexWhere((t) => t.id == id);
    if (idx < 0) throw Exception('Tag not found: $id');
    final updated = _tags[idx].copyWith(name: name, colorSlot: colorSlot);
    final list = List<Tag>.from(_tags);
    list[idx] = updated;
    _tags = list;
    await _save();
    return updated;
  }

  Future<void> deleteTag(String id) async {
    _tags = _tags.where((t) => t.id != id).toList();
    final map = Map<String, String>.from(_skillTagMap)
      ..removeWhere((_, v) => v == id);
    _skillTagMap = map;
    _skills = _skills.map((s) => s.tagId == id ? s.copyWith(tagId: null) : s).toList();
    await _save();
  }

  // ── Skill-Tag mapping ─────────────────────────────────────────────

  String? getSkillTagId(String skillId) => _skillTagMap[skillId];

  Tag? getSkillTag(String skillId) {
    final tid = _skillTagMap[skillId];
    if (tid == null) return null;
    return getTagById(tid);
  }

  Future<void> setSkillTag(String skillId, String? tagId) async {
    final map = Map<String, String>.from(_skillTagMap);
    if (tagId == null) {
      map.remove(skillId);
    } else {
      map[skillId] = tagId;
    }
    _skillTagMap = map;
    final idx = _skills.indexWhere((s) => s.id == skillId);
    if (idx >= 0) {
      final list = List<Skill>.from(_skills);
      list[idx] = _skills[idx].copyWith(tagId: tagId);
      _skills = list;
    }
    await _save();
  }

  List<Skill> getTagSkills(String tagId) =>
      _skills.where((s) => _skillTagMap[s.id] == tagId).toList();

  // ── RR Constraints ─────────────────────────────────────────────────

  List<RRConstraint> get rrConstraints => List.unmodifiable(_rrConstraints);

  RRConstraint? getRRConstraintById(String id) {
    final idx = _rrConstraints.indexWhere((c) => c.id == id);
    return idx == -1 ? null : _rrConstraints[idx];
  }

  RRConstraint? getRRConstraintForTag(String tagId) {
    for (final c in _rrConstraints) {
      if (c.participatingTagIds.contains(tagId)) return c;
    }
    return null;
  }

  Future<RRConstraint> createRRConstraint({
    required List<String> participatingTagIds,
    required RRMode mode,
  }) async {
    final c = RRConstraint(
      id: generateId(),
      participatingTagIds: participatingTagIds,
      mode: mode,
    );
    _rrConstraints = [..._rrConstraints, c];
    await _save();
    return c;
  }

  Future<RRConstraint> updateRRConstraint(
    String id, {
    List<String>? participatingTagIds,
    RRMode? mode,
  }) async {
    final idx = _rrConstraints.indexWhere((c) => c.id == id);
    if (idx == -1) throw StateError('RRConstraint $id not found');
    final list = List<RRConstraint>.from(_rrConstraints);
    list[idx] = list[idx].copyWith(
      participatingTagIds: participatingTagIds,
      mode: mode,
    );
    _rrConstraints = list;
    await _save();
    return _rrConstraints[idx];
  }

  Future<void> deleteRRConstraint(String id) async {
    _rrConstraints = _rrConstraints.where((c) => c.id != id).toList();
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

  static List<Tag> _parseTags(String? json) {
    if (json == null) return [];
    try {
      return (jsonDecode(json) as List)
          .map((e) => Tag.fromJson(e as Map<String, dynamic>))
          .toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));
    } catch (_) { return []; }
  }

  static List<RRConstraint> _parseRRConstraints(String? json) {
    if (json == null) return [];
    try {
      return (jsonDecode(json) as List)
          .map((e) => RRConstraint.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) { return []; }
  }

  static List<Event> _parseEvents(String? json) {
    if (json == null) return [];
    try { return (jsonDecode(json) as List).map((e) => Event.fromJson(e as Map<String, dynamic>)).toList(); }
    catch (_) { return []; }
  }

  static Map<String, String> _parseMap(String? json) {
    if (json == null) return {};
    try { return (jsonDecode(json) as Map<String, dynamic>).map((k, v) => MapEntry(k, v as String)); }
    catch (_) { return {}; }
  }

  static List<String> _parseStringList(String? raw) {
    if (raw == null) return [];
    final decoded = jsonDecode(raw);
    if (decoded is List) return decoded.cast<String>();
    return [];
  }

  static Set<String> _parseStringSet(String? raw) {
    if (raw == null) return {};
    try {
      final decoded = jsonDecode(raw);
      if (decoded is List) return decoded.cast<String>().toSet();
    } catch (_) {}
    return {};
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

  static Map<String, Map<int, String>> _parseColumnAssignments(String? json) {
    if (json == null) return {};
    try {
      final map = jsonDecode(json) as Map<String, dynamic>;
      return map.map((date, cols) => MapEntry(
        date,
        (cols as Map<String, dynamic>).map((idx, wid) =>
            MapEntry(int.parse(idx), wid as String)),
      ));
    } catch (_) {
      return {};
    }
  }

  static Map<String, DaySchedule> _parseDaySchedules(String? json) {
    if (json == null) return {};
    try {
      final map = jsonDecode(json) as Map<String, dynamic>;
      return map.map((k, v) =>
          MapEntry(k, DaySchedule.fromJson(v as Map<String, dynamic>)));
    } catch (_) {
      return {};
    }
  }

  List<DayCard> _parseDayCards(String? raw) {
    if (raw == null || raw.isEmpty) return [];
    final list = jsonDecode(raw) as List;
    return list.map((e) => DayCard.fromJson(e as Map<String, dynamic>)).toList();
  }

  Map<String, Map<String, double>> _parseWorkerCardConfigs(String? raw) {
    if (raw == null || raw.isEmpty) return {};
    final outer = jsonDecode(raw) as Map<String, dynamic>;
    return outer.map((wId, inner) => MapEntry(
      wId,
      (inner as Map<String, dynamic>).map((cId, v) => MapEntry(cId, (v as num).toDouble())),
    ));
  }

  Map<String, Map<String, String>> _parseWorkerDayCards(String? raw) {
    if (raw == null || raw.isEmpty) return {};
    final outer = jsonDecode(raw) as Map<String, dynamic>;
    return outer.map((wId, inner) => MapEntry(
      wId,
      (inner as Map<String, dynamic>).map((dk, cId) => MapEntry(dk, cId as String)),
    ));
  }

  // ── Migration helper ─────────────────────────────────────────────

  Map<String, DaySchedule> _migrateToDaySchedules(
    Map<String, List<String>> oldDayAss,
    Map<String, Map<int, String>> oldColAss,
  ) {
    final result = <String, DaySchedule>{};
    for (final entry in oldDayAss.entries) {
      final dateKey = entry.key;
      final unitIds = entry.value;
      if (unitIds.isEmpty) continue;

      final columns = <ScheduleColumn>[];
      for (final uid in unitIds) {
        columns.addAll(calculateScheduleColumns(uid, 0));
      }

      // Apply existing column assignments
      final colAss = oldColAss[dateKey] ?? {};
      for (final ca in colAss.entries) {
        final idx = ca.key;
        if (idx < columns.length) {
          columns[idx].assignedWorkerId = ca.value;
        }
      }

      result[dateKey] = DaySchedule(
        dateKey: dateKey,
        columns: columns,
        dropHistory: [DropEntry(
          unitId: 'migration',
          unitType: 'migration',
          timestamp: DateTime.now().millisecondsSinceEpoch,
        )],
      );
    }
    return result;
  }

  // ── DaySchedule API ─────────────────────────────────────────────────

  Map<String, DaySchedule> get allDaySchedules =>
      Map.unmodifiable(_daySchedules);

  DaySchedule? getDaySchedule(String dateKey) => _daySchedules[dateKey];

  // ── Solver map getters ────────────────────────────────────────────
  Map<String, String> get skillTagMap => Map.unmodifiable(_skillTagMap);
  Map<String, String> get skillRoleMap => Map.unmodifiable(_skillRoleMap);
  Map<String, String> get skillShiftMap => Map.unmodifiable(_skillShiftMap);
  Map<String, String> get roleShiftMap => Map.unmodifiable(_roleShiftMap);
  Map<String, String> get workerTeamMap => Map.unmodifiable(_workerTeamMap);
  Map<String, Map<String, String>> get workerDayCards => Map.unmodifiable(_workerDayCards);
  Map<String, Map<String, double>> get workerCardConfigs => Map.unmodifiable(_workerCardConfigs);

  // ── Solver config getters/setters ─────────────────────────────────
  SolverConfig get solverConfig => _solverConfig;
  List<ConstraintConfig> get solverConstraints => List.unmodifiable(_solverConstraints);

  Future<void> saveSolverConfig(SolverConfig config) async {
    _solverConfig = config;
    await _save();
  }

  Future<void> saveSolverConstraints(List<ConstraintConfig> constraints) async {
    _solverConstraints = constraints;
    await _save();
  }

  SolverConfig _parseSolverConfig(String? json) {
    if (json == null) return SolverDefaults.lite();
    try {
      return SolverConfig.fromJson(jsonDecode(json) as Map<String, dynamic>);
    } catch (_) {
      return SolverDefaults.lite();
    }
  }

  List<ConstraintConfig> _parseSolverConstraints(String? json) {
    if (json == null) return [];
    try {
      final list = jsonDecode(json) as List;
      return list.map((e) => ConstraintConfig(
        typeKey: e['typeKey'] as String,
        id: e['id'] as String,
        positionIndex: e['positionIndex'] as int,
        sliderBoost: (e['sliderBoost'] as num?)?.toDouble() ?? 0.0,
        scope: (e['scope'] as Map<String, dynamic>?) ?? {},
        parameters: (e['parameters'] as Map<String, dynamic>?) ?? {},
        isPinned: (e['isPinned'] as bool?) ?? false,
      )).toList();
    } catch (_) {
      return [];
    }
  }

  List<ScheduleColumn> getDayColumns(String dateKey) =>
      (_daySchedules[dateKey]?.columns ?? [])
          .where((c) => c.blocks.isNotEmpty)
          .toList();

  /// Raw columns including empty placeholders — for daily breakdown only.
  List<ScheduleColumn> getDayColumnsRaw(String dateKey) =>
      _daySchedules[dateKey]?.columns ?? [];

  /// Adds a unit to a day: calculates columns, appends to existing schedule.
  Future<void> addUnitToDaySchedule(String dateKey, String unitId) async {
    final schedule = _daySchedules[dateKey] ?? DaySchedule(
      dateKey: dateKey,
      columns: [],
      dropHistory: [],
    );

    final dropIndex = schedule.dropHistory.length;
    final unitType = _resolveUnitType(unitId);
    final newCols = calculateScheduleColumns(unitId, dropIndex);

    final updatedColumns = [...schedule.columns, ...newCols];
    final updatedHistory = [...schedule.dropHistory, DropEntry(
      unitId: unitId,
      unitType: unitType,
      timestamp: DateTime.now().millisecondsSinceEpoch,
    )];

    _daySchedules[dateKey] = DaySchedule(
      dateKey: dateKey,
      columns: updatedColumns,
      dropHistory: updatedHistory,
    );
    await _saveDaySchedules();
  }

  String _resolveUnitType(String unitId) {
    if (_shifts.any((s) => s.id == unitId)) return 'shift';
    if (_roles.any((r) => r.id == unitId)) return 'role';
    return 'skill';
  }

  /// Assigns a worker to a column. Returns false if not competent.
  Future<bool> assignWorkerToScheduleColumn(
      String dateKey, String columnId, String workerId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return false;

    final worker = getWorkerById(workerId);
    if (worker == null) return false;

    // 1 worker = max 1 column/day: reject if already assigned elsewhere
    for (final c in schedule.columns) {
      if (c.assignedWorkerId == workerId && c.id != columnId) {
        return false;
      }
    }

    // Competency check — worker must have ALL skills in the column
    final requiredSkillIds = <String>{};
    for (final b in col.blocks) {
      if (b.skillId != null) requiredSkillIds.add(b.skillId!);
    }
    if (requiredSkillIds.isNotEmpty &&
        !requiredSkillIds.every((id) => worker.competencyIds.contains(id))) {
      return false;
    }

    col.assignedWorkerId = workerId;
    notifyListeners(); // instant UI update
    _save(); // persist in background
    return true;
  }

  /// Removes worker from a column.
  Future<void> unassignWorkerFromScheduleColumn(
      String dateKey, String columnId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return;

    col.assignedWorkerId = null;
    notifyListeners(); // instant UI update
    _save(); // persist in background
  }

  /// Removes a block from a column. Empty columns are kept (user deletes explicitly).
  Future<void> removeBlockFromColumn(
      String dateKey, String columnId, String blockId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    final colIdx = schedule.columns.indexWhere((c) => c.id == columnId);
    if (colIdx < 0) return;

    final col = schedule.columns[colIdx];
    // Capture roleId before removal for placeholder
    final removedBlock = col.blocks.where((b) => b.id == blockId).firstOrNull;
    final roleId = removedBlock?.roleId;
    col.blocks.removeWhere((b) => b.id == blockId);

    // If column is now empty, retain role as placeholder
    if (col.blocks.isEmpty && roleId != null) {
      col.placeholderRoleId = roleId;
    }
    // If blocks were added back, clear placeholder
    if (col.blocks.isNotEmpty) {
      col.placeholderRoleId = null;
    }

    await _saveDaySchedules();
  }

  /// Removes an entire column.
  Future<void> removeScheduleColumn(String dateKey, String columnId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    schedule.columns.removeWhere((c) => c.id == columnId);

    if (schedule.columns.isEmpty) {
      _daySchedules.remove(dateKey);
    }

    await _saveDaySchedules();
  }

  /// Removes all columns belonging to a shift.
  Future<void> removeShiftColumns(String dateKey, String parentShiftId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    schedule.columns.removeWhere((c) => c.parentShiftId == parentShiftId);

    if (schedule.columns.isEmpty) {
      _daySchedules.remove(dateKey);
    }

    await _saveDaySchedules();
  }

  /// Removes columns of a specific shift instance (by parentShiftId + sourceDropIndex).
  Future<void> removeShiftColumnsByDropIndex(
      String dateKey, String parentShiftId, int sourceDropIndex) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    schedule.columns.removeWhere((c) =>
        c.parentShiftId == parentShiftId &&
        c.sourceDropIndex == sourceDropIndex);

    if (schedule.columns.isEmpty) {
      _daySchedules.remove(dateKey);
    }

    await _saveDaySchedules();
  }

  /// Adds a block to an existing column. Returns false if incompatible.
  Future<bool> addBlockToColumn(
      String dateKey, String columnId, ScheduleBlock block) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return false;

    // Overlap check
    if (col.blocks.any((b) => b.overlapsWith(block))) return false;

    // Competency check if worker assigned
    if (col.assignedWorkerId != null) {
      final worker = getWorkerById(col.assignedWorkerId!);
      if (worker != null) {
        if (block.skillId != null && !worker.competencyIds.contains(block.skillId!)) {
          return false;
        }
        if (block.roleId != null) {
          final roleSkills = getRoleSkills(block.roleId!);
          if (!roleSkills.every((s) => worker.competencyIds.contains(s.id))) {
            return false;
          }
        }
      }
    }

    col.blocks.add(block);
    await _save();
    return true;
  }

  /// Moves a block between columns. Returns false if incompatible.
  Future<bool> moveScheduleBlock(
      String dateKey, String fromColumnId, String toColumnId, String blockId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final fromCol = schedule.columns.where((c) => c.id == fromColumnId).firstOrNull;
    final toCol = schedule.columns.where((c) => c.id == toColumnId).firstOrNull;
    if (fromCol == null || toCol == null) return false;

    // Shift boundary check
    if (fromCol.parentShiftId != toCol.parentShiftId) return false;

    final blockIdx = fromCol.blocks.indexWhere((b) => b.id == blockId);
    if (blockIdx < 0) return false;
    final block = fromCol.blocks[blockIdx];

    // If target column is a role column, skip overlap check — roles are freely customizable
    final targetRoleId = toCol.blocks
        .where((b) => b.roleId != null)
        .map((b) => b.roleId)
        .firstOrNull
        ?? toCol.placeholderRoleId;
    if (targetRoleId == null) {
      // Non-role column: overlap check with tag exceptions
      final hasConflict = toCol.blocks.any((b) =>
        b.id != block.id &&
        b.overlapsWith(block) &&
        !(b.tagId != null && b.tagId == block.tagId));
      if (hasConflict) return false;
    }

    // Competency check on target (skillId-only)
    if (toCol.assignedWorkerId != null) {
      final worker = getWorkerById(toCol.assignedWorkerId!);
      if (worker != null && block.skillId != null &&
          !worker.competencyIds.contains(block.skillId!)) {
        return false;
      }
    }

    final originalRoleId = block.roleId;
    fromCol.blocks.removeAt(blockIdx);

    // Role logic when leaving a role column:
    // - If other blocks with the same roleId exist (any column, same day) → clear roleId (becomes regular skill)
    // - If this is the LAST block with this roleId → keep roleId (role moves with it)
    if (originalRoleId != null) {
      final otherRoleBlockExists = schedule.columns.any((c) =>
          c.blocks.any((b) => b.roleId == originalRoleId));
      if (otherRoleBlockExists) {
        block.roleId = null; // other role members remain → this block leaves the role
      }
      // else: last role member → keep roleId, role moves with the block
    }

    // When a role column becomes empty, remove it entirely (no empty columns allowed)
    if (fromCol.blocks.isEmpty && originalRoleId != null) {
      schedule.columns.remove(fromCol);
    }

    // Update roleId based on target column's role context
    final joinRoleId = toCol.blocks.isNotEmpty
        ? toCol.blocks.where((b) => b.roleId != null).map((b) => b.roleId).firstOrNull
        : toCol.placeholderRoleId;
    if (joinRoleId != null) {
      // Target column has a role → block joins that role
      block.roleId = joinRoleId;
    }

    toCol.blocks.add(block);

    // Clear placeholder now that column has blocks
    if (toCol.placeholderRoleId != null) {
      toCol.placeholderRoleId = null;
    }

    // Empty columns are kept — user deletes explicitly

    _debouncedSaveDaySchedules(); // debounced — rapid moves batch into one write
    return true;
  }

  /// Moves all blocks of a role from one column to another.
  Future<bool> moveRoleBlocks(
      String dateKey, String roleId, String fromColId, String toColId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;

    final fromCol = schedule.columns.where((c) => c.id == fromColId).firstOrNull;
    final toCol = schedule.columns.where((c) => c.id == toColId).firstOrNull;
    if (fromCol == null || toCol == null) return false;

    // Shift boundary
    if (fromCol.parentShiftId != toCol.parentShiftId) return false;

    final roleBlocks = fromCol.blocks.where((b) => b.roleId == roleId).toList();
    if (roleBlocks.isEmpty) return false;

    // Competency check on target worker
    if (toCol.assignedWorkerId != null) {
      final worker = getWorkerById(toCol.assignedWorkerId!);
      if (worker != null) {
        final allCompetent = roleBlocks.every((b) =>
            b.skillId == null || worker.competencyIds.contains(b.skillId!));
        if (!allCompetent) return false;
      }
    }

    fromCol.blocks.removeWhere((b) => b.roleId == roleId);
    toCol.blocks.addAll(roleBlocks);

    // Remove source column if it became empty (no empty columns allowed)
    if (fromCol.blocks.isEmpty) {
      schedule.columns.remove(fromCol);
    }

    _debouncedSaveDaySchedules(); // debounced
    return true;
  }

  /// Moves all columns of a shift to a new position.
  Future<void> moveShiftColumns(
      String dateKey, String shiftId, int newStartIndex) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    // Extract shift columns
    final shiftCols = schedule.columns
        .where((c) => c.parentShiftId == shiftId)
        .toList();
    if (shiftCols.isEmpty) return;

    // Remove them
    schedule.columns.removeWhere((c) => c.parentShiftId == shiftId);

    // Re-insert at new position
    final insertAt = newStartIndex.clamp(0, schedule.columns.length);
    schedule.columns.insertAll(insertAt, shiftCols);

    await _saveDaySchedules();
  }

  /// Clears entire day schedule.
  Future<void> clearDaySchedule(String dateKey) async {
    _daySchedules.remove(dateKey);
    await _saveDaySchedules();
  }

  /// Clears all schedules for a month.
  Future<void> clearMonthSchedule(int year, int month) async {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    _daySchedules.removeWhere((k, _) => k.startsWith(prefix));
    await _save();
  }

  /// Removes all worker assignments from the month but keeps the layout intact.
  Future<void> clearMonthAssignments(int year, int month) async {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    for (final entry in _daySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      for (final col in entry.value.columns) {
        col.assignedWorkerId = null;
      }
    }
    await _save();
  }

  /// Updates the display name of a column.
  Future<void> updateColumnName(String dateKey, String columnId, String name) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return;

    col.name = name;
    await _saveDaySchedules();
  }

  /// Updates the custom color slot of a column.
  Future<void> updateColumnColor(String dateKey, String columnId, int? colorSlot) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return;

    col.customColorSlot = colorSlot;
    await _saveDaySchedules();
  }

  /// Toggles the locked state of a column.
  Future<void> toggleColumnLock(String dateKey, String columnId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;

    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return;

    col.locked = !col.locked;
    await _saveDaySchedules();
  }

  /// Persists the current in-memory day-schedule state.
  Future<void> saveDaySchedules() => _save();

  Future<void> insertEmptyColumn(String dateKey, int atIndex, {String? forceShiftId, int? forceDropIndex}) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;
    if (atIndex > schedule.columns.length) atIndex = schedule.columns.length;

    // Use forced values if provided (e.g. extending a shift at boundary)
    String? parentShiftId = forceShiftId;
    int sourceDropIndex = forceDropIndex ?? 0;

    if (parentShiftId == null) {
      // Inherit parentShiftId + sourceDropIndex from adjacent column (if within a shift)
      if (atIndex > 0 && atIndex <= schedule.columns.length) {
        final leftCol = schedule.columns[atIndex - 1];
        parentShiftId = leftCol.parentShiftId;
        sourceDropIndex = leftCol.sourceDropIndex;
      }
      // Verify the column on the right side too (if inserting between two shift columns)
      if (parentShiftId == null && atIndex < schedule.columns.length) {
        final rightCol = schedule.columns[atIndex];
        parentShiftId = rightCol.parentShiftId;
        sourceDropIndex = rightCol.sourceDropIndex;
      }
    }

    final emptyCol = ScheduleColumn(
      id: generateId(),
      blocks: [],
      parentShiftId: parentShiftId,
      sourceDropIndex: sourceDropIndex,
    );
    schedule.columns.insert(atIndex, emptyCol);
    _saveDaySchedules(); // fire-and-forget
    notifyListeners();
  }

  Future<bool> moveColumn(String dateKey, int fromIndex, int toIndex) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return false;
    if (fromIndex < 0 || fromIndex >= schedule.columns.length) return false;
    if (toIndex < 0 || toIndex >= schedule.columns.length) return false;
    if (fromIndex == toIndex) return false;

    final col = schedule.columns[fromIndex];
    // Shift boundary: shift column only within same shift
    if (col.parentShiftId != null) {
      final target = schedule.columns[toIndex];
      if (target.parentShiftId != col.parentShiftId) return false;
    }
    // Standalone column cannot move into shift position
    if (col.parentShiftId == null) {
      final target = schedule.columns[toIndex];
      if (target.parentShiftId != null) return false;
    }

    schedule.columns.removeAt(fromIndex);
    schedule.columns.insert(toIndex > fromIndex ? toIndex : toIndex, col);
    await _saveDaySchedules();
    notifyListeners();
    return true;
  }

  Future<void> removeRoleBinding(String dateKey, String columnId, String roleId) async {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return;
    final col = schedule.columns.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return;
    for (int i = 0; i < col.blocks.length; i++) {
      if (col.blocks[i].roleId == roleId) {
        final b = col.blocks[i];
        col.blocks[i] = ScheduleBlock(
          id: b.id, skillId: b.skillId, roleId: null, tagId: b.tagId,
          name: b.name, startMins: b.startMins, endMins: b.endMins,
          colorSlot: b.colorSlot, entityType: b.entityType,
          sourceDropIndex: b.sourceDropIndex,
        );
      }
    }
    await _saveDaySchedules();
    notifyListeners();
  }

  // ── Events ─────────────────────────────────────────────────────

  List<Event> get events => List.unmodifiable(_events);

  Event? getEventById(String id) {
    try { return _events.firstWhere((e) => e.id == id); } catch (_) { return null; }
  }

  List<Event> getEventsForDate(String dateKey) {
    return _events.where((e) => e.occursOnDate(dateKey)).toList();
  }

  List<Event> getEventsForMonth(int year, int month) {
    return _events.where((e) {
      final s = e.startDateTime;
      final ed = e.endDateTime;
      return (s.year == year && s.month == month) ||
             (ed.year == year && ed.month == month) ||
             (s.isBefore(DateTime(year, month, 1)) && ed.isAfter(DateTime(year, month + 1, 0)));
    }).toList();
  }

  Future<Event> createEvent({
    required String name,
    required int colorSlot,
    required DateTime startDateTime,
    required DateTime endDateTime,
    bool countsAsWorkTime = false,
    List<String> assignedWorkerIds = const [],
    WorkerScope workerScope = const WorkerScope(),
  }) async {
    final event = Event(
      id: generateId(),
      name: name,
      colorSlot: colorSlot,
      startDateTime: startDateTime,
      endDateTime: endDateTime,
      countsAsWorkTime: countsAsWorkTime,
      assignedWorkerIds: assignedWorkerIds,
      workerScope: workerScope,
    );
    _events = [..._events, event];
    await _save();
    return event;
  }

  Future<Event> updateEvent(
    String id, {
    String? name,
    int? colorSlot,
    DateTime? startDateTime,
    DateTime? endDateTime,
    bool? countsAsWorkTime,
    List<String>? assignedWorkerIds,
    WorkerScope? workerScope,
  }) async {
    final idx = _events.indexWhere((e) => e.id == id);
    if (idx < 0) throw Exception('Event not found: $id');
    final updated = _events[idx].copyWith(
      name: name,
      colorSlot: colorSlot,
      startDateTime: startDateTime,
      endDateTime: endDateTime,
      countsAsWorkTime: countsAsWorkTime,
      assignedWorkerIds: assignedWorkerIds,
      workerScope: workerScope,
    );
    final list = List<Event>.from(_events);
    list[idx] = updated;
    _events = list;
    await _save();
    return updated;
  }

  Future<void> deleteEvent(String id) async {
    _events = _events.where((e) => e.id != id).toList();
    await _save();
  }

  Future<void> assignWorkerToEvent(String eventId, String workerId) async {
    final idx = _events.indexWhere((e) => e.id == eventId);
    if (idx < 0) return;
    final event = _events[idx];
    if (event.assignedWorkerIds.contains(workerId)) return;
    final updated = event.copyWith(
      assignedWorkerIds: [...event.assignedWorkerIds, workerId],
    );
    final list = List<Event>.from(_events);
    list[idx] = updated;
    _events = list;
    await _saveDaySchedules();
  }

  Future<void> removeWorkerFromEvent(String eventId, String workerId) async {
    final idx = _events.indexWhere((e) => e.id == eventId);
    if (idx < 0) return;
    final event = _events[idx];
    final updated = event.copyWith(
      assignedWorkerIds: event.assignedWorkerIds.where((id) => id != workerId).toList(),
    );
    final list = List<Event>.from(_events);
    list[idx] = updated;
    _events = list;
    await _saveDaySchedules();
  }

  Future<void> assignAllScopeWorkersToEvent(String eventId) async {
    final idx = _events.indexWhere((e) => e.id == eventId);
    if (idx < 0) return;
    final event = _events[idx];
    final scopeWorkerIds = _resolveScopeWorkerIds(event.workerScope);
    final updated = event.copyWith(assignedWorkerIds: scopeWorkerIds);
    final list = List<Event>.from(_events);
    list[idx] = updated;
    _events = list;
    await _saveDaySchedules();
  }

  List<String> _resolveScopeWorkerIds(WorkerScope scope) {
    if (scope.everyone) return _workers.map((w) => w.id).toList();
    final ids = <String>{};
    ids.addAll(scope.workerIds);
    for (final teamId in scope.teamIds) {
      for (final entry in _workerTeamMap.entries) {
        if (entry.value == teamId) ids.add(entry.key);
      }
    }
    return ids.toList();
  }

  // ── DayCard CRUD ─────────────────────────────────────────────────

  List<DayCard> get dayCards => List.unmodifiable(_dayCards);

  List<DayCard> get greenDayCards =>
      _dayCards.where((c) => c.type == DayCardType.green).toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

  List<DayCard> get redDayCards =>
      _dayCards.where((c) => c.type == DayCardType.red).toList()
        ..sort((a, b) => a.sortOrder.compareTo(b.sortOrder));

  List<DayCard> get sortedDayCards {
    const order = [DayCardType.green, DayCardType.red];
    final sorted = List<DayCard>.from(_dayCards);
    sorted.sort((a, b) {
      final typeComp = order.indexOf(a.type).compareTo(order.indexOf(b.type));
      if (typeComp != 0) return typeComp;
      return a.sortOrder.compareTo(b.sortOrder);
    });
    return sorted;
  }

  DayCard? getDayCardById(String id) {
    try { return _dayCards.firstWhere((c) => c.id == id); } catch (_) { return null; }
  }

  Future<DayCard> createDayCard({
    required String name,
    required DayCardType type,
    int colorSlot = 0,
  }) async {
    final card = DayCard(
      id: generateId(),
      name: name,
      type: type,
      colorSlot: colorSlot,
      sortOrder: DateTime.now().millisecondsSinceEpoch,
    );
    _dayCards = [..._dayCards, card];
    await _save();
    return card;
  }

  Future<DayCard> updateDayCard(
    String id, {
    String? name,
    DayCardType? type,
    int? colorSlot,
    int? sortOrder,
  }) async {
    final idx = _dayCards.indexWhere((c) => c.id == id);
    if (idx < 0) throw Exception('DayCard not found: $id');
    final originalType = _dayCards[idx].type;
    final updated = _dayCards[idx].copyWith(
      name: name,
      type: type,
      colorSlot: colorSlot,
      sortOrder: sortOrder,
    );
    final list = List<DayCard>.from(_dayCards);
    list[idx] = updated;
    _dayCards = list;
    if (originalType == DayCardType.red && updated.type != DayCardType.red) {
      for (final wId in _workerCardConfigs.keys) {
        _workerCardConfigs[wId]!.remove(id);
      }
    }
    await _save();
    return updated;
  }

  Future<void> deleteDayCard(String id) async {
    _dayCards = _dayCards.where((c) => c.id != id).toList();
    // Clean up workerDayCards references
    for (final wId in _workerDayCards.keys.toList()) {
      _workerDayCards[wId]!.removeWhere((_, cId) => cId == id);
    }
    // Clean up workerCardConfigs references
    for (final wId in _workerCardConfigs.keys.toList()) {
      _workerCardConfigs[wId]!.remove(id);
    }
    await _save();
  }

  /// Returns how many worker-day assignments reference [cardId].
  int countDayCardUsage(String cardId) {
    int count = 0;
    for (final inner in _workerDayCards.values) {
      count += inner.values.where((cId) => cId == cardId).length;
    }
    return count;
  }

  Future<void> reorderDayCards(List<DayCard> reordered) async {
    _dayCards = reordered.asMap().entries
        .map((e) => e.value.copyWith(sortOrder: e.key))
        .toList();
    await _save();
  }

  // ── WorkerCardConfig ─────────────────────────────────────────────

  double getWorkerCardHours(String workerId, String cardId) =>
      _workerCardConfigs[workerId]?[cardId] ?? 0.0;

  Map<String, double> getWorkerCardConfigs(String workerId) =>
      Map.unmodifiable(_workerCardConfigs[workerId] ?? {});

  Future<void> setWorkerCardHours(
      String workerId, String cardId, double hours) async {
    final map = Map<String, Map<String, double>>.from(_workerCardConfigs);
    final inner = Map<String, double>.from(map[workerId] ?? {});
    inner[cardId] = hours;
    map[workerId] = inner;
    _workerCardConfigs = map;
    await _save();
  }

  // ── WorkerDayCard ────────────────────────────────────────────────

  String? getWorkerDayCardId(String workerId, String dateKey) =>
      _workerDayCards[workerId]?[dateKey];

  /// Removes all day cards for a worker in a given month.
  void clearWorkerMonthCards(String workerId, int year, int month) {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    final inner = _workerDayCards[workerId];
    if (inner == null) return;
    inner.removeWhere((dk, _) => dk.startsWith(prefix));
    notifyListeners();
    _save();
  }

  /// Remove all instances of a specific card from a worker's month.
  void clearWorkerMonthCardById(String workerId, int year, int month, String cardId) {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    final inner = _workerDayCards[workerId];
    if (inner == null) return;
    inner.removeWhere((dk, cId) => dk.startsWith(prefix) && cId == cardId);
    notifyListeners();
    _save();
  }

  DayCard? getWorkerDayCard(String workerId, String dateKey) {
    final cardId = _workerDayCards[workerId]?[dateKey];
    if (cardId == null) return null;
    return getDayCardById(cardId);
  }

  Map<String, String> getWorkerDayCardsForMonth(
      String workerId, int year, int month) {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    final inner = _workerDayCards[workerId] ?? {};
    return Map.fromEntries(
      inner.entries.where((e) => e.key.startsWith(prefix)),
    );
  }

  Future<void> toggleWorkerDayCard(
      String workerId, String dateKey, String cardId) async {
    final map = Map<String, Map<String, String>>.from(_workerDayCards);
    final inner = Map<String, String>.from(map[workerId] ?? {});
    if (inner[dateKey] == cardId) {
      inner.remove(dateKey);
    } else {
      inner[dateKey] = cardId;
    }
    map[workerId] = inner;
    _workerDayCards = map;
    await _save();
  }

  Map<String, String> getWorkerDayCardsForYear(String workerId, int year) {
    final prefix = '${year.toString().padLeft(4, '0')}-';
    final inner = _workerDayCards[workerId] ?? {};
    return Map.fromEntries(
      inner.entries.where((e) => e.key.startsWith(prefix)),
    );
  }

  Future<void> removeWorkerDayCard(String workerId, String dateKey) async {
    final map = Map<String, Map<String, String>>.from(_workerDayCards);
    final inner = Map<String, String>.from(map[workerId] ?? {});
    inner.remove(dateKey);
    map[workerId] = inner;
    _workerDayCards = map;
    await _save();
  }

  /// Returns columns compatible with a worker (competent AND not taken by another).
  List<ScheduleColumn> getCompatibleColumns(String dateKey, String workerId) {
    final schedule = _daySchedules[dateKey];
    if (schedule == null) return [];

    final worker = getWorkerById(workerId);
    if (worker == null) return [];

    return schedule.columns.where((col) {
      if (col.assignedWorkerId != null && col.assignedWorkerId != workerId) {
        return false;
      }
      final requiredSkillIds = <String>{};
      for (final b in col.blocks) {
        if (b.skillId != null) requiredSkillIds.add(b.skillId!);
      }
      return requiredSkillIds.isEmpty ||
          requiredSkillIds.every((id) => worker.competencyIds.contains(id));
    }).toList();
  }

  /// Returns all worker IDs that have at least one column assignment in the month.
  Set<String> getAssignedWorkerIdsForMonth(int year, int month) {
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    final result = <String>{};
    for (final entry in _daySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      for (final col in entry.value.columns) {
        if (col.assignedWorkerId != null) {
          result.add(col.assignedWorkerId!);
        }
      }
    }
    return result;
  }

  // ── Patterns ─────────────────────────────────────────────────────────

  List<SchedulePattern> get patterns => List.unmodifiable(_patterns);

  Future<void> addPattern(SchedulePattern pattern) async {
    _patterns.add(pattern);
    await _save();
  }

  Future<void> updatePattern(SchedulePattern pattern) async {
    final idx = _patterns.indexWhere((p) => p.id == pattern.id);
    if (idx >= 0) {
      _patterns[idx] = pattern;
      await _save();
    }
  }

  Future<void> deletePattern(String patternId) async {
    _patterns.removeWhere((p) => p.id == patternId);
    await _save();
  }

  void reorderPatterns(List<String> orderedIds) {
    final map = {for (final p in _patterns) p.id: p};
    _patterns = orderedIds.where((id) => map.containsKey(id)).map((id) => map[id]!).toList();
    notifyListeners();
    _save();
  }

  Future<void> applyPatternToMonth(SchedulePattern pattern, int year, int month) async {
    final daysInMonth = DateTime(year, month + 1, 0).day;

    for (final row in pattern.rows) {
      if (row.slots.isEmpty) continue;

      for (int dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
        final day = dayIdx + 1;
        bool active;

        if (pattern.type == PatternType.weekly) {
          final weekday = DateTime(year, month, day).weekday - 1; // 0=Mon..6=Sun
          active = weekday < row.slots.length && row.slots[weekday];
        } else {
          active = row.slots[dayIdx % row.slots.length];
        }

        if (active) {
          final dateKey = '${year.toString().padLeft(4, '0')}-'
              '${month.toString().padLeft(2, '0')}-'
              '${day.toString().padLeft(2, '0')}';
          if (row.customColumns != null) {
            _addCustomColumnsToDayScheduleNoSave(dateKey, row);
          } else {
            _addUnitToDayScheduleNoSave(dateKey, row.unitId);
          }
        }
      }
    }
    await _save();
  }

  /// Same as addUnitToDaySchedule but without _save() — for batch operations.
  void _addUnitToDayScheduleNoSave(String dateKey, String unitId) {
    final schedule = _daySchedules[dateKey] ?? DaySchedule(
      dateKey: dateKey,
      columns: [],
      dropHistory: [],
    );

    final dropIndex = schedule.dropHistory.length;
    final unitType = _resolveUnitType(unitId);
    final newCols = calculateScheduleColumns(unitId, dropIndex);

    _daySchedules[dateKey] = DaySchedule(
      dateKey: dateKey,
      columns: [...schedule.columns, ...newCols],
      dropHistory: [...schedule.dropHistory, DropEntry(
        unitId: unitId,
        unitType: unitType,
        timestamp: DateTime.now().millisecondsSinceEpoch,
      )],
    );
  }

  /// Build ScheduleColumns from PatternRow.customColumns (bypasses calculateScheduleColumns).
  void _addCustomColumnsToDayScheduleNoSave(String dateKey, PatternRow row) {
    final schedule = _daySchedules[dateKey] ?? DaySchedule(
      dateKey: dateKey,
      columns: [],
      dropHistory: [],
    );
    final dropIndex = schedule.dropHistory.length;
    final newCols = <ScheduleColumn>[];

    for (final pc in row.customColumns!) {
      final blocks = <ScheduleBlock>[];
      for (final pb in pc.blocks) {
        final skill = getSkillById(pb.skillId);
        if (skill == null) continue; // skip deleted skills
        blocks.add(ScheduleBlock(
          id: generateId(),
          skillId: skill.id,
          roleId: pb.roleId,
          tagId: skill.tagId,
          name: skill.name,
          startMins: skill.is24h ? 0 : timeToMins(skill.startTime),
          endMins: skill.is24h ? 1440 : timeToMins(skill.endTime),
          colorSlot: skill.colorSlot,
          entityType: pb.roleId != null ? 'role' : 'skill',
          sourceDropIndex: dropIndex,
        ));
      }
      if (blocks.isEmpty) continue; // all blocks were deleted skills
      newCols.add(ScheduleColumn(
        id: generateId(),
        blocks: blocks,
        assignedWorkerId: pc.assignedWorkerId,
        parentShiftId: row.unitType == 'shift' ? row.unitId : null,
        sourceDropIndex: dropIndex,
        locked: pc.assignedWorkerId != null,
      ));
    }

    _daySchedules[dateKey] = DaySchedule(
      dateKey: dateKey,
      columns: [...schedule.columns, ...newCols],
      dropHistory: [...schedule.dropHistory, DropEntry(
        unitId: row.unitId,
        unitType: row.unitType,
        timestamp: DateTime.now().millisecondsSinceEpoch,
      )],
    );
  }

  List<SchedulePattern> _parsePatterns(String? json) {
    if (json == null) return [];
    try {
      final list = jsonDecode(json) as List;
      return list
          .map((e) => SchedulePattern.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  // ── Card Patterns ──────────────────────────────────────────────────────

  List<CardPattern> get cardPatterns => List.unmodifiable(_cardPatterns);

  Future<void> addCardPattern(CardPattern pattern) async {
    _cardPatterns.add(pattern);
    await _save();
  }

  Future<void> updateCardPattern(CardPattern pattern) async {
    final idx = _cardPatterns.indexWhere((p) => p.id == pattern.id);
    if (idx >= 0) {
      _cardPatterns[idx] = pattern;
      await _save();
    }
  }

  Future<void> deleteCardPattern(String patternId) async {
    _cardPatterns.removeWhere((p) => p.id == patternId);
    await _save();
  }

  void reorderCardPatterns(List<String> orderedIds) {
    final map = {for (final p in _cardPatterns) p.id: p};
    _cardPatterns = orderedIds.where((id) => map.containsKey(id)).map((id) => map[id]!).toList();
    notifyListeners();
    _save();
  }

  /// Applies a card pattern to a worker for the given month.
  /// Sets day cards according to the pattern, overwriting existing ones.
  Future<void> applyCardPatternToWorker(
      CardPattern pattern, String workerId, int year, int month) async {
    final daysInMonth = DateTime(year, month + 1, 0).day;

    for (int dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
      final day = dayIdx + 1;
      bool active;

      if (pattern.type == CardPatternType.weekly) {
        final weekday = DateTime(year, month, day).weekday - 1;
        active = weekday < pattern.slots.length && pattern.slots[weekday];
      } else {
        active = pattern.slots[dayIdx % pattern.slots.length];
      }

      if (active) {
        final dateKey = '${year.toString().padLeft(4, '0')}-'
            '${month.toString().padLeft(2, '0')}-'
            '${day.toString().padLeft(2, '0')}';
        _setWorkerDayCardNoSave(workerId, dateKey, pattern.cardTypeId);
      }
    }
    await _save();
  }

  void _setWorkerDayCardNoSave(String workerId, String dateKey, String cardId) {
    _workerDayCards.putIfAbsent(workerId, () => {});
    _workerDayCards[workerId]![dateKey] = cardId;
  }

  List<CardPattern> _parseCardPatterns(String? json) {
    if (json == null) return [];
    try {
      final list = jsonDecode(json) as List;
      return list
          .map((e) => CardPattern.fromJson(e as Map<String, dynamic>))
          .toList();
    } catch (_) {
      return [];
    }
  }

  // ── Collapsed/expanded UI state persistence ──────────────────────

  Set<String> get collapsedRoleIds => _collapsedRoleIds;
  Set<String> get collapsedShiftIds => _collapsedShiftIds;
  Set<String> get shiftCollapsedRoleIds => _shiftCollapsedRoleIds;
  Set<String> get collapsedTeamIds => _collapsedTeamIds;

  Future<void> saveCollapsedState({
    Set<String>? roles,
    Set<String>? shifts,
    Set<String>? shiftRoles,
    Set<String>? teams,
  }) async {
    final box = Hive.box<String>('schedee_db');
    if (roles != null) {
      _collapsedRoleIds = roles;
      await box.put(_kCollapsedRoles, jsonEncode(roles.toList()));
    }
    if (shifts != null) {
      _collapsedShiftIds = shifts;
      await box.put(_kCollapsedShifts, jsonEncode(shifts.toList()));
    }
    if (shiftRoles != null) {
      _shiftCollapsedRoleIds = shiftRoles;
      await box.put(_kShiftCollapsedRoles, jsonEncode(shiftRoles.toList()));
    }
    if (teams != null) {
      _collapsedTeamIds = teams;
      await box.put(_kCollapsedTeams, jsonEncode(teams.toList()));
    }
  }
}

const Object _sentinel = Object();
