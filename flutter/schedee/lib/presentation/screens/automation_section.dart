import 'dart:async';
import 'package:flutter/material.dart';
import 'package:lucide_icons/lucide_icons.dart';
import '../../core/solver/solver.dart';
import '../../core/solver/constraints/constraint_list.dart' show ConstraintGroup;
import '../../core/solver/engine/solver_controller.dart';
import '../../core/solver/config/solver_defaults.dart';
import '../../core/solver/solution/solution_converter.dart';
import '../../core/solver/preview/preview_manager.dart';
import '../../core/database/app_database.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import 'constraint_wizard_screen.dart';
import '../../core/utils/debug_console.dart';

/// Global solver state — survives widget dispose/rebuild
class _SolverGlobals {
  static final SolverController controller = SolverController(SolverDefaults.lite());
  static final PreviewManager previewManager = PreviewManager();
  static bool _initialized = false;
  /// Original worker assignments before solver run — for reject/rollback
  static Map<String, Map<String, String?>> originalAssignments = {};
  /// Pending infeasibility report — set when solver returns infeasible
  static InfeasibilityReport? pendingInfeasibilityReport;
  static SolverSolution? pendingPartialSolution;

  static void ensureInit() {
    if (_initialized) return;
    _initialized = true;
    controller.updateConfig(AppDatabase.instance.solverConfig);
    // Global listener — handles solver completion regardless of widget mount state
    controller.addListener(_onGlobalSolverUpdate);
  }

  static void _onGlobalSolverUpdate() {
    final feedback = controller.lastFeedback;
    if (controller.state == SolverState.completed &&
        feedback?.bestSolution != null &&
        !previewManager.hasProposal) {
      // Check for infeasibility — do NOT write to DB, let UI handle
      if (feedback!.result == SolverResult.infeasible) {
        pendingInfeasibilityReport = feedback.infeasibilityReport;
        pendingPartialSolution = feedback.bestSolution;
        return; // UI picks up via _onSolverUpdate → shows bottom sheet
      }
      previewManager.setProposal(feedback.bestSolution!);
      // Write preview to DB immediately so calendar shows it
      SolutionConverter.writeToDB(feedback.bestSolution!);
    }
  }

  /// Save current assignments before solver starts
  static void saveOriginalAssignments() {
    originalAssignments.clear();
    final db = AppDatabase.instance;
    for (final entry in db.allDaySchedules.entries) {
      final colMap = <String, String?>{};
      for (final col in entry.value.columns) {
        colMap[col.id] = col.assignedWorkerId;
      }
      originalAssignments[entry.key] = colMap;
    }
  }

  /// Restore original assignments (reject)
  static void restoreOriginalAssignments() {
    final db = AppDatabase.instance;
    for (final entry in originalAssignments.entries) {
      final schedule = db.getDaySchedule(entry.key);
      if (schedule == null) continue;
      for (final col in schedule.columns) {
        if (entry.value.containsKey(col.id)) {
          col.assignedWorkerId = entry.value[col.id];
        }
      }
    }
    db.notifyListeners();
    originalAssignments.clear();
  }
}

class AutomationSection extends StatefulWidget {
  const AutomationSection({super.key});

  /// Access solver controller from anywhere (e.g., main screen for FAB)
  static SolverController get solverController => _SolverGlobals.controller;
  static PreviewManager get previewManager => _SolverGlobals.previewManager;

  /// Start solver from external trigger (bottom nav center button).
  /// Uses [year]/[month] of the currently viewed calendar page (not DateTime.now()),
  /// so the solver runs on the month the user is looking at.
  static void startSolverExternal({int? year, int? month}) {
    _SolverGlobals.ensureInit();
    _SolverGlobals.saveOriginalAssignments();
    final y = year ?? DateTime.now().year;
    final m = month ?? DateTime.now().month;
    final monthKey = '$y-${m.toString().padLeft(2, '0')}';
    final constraintConfigs = AppDatabase.instance.solverConstraints;
    final config = AppDatabase.instance.solverConfig.copyWith(targetMonth: monthKey);
    final input = SolutionConverter.buildInput(
      monthKey: monthKey,
      config: config,
      constraints: constraintConfigs,
    );
    _SolverGlobals.controller.updateConfig(config);
    _SolverGlobals.controller.start(input);
  }

  /// Accept solver result (data already in DB)
  static void acceptResult() {
    _SolverGlobals.previewManager.reject();
    _SolverGlobals.controller.reset();
    _SolverGlobals.originalAssignments.clear();
  }

  /// Reject solver result (restore original assignments)
  static void rejectResult() {
    _SolverGlobals.restoreOriginalAssignments();
    _SolverGlobals.previewManager.reject();
    _SolverGlobals.controller.reset();
  }

  /// Cancel solver mid-run (stop isolate + restore originals)
  static void cancelSolver() {
    _SolverGlobals.controller.reset();
    _SolverGlobals.restoreOriginalAssignments();
    _SolverGlobals.previewManager.reject();
  }

  @override
  State<AutomationSection> createState() => _AutomationSectionState();
}

class _AutomationSectionState extends State<AutomationSection> {
  final ConstraintList _constraintList = ConstraintList();
  SolverController get _solverController => _SolverGlobals.controller;
  PreviewManager get _previewManager => _SolverGlobals.previewManager;

  // Search & filter state
  final ValueNotifier<String> _searchNotifier = ValueNotifier('');
  final TextEditingController _searchCtrl = TextEditingController();
  Timer? _searchDebounce;
  String get _searchText => _searchNotifier.value;
  set _searchText(String v) => _searchNotifier.value = v;

  // Scope filters: multiple (type, id) pairs (AND logic)
  final List<(ScopeType, String)> _scopeFilters = [];

  // Expanded card IDs
  final Set<String> _expandedIds = {};

  // Card GlobalKeys for hit testing during drag
  final Map<String, GlobalKey> _cardKeys = {};

  Offset _lastPointerPos = Offset.zero;
  Offset _dragOffset = Offset.zero; // pointer offset from ghost top-left
  int _insertSlot = -1; // gap position (-1 = no valid slot)
  // Target positions: computed from _measuredHeights, used for hit-testing during drag
  // (avoids stale rendered positions from AnimatedPositioned transitions)
  final Map<String, double> _targetTops = {}; // item id → stack-local top
  double _stackGlobalTop = 0; // stack's global Y offset

  // Cached card heights for AnimatedPositioned layout
  final Map<String, double> _measuredHeights = {};
  bool _heightCheckScheduled = false;
  int _heightCheckCooldownUntil = 0; // ms — skip height checks during expand/collapse anim

  GlobalKey _keyFor(String id) => _cardKeys.putIfAbsent(id, () => GlobalKey());

