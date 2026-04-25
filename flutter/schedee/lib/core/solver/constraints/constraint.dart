import '../score/score.dart';
import '../solution/solver_solution.dart';
import '../engine/solver_state.dart';

// ---------------------------------------------------------------------------
// ConstraintMode — reward/penalty/dual scoring mode
// ---------------------------------------------------------------------------

enum ConstraintMode { penalty, reward, dual }

// ---------------------------------------------------------------------------
// ConstraintScope — defines which entities a constraint applies to
// Supports multi-scope: multiple scope types can be active simultaneously (AND logic).
// ---------------------------------------------------------------------------

class ConstraintScope {
  /// Legacy single-type accessor. Returns first non-global type, or global.
  ScopeType get type {
    final keys = scopes.keys.where((t) => t != ScopeType.global);
    return keys.isEmpty ? ScopeType.global : keys.first;
  }

  /// Legacy single targetIds accessor. Returns IDs for the first non-global type.
  Set<String>? get targetIds {
    final keys = scopes.keys.where((t) => t != ScopeType.global);
    if (keys.isEmpty) return null;
    final ids = scopes[keys.first];
    return (ids != null && ids.isNotEmpty) ? ids : null;
  }

  /// Multi-scope map: ScopeType → target IDs for that type.
  /// Empty map or only ScopeType.global means global scope.
  final Map<ScopeType, Set<String>> scopes;

  const ConstraintScope({this.scopes = const {}});

  /// Backward-compat constructor from single type + targetIds.
  factory ConstraintScope.single({ScopeType type = ScopeType.global, Set<String>? targetIds}) {
    if (type == ScopeType.global || targetIds == null || targetIds.isEmpty) {
      return const ConstraintScope();
    }
    return ConstraintScope(scopes: {type: targetIds});
  }

  factory ConstraintScope.global() => const ConstraintScope();

  /// Deserialize from persisted Map (supports both old and new format).
  factory ConstraintScope.fromMap(Map<String, dynamic> map) {
    // New multi-scope format: {'scopes': {'perWorker': [...], 'perShift': [...]}}
    if (map.containsKey('scopes') && map['scopes'] is Map) {
      final scopesMap = <ScopeType, Set<String>>{};
      final raw = map['scopes'] as Map;
      for (final entry in raw.entries) {
        final type = ScopeType.values.firstWhere(
          (s) => s.name == entry.key, orElse: () => ScopeType.global);
        final ids = (entry.value as List?)?.cast<String>().toSet() ?? {};
        if (ids.isNotEmpty && type != ScopeType.global) scopesMap[type] = ids;
      }
      return ConstraintScope(scopes: scopesMap);
    }
    // Legacy single-scope format: {'type': 'perWorker', 'targetIds': [...]}
    final typeName = map['type'] as String? ?? 'global';
    final type = ScopeType.values.firstWhere(
      (s) => s.name == typeName, orElse: () => ScopeType.global);
    final ids = (map['targetIds'] as List?)?.cast<String>().toSet();
    return ConstraintScope.single(type: type, targetIds: ids);
  }

  bool get isGlobal => scopes.isEmpty || scopes.keys.every((t) => t == ScopeType.global);

  /// All active (non-global) scope types.
  Set<ScopeType> get activeTypes => scopes.keys.where((t) => t != ScopeType.global).toSet();

  /// All target IDs across all scope types (flattened).
  Set<String> get allTargetIds => scopes.values.expand((ids) => ids).toSet();
}

// ---------------------------------------------------------------------------
// Constraint — base class for all scheduling constraints
// ---------------------------------------------------------------------------

abstract class Constraint {
  final String id;
  int positionIndex;          // mutable — ConstraintList reindexes on reorder
  @Deprecated('sliderBoost removed — list position determines priority')
  double sliderBoost;         // deprecated — kept for subclass compat, ignored by base calculateScore
  final ConstraintScope scope;
  final Map<String, dynamic> parameters;
  bool enabled;               // mutable — can be toggled without deletion
  ConstraintMode mode;         // mutable — penalty/reward/dual
  bool isPinned;               // mutable — pinned = hard constraint for solver

