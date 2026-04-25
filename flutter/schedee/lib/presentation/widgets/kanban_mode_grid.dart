import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/worker.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/column_color_resolver.dart';
import '../../core/utils/drag_state.dart';
import 'month_nav_bar.dart';

// ── Layout constants ───────────────────────────────────────────────────────────
const double _kDayColW  = 48.0;
const double _kColW     = 156.0;
const double _kRowH     = 118.0;
const double _kHdrH     = 44.0;
const double _kCellPad  = 2.0;

const List<String> _kMonths = [
  '', 'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];
const List<String> _kWd = ['', 'H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

// ── Data types ─────────────────────────────────────────────────────────────────

/// One X-axis column in the Kanban grid.
/// [unitId] is the shift/role/skill entity id, or null for orphan ("Egyedi").
class _KanbanCol {
  final String? unitId;
  final String name;
  final Color unitColor;
  final String entityType; // "shift" | "role" | "skill" | "orphan"
  final IconData icon;
  const _KanbanCol({
    this.unitId,
    required this.name,
    required this.unitColor,
    required this.entityType,
    this.icon = Icons.dashboard_outlined,
  });
}

/// One instance = a group of ScheduleColumns from the same drop event.
class _Instance {
  final int sourceDropIndex;
  final List<ScheduleColumn> slots;
  const _Instance({required this.sourceDropIndex, required this.slots});
  int get filledCount => slots.where((s) => s.assignedWorkerId != null).length;
  int get totalCount => slots.length;
}

// ── Main widget ────────────────────────────────────────────────────────────────

class KanbanModeGrid extends StatefulWidget {
  final int refreshToken;
  const KanbanModeGrid({super.key, this.refreshToken = 0});

  @override
  State<KanbanModeGrid> createState() => _KanbanModeGridState();
}

class _KanbanModeGridState extends State<KanbanModeGrid> {
  late ValueNotifier<(int, int)> _monthVal;

  // Scroll controllers — 4-quadrant sync
  final _vertDayCtrl  = ScrollController();
  final _vertBodyCtrl = ScrollController();
  final _horizHdrCtrl = ScrollController();
  final _horizBodyCtrl = ScrollController();
  bool _syncV = false, _syncH = false;

  // Per-card selected instance tab. Key = "dateKey|unitId" or "dateKey|_orphan"
  final Map<String, int> _selectedTab = {};

  // Worker drag state — track which worker is being dragged
  String? _draggingWorkerId;

  // Slot paging state — key: "dateKey|unitId|instanceIdx", value: page index
  final Map<String, int> _slotPage = {};
  static const int _kSlotsPerPage = 3;

  /// Check if a kanban column has any slot compatible with the dragged worker.
  bool _isColumnCompatibleWithDrag(_KanbanCol col) {
    if (_draggingWorkerId == null) return true;
    final db = AppDatabase.instance;
    final worker = db.getWorkerById(_draggingWorkerId!);
    if (worker == null) return true;
    if (col.unitId == null) return false; // orphan column hidden during drag
    if (worker.competencyIds.isEmpty) return false; // no competencies = can't go anywhere

    // Collect all skill IDs belonging to this unit from the menu hierarchy
    final items = buildMenuItems(db);
    final unitIds = <String>{col.unitId!};
    // Expand: find all children recursively
    bool changed = true;
    while (changed) {
      changed = false;
      for (final item in items) {
        if (item.parentId != null && unitIds.contains(item.parentId) && !unitIds.contains(item.id)) {
          unitIds.add(item.id);
          changed = true;
        }
      }
    }
    final skillIds = <String>{};
    for (final item in items) {
      if (unitIds.contains(item.id) && item.type == MenuItemType.skill) {
        skillIds.add(item.id);
      }
    }

    if (skillIds.isEmpty) return true;
    return skillIds.any((id) => worker.competencyIds.contains(id));
  }

  // Top-level unit IDs (recomputed every build via _computeColumns).
  // Uses the centralized getTopLevelUnitIds from menu_item_watcher.
  Set<String> _topLevelIds = {};

  @override
  void initState() {
    super.initState();
    _monthVal = ValueNotifier((DateTime.now().year, DateTime.now().month));
    _vertBodyCtrl.addListener(_syncVert);
    _horizBodyCtrl.addListener(_syncHoriz);
  }

  @override
  void dispose() {
    _vertDayCtrl.dispose();
    _vertBodyCtrl.dispose();
    _horizHdrCtrl.dispose();
    _horizBodyCtrl.dispose();
    _monthVal.dispose();
    super.dispose();
  }

  // ── Scroll sync ──────────────────────────────────────────────────────────────
  void _syncVert() {
    if (_syncV) return;
    _syncV = true;
    if (_vertDayCtrl.hasClients) _vertDayCtrl.jumpTo(_vertBodyCtrl.offset);
    _syncV = false;
  }

  void _syncHoriz() {
    if (_syncH) return;
    _syncH = true;
    if (_horizHdrCtrl.hasClients) _horizHdrCtrl.jumpTo(_horizBodyCtrl.offset);
    _syncH = false;
  }

  // ── Month nav ────────────────────────────────────────────────────────────────
  void _prevMonth() {
    final d = DateTime(_monthVal.value.$1, _monthVal.value.$2 - 1);
    _monthVal.value = (d.year, d.month);
  }

  void _nextMonth() {
    final d = DateTime(_monthVal.value.$1, _monthVal.value.$2 + 1);
    _monthVal.value = (d.year, d.month);
  }

  String _dk(int y, int m, int d) =>
      '${y.toString().padLeft(4, '0')}-${m.toString().padLeft(2, '0')}-${d.toString().padLeft(2, '0')}';

  // ── Data computation ─────────────────────────────────────────────────────────

  /// Visible X-axis columns: ALL top-level units from the DB hierarchy.
  /// Top-level = depth 0 in buildMenuItems: shifts, roles not in shifts,
  /// skills not in any role or shift. Plus "Egyedi" for orphan columns.
  List<_KanbanCol> _computeColumns(int year, int month) {
    final db = AppDatabase.instance;
    final items = buildMenuItems(db);
    final result = <_KanbanCol>[];

    for (final item in items) {
      if (item.depth != 0) continue;
      result.add(_KanbanCol(
        unitId: item.id,
        name: item.name,
        unitColor: item.color,
        icon: item.icon,
        entityType: item.type == MenuItemType.shift
            ? 'shift'
            : item.type == MenuItemType.role
                ? 'role'
                : 'skill',
      ));
    }

    // Cache top-level IDs for orphan matching in _getInstances
    _topLevelIds = getTopLevelUnitIds(db);

    // Orphan detection: columns whose resolved unitId doesn't match any top-level unit
    final prefix =
        '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-';
    bool hasOrphans = false;
    for (final entry in db.allDaySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      for (final col in entry.value.columns) {
        final uid = getColumnUnitId(entry.value, col);
        if (uid == null || !_topLevelIds.contains(uid)) {
          hasOrphans = true;
          break;
        }
      }
      if (hasOrphans) break;
    }

    if (hasOrphans) {
      result.add(const _KanbanCol(
        name: 'Egyedi',
        unitColor: Color(0xFF94a3b8),
        entityType: 'orphan',
        icon: Icons.tune,
      ));
    }

    return result;
  }

  /// Instances for a specific cell (day × unit column).
  List<_Instance> _getInstances(String dateKey, _KanbanCol col) {
    final db = AppDatabase.instance;
    final schedule = db.getDaySchedule(dateKey);
    if (schedule == null) return [];
    // Use centralized filtered columns — no empty columns
    final cols = db.getDayColumns(dateKey);

    if (col.unitId == null) {
      // Egyedi (orphan): columns whose unitId is null or not a top-level unit
      int idx = 0;
      return cols
          .where((c) {
            final uid = getColumnUnitId(schedule, c);
            return uid == null || !_topLevelIds.contains(uid);
          })
          .map((c) => _Instance(sourceDropIndex: idx++, slots: [c]))
          .toList();
    }

    // Find all columns belonging to this unit
    final unitColumns = <ScheduleColumn>[];
    for (final c in cols) {
      final colUnit = getColumnUnitId(schedule, c);
      if (colUnit == col.unitId) {
        unitColumns.add(c);
      }
    }

    // Group by sourceDropIndex → each group = one instance
    final byDrop = <int, List<ScheduleColumn>>{};
    for (final c in unitColumns) {
      byDrop.putIfAbsent(c.sourceDropIndex, () => []).add(c);
    }

    return byDrop.entries
        .map((e) => _Instance(sourceDropIndex: e.key, slots: e.value))
        .toList()
      ..sort((a, b) => a.sourceDropIndex.compareTo(b.sourceDropIndex));
  }

  String _cellKey(String dateKey, _KanbanCol col) =>
      '$dateKey|${col.unitId ?? '_orphan'}';

  // ── Actions ──────────────────────────────────────────────────────────────────

  void _activateCell(String dateKey, _KanbanCol col) {
    if (col.unitId == null) return;
    AppDatabase.instance.addUnitToDaySchedule(dateKey, col.unitId!);
  }

  void _addInstance(String dateKey, _KanbanCol col) {
    if (col.unitId == null) return;
    AppDatabase.instance.addUnitToDaySchedule(dateKey, col.unitId!);
  }

  void _deactivateInstance(String dateKey, _KanbanCol col, _Instance inst) {
    final hasWorkers = inst.slots.any((s) => s.assignedWorkerId != null);
    if (hasWorkers) {
      showDialog(
        context: context,
        builder: (_) => AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text('Törlés', style: TextStyle(fontSize: 16)),
          content: const Text(
            'Biztosan törlöd? A worker beosztása is megszűnik.',
            style: TextStyle(fontSize: 14),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Mégse'),
            ),
            TextButton(
              onPressed: () {
                Navigator.pop(context);
                _removeInstance(dateKey, col, inst);
              },
              child: const Text('Törlés', style: TextStyle(color: Colors.red)),
            ),
          ],
        ),
      );
    } else {
      _removeInstance(dateKey, col, inst);
    }
  }

  void _removeInstance(String dateKey, _KanbanCol col, _Instance inst) {
    final db = AppDatabase.instance;
    if (col.entityType == 'shift' && col.unitId != null) {
      // Batch remove by parentShiftId + sourceDropIndex
      db.removeShiftColumnsByDropIndex(
          dateKey, col.unitId!, inst.sourceDropIndex);
    } else {
      // Remove individual columns
      for (final slot in inst.slots) {
        db.removeScheduleColumn(dateKey, slot.id);
      }
    }
  }

  // ── Build ────────────────────────────────────────────────────────────────────
  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (_, __) {
        return ValueListenableBuilder<(int, int)>(
          valueListenable: _monthVal,
          builder: (_, mv, __) {
            final year = mv.$1;
            final month = mv.$2;
            final days = DateTime(year, month + 1, 0).day;
            final columns = _computeColumns(year, month);

            return Column(
              children: [
                MonthNavBar(
                  year: year,
                  month: month,
                  onPrev: _prevMonth,
                  onNext: _nextMonth,
                ),
                if (columns.isEmpty)
                  Expanded(
                    child: Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.view_kanban_outlined,
                              size: 48, color: Colors.grey.shade300),
                          const SizedBox(height: 12),
                          Text(
                            'Nincs beosztás ebben a hónapban',
                            style: TextStyle(
                              color: Colors.grey.shade400,
                              fontSize: 14,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Húzz unitot a naptárra a kezdéshez',
                            style: TextStyle(
                              color: Colors.grey.shade400,
                              fontSize: 12,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                else
                  Expanded(child: _buildGrid(year, month, days, columns)),
              ],
            );
          },
        );
      },
    );
  }

  // ── Grid layout ──────────────────────────────────────────────────────────────

  Widget _buildGrid(int year, int month, int days, List<_KanbanCol> allColumns) {
    return ValueListenableBuilder<String?>(
      valueListenable: DragState.draggedWorkerId,
      builder: (_, dragId, __) {
        _draggingWorkerId = dragId;
        // Filter columns during worker drag — hide incompatible units
        final columns = dragId != null
            ? allColumns.where((col) => _isColumnCompatibleWithDrag(col)).toList()
            : allColumns;
        final totalW = columns.length * _kColW;

        return Column(
      children: [
        // Header row: origin + unit type headers
        SizedBox(
          height: _kHdrH,
          child: Row(
            children: [
              _buildOriginCell(year, month),
              Expanded(
                child: SingleChildScrollView(
                  controller: _horizHdrCtrl,
                  scrollDirection: Axis.horizontal,
                  physics: const NeverScrollableScrollPhysics(),
                  child: SizedBox(
                    width: totalW,
                    child: Row(
                      children: columns.map(_buildColHeader).toList(),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),

        // Body: day column + grid
        Expanded(
          child: Row(
            children: [
              // Sticky day column
              SizedBox(
                width: _kDayColW,
                child: ListView.builder(
                  controller: _vertDayCtrl,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: days,
                  itemExtent: _kRowH,
                  itemBuilder: (_, i) {
                    final dk = _dk(year, month, i + 1);
                    return DragTarget<MenuItemEntry>(
                      onWillAcceptWithDetails: (_) => true,
                      onAcceptWithDetails: (d) {
                        AppDatabase.instance.addUnitToDaySchedule(dk, d.data.id);
                      },
                      builder: (_, candidates, __) => _DayCell(
                        day: i + 1,
                        wd: DateTime(year, month, i + 1).weekday,
                        highlight: candidates.isNotEmpty,
                      ),
                    );
                  },
                ),
              ),

              // Scrollable grid body
              Expanded(
                child: SingleChildScrollView(
                  controller: _horizBodyCtrl,
                  scrollDirection: Axis.horizontal,
                  child: SizedBox(
                    width: totalW,
                    child: ListView.builder(
                      controller: _vertBodyCtrl,
                      itemCount: days,
                      itemExtent: _kRowH,
                      itemBuilder: (_, dayIdx) {
                        final dk = _dk(year, month, dayIdx + 1);
                        return Row(
                          children: columns
                              .map((col) => _buildKanbanCell(dk, col))
                              .toList(),
                        );
                      },
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
      },
    );
  }

  // ── Header cells ─────────────────────────────────────────────────────────────

  Widget _buildOriginCell(int year, int month) {
    return SizedBox(width: _kDayColW, height: _kHdrH);
  }

  Widget _buildColHeader(_KanbanCol col) {
    final isOrphan = col.entityType == 'orphan';
    final bgColor = isOrphan ? Colors.white : col.unitColor;
    final fgColor = isOrphan ? AppColors.textSecondary : Colors.white;

    return Container(
      width: _kColW,
      height: _kHdrH,
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
      child: Container(
        decoration: BoxDecoration(
          color: bgColor,
          borderRadius: BorderRadius.circular(8),
          border: isOrphan ? Border.all(color: Colors.grey.shade300) : null,
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(col.icon, size: 14, color: fgColor),
            const SizedBox(width: 4),
            Flexible(
              child: Text(
                col.name,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: fgColor,
                ),
                overflow: TextOverflow.ellipsis,
                maxLines: 1,
              ),
            ),
          ],
        ),
      ),
    );
  }

  // ── Kanban cell ──────────────────────────────────────────────────────────────

  Widget _buildKanbanCell(String dateKey, _KanbanCol col) {
    final instances = _getInstances(dateKey, col);

    // During worker drag: hide cell if no compatible empty slots exist
    if (_draggingWorkerId != null && instances.isNotEmpty) {
      final db = AppDatabase.instance;
      final worker = db.getWorkerById(_draggingWorkerId!);
      if (worker != null) {
        bool hasCompatibleSlot = false;
        for (final inst in instances) {
          for (final slot in inst.slots) {
            if (slot.assignedWorkerId != null) continue; // filled
            final required = <String>{};
            for (final b in slot.blocks) {
              if (b.skillId != null) required.add(b.skillId!);
            }
            if (required.isEmpty || required.every((id) => worker.competencyIds.contains(id))) {
              hasCompatibleSlot = true;
              break;
            }
          }
          if (hasCompatibleSlot) break;
        }
        if (!hasCompatibleSlot) {
          return SizedBox(width: _kColW, height: _kRowH);
        }
      }
    }

    return SizedBox(
      width: _kColW,
      height: _kRowH,
      child: Padding(
        padding: const EdgeInsets.all(_kCellPad),
        child: instances.isEmpty
            ? _buildEmptyCard(dateKey, col)
            : _buildActiveCard(dateKey, col, instances),
      ),
    );
  }

  // ── Empty card ───────────────────────────────────────────────────────────────

  Widget _buildEmptyCard(String dateKey, _KanbanCol col) {
    return DragTarget<MenuItemEntry>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (d) {
        AppDatabase.instance.addUnitToDaySchedule(dateKey, d.data.id);
      },
      builder: (_, candidates, __) {
        final highlight = candidates.isNotEmpty;
        return GestureDetector(
          onTap: col.unitId != null ? () => _activateCell(dateKey, col) : null,
          child: CustomPaint(
            painter: _DashedBorderPainter(
              color: highlight
                  ? AppColors.primary
                  : Colors.grey.shade300,
              radius: 8,
            ),
            child: Container(
              decoration: highlight
                  ? BoxDecoration(
                      color: AppColors.primary.withValues(alpha: 0.06),
                      borderRadius: BorderRadius.circular(8),
                    )
                  : null,
              child: Center(
                child: Icon(
                  Icons.add_rounded,
                  size: 18,
                  color: highlight
                      ? AppColors.primary
                      : Colors.grey.shade300,
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  // ── Active card ──────────────────────────────────────────────────────────────

  Widget _buildActiveCard(
      String dateKey, _KanbanCol col, List<_Instance> instances) {
    final key = _cellKey(dateKey, col);
    final selectedIdx =
        (_selectedTab[key] ?? 0).clamp(0, instances.length - 1);
    final currentInstance = instances[selectedIdx];

    // Aggregate progress across all instances
    int totalSlots = 0, filledSlots = 0;
    for (final inst in instances) {
      totalSlots += inst.totalCount;
      filledSlots += inst.filledCount;
    }
    final progress = totalSlots > 0 ? filledSlots / totalSlots : 0.0;

    final colColor = col.unitColor;

    return GestureDetector(
      onLongPress: () => _deactivateInstance(dateKey, col, currentInstance),
      child: Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: colColor.withValues(alpha: 0.25)),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.04),
            blurRadius: 4,
            offset: const Offset(0, 1),
          ),
        ],
      ),
      child: Column(
        children: [
          // ── Header: tabs + progress ──
          _buildCardHeader(
            dateKey, col, instances, selectedIdx, filledSlots, totalSlots,
            colColor, key,
          ),

          // ── Progress bar ──
          Container(
            height: 2.5,
            margin: const EdgeInsets.symmetric(horizontal: 4),
            decoration: BoxDecoration(
              color: Colors.grey.shade200,
              borderRadius: BorderRadius.circular(1.5),
            ),
            alignment: Alignment.centerLeft,
            child: FractionallySizedBox(
              widthFactor: progress.clamp(0.0, 1.0),
              child: Container(
                decoration: BoxDecoration(
                  color: colColor,
                  borderRadius: BorderRadius.circular(1.5),
                ),
              ),
            ),
          ),

          // ── Slots ──
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(4, 4, 4, 2),
              child: _buildSlots(dateKey, currentInstance, colColor, key),
            ),
          ),
        ],
      ),
    ),
    );
  }

  Widget _buildCardHeader(
    String dateKey,
    _KanbanCol col,
    List<_Instance> instances,
    int selectedIdx,
    int filledSlots,
    int totalSlots,
    Color colColor,
    String key,
  ) {
    return Container(
      height: 26,
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
      decoration: BoxDecoration(
        color: colColor.withValues(alpha: 0.08),
        borderRadius: const BorderRadius.vertical(top: Radius.circular(7)),
      ),
      child: Row(
        children: [
          // Instance tabs
          Expanded(
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: instances.asMap().entries.map((e) {
                  final idx = e.key;
                  final isSelected = idx == selectedIdx;
                  return GestureDetector(
                    onTap: () => setState(() => _selectedTab[key] = idx),
                    onLongPress: () =>
                        _deactivateInstance(dateKey, col, e.value),
                    child: Container(
                      margin: const EdgeInsets.only(right: 2),
                      padding: const EdgeInsets.symmetric(
                          horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color:
                            isSelected ? colColor : Colors.transparent,
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text(
                        '${idx + 1}',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                          color: isSelected ? Colors.white : colColor,
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ),
          ),

          // [+] button (available for all unit types, not orphan)
          if (col.unitId != null)
            GestureDetector(
              onTap: () => _addInstance(dateKey, col),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 2),
                child: Icon(Icons.add, size: 14, color: colColor),
              ),
            ),

          const SizedBox(width: 2),

          // Progress text
          Text(
            '$filledSlots/$totalSlots',
            style: TextStyle(
              fontSize: 9,
              fontWeight: FontWeight.w600,
              color: colColor,
            ),
          ),
        ],
      ),
    );
  }

  // ── Slot rendering ───────────────────────────────────────────────────────────

  Widget _buildSlots(
      String dateKey, _Instance instance, Color colColor, String cellKey) {
    final db = AppDatabase.instance;
    final dragging = _draggingWorkerId;
    Worker? dragWorker;
    if (dragging != null) dragWorker = db.getWorkerById(dragging);

    // Slot paging: filter visible slots first, then paginate
    final visibleSlots = instance.slots.where((slot) {
      if (dragWorker == null) return true;
      final worker = slot.assignedWorkerId != null ? db.getWorkerById(slot.assignedWorkerId!) : null;
      if (worker != null) return false; // hide filled during drag
      final required = <String>{};
      for (final b in slot.blocks) {
        if (b.skillId != null) required.add(b.skillId!);
      }
      return required.isEmpty || required.every((id) => dragWorker!.competencyIds.contains(id));
    }).toList();

    final needsPaging = dragWorker == null && instance.slots.length > _kSlotsPerPage;
    final totalPages = needsPaging ? (instance.slots.length / _kSlotsPerPage).ceil() : 1;
    final pageKey = '$cellKey:${instance.sourceDropIndex}';
    final page = (_slotPage[pageKey] ?? 0).clamp(0, totalPages - 1);

    final slotsToShow = needsPaging
        ? instance.slots.skip(page * _kSlotsPerPage).take(_kSlotsPerPage).toList()
        : (dragWorker != null ? visibleSlots : instance.slots);

    return LayoutBuilder(
      builder: (context, constraints) {
        return GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTap: needsPaging ? () {
            setState(() => _slotPage[pageKey] = (page + 1) % totalPages);
          } : null,
          child: Column(
            children: [
              Expanded(
                child: Wrap(
          spacing: 3,
          runSpacing: 3,
          children: slotsToShow.map((slot) {
            final worker = slot.assignedWorkerId != null
                ? db.getWorkerById(slot.assignedWorkerId!)
                : null;
            final slotResolvedColor = resolveColumnPrimaryColor(slot);

            // Hide slots during worker drag: hide filled slots and incompatible empty slots
            if (dragWorker != null && worker != null) {
              return const SizedBox.shrink();
            }
            if (dragWorker != null && worker == null) {
              final required = <String>{};
              for (final b in slot.blocks) {
                if (b.skillId != null) required.add(b.skillId!);
              }
              final compatible = required.isEmpty ||
                  required.every((id) => dragWorker!.competencyIds.contains(id));
              if (!compatible) return const SizedBox.shrink();
            }

            if (worker != null) {
              // Filled slot — worker avatar with column color border, tap to unassign
              final wGrad = getWorkerGradient(worker.colorSlot);
              return GestureDetector(
                onTap: () {
                  db.unassignWorkerFromScheduleColumn(dateKey, slot.id);
                },
                child: SizedBox(
                width: 42,
                height: 58,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 35,
                      height: 35,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.all(color: slotResolvedColor, width: 2),
                      ),
                      child: Container(
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: LinearGradient(colors: wGrad),
                        ),
                        child: const Icon(
                          Icons.person,
                          size: 13,
                          color: Colors.white,
                        ),
                      ),
                    ),
                    const SizedBox(height: 1),
                    Text(
                      worker.firstName ?? worker.lastName ?? '?',
                      style: const TextStyle(fontSize: 7, fontWeight: FontWeight.w600, color: AppColors.text),
                      overflow: TextOverflow.ellipsis,
                      maxLines: 1,
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              );
            } else {
              // Empty slot — DragTarget with resolved column color
              return DragTarget<String>(
                onWillAcceptWithDetails: (details) {
                  final w = db.getWorkerById(details.data);
                  if (w == null) return false;
                  final required = <String>{};
                  for (final b in slot.blocks) {
                    if (b.skillId != null) required.add(b.skillId!);
                  }
                  return required.isEmpty ||
                      required.every(
                          (id) => w.competencyIds.contains(id));
                },
                onAcceptWithDetails: (details) {
                  setState(() => _draggingWorkerId = null);
                  db.assignWorkerToScheduleColumn(
                      dateKey, slot.id, details.data);
                },
                builder: (_, candidates, __) {
                  final accepting = candidates.isNotEmpty;
                  return Container(
                    width: 42,
                    height: 58,
                    decoration: accepting
                        ? BoxDecoration(
                            borderRadius: BorderRadius.circular(12),
                            color: AppColors.primary.withOpacity(0.08),
                            border: Border.all(color: AppColors.primary, width: 2),
                          )
                        : null,
                    child: Center(
                      child: Container(
                    width: 33,
                    height: 33,
                    decoration: !accepting ? const BoxDecoration(shape: BoxShape.circle) : null,
                    child: CustomPaint(
                      painter: !accepting
                          ? _DashedCirclePainter(color: slotResolvedColor.withOpacity(0.4))
                          : null,
                      child: Icon(
                        accepting ? Icons.person_add : Icons.person_add_outlined,
                        size: accepting ? 16 : 10,
                        color: accepting
                            ? AppColors.primary
                            : slotResolvedColor.withOpacity(0.5),
                      ),
                    ),
                  ),
                  ),
                  );
                },
              );
            }
          }).toList(),
        ),
              ),
              if (needsPaging)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(totalPages, (i) => Container(
                      width: 5, height: 5,
                      margin: const EdgeInsets.symmetric(horizontal: 1.5),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i == page ? colColor : Colors.grey.shade300,
                      ),
                    )),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

// _MonthNav removed — using shared MonthNavBar

// ── Day cell ───────────────────────────────────────────────────────────────────

class _DayCell extends StatelessWidget {
  final int day, wd;
  final bool highlight;
  const _DayCell({required this.day, required this.wd, this.highlight = false});

  @override
  Widget build(BuildContext context) {
    final isWeekend = wd >= 6;
    return Container(
      width: _kDayColW,
      height: _kRowH,
      decoration: BoxDecoration(
        color: highlight
            ? AppColors.primary.withValues(alpha: 0.08)
            : AppColors.background,
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            _kWd[wd],
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w500,
              color: isWeekend ? Colors.red.shade300 : AppColors.textSecondary,
            ),
          ),
          Text(
            '$day',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: isWeekend ? Colors.red.shade400 : AppColors.text,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Dashed border painter ──────────────────────────────────────────────────────

class _DashedBorderPainter extends CustomPainter {
  final Color color;
  final double radius;
  _DashedBorderPainter({required this.color, this.radius = 8});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;

    final path = Path()
      ..addRRect(RRect.fromRectAndRadius(
        Offset.zero & size,
        Radius.circular(radius),
      ));

    const dashWidth = 5.0;
    const dashSpace = 3.0;

    for (final metric in path.computeMetrics()) {
      double distance = 0;
      while (distance < metric.length) {
        final end = min(distance + dashWidth, metric.length);
        canvas.drawPath(metric.extractPath(distance, end), paint);
        distance = end + dashSpace;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedBorderPainter old) =>
      old.color != color || old.radius != radius;
}

class _DashedCirclePainter extends CustomPainter {
  final Color color;
  _DashedCirclePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final radius = min(size.width, size.height) / 2 - 1;
    final center = Offset(size.width / 2, size.height / 2);
    const dashCount = 12;
    const dashArc = (2 * pi) / dashCount;
    const gapFraction = 0.4;
    for (int i = 0; i < dashCount; i++) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        i * dashArc, dashArc * (1 - gapFraction), false, paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DashedCirclePainter old) => old.color != color;
}