  /// Schedule a post-frame height re-measure. If heights changed, rebuild.
  void _scheduleHeightCheck() {
    if (_heightCheckScheduled) return;
    // Skip during expand/collapse animation — let predicted heights drive AnimatedPositioned
    final now = DateTime.now().millisecondsSinceEpoch;
    if (now < _heightCheckCooldownUntil) {
      DebugConsole.log('heightCheck SKIP (cooldown ${_heightCheckCooldownUntil - now}ms left)');
      return;
    }
    _heightCheckScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _heightCheckScheduled = false;
      if (!mounted) return;
      bool changed = false;
      for (final entry in _cardKeys.entries) {
        final key = entry.value;
        if (key.currentContext != null) {
          final box = key.currentContext!.findRenderObject() as RenderBox?;
          if (box != null && box.hasSize) {
            final h = box.size.height;
            final prev = _measuredHeights[entry.key] ?? -1;
            // Only update if difference > 2px — avoids oscillation from subpixel rendering
            if ((prev - h).abs() > 2.0) {
              DebugConsole.log('heightCheck ${entry.key.substring(0, 6)}… ${prev.round()}→${h.round()}');
              _measuredHeights[entry.key] = h;
              changed = true;
            }
          }
        }
      }
      if (changed) setState(() {});
    });
  }

  /// Called on every pointer move during drag.
  /// Uses TARGET positions (from _targetTops) instead of rendered positions
  /// to avoid stale hit-tests during AnimatedPositioned transitions.
  void _updateConstraintDragState(Offset pointer) {
    if (_draggingId == null) return;
    _lastPointerPos = pointer;

    // Ghost center in stack-local coordinates
    final ghostCenterLocal = pointer.dy - _dragOffset.dy + 33 - _stackGlobalTop;

    // Use raw items list (no sentinel headers) for index-based reorder
    final rawItems = _constraintList.items;
    final dragIdx = rawItems.indexWhere((it) =>
      (it is Constraint && it.id == _draggingId) || (it is ConstraintGroup && it.id == _draggingId));
    if (dragIdx < 0) return;

    String? newHoverId;
    int newSlot = -1;
    const hysteresis = 8.0; // px past center required to trigger swap

    // Check adjacent neighbors in RAW items list, look up positions by ID from _targetTops
    for (final dir in [-1, 1]) {
      final neighborIdx = dragIdx + dir;
      if (neighborIdx < 0 || neighborIdx >= rawItems.length) continue;

      final neighborItem = rawItems[neighborIdx];
      if (neighborItem is! Constraint && neighborItem is! ConstraintGroup) continue;
      final neighborId = neighborItem is Constraint ? neighborItem.id : (neighborItem as ConstraintGroup).id;
      final neighborTop = _targetTops[neighborId];
      if (neighborTop == null) continue;
      final neighborH = _measuredHeights[neighborId] ?? 66.0;
      final neighborCenterLocal = neighborTop + neighborH / 2;

      final shouldSwap = (dir == -1 && ghostCenterLocal < neighborCenterLocal - hysteresis) ||
                          (dir == 1 && ghostCenterLocal > neighborCenterLocal + hysteresis);

      if (shouldSwap) {
        _constraintList.reorder(dragIdx, neighborIdx);
        // Update target positions immediately after swap
        double y = 0;
        _targetTops.clear();
        final updatedItems = _filteredItems();
        for (int i = 0; i < updatedItems.length; i++) {
          final it = updatedItems[i];
          final id = _itemId(it);
          _targetTops[id] = y;
          y += _measuredHeights[id] ?? (it is String ? 36.0 : 66.0);
        }
        newSlot = neighborIdx;
        break;
      }

      // Hover highlight for grouping (only standalone constraints, not groups)
      final draggingIsGroup = rawItems.any((it) => it is ConstraintGroup && it.id == _draggingId);
      if (!draggingIsGroup) {
        final ghostTop = pointer.dy - _dragOffset.dy - _stackGlobalTop;
        if (ghostTop < neighborTop + neighborH && ghostTop + 60 > neighborTop) {
          newHoverId = neighborId;
        }
      }
    }

    if (newHoverId != _hoveredTargetId || newSlot != _insertSlot) {
      setState(() {
        _hoveredTargetId = newHoverId;
        _insertSlot = newSlot;
      });
    }
  }

  void _onConstraintDragEnd() {
    final wasFromGroup = _draggedMemberPlaceholder != null;
    final draggedId = _draggingId;

    // Dissolve 1-member groups left behind by drag extraction
    if (wasFromGroup) _constraintList.dissolveSmallGroups();

    // Reset cooldown so _scheduleHeightCheck corrects heights immediately
    _heightCheckCooldownUntil = 0;

    if (_hoveredTargetId != null && _draggingId != null) {
      final items = _constraintList.items;
      final dragItem = items.firstWhere((it) =>
        (it is Constraint && it.id == _draggingId) || (it is ConstraintGroup && it.id == _draggingId), orElse: () => null as dynamic);
      final targetItem = items.firstWhere((it) =>
        (it is Constraint && it.id == _hoveredTargetId) || (it is ConstraintGroup && it.id == _hoveredTargetId), orElse: () => null as dynamic);
      final dragIdx = items.indexOf(dragItem);
      final targetIdx = items.indexOf(targetItem);

      // Only group-create if BOTH are standalone constraints
      final bothStandalone = dragItem is Constraint && targetItem is Constraint;
      // Standalone dragged onto existing group → add to group
      final standaloneOntoGroup = dragItem is Constraint && targetItem is ConstraintGroup;

      setState(() { _draggingId = null; _hoveredTargetId = null; _insertSlot = -1; _draggedMemberPlaceholder = null; _placeholderGroupId = null; });

      if (dragIdx >= 0 && targetIdx >= 0 && bothStandalone) {
        _showCreateGroupDialog(dragIdx, targetIdx);
      } else if (standaloneOntoGroup) {
        setState(() {
          _constraintList.addToGroup((targetItem as ConstraintGroup).id, dragItem as Constraint);
        });
        _saveConstraintsToDB();
      } else {
        _checkCrossSectionDrag(draggedId);
        _saveConstraintsToDB();
      }
    } else {
      _checkCrossSectionDrag(draggedId);
      setState(() { _draggingId = null; _hoveredTargetId = null; _insertSlot = -1; _draggedMemberPlaceholder = null; _placeholderGroupId = null; });
      _saveConstraintsToDB();
    }
  }

  /// After drag reorder, check if an item crossed the pinned/unpinned boundary.
  void _checkCrossSectionDrag(String? itemId) {
    if (itemId == null) return;
    final allItems = _constraintList.items;
    final item = allItems.firstWhere(
      (it) => (it is Constraint && it.id == itemId) || (it is ConstraintGroup && it.id == itemId),
      orElse: () => null as dynamic,
    );
    if (item == null) return;

    final itemIdx = allItems.indexOf(item);
    // Find boundary: index of first unpinned item
    final firstUnpinnedIdx = allItems.indexWhere((i) =>
      i is ConstraintGroup ? !i.isPinned : !(i as Constraint).isPinned);
    final boundary = firstUnpinnedIdx < 0 ? allItems.length : firstUnpinnedIdx;

    final wasPinned = item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned;
    final shouldBePinned = itemIdx < boundary;

    if (wasPinned != shouldBePinned) {
      setState(() {
        if (item is ConstraintGroup) item.isPinned = shouldBePinned;
        else (item as Constraint).isPinned = shouldBePinned;
      });
    }
  }

  // Live drag reorder state
  String? _draggingId;        // constraint ID being dragged
  String? _hoveredTargetId;   // card ghost is overlapping (group trigger candidate)
  Constraint? _draggedMemberPlaceholder; // dimmed placeholder shown in source group during drag
  String? _placeholderGroupId;           // which group to show the placeholder in

  @override
  void initState() {
    super.initState();
    _SolverGlobals.ensureInit();
    _solverController.addListener(_onSolverUpdate);
    _previewManager.addListener(_onPreviewUpdate);
    _loadConstraintsFromDB();
  }

  void _loadConstraintsFromDB() {
    final savedConfigs = AppDatabase.instance.solverConstraints;
    // First pass: create all constraints, track group membership
    final groupMembers = <String, List<Constraint>>{}; // groupId → members
    final groupMeta = <String, (String name, int colorSlot, bool isPinned)>{}; // groupId → meta
    final standalone = <Constraint>[];

    for (final cc in savedConfigs) {
      final scope = ConstraintScope.fromMap(cc.scope);
      final params = Map<String, dynamic>.from(cc.parameters);
      final groupId = params.remove('_groupId') as String?;
      final groupName = params.remove('_groupName') as String?;
      final groupColorSlot = params.remove('_groupColorSlot') as int?;
      final groupIsPinned = params.remove('_groupIsPinned') as bool?;

      final constraint = ConstraintRegistry.create(
        cc.typeKey,
        id: cc.id,
        positionIndex: cc.positionIndex,
        sliderBoost: 0.0,
        parameters: params,
        scope: scope,
      );
      if (constraint == null) continue;

      // Restore isPinned from saved config
      constraint.isPinned = cc.isPinned;

      if (groupId != null) {
        groupMembers.putIfAbsent(groupId, () => []).add(constraint);
        groupMeta.putIfAbsent(groupId, () => (groupName ?? 'Csoport', groupColorSlot ?? 9, groupIsPinned ?? false));
      } else {
        standalone.add(constraint);
      }
    }

    // Rebuild list: groups first (in order of first member), then standalone
    // Actually preserve original order by tracking position
    final allItems = <(int pos, dynamic item)>[];
    for (final c in standalone) {
      allItems.add((c.positionIndex, c));
    }
    for (final entry in groupMembers.entries) {
      final meta = groupMeta[entry.key]!;
      final group = ConstraintGroup(
        id: entry.key,
        name: meta.$1,
        colorSlot: meta.$2,
        isPinned: meta.$3,
        members: entry.value,
      );
      final minPos = entry.value.map((c) => c.positionIndex).reduce((a, b) => a < b ? a : b);
      allItems.add((minPos, group));
    }
    allItems.sort((a, b) => a.$1.compareTo(b.$1));

    for (final (_, item) in allItems) {
      if (item is Constraint) {
        _constraintList.add(item);
      } else if (item is ConstraintGroup) {
        // Insert group directly into items list (preserves 1-member groups)
        _constraintList.insertGroup(item);
      }
    }
  }

  void _saveConstraintsToDB() {
    final configs = <ConstraintConfig>[];
    for (final item in _constraintList.items) {
      if (item is ConstraintGroup) {
        for (final c in item.members) {
          final scopesMap = <String, List<String>>{};
          for (final entry in c.scope.scopes.entries) {
            if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
              scopesMap[entry.key.name] = entry.value.toList();
            }
          }
          // Store group info in parameters for persistence
          final params = Map<String, dynamic>.from(c.parameters);
          params['_groupId'] = item.id;
          params['_groupName'] = item.name;
          params['_groupColorSlot'] = item.colorSlot;
          params['_groupIsPinned'] = item.isPinned;
          configs.add(ConstraintConfig(
            typeKey: c.typeKey,
            id: c.id,
            positionIndex: c.positionIndex,
            scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
            parameters: params,
            isPinned: item.isPinned,
          ));
        }
      } else {
        final c = item as Constraint;
        final scopesMap = <String, List<String>>{};
        for (final entry in c.scope.scopes.entries) {
          if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
            scopesMap[entry.key.name] = entry.value.toList();
          }
        }
        final params = Map<String, dynamic>.from(c.parameters);
        params.remove('_groupId');
        params.remove('_groupName');
        params.remove('_groupColorSlot');
        params.remove('_groupIsPinned');
        configs.add(ConstraintConfig(
          typeKey: c.typeKey,
          id: c.id,
          positionIndex: c.positionIndex,
          scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
          parameters: params,
          isPinned: c.isPinned,
        ));
      }
    }
    AppDatabase.instance.saveSolverConstraints(configs);
  }

  void _onPreviewUpdate() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    _solverController.removeListener(_onSolverUpdate);
    _previewManager.removeListener(_onPreviewUpdate);
    _searchCtrl.dispose();
    _searchNotifier.dispose();
    _searchDebounce?.cancel();
    super.dispose();
  }

  void _onSolverUpdate() {
    if (!mounted) return;
    setState(() {});
    // Check for pending infeasibility report
    if (_SolverGlobals.pendingInfeasibilityReport != null) {
      final report = _SolverGlobals.pendingInfeasibilityReport!;
      // Clear immediately to avoid re-showing
      _SolverGlobals.pendingInfeasibilityReport = null;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _showInfeasibilitySheet(report);
      });
    }
    // Solver completion + writeToDB is handled by _SolverGlobals._onGlobalSolverUpdate
  }

  // ── Infeasibility handling ──────────────────────────────────────────────────

  void _showInfeasibilitySheet(InfeasibilityReport report) {
    showModalBottomSheet(
      context: context,
      isDismissible: false,
      enableDrag: false,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
      ),
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              const Icon(Icons.warning_amber_rounded, color: Color(0xFFE53935), size: 24),
              const SizedBox(width: 8),
              const Text('Rögzített szabályok ütközése',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            ]),
            const SizedBox(height: 12),
            const Text('A következő rögzített szabályokat nem lehet egyszerre betartani:',
              style: TextStyle(fontSize: 13, color: Colors.black87)),
            const SizedBox(height: 8),
            ...report.constraintNames.map((name) => Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(children: [
                const Icon(Icons.circle, size: 6, color: Color(0xFFE53935)),
                const SizedBox(width: 8),
                Expanded(child: Text(name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600))),
              ]),
            )),
            const SizedBox(height: 20),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: Colors.grey.shade100,
                  foregroundColor: Colors.black87,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                onPressed: () {
                  Navigator.pop(ctx);
                  _savePartialSolution();
                },
                child: const Text('Félbehagyott beosztás mentése'),
              ),
            ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: ElevatedButton(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFFE53935),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
                onPressed: () {
                  Navigator.pop(ctx);
                  _restartWithRelaxedConstraints(report.constraintIds);
                },
                child: const Text('Szabályok feloldásával folytatás'),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _savePartialSolution() {
    final solution = _SolverGlobals.pendingPartialSolution;
    if (solution == null) return;
    solution.isPartial = true;
    SolutionConverter.writeToDB(solution);
    _SolverGlobals.pendingPartialSolution = null;
    _SolverGlobals.previewManager.setProposal(solution);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Félbehagyott beosztás mentve')),
      );
    }
  }

  void _restartWithRelaxedConstraints(List<String> relaxIds) {
    _SolverGlobals.pendingPartialSolution = null;
    // Build configs with relaxed constraints (isPinned = false for relaxed IDs only)
    final configs = <ConstraintConfig>[];
    for (final item in _constraintList.items) {
      if (item is ConstraintGroup) {
        final groupPinned = relaxIds.contains(item.id) ? false : item.isPinned;
        for (final c in item.members) {
          final scopesMap = <String, List<String>>{};
          for (final entry in c.scope.scopes.entries) {
            if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
              scopesMap[entry.key.name] = entry.value.toList();
            }
          }
          final params = Map<String, dynamic>.from(c.parameters);
          params['_groupId'] = item.id;
          params['_groupName'] = item.name;
          params['_groupColorSlot'] = item.colorSlot;
          params['_groupIsPinned'] = groupPinned;
          configs.add(ConstraintConfig(
            typeKey: c.typeKey, id: c.id, positionIndex: c.positionIndex,
            scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
            parameters: params, isPinned: groupPinned,
          ));
        }
      } else {
        final c = item as Constraint;
        final pinned = relaxIds.contains(c.id) ? false : c.isPinned;
        final scopesMap = <String, List<String>>{};
        for (final entry in c.scope.scopes.entries) {
          if (entry.key != ScopeType.global && entry.value.isNotEmpty) {
            scopesMap[entry.key.name] = entry.value.toList();
          }
        }
        final params = Map<String, dynamic>.from(c.parameters);
        params.remove('_groupId'); params.remove('_groupName');
        params.remove('_groupColorSlot'); params.remove('_groupIsPinned');
        configs.add(ConstraintConfig(
          typeKey: c.typeKey, id: c.id, positionIndex: c.positionIndex,
          scope: scopesMap.isEmpty ? {'type': 'global'} : {'scopes': scopesMap},
          parameters: params, isPinned: pinned,
        ));
      }
    }
    // Restart solver with modified configs
    final now = DateTime.now();
    final monthKey = '${now.year}-${now.month.toString().padLeft(2, '0')}';
    final db = AppDatabase.instance;
    final config = db.solverConfig.copyWith(targetMonth: monthKey);
    final input = SolutionConverter.buildInput(
      monthKey: monthKey,
      config: config,
      constraints: configs,
    );
    _SolverGlobals.controller.updateConfig(config);
    _SolverGlobals.controller.start(input);
  }

  // ── Filter helpers ─────────────────────────────────────────────────────────

  void _clearFilters() {
    _searchDebounce?.cancel();
    _searchText = '';
    _searchCtrl.clear();
    setState(() => _scopeFilters.clear());
  }

  void _toggleScopeFilter(ScopeType type, String targetId) {
    setState(() {
      final entry = (type, targetId);
      final idx = _scopeFilters.indexWhere((f) => f.$1 == type && f.$2 == targetId);
      if (idx >= 0) {
        _scopeFilters.removeAt(idx);
      } else {
        _scopeFilters.add(entry);
      }
    });
  }

  void _removeScopeFilterAt(int index) {
    setState(() => _scopeFilters.removeAt(index));
  }

  /// Resolve a scope target ID to a display name.
  String _scopeTargetName(ScopeType type, String id) {
    final db = AppDatabase.instance;
    switch (type) {
      case ScopeType.perWorker:
        return db.getWorkerById(id)?.name ?? id;
      case ScopeType.perShift:
        return db.getShiftById(id)?.name ?? id;
      case ScopeType.perRole:
        return db.getRoleById(id)?.name ?? id;
      case ScopeType.perSkill:
        return db.getSkillById(id)?.name ?? id;
      case ScopeType.perTeam:
        return db.teams.where((t) => t.id == id).firstOrNull?.name ?? id;
      case ScopeType.perTag:
        return db.getTagById(id)?.name ?? id;
      default:
        return id;
    }
  }

  /// All scope target names for a constraint (for text search).
  List<String> _constraintScopeNames(Constraint c) {
    if (c.scope.isGlobal) return [];
    final names = <String>[];
    for (final entry in c.scope.scopes.entries) {
      for (final id in entry.value) {
        names.add(_scopeTargetName(entry.key, id));
      }
    }
    return names;
  }

  static const _kHardHeader = '__hard_section_header__';
  static const _kSoftHeader = '__soft_section_header__';

  /// Extract stable ID for any item (Constraint, ConstraintGroup, or section header sentinel).
  String _itemId(dynamic item) {
    if (item == _kHardHeader) return _kHardHeader;
    if (item == _kSoftHeader) return _kSoftHeader;
    if (item is Constraint) return item.id;
    return (item as ConstraintGroup).id;
  }

  /// Filter constraints by search text + scope filters (AND logic).
  /// Inserts section header sentinels: pinned items under "Rögzített szabályok",
  /// unpinned items under "Ajánlott szabályok".
  List<dynamic> _filteredItems() {
    final q = _searchText.trim().toLowerCase();
    final items = _constraintList.items;

    bool matchesConstraint(Constraint c) {
      // Multi scope filter — ALL filters must match (AND)
      for (final f in _scopeFilters) {
        final typeIds = c.scope.scopes[f.$1];
        if (typeIds == null || !typeIds.contains(f.$2)) return false;
      }
      // Text search
      if (q.isNotEmpty) {
        final customName = (c.parameters['customName'] as String?) ?? '';
        final name = c.displayName.toLowerCase();
        final custom = customName.toLowerCase();
        final scopeNames = _constraintScopeNames(c).join(' ').toLowerCase();
        if (!name.contains(q) && !custom.contains(q) && !scopeNames.contains(q)) return false;
      }
      return true;
    }

    final filtered = (q.isEmpty && _scopeFilters.isEmpty)
        ? items.toList()
        : items.where((item) {
            if (item is ConstraintGroup) return item.members.any(matchesConstraint);
            return matchesConstraint(item as Constraint);
          }).toList();

    // Split into pinned/unpinned
    final pinned = filtered.where((item) =>
      item is ConstraintGroup ? item.isPinned : (item as Constraint).isPinned).toList();
    final unpinned = filtered.where((item) =>
      item is ConstraintGroup ? !item.isPinned : !(item as Constraint).isPinned).toList();

    return [
      if (pinned.isNotEmpty) _kHardHeader,
      ...pinned,
      _kSoftHeader,
      ...unpinned,
    ];
  }

  // ── Name editing ──────────────────────────────────────────────────────────

  void _editConstraintName(Constraint c) {
    final ctrl = TextEditingController(text: c.parameters['customName'] as String? ?? '');
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Szabály neve'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: InputDecoration(
            hintText: c.displayName,
            hintStyle: const TextStyle(color: AppColors.textSecondary),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(onPressed: () {
            final name = ctrl.text.trim();
            setState(() => c.parameters['customName'] = name.isEmpty ? null : name);
            _saveConstraintsToDB();
            Navigator.pop(ctx);
          }, child: const Text('OK')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasContent = _constraintList.length > 0;

    return Stack(
      children: [
        Column(
          children: [
            // Constraint list or empty state
            Expanded(
              child: !hasContent
                  ? Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.tune, size: 40, color: AppColors.textSecondary.withOpacity(0.4)),
                          const SizedBox(height: 12),
                          const Text(
                            'Hozz létre szabályokat a\nbeosztás automatikus\noptimalizálásához',
                            textAlign: TextAlign.center,
                            style: TextStyle(color: AppColors.textSecondary, fontSize: 13, height: 1.5),
                          ),
                        ],
                      ),
                    )
                  : ValueListenableBuilder<String>(
                      valueListenable: _searchNotifier,
                      builder: (_, __, ___) {
                        final filtered = _filteredItems();
                        return Listener(
                          onPointerDown: (e) => _lastPointerPos = e.position,
                          onPointerMove: (e) => _updateConstraintDragState(e.position),
                          child: SingleChildScrollView(
                          padding: const EdgeInsets.fromLTRB(12, 70, 12, 100),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Constraint items — Stack + AnimatedPositioned for smooth reorder
                            // Section headers are sentinel values in filtered list
                            Builder(builder: (stackCtx) {
                              // Compute target positions from cached heights
                              double y = 0;
                              _targetTops.clear();
                              final positions = <int, double>{};
                              for (int i = 0; i < filtered.length; i++) {
                                final item = filtered[i];
                                final id = _itemId(item);
                                positions[i] = y;
                                _targetTops[id] = y;
                                final h = _measuredHeights[id] ?? (item is String ? 36.0 : 66.0);
                                y += h;
                              }
                              // Capture stack's global Y after layout
                              _scheduleHeightCheck();
                              WidgetsBinding.instance.addPostFrameCallback((_) {
                                final rb = stackCtx.findRenderObject() as RenderBox?;
                                if (rb != null && rb.attached) {
                                  _stackGlobalTop = rb.localToGlobal(Offset.zero).dy;
                                }
                              });
                              return SizedBox(
                                height: y,
                                child: Stack(
                                  clipBehavior: Clip.none,
                                  children: List.generate(filtered.length, (i) {
                                    final item = filtered[i];
                                    final id = _itemId(item);
                                    final Widget child;
                                    if (item == _kHardHeader || item == _kSoftHeader) {
                                      final label = item == _kHardHeader ? 'Rögzített szabályok' : 'Ajánlott szabályok';
                                      child = SizedBox(
                                        height: 36,
                                        child: Padding(
                                          padding: const EdgeInsets.only(left: 4, top: 16, bottom: 4),
                                          child: Text(label,
                                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600,
                                              color: AppColors.textSecondary)),
                                        ),
                                      );
                                    } else if (item is ConstraintGroup) {
                                      final idx = _constraintList.items.indexOf(item);
                                      child = _buildGroupCard(item, idx);
                                    } else {
                                      final c = item as Constraint;
                                      final idx = _constraintList.items.indexOf(item);
                                      child = _buildConstraintItem(c, idx);
                                    }
                                    return AnimatedPositioned(
                                      key: ValueKey('apos_$id'),
                                      duration: const Duration(milliseconds: 150),
                                      curve: Curves.easeInOut,
                                      left: 0,
                                      right: 0,
                                      top: positions[i]!,
                                      child: child,
                                    );
                                  }),
                                ),
                              );
                            }),
                          ],
                          ),
                        ));
                      },
                    ),
            ),

          ],
        ),

        // Top fade
        Positioned(top: -1, left: 0, right: 0,
            child: IgnorePointer(child: Container(height: 84,
              decoration: const BoxDecoration(gradient: LinearGradient(
                begin: Alignment.topCenter, end: Alignment.bottomCenter,
                colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
              ))))),
        // Bottom fade
        Positioned(bottom: 0, left: 0, right: 0,
            child: IgnorePointer(child: Container(height: 90,
              decoration: const BoxDecoration(gradient: LinearGradient(
                begin: Alignment.bottomCenter, end: Alignment.topCenter,
                colors: [Color(0xFFF5F5F5), Color(0x00F5F5F5)],
              ))))),

        // Search pill
        if (hasContent)
          Positioned(
            top: 13, left: 12, right: 12,
            child: _buildSearchPill(),
          ),

        // FAB - add constraint (hidden during solver run)
        if (_solverController.state == SolverState.idle)
          Positioned(
            right: 16,
            bottom: 16,
            child: _AddConstraintButton(onTap: () => _showConstraintWizard(context)),
          ),
      ],
    );
  }

  Widget _buildConstraintItem(Constraint c, int i) {
    final isDragging = _draggingId == c.id;
    final isHoverTarget = _hoveredTargetId == c.id && _draggingId != null && !isDragging;
    final isExpanded = _expandedIds.contains(c.id);
    final hasScope = !c.scope.isGlobal;

    final card = _ConstraintCard(
      key: _keyFor(c.id),
      constraint: c,
      highlighted: isHoverTarget,
      dragData: null,
      isExpanded: isExpanded && !isDragging,
      isPinned: c.isPinned,
      pinEnabled: true,
      onPinToggle: () {
        setState(() {
          c.isPinned = !c.isPinned;
          _constraintList.moveToSection(c);
        });
        _saveConstraintsToDB();
      },
      onExpandToggle: hasScope ? () => setState(() {
        if (isExpanded) _expandedIds.remove(c.id);
        else _expandedIds.add(c.id);
      }) : null,
      expandedContent: hasScope ? _buildScopePillsBox(c) : null,
      onToggleEnabled: () {
        setState(() => _constraintList.toggleEnabled(c.id));
        _saveConstraintsToDB();
      },
      onEdit: () => _editConstraint(c),
      onNameTap: () => _editConstraintName(c),
      onModeChanged: c.supportedModes.length > 1
          ? (mode) {
              setState(() => _constraintList.setMode(c.id, mode));
              _saveConstraintsToDB();
            }
          : null,
      onDelete: () {
        setState(() => _constraintList.remove(c.id));
        _saveConstraintsToDB();
      },
    );

    // If this card is being dragged, show invisible placeholder to hold the gap
    if (isDragging) {
      return Opacity(opacity: 0, child: card);
    }

    return LongPressDraggable<String>(
      key: ValueKey('drag_${c.id}'),
      data: c.id,
      delay: const Duration(milliseconds: 300),
      hapticFeedbackOnStart: true,
      onDragStarted: () {
        // Compute drag offset (pointer - card topLeft) like worker section
        final key = _cardKeys[c.id];
        if (key != null && key.currentContext != null) {
          final box = key.currentContext!.findRenderObject() as RenderBox?;
          if (box != null && box.hasSize && box.attached) {
            _dragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
          }
        }
        setState(() { _draggingId = c.id; _hoveredTargetId = null; _insertSlot = -1; });
      },
      onDragEnd: (_) => _onConstraintDragEnd(),
      onDraggableCanceled: (_, __) => _onConstraintDragEnd(),
      feedback: Material(
        type: MaterialType.transparency,
        child: Opacity(
          opacity: 0.88,
          child: SizedBox(
            width: MediaQuery.of(context).size.width - 24,
            child: _ConstraintCard(
              constraint: c,
              highlighted: false,
              onToggleEnabled: () {},
              onEdit: () {},
              onDelete: () {},
              noMargin: true,
            ),
          ),
        ),
      ),
      childWhenDragging: Opacity(opacity: 0, child: card),
      child: card,
    );
  }

  // ── Search pill ───────────────────────────────────────────────────────────

  Widget _buildSearchPill() {
    final hasFilter = _scopeFilters.isNotEmpty || _searchText.isNotEmpty;
    return AnimatedContainer(
      duration: const Duration(milliseconds: 200),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(30),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 8, offset: Offset(0, 2))],
        border: hasFilter
            ? Border.all(color: const Color(0xFF2ECDC4), width: 1.5)
            : Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Row(children: [
        const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
        const SizedBox(width: 8),
        Expanded(
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(children: [
              // Multi scope filter pills — same style as in constraint card boxes
              ..._scopeFilters.asMap().entries.map((e) {
                final i = e.key;
                final f = e.value;
                final color = _scopeEntityColor(f.$1, f.$2);
                final name = _scopeTargetName(f.$1, f.$2);
                return Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(8, 4, 4, 4),
                    decoration: BoxDecoration(
                      color: color,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(name, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white)),
                      const SizedBox(width: 4),
                      GestureDetector(
                        onTap: () => _removeScopeFilterAt(i),
                        child: const Icon(Icons.close, size: 12, color: Colors.white70),
                      ),
                    ]),
                  ),
                );
              }),
              IntrinsicWidth(
                child: TextField(
                  controller: _searchCtrl,
                  style: const TextStyle(fontSize: 13),
                  cursorOpacityAnimates: false,
                  decoration: InputDecoration(
                    hintText: _scopeFilters.isEmpty ? 'Keresés...' : '',
                    hintStyle: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                    border: InputBorder.none,
                    isDense: true,
                    contentPadding: EdgeInsets.zero,
                  ),
                  onChanged: (v) {
                    _searchDebounce?.cancel();
                    _searchDebounce = Timer(
                      const Duration(milliseconds: 150),
                      () => _searchText = v,
                    );
                  },
                ),
              ),
            ]),
          ),
        ),
        if (hasFilter) ...[
          const SizedBox(width: 8),
          GestureDetector(onTap: _clearFilters, child: const Icon(Icons.close, size: 18, color: AppColors.textSecondary)),
        ],
      ]),
    );
  }

  // ── Scope pills (expanded area) ──────────────────────────────────────────

  Color _scopeEntityColor(ScopeType type, String id) {
    final db = AppDatabase.instance;
    return switch (type) {
      ScopeType.perWorker => () {
        final w = db.getWorkerById(id);
        return w != null ? getWorkerGradient(w.colorSlot).first : Colors.grey;
      }(),
      ScopeType.perShift => () {
        final s = db.getShiftById(id);
        return s != null ? getShiftColor(s.colorSlot) : Colors.grey;
      }(),
      ScopeType.perRole => () {
        final r = db.getRoleById(id);
        return r != null ? getRoleColor(r.colorSlot) : Colors.grey;
      }(),
      ScopeType.perSkill => () {
        final s = db.getSkillById(id);
        return s != null ? getSkillColor(s.colorSlot) : Colors.grey;
      }(),
      ScopeType.perTag => () {
        final t = db.getTagById(id);
        return t != null ? getTagGradient(t.colorSlot).first : Colors.grey;
      }(),
      _ => Colors.grey,
    };
  }

  static const _scopeTypeLabel = {
    ScopeType.perWorker: 'Worker',
    ScopeType.perShift: 'Műszak',
    ScopeType.perSkill: 'Skill',
    ScopeType.perRole: 'Role',
    ScopeType.perTeam: 'Team',
    ScopeType.perTag: 'Tag',
    ScopeType.perDayType: 'Nap',
  };

  Widget _buildScopePillsBox(Constraint c) {
    if (c.scope.isGlobal) return const SizedBox.shrink();

    final sections = <Widget>[];
    for (final entry in c.scope.scopes.entries) {
      final type = entry.key;
      if (type == ScopeType.global || entry.value.isEmpty) continue;

      final label = _scopeTypeLabel[type] ?? type.name;
      final pills = entry.value.map((id) {
        final name = _scopeTargetName(type, id);
        final pillColor = _scopeEntityColor(type, id);
        final isFiltered = _scopeFilters.any((f) => f.$1 == type && f.$2 == id);
        return GestureDetector(
          onTap: () => _toggleScopeFilter(type, id),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: pillColor,
              borderRadius: BorderRadius.circular(12),
              border: isFiltered ? Border.all(color: Colors.white, width: 2) : null,
            ),
            child: Text(name, style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: Colors.white)),
          ),
        );
      }).toList();

      sections.add(Padding(
        padding: EdgeInsets.only(top: sections.isEmpty ? 6 : 4),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
            const SizedBox(height: 3),
            Wrap(spacing: 6, runSpacing: 4, children: pills),
          ],
        ),
      ));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: sections,
    );
  }


  void _startSolver() {
    // Save original assignments for reject/rollback
    _SolverGlobals.saveOriginalAssignments();

    final now = DateTime.now();
    final monthKey = '${now.year}-${now.month.toString().padLeft(2, '0')}';

    // Csak engedélyezett constraint-ek
    final constraintConfigs = _constraintList.allEnabled.map((c) => ConstraintConfig(
      typeKey: c.typeKey,
      id: c.id,
      positionIndex: c.positionIndex,
      sliderBoost: 0.0,
      scope: {'type': c.scope.type.name, 'targetIds': c.scope.targetIds?.toList()},
      parameters: c.parameters,
    )).toList();

    // SolverInput felépítése
    final config = AppDatabase.instance.solverConfig.copyWith(targetMonth: monthKey);
    final input = SolutionConverter.buildInput(
      monthKey: monthKey,
      config: config,
      constraints: constraintConfigs,
    );

    // Controller config frissítés és indítás
    _solverController.updateConfig(config);
    _solverController.start(input);
  }

  void _showConstraintWizard(BuildContext context) async {
    final constraint = await ConstraintWizardScreen.show(context);
    if (constraint != null && mounted) {
      setState(() => _constraintList.add(constraint));
      _saveConstraintsToDB();
    }
  }

  int _countChanges() {
    int count = 0;
    final original = _SolverGlobals.originalAssignments;
    final db = AppDatabase.instance;
    for (final entry in original.entries) {
      final schedule = db.getDaySchedule(entry.key);
      if (schedule == null) continue;
      for (final col in schedule.columns) {
        final origWorker = entry.value[col.id];
        if (origWorker != col.assignedWorkerId) count++;
      }
    }
    return count;
  }

  void _showGroupDialog() {
    // Checkbox selection: pick 2+ constraints to group
    final selected = <int>{};
    showDialog(
      context: context,
      builder: (ctx) {
        return StatefulBuilder(builder: (ctx, setDialogState) {
          final items = _constraintList.items;
          return AlertDialog(backgroundColor: Colors.white,
            title: const Text('Csoport létrehozás', style: TextStyle(fontSize: 16)),
            content: SizedBox(
              width: double.maxFinite,
              child: ListView.builder(
                shrinkWrap: true,
                itemCount: items.length,
                itemBuilder: (_, i) {
                  final item = items[i];
                  final isGroup = item is ConstraintGroup;
                  final label = isGroup
                      ? '📁 ${(item as ConstraintGroup).name} (${item.members.length})'
                      : (item as Constraint).displayName;
                  return CheckboxListTile(
                    dense: true,
                    title: Text(label, style: const TextStyle(fontSize: 13)),
                    value: selected.contains(i),
                    activeColor: const Color(0xFF6C63FF),
                    onChanged: (v) => setDialogState(() {
                      if (v == true) selected.add(i); else selected.remove(i);
                    }),
                  );
                },
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(ctx),
                child: const Text('Mégse'),
              ),
              ElevatedButton(
                onPressed: selected.length >= 2 ? () {
                  final indices = selected.toList()..sort();
                  setState(() {
                    _constraintList.createGroup('Csoport', indices.first, indices.last);
                  });
                  _saveConstraintsToDB();
                  Navigator.pop(ctx);
                } : null,
                style: ElevatedButton.styleFrom(backgroundColor: const Color(0xFF6C63FF)),
                child: const Text('Csoportosítás', style: TextStyle(color: Colors.white)),
              ),
            ],
          );
        });
      },
    );
  }

  void _showCreateGroupDialog(int indexA, int indexB) {
    final nameCtrl = TextEditingController();
    int colorSlot = 9; // default: Indigó
    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Új csoport', style: TextStyle(fontSize: 16)),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
              controller: nameCtrl,
              decoration: InputDecoration(
                hintText: 'Csoport neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(width: 260, child: Wrap(
              spacing: 6, runSpacing: 6,
              children: getAllConstraintColorSlots().map((s) {
                final slot = s['slot'] as int;
                final colors = getConstraintGradient(slot);
                final selected = colorSlot == slot;
                return GestureDetector(
                  onTap: () => ss(() => colorSlot = slot),
                  child: Container(
                    width: 32, height: 32,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                      border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                    ),
                    child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                  ),
                );
              }).toList(),
            )),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
            TextButton(
              onPressed: () {
                final name = nameCtrl.text.trim().isEmpty ? 'Csoport' : nameCtrl.text.trim();
                setState(() => _constraintList.createGroup(name, indexA, indexB, colorSlot: colorSlot));
                _saveConstraintsToDB();
                Navigator.pop(ctx);
              },
              child: const Text('Létrehozás'),
            ),
          ],
        ),
      ),
    );
  }

  void _showEditGroupDialog(ConstraintGroup group) {
    final nameCtrl = TextEditingController(text: group.name);
    int colorSlot = group.colorSlot;
    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, ss) => AlertDialog(backgroundColor: Colors.white,
          title: const Text('Csoport szerkesztése', style: TextStyle(fontSize: 16)),
          content: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
              controller: nameCtrl,
              decoration: InputDecoration(
                hintText: 'Csoport neve',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(100)),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(width: 260, child: Wrap(
              spacing: 6, runSpacing: 6,
              children: getAllConstraintColorSlots().map((s) {
                final slot = s['slot'] as int;
                final colors = getConstraintGradient(slot);
                final selected = colorSlot == slot;
                return GestureDetector(
                  onTap: () => ss(() => colorSlot = slot),
                  child: Container(
                    width: 32, height: 32,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: LinearGradient(colors: colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                      border: selected ? Border.all(color: Colors.black, width: 2.5) : null,
                    ),
                    child: selected ? const Icon(Icons.check, size: 16, color: Colors.white) : null,
                  ),
                );
              }).toList(),
            )),
          ]),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
            TextButton(
              onPressed: () {
                setState(() {
                  group.name = nameCtrl.text.trim().isEmpty ? 'Csoport' : nameCtrl.text.trim();
                  group.colorSlot = colorSlot;
                });
                _saveConstraintsToDB();
                Navigator.pop(ctx);
              },
              child: const Text('Mentés'),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildGroupCard(ConstraintGroup group, int groupIndex) {
    final isDragging = _draggingId == group.id;
    final isHoverTarget = _hoveredTargetId == group.id && _draggingId != null && !isDragging;
    final groupWidget = _buildGroupContainer(group, isHoverTarget);
    final keyed = KeyedSubtree(key: _keyFor(group.id), child: groupWidget);

    // When group is being dragged, keep invisible placeholder for sizing
    if (isDragging) {
      return Opacity(opacity: 0, child: keyed);
    }
    return keyed;
  }

  Widget _buildGroupContainer(ConstraintGroup group, bool highlighted) {
    final groupColor = getConstraintColorA(group.colorSlot);
    final isGroupExpanded = _expandedIds.contains(group.id);

    final headerContent = ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 54), // match constraint card height (66 - 6 margin - 6 border ≈ 54)
      child: Padding(
      padding: const EdgeInsets.fromLTRB(4, 8, 8, 8),
      child: Row(
        children: [
          // Pin icon for group — 40x40 tap target
          GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: () {
              setState(() {
                group.isPinned = !group.isPinned;
                _constraintList.moveToSection(group);
              });
              _saveConstraintsToDB();
            },
            child: SizedBox(
              width: 36, height: 36,
              child: Center(child: Icon(
                LucideIcons.pin, size: 14,
                color: group.isPinned
                    ? const Color(0xFFE53935)
                    : const Color(0xFFBBBBBB),
              )),
            ),
          ),
          const Padding(
            padding: EdgeInsets.all(8),
            child: Icon(Icons.drag_indicator, size: 16, color: Color(0xFFCCCCCC)),
          ),
          Icon(
            isGroupExpanded ? LucideIcons.folderOpen : LucideIcons.folder,
            size: 16, color: groupColor,
          ),
          const SizedBox(width: 4),
          Icon(LucideIcons.zap, size: 14, color: groupColor),
          const SizedBox(width: 6),
          Expanded(child: Text(group.name, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: groupColor))),
          Text('${group.members.length} fő', style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
          const SizedBox(width: 8),
          GestureDetector(
            onTap: () => _showEditGroupDialog(group),
            child: Icon(Icons.edit_outlined, size: 14, color: Colors.grey.shade400),
          ),
          const SizedBox(width: 8),
          GestureDetector(
            onTap: () {
              setState(() {
                while (group.members.isNotEmpty) {
                  _constraintList.removeFromGroup(group.id, group.members.first.id);
                }
              });
              _saveConstraintsToDB();
            },
            child: const Icon(Icons.delete_outline, size: 14, color: Color(0xFFFF6B6B)),
          ),
        ],
      ),
    ),
    );

    return AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        margin: const EdgeInsets.only(bottom: 6),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(highlighted ? 12 : 12),
          border: highlighted
              ? Border.all(color: const Color(0xFF2ECDC4), width: 2.5)
              : Border.all(color: groupColor.withOpacity(0.25)),
          color: groupColor.withOpacity(0.10),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
          // Group header — LongPressDraggable for group drag
          LongPressDraggable<String>(
            data: group.id,
            delay: const Duration(milliseconds: 300),
            hapticFeedbackOnStart: true,
            onDragStarted: () {
              final key = _cardKeys[group.id];
              if (key != null && key.currentContext != null) {
                final box = key.currentContext!.findRenderObject() as RenderBox?;
                if (box != null && box.hasSize && box.attached) {
                  _dragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
                }
              }
              // Cooldown: don't let _scheduleHeightCheck override predicted
              // height during AnimatedSize collapse — prevents oscillation.
              _heightCheckCooldownUntil = DateTime.now().millisecondsSinceEpoch + 250;
              setState(() {
                _draggingId = group.id;
                _hoveredTargetId = null;
                _insertSlot = -1;
                _expandedIds.remove(group.id);
                _measuredHeights[group.id] = 66;
              });
            },
            onDragEnd: (_) => _onConstraintDragEnd(),
            onDraggableCanceled: (_, __) => _onConstraintDragEnd(),
            feedback: Material(
              type: MaterialType.transparency,
              child: Opacity(
                opacity: 0.88,
                child: SizedBox(
                  width: MediaQuery.of(context).size.width - 24,
                  child: Container(
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: groupColor.withOpacity(0.25)),
                      color: groupColor.withOpacity(0.10),
                    ),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(minHeight: 54),
                      child: Padding(
                      padding: const EdgeInsets.fromLTRB(4, 8, 8, 8),
                      child: Row(children: [
                        const Padding(
                          padding: EdgeInsets.all(8),
                          child: Icon(Icons.drag_indicator, size: 16, color: Color(0xFFCCCCCC)),
                        ),
                        Icon(LucideIcons.folder, size: 16, color: groupColor),
                        const SizedBox(width: 4),
                        Icon(LucideIcons.zap, size: 14, color: groupColor),
                        const SizedBox(width: 6),
                        Expanded(child: Text(group.name, style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: groupColor, decoration: TextDecoration.none))),
                        Text('${group.members.length} fő', style: const TextStyle(fontSize: 10, color: AppColors.textSecondary, decoration: TextDecoration.none)),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
            ),
            child: GestureDetector(
              onTap: () {
                _heightCheckCooldownUntil = DateTime.now().millisecondsSinceEpoch + 250;
                final oldH = _measuredHeights[group.id];
                if (isGroupExpanded) {
                  _measuredHeights[group.id] = 66;
                } else {
                  final memberCount = group.members.length;
                  final placeholderCount = (_placeholderGroupId == group.id && _draggedMemberPlaceholder != null) ? 1 : 0;
                  _measuredHeights[group.id] = 66.0 + (memberCount + placeholderCount) * 66 + 2;
                }
                DebugConsole.log('GROUP tap ${isGroupExpanded ? "CLOSE" : "OPEN"} h:${oldH?.round()}→${_measuredHeights[group.id]?.round()} cooldown=250ms');
                setState(() {
                  if (isGroupExpanded) _expandedIds.remove(group.id);
                  else _expandedIds.add(group.id);
                });
              },
              child: headerContent,
            ),
          ),
          // Member cards — AnimatedSize for smooth collapse on drag
          AnimatedSize(
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeInOut,
            clipBehavior: Clip.antiAlias,
            child: isGroupExpanded
                ? Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      ...group.members.asMap().entries.map((entry) {
                        final c = entry.value;
                        final isMemberDragging = _draggingId == c.id;

                        final memberCard = Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 4),
                          child: _ConstraintCard(
                            key: _keyFor(c.id),
                            constraint: c,
                            highlighted: false,
                            pinEnabled: false,
                            onToggleEnabled: () {
                              setState(() => _constraintList.toggleEnabled(c.id));
                              _saveConstraintsToDB();
                            },
                            onEdit: () => _editConstraint(c),
                            onNameTap: () => _editConstraintName(c),
                            onModeChanged: c.supportedModes.length > 1
                                ? (mode) {
                                    setState(() => _constraintList.setMode(c.id, mode));
                                    _saveConstraintsToDB();
                                  }
                                : null,
                            onDelete: () {
                              setState(() => _constraintList.remove(c.id));
                              _saveConstraintsToDB();
                            },
                          ),
                        );

                        if (isMemberDragging) {
                          return Opacity(opacity: 0, child: memberCard);
                        }

                        return LongPressDraggable<String>(
                          key: ValueKey('drag_member_${c.id}'),
                          data: c.id,
                          delay: const Duration(milliseconds: 300),
                          hapticFeedbackOnStart: true,
                          onDragStarted: () {
                            final key = _cardKeys[c.id];
                            if (key != null && key.currentContext != null) {
                              final box = key.currentContext!.findRenderObject() as RenderBox?;
                              if (box != null && box.hasSize && box.attached) {
                                _dragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
                              }
                            }
                            setState(() {
                              _draggedMemberPlaceholder = c;
                              _placeholderGroupId = group.id;
                              _constraintList.removeFromGroup(group.id, c.id, autoDissolve: false);
                              _draggingId = c.id;
                              _hoveredTargetId = null;
                              _insertSlot = -1;
                            });
                          },
                          onDragEnd: (_) => _onConstraintDragEnd(),
                          onDraggableCanceled: (_, __) => _onConstraintDragEnd(),
                          feedback: Material(
                            type: MaterialType.transparency,
                            child: Opacity(
                              opacity: 0.88,
                              child: SizedBox(
                                width: MediaQuery.of(context).size.width - 24,
                                child: _ConstraintCard(
                                  constraint: c,
                                  highlighted: false,
                                  onToggleEnabled: () {},
                                  onEdit: () {},
                                  onDelete: () {},
                                  noMargin: true,
                                ),
                              ),
                            ),
                          ),
                          childWhenDragging: Opacity(opacity: 0, child: memberCard),
                          child: memberCard,
                        );
                      }),
                      // Dimmed placeholder for member being dragged out
                      if (_placeholderGroupId == group.id && _draggedMemberPlaceholder != null)
                        Opacity(
                          opacity: 0.3,
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 4),
                            child: _ConstraintCard(
                              constraint: _draggedMemberPlaceholder!,
                              highlighted: false,
                              onToggleEnabled: () {},
                              onEdit: () {},
                              onDelete: () {},
                            ),
                          ),
                        ),
                    ],
                  )
                : const SizedBox.shrink(),
          ),
        ],
      ),
    );
  }

  void _editConstraint(Constraint existing) async {
    final updated = await ConstraintWizardScreen.edit(context, existing);
    if (updated != null && mounted) {
      setState(() {
        _constraintList.remove(existing.id);
        _constraintList.add(updated);
        // Restore original position
        updated.positionIndex = existing.positionIndex;
      });
      _saveConstraintsToDB();
    }
  }
}