  Constraint({
    required this.id,
    required this.positionIndex,
    required this.scope,
    this.sliderBoost = 0.0,
    this.parameters = const {},
    this.enabled = true,
    this.mode = ConstraintMode.penalty,
    this.isPinned = false,
  });

  // ── Abstract interface ───────────────────────────────────────────────────

  String get typeKey;
  String get displayName;

  /// Supported modes for this constraint type (subclass may override).
  Set<ConstraintMode> get supportedModes => {ConstraintMode.penalty};

  /// Evaluate the constraint against the full solution.
  List<Violation> evaluate(SolverSolution solution, dynamic input);

  /// Whether this constraint's violations depend only on a single day
  /// (no cross-day logic). Used by DeltaScoreEngine for per-day caching —
  /// only affected days are re-evaluated instead of all 31.
  bool get isDayLocal => false;

  /// Evaluate only for the affected workers/days (delta optimisation).
  /// Default implementation falls back to full evaluate.
  List<Violation> evaluateDelta(
    SolverSolution solution,
    dynamic input,
    Set<String> affectedWorkerIds,
    Set<String> affectedDayKeys,
  ) =>
      evaluate(solution, input);

  /// Calculate the numeric score from a list of violations.
  /// Mode determines sign: penalty → negative, reward → positive, dual → as-is.
  double calculateScore(List<Violation> violations) {
    if (!enabled || violations.isEmpty) return 0.0;
    final basePenalty =
        violations.fold(0.0, (sum, v) => sum + v.penaltyScore);
    // isPinned: hard constraint multiplier ensures solver strongly avoids violations.
    // positionWeight provides hierarchy among pinned constraints (top = highest priority).
    final multiplier = isPinned ? positionWeight * 1000000.0 : 1.0;
    return switch (mode) {
      ConstraintMode.penalty => -basePenalty.abs() * multiplier,
      ConstraintMode.reward  =>  basePenalty.abs() * multiplier,
      ConstraintMode.dual    =>  basePenalty * multiplier,
    };
  }

  /// Weight derived from list position (earlier = more important).
  double get positionWeight => 1000.0 / (positionIndex + 1);

  // ── Scope helper methods ─────────────────────────────────────────────────

  /// Returns only the day keys from [solution] that are in scope.
  List<String> scopedDays(SolverSolution solution) {
    final allDays = solution.days.keys.toList();
    if (scope.isGlobal) return allDays;
    final dayTypeIds = scope.scopes[ScopeType.perDayType];
    if (dayTypeIds == null || dayTypeIds.isEmpty) return allDays;
    return allDays.where((dk) => dayTypeIds.contains(dk)).toList();
  }

  /// Returns only columns from [daySolution] that are in scope.
  /// Multi-scope: a column must pass ALL active scope filters (AND logic).
  List<dynamic> scopedColumns(dynamic daySolution) {
    final cols = (daySolution.columns as List<dynamic>);
    if (scope.isGlobal) return cols;

    return cols.where((c) {
      for (final entry in scope.scopes.entries) {
        final type = entry.key;
        final ids = entry.value;
        if (ids.isEmpty || type == ScopeType.global) continue;

        final match = switch (type) {
          ScopeType.perShift => ids.contains(c.parentShiftId),
          ScopeType.perSkill => (c.skillIds as Set).any((s) => ids.contains(s)),
          ScopeType.perRole => (c.blocks as List).any((b) =>
              b.roleId != null && ids.contains(b.roleId)),
          ScopeType.perTag => (c.tagIds as Set).any((t) => ids.contains(t)),
          ScopeType.perWorker => true, // worker filtering is done by isWorkerInScope
          ScopeType.perTeam => true,   // team filtering is done at worker level
          ScopeType.perDayType => true, // day type filtering is done by scopedDays
          ScopeType.global => true,
        };
        if (!match) return false; // AND logic: fail any filter → exclude
      }
      return true;
    }).toList();
  }

  /// Returns true if [workerId] is within this constraint's scope.
  /// Checks perWorker scope; other scope types don't filter by worker directly.
  bool isWorkerInScope(String workerId) {
    if (scope.isGlobal) return true;
    final workerIds = scope.scopes[ScopeType.perWorker];
    if (workerIds == null || workerIds.isEmpty) return true;
    return workerIds.contains(workerId);
  }
}
