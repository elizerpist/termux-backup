import '../solution/solver_solution.dart';
import '../solution/solver_column.dart';
import '../solution/solver_block.dart';
import '../score/score.dart';
import '../config/solver_config.dart';
import '../engine/solver_state.dart';
import '../../database/app_database.dart';
import '../../models/day_schedule.dart';

class SolverInput {
  final Map<String, DaySolution> initialSolution;
  final List<dynamic> workers;
  final List<dynamic> skills;
  final List<dynamic> tags;
  final List<dynamic> roles;
  final List<dynamic> shifts;
  final List<dynamic> rrConstraints;
  final Map<String, String> skillTagMap;
  final Map<String, String> skillRoleMap;
  final Map<String, String> skillShiftMap;
  final Map<String, String> roleShiftMap;
  final Map<String, String> workerTeamMap;
  final Map<String, Map<String, String>> workerDayCards;
  final Map<String, Map<String, double>> workerCardConfigs;
  final List<dynamic> dayCards;
  final List<ConstraintConfig> constraints;
  final SolverConfig config;

  const SolverInput({
    required this.initialSolution,
    required this.workers,
    required this.skills,
    required this.tags,
    required this.roles,
    required this.shifts,
    required this.rrConstraints,
    required this.skillTagMap,
    required this.skillRoleMap,
    required this.skillShiftMap,
    required this.roleShiftMap,
    required this.workerTeamMap,
    required this.workerDayCards,
    required this.workerCardConfigs,
    required this.dayCards,
    required this.constraints,
    required this.config,
  });
}

class SolutionConverter {
  /// AppDatabase → SolverInput snapshot for a month
  static SolverInput buildInput({
    required String monthKey,
    required SolverConfig config,
    required List<ConstraintConfig> constraints,
  }) {
    final db = AppDatabase.instance;
    final parts = monthKey.split('-');
    final year = int.parse(parts[0]);
    final month = int.parse(parts[1]);
    final daysInMonth = DateTime(year, month + 1, 0).day;

    final initialSolution = <String, DaySolution>{};
    for (var d = 1; d <= daysInMonth; d++) {
      final dateKey = '$monthKey-${d.toString().padLeft(2, '0')}';
      final daySchedule = db.getDaySchedule(dateKey);
      if (daySchedule == null) continue;
      initialSolution[dateKey] = _convertDay(dateKey, daySchedule, db);
    }

    return SolverInput(
      initialSolution: initialSolution,
      workers: db.workers.where((w) => !config.excludedWorkerIds.contains(w.id)).toList(),
      skills: db.skills,
      tags: db.tags,
      roles: db.roles,
      shifts: db.shifts,
      rrConstraints: db.rrConstraints,
      skillTagMap: Map.from(db.skillTagMap),
      skillRoleMap: Map.from(db.skillRoleMap),
      skillShiftMap: Map.from(db.skillShiftMap),
      roleShiftMap: Map.from(db.roleShiftMap),
      workerTeamMap: Map.from(db.workerTeamMap),
      workerDayCards: Map.from(db.workerDayCards),
      workerCardConfigs: Map.from(db.workerCardConfigs),
      dayCards: db.dayCards,
      constraints: constraints,
      config: config,
    );
  }

  /// DaySchedule → DaySolution
  static DaySolution _convertDay(String dateKey, DaySchedule schedule, AppDatabase db) {
    // Skip empty columns (no blocks) — solver shouldn't assign workers to them
    final solverColumns = schedule.columns.where((col) => col.blocks.isNotEmpty).map((col) {
      final solverBlocks = col.blocks.map((block) {
        final requiredCompetencies = <String>{};
        if (block.skillId != null) {
          requiredCompetencies.add(block.skillId!);
        } else if (block.roleId != null) {
          for (final skill in db.getRoleSkills(block.roleId!)) {
            requiredCompetencies.add(skill.id);
          }
        }
        return SolverBlock(
          id: block.id,
          skillId: block.skillId,
          roleId: block.roleId,
          tagId: block.tagId,
          name: block.name,
          startMins: block.startMins,
          endMins: block.endMins,
          colorSlot: block.colorSlot,
          entityType: block.entityType,
          sourceDropIndex: block.sourceDropIndex,
          requiredCompetencyIds: requiredCompetencies,
        );
      }).toList();

      final solverCol = SolverColumn(
        id: col.id,
        dayKey: dateKey,
        blocks: solverBlocks,
        assignedWorkerId: col.assignedWorkerId,
        parentShiftId: col.parentShiftId,
        name: col.name,
        customColorSlot: col.customColorSlot,
        sourceDropIndex: col.sourceDropIndex,
        skillLocked: col.locked,
        workerLocked: col.locked && col.assignedWorkerId != null,
      );
      solverCol.recalcShadows();
      return solverCol;
    }).toList();

    return DaySolution(dateKey: dateKey, columns: solverColumns);
  }

  /// SolverInput → initial SolverSolution
  static SolverSolution fromInput(dynamic input) {
    return SolverSolution(
      monthKey: (input.config as SolverConfig).targetMonth ?? '',
      days: Map.from(input.initialSolution as Map),
      score: Score.empty(),
      breakdown: ScoreBreakdown.empty(),
    );
  }

  /// SolverSolution → AppDatabase (preview accept, only updates worker assignments)
  static Future<void> writeToDB(SolverSolution solution) async {
    final db = AppDatabase.instance;
    for (final entry in solution.days.entries) {
      final dateKey = entry.key;
      final daySolution = entry.value;
      final existing = db.getDaySchedule(dateKey);
      if (existing == null) continue;
      for (final solverCol in daySolution.columns) {
        final dbCol = existing.columns.where((c) => c.id == solverCol.id).firstOrNull;
        if (dbCol == null) continue;
        dbCol.assignedWorkerId = solverCol.assignedWorkerId;
      }
      // Use the database's save method
      db.notifyListeners();
    }
  }
}