class _ConstraintCard extends StatelessWidget {
  final Constraint constraint;
  final VoidCallback onDelete;
  final VoidCallback onToggleEnabled;
  final VoidCallback onEdit;
  final VoidCallback? onNameTap;
  final VoidCallback? onExpandToggle;
  final bool isExpanded;
  final ValueChanged<ConstraintMode>? onModeChanged;
  final bool noMargin;
  final bool highlighted;
  final String? dragData;
  final Widget? expandedContent;
  final VoidCallback? onPinToggle;
  final bool isPinned;
  final bool pinEnabled;

  const _ConstraintCard({
    super.key,
    required this.constraint,
    required this.onDelete,
    required this.onToggleEnabled,
    required this.onEdit,
    this.onNameTap,
    this.onExpandToggle,
    this.isExpanded = false,
    this.onModeChanged,
    this.noMargin = false,
    this.highlighted = false,
    this.dragData,
    this.expandedContent,
    this.onPinToggle,
    this.isPinned = false,
    this.pinEnabled = true,
  });

  @override
  Widget build(BuildContext context) {
    final modeColor = switch (constraint.mode) {
      ConstraintMode.penalty => const Color(0xFFFF6B6B),
      ConstraintMode.reward => const Color(0xFF4CAF50),
      ConstraintMode.dual => const Color(0xFF6C63FF),
    };
    final modeIcon = switch (constraint.mode) {
      ConstraintMode.penalty => Icons.remove_circle_outline,
      ConstraintMode.reward => Icons.add_circle_outline,
      ConstraintMode.dual => Icons.swap_vert,
    };
    final modeLabel = switch (constraint.mode) {
      ConstraintMode.penalty => 'Büntetés',
      ConstraintMode.reward => 'Jutalom',
      ConstraintMode.dual => 'Mindkettő',
    };

    return Opacity(
      opacity: constraint.enabled ? 1.0 : 0.45,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 120),
        margin: noMargin ? EdgeInsets.zero : const EdgeInsets.only(bottom: 6),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(highlighted ? 12 : 10),
          border: highlighted
              ? Border.all(color: const Color(0xFF2ECDC4), width: 2.5)
              : null,
          boxShadow: const [
            BoxShadow(
              color: Color(0x14000000),
              offset: Offset(0, 1),
              blurRadius: 3,
            ),
          ],
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 6, 4, 6),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
            children: [
              // Pin icon — 40x40 tap target for reliable touch
              if (pinEnabled)
                GestureDetector(
                  behavior: HitTestBehavior.opaque,
                  onTap: onPinToggle,
                  child: SizedBox(
                    width: 40, height: 40,
                    child: Center(child: Icon(
                      LucideIcons.pin, size: 16,
                      color: isPinned ? const Color(0xFFE53935) : const Color(0xFFBBBBBB),
                    )),
                  ),
                )
              else
                SizedBox(
                  width: 40, height: 40,
                  child: Center(child: Icon(LucideIcons.pin, size: 16, color: Colors.grey.shade300)),
                ),
              // Drag handle — LongPressDraggable (works with ListView scroll)
              if (dragData != null)
                LongPressDraggable<String>(
                  data: dragData!,
                  delay: const Duration(milliseconds: 200),
                  hapticFeedbackOnStart: true,
                  feedback: Material(
                    type: MaterialType.transparency,
                    child: Opacity(
                      opacity: 0.88,
                      child: SizedBox(
                        width: 280,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          child: Text(
                            constraint.parameters['customName'] as String? ?? constraint.displayName,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, decoration: TextDecoration.none, color: Color(0xFF333333)),
                          ),
                        ),
                      ),
                    ),
                  ),
                  childWhenDragging: Opacity(
                    opacity: 0,
                    child: Padding(
                      padding: const EdgeInsets.all(8),
                      child: Icon(Icons.drag_indicator, size: 18, color: Colors.grey.shade300),
                    ),
                  ),
                  child: const Padding(
                    padding: EdgeInsets.all(8),
                    child: Icon(Icons.drag_indicator, size: 18, color: Color(0xFFCCCCCC)),
                  ),
                )
              else
                const Padding(
                  padding: EdgeInsets.all(8),
                  child: Icon(Icons.drag_indicator, size: 18, color: Color(0xFFCCCCCC)),
                ),
              // Name + type + mode
              Expanded(
                child: GestureDetector(
                  onLongPress: onNameTap,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (constraint.parameters['customName'] != null &&
                          (constraint.parameters['customName'] as String).isNotEmpty) ...[
                        Text(
                          constraint.parameters['customName'] as String,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                          maxLines: 1, overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          constraint.displayName,
                          style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
                        ),
                      ] else
                        Text(
                          constraint.displayName,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
                        ),
                      const SizedBox(height: 2),
                      Row(
                        children: [
                          Icon(modeIcon, size: 12, color: modeColor),
                          const SizedBox(width: 3),
                          Text(modeLabel, style: TextStyle(fontSize: 9, color: modeColor)),
                          const SizedBox(width: 8),
                          Text(
                            'W: ${constraint.positionWeight.toStringAsFixed(0)}',
                            style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
                          ),
                        ],
                      ),
                      // Scope pills inline (under name, same column)
                      if (isExpanded && expandedContent != null)
                        expandedContent!,
                    ],
                  ),
                ),
              ),
              // Enable/disable toggle (gradient track)
              GestureDetector(
                onTap: onToggleEnabled,
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 150),
                  width: 28,
                  height: 16,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    gradient: constraint.enabled
                        ? const LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)])
                        : null,
                    color: constraint.enabled ? null : const Color(0xFFD0D0D0),
                  ),
                  child: AnimatedAlign(
                    duration: const Duration(milliseconds: 150),
                    alignment: constraint.enabled ? Alignment.centerRight : Alignment.centerLeft,
                    child: Container(
                      width: 12, height: 12,
                      margin: const EdgeInsets.symmetric(horizontal: 2),
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        color: Colors.white,
                      ),
                    ),
                  ),
                ),
              ),
              // Edit
              IconButton(
                icon: Icon(Icons.edit_outlined, size: 14, color: Colors.grey.shade400),
                onPressed: onEdit,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
              ),
              // Delete
              IconButton(
                icon: const Icon(Icons.delete_outline, size: 14, color: Color(0xFFFF6B6B)),
                onPressed: onDelete,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
              ),
              // Chevron — always takes space for consistent layout
              GestureDetector(
                onTap: onExpandToggle,
                child: Padding(
                  padding: const EdgeInsets.all(4),
                  child: onExpandToggle != null
                      ? AnimatedRotation(
                          turns: isExpanded ? 0.5 : 0.0,
                          duration: const Duration(milliseconds: 150),
                          child: const Icon(Icons.expand_more, size: 18, color: AppColors.textSecondary),
                        )
                      : const SizedBox(width: 18, height: 18),
                ),
              ),
            ],
          ),  // Row
            ],
          ),  // Column
        ),    // Padding
      ),      // AnimatedContainer
    );        // Opacity
  }
}

// ─── Animated add-constraint FAB (same style as add-worker) ─────────────────
class _AddConstraintButton extends StatefulWidget {
  final VoidCallback onTap;
  const _AddConstraintButton({required this.onTap});
  @override
  State<_AddConstraintButton> createState() => _AddConstraintButtonState();
}

class _AddConstraintButtonState extends State<_AddConstraintButton>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 1600))..repeat();
  }

  @override
  void dispose() { _ctrl.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: widget.onTap,
      child: Container(
        width: 54, height: 54,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [BoxShadow(color: Color(0x33000000), blurRadius: 8, offset: Offset(0, 3))],
        ),
        clipBehavior: Clip.antiAlias,
        child: Stack(alignment: Alignment.center, children: [
          AnimatedBuilder(
            animation: _ctrl,
            builder: (_, __) => Transform.rotate(
              angle: _ctrl.value * 2 * 3.14159,
              child: Transform.scale(scale: 1.5,
                child: Container(decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                    begin: Alignment.topLeft, end: Alignment.bottomRight,
                  ),
                )),
              ),
            ),
          ),
          const Icon(Icons.add, size: 30, color: Colors.white),
        ]),
      ),
    );
  }
}

