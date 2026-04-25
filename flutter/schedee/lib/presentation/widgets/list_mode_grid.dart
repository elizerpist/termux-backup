import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_card.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_schedule.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/menu_item_watcher.dart';
import 'month_nav_bar.dart';
import '../../core/utils/column_color_resolver.dart';
import 'bottom_card.dart' show TeamDragData;

// ── Layout constants ───────────────────────────────────────────────────────────
const double _kDayColW    = 48.0;
const double _kWorkerW    = 68.0;
const double _kUnitsW     = 84.0;
const double _kWkrHdrH   = 68.0;
const double _kRowH       = 72.0;
const double _kCellR      = 8.0;   // matches shift mode _kSpacing corners
const double _kCellGap    = 1.0;   // 2 px total between cells
const double _kScrollZone = 44.0;

const List<String> _kMonths = [
  '', 'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];
const List<String> _kWd = ['', 'H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

// ── Data types ─────────────────────────────────────────────────────────────────
/// One schedule column on a given day.
class _ColEntry {
  final String dateKey;
  final String columnId;
  const _ColEntry(this.dateKey, this.columnId);
}

// ── Main widget ────────────────────────────────────────────────────────────────
class ListModeGrid extends StatefulWidget {
  final int refreshToken;
  const ListModeGrid({super.key, this.refreshToken = 0});

  @override
  State<ListModeGrid> createState() => _ListModeGridState();
}

class _ListModeGridState extends State<ListModeGrid> {
  late ValueNotifier<(int, int)> _monthVal;

  // Scroll controllers
  final _vertDayCtrl  = ScrollController();
  final _vertBodyCtrl = ScrollController();
  final _vertUniCtrl  = ScrollController();
  final _horizHdrCtrl = ScrollController();
  final _horizCtrl    = ScrollController();
  bool _syncV = false, _syncH = false;

  // Auto-scroll
  Timer? _scrollTimer;

  // UI state — column composition filter
  String? _filterSignature; // null = no filter, otherwise the signature string
  int _filterIdx = -1; // -1 = no filter, cycles through unique signatures

  /// Worker IDs the user has manually added (ordered).
  /// These stay even if they lose all assignments.
  List<String> _manualWorkerIds = [];

  /// During column-card drag: only these worker IDs are shown (competency filter).
  /// null = no filter active.
  Set<String>? _compatibleWids;

  String? _dragDateKey;

  // Data (refreshed from DB)
  List<Worker> _allWorkers = [];

  // ── Init / dispose ──────────────────────────────────────────────────────────
  @override
  void initState() {
    super.initState();
    _monthVal = ValueNotifier((DateTime.now().year, DateTime.now().month));
    _vertBodyCtrl.addListener(_syncVert);
    _horizCtrl.addListener(_syncHoriz);
    _loadData();
  }

  @override
  void didUpdateWidget(ListModeGrid old) {
    super.didUpdateWidget(old);
    if (old.refreshToken != widget.refreshToken) setState(_loadData);
  }

  @override
  void dispose() {
    _scrollTimer?.cancel();
    _vertDayCtrl.dispose(); _vertBodyCtrl.dispose(); _vertUniCtrl.dispose();
    _horizHdrCtrl.dispose(); _horizCtrl.dispose();
    _monthVal.dispose();
    super.dispose();
  }

  // ── Data ────────────────────────────────────────────────────────────────────
  void _loadData() {
    _allWorkers = AppDatabase.instance.workers.toList();
    // Remove stale manual IDs (workers deleted from DB)
    final ids = _allWorkers.map((w) => w.id).toSet();
    _manualWorkerIds.removeWhere((id) => !ids.contains(id));
  }

  /// Column composition signature: sorted list of block entity keys.
  /// Two columns are identical if they have the same signature.
  static String _colSignature(ScheduleColumn col) {
    final keys = col.blocks.map((b) {
      if (b.skillId != null) return 'sk:${b.skillId}';
      if (b.roleId != null) return 'ro:${b.roleId}';
      return 'bl:${b.name}';
    }).toList()..sort();
    return keys.join('|');
  }

  /// Display label for a column signature.
  static String _sigLabel(ScheduleColumn col) {
    return resolveColumnName(col);
  }

  /// Get all unique column signatures for the month, with unassigned columns only.
  List<(String sig, String label, Color color)> _buildUniqueSignatures(int year, int month) {
    final db = AppDatabase.instance;
    final days = DateTime(year, month + 1, 0).day;
    final seen = <String, (String label, Color color)>{};

    for (int d = 1; d <= days; d++) {
      final dk = _dk(year, month, d);
      final cols = db.getDayColumns(dk);
      for (final col in cols) {
        if (col.assignedWorkerId != null) continue; // skip assigned
        if (col.blocks.isEmpty) continue; // skip empty
        final sig = _colSignature(col);
        if (!seen.containsKey(sig)) {
          seen[sig] = (_sigLabel(col), resolveColumnPrimaryColor(col));
        }
      }
    }

    return seen.entries.map((e) => (e.key, e.value.$1, e.value.$2)).toList();
  }

  /// Filter days: only show days that have an unassigned column matching the signature.
  List<int> _filteredDays(int year, int month, int totalDays) {
    if (_filterSignature == null) {
      return List.generate(totalDays, (i) => i + 1);
    }
    final db = AppDatabase.instance;
    final result = <int>[];
    for (int d = 1; d <= totalDays; d++) {
      final dk = _dk(year, month, d);
      final cols = db.getDayColumns(dk);
      final hasMatch = cols.any((c) =>
          c.assignedWorkerId == null && _colSignature(c) == _filterSignature);
      if (hasMatch) result.add(d);
    }
    return result;
  }

  void _cycleFilter(int year, int month) {
    final sigs = _buildUniqueSignatures(year, month);
    if (sigs.isEmpty) {
      setState(() { _filterIdx = -1; _filterSignature = null; });
      return;
    }
    _filterIdx = (_filterIdx + 1) % (sigs.length + 1); // +1 for "all" (reset)
    if (_filterIdx >= sigs.length) {
      // Reset
      setState(() { _filterIdx = -1; _filterSignature = null; });
    } else {
      setState(() { _filterSignature = sigs[_filterIdx].$1; });
    }
  }

  void _resetFilter() {
    setState(() { _filterIdx = -1; _filterSignature = null; });
  }

  /// Combined visible workers: auto (assigned this month) + manual, no duplicates.
  /// Manual workers always at the end (even if also in auto).
  List<String> _buildVisibleIds(int year, int month) {
    final autoIds = AppDatabase.instance.getAssignedWorkerIdsForMonth(year, month);
    final manualSet = _manualWorkerIds.toSet();
    // Auto workers first (excluding manually repositioned ones)
    final combined = <String>[...autoIds.where((id) => !manualSet.contains(id))];
    // Manual workers at the end
    for (final id in _manualWorkerIds) {
      if (!combined.contains(id)) combined.add(id);
    }
    return combined;
  }

  // ── Scroll sync ─────────────────────────────────────────────────────────────
  void _syncVert() {
    if (_syncV) return; _syncV = true;
    final off = _vertBodyCtrl.offset;
    if (_vertDayCtrl.hasClients)  _vertDayCtrl.jumpTo(off);
    if (_vertUniCtrl.hasClients)  _vertUniCtrl.jumpTo(off);
    _syncV = false;
  }

  void _syncHoriz() {
    if (_syncH) return; _syncH = true;
    final off = _horizCtrl.offset;
    if (_horizHdrCtrl.hasClients) _horizHdrCtrl.jumpTo(off);
    _syncH = false;
  }

  // ── Month nav ───────────────────────────────────────────────────────────────
  void _prevMonth() {
    final d = DateTime(_monthVal.value.$1, _monthVal.value.$2 - 1);
    _monthVal.value = (d.year, d.month);
  }
  void _nextMonth() {
    final d = DateTime(_monthVal.value.$1, _monthVal.value.$2 + 1);
    _monthVal.value = (d.year, d.month);
  }

  String _dk(int y, int m, int d) =>
      '${y.toString().padLeft(4,'0')}-${m.toString().padLeft(2,'0')}-${d.toString().padLeft(2,'0')}';

  // ── Competency filtering ────────────────────────────────────────────────────
  /// Returns all skill IDs required by a ScheduleColumn's blocks.
  Set<String> _columnSkillIds(String dateKey, String columnId) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    final col = cols.where((c) => c.id == columnId).firstOrNull;
    if (col == null) return {};
    final db = AppDatabase.instance;
    final ids = <String>{};
    for (final b in col.blocks) {
      if (b.skillId != null) ids.add(b.skillId!);
    }
    return ids;
  }

  void _onColDragStart(_ColEntry col) {
    final required = _columnSkillIds(col.dateKey, col.columnId);
    // ALWAYS use fresh DB workers for competency check (avoids stale-cache bug)
    final fresh = AppDatabase.instance.workers;
    final compat = required.isEmpty
        ? fresh.map((w) => w.id).toSet()
        : fresh
            .where((w) => required.every((sid) => w.competencyIds.contains(sid)))
            .map((w) => w.id)
            .toSet();
    setState(() { _compatibleWids = compat; _dragDateKey = col.dateKey; });
  }

  void _onColDragEnd() {
    _stopScroll();
    setState(() { _compatibleWids = null; _dragDateKey = null; });
  }

  // ── Visible workers ─────────────────────────────────────────────────────────
  /// The ordered subset of workers shown as columns in the grid.
  List<Worker> _visibleWorkersFor(int year, int month) {
    final ids = _buildVisibleIds(year, month);
    final result = ids
        .map((id) {
          try { return _allWorkers.firstWhere((w) => w.id == id); }
          catch (_) { return null; }
        })
        .whereType<Worker>()
        .toList();
    if (_compatibleWids == null) return result;
    return result.where((w) => _compatibleWids!.contains(w.id)).toList();
  }

  // ── Worker column management ─────────────────────────────────────────────────
  void _addVisibleWorker(String workerId) {
    if (_manualWorkerIds.contains(workerId)) return;
    _manualWorkerIds.add(workerId);
    setState(() {});
  }

  void _addVisibleWorkers(List<String> workerIds) {
    bool changed = false;
    for (final wid in workerIds) {
      if (!_manualWorkerIds.contains(wid)) {
        _manualWorkerIds.add(wid);
        changed = true;
      }
    }
    if (changed) setState(() {});
  }

  void _removeVisibleWorker(String workerId) {
    setState(() => _manualWorkerIds.remove(workerId));
  }

  /// Reorders within _manualWorkerIds only (does NOT touch global DB order).
  void _onWorkerReorder(int fromVisibleIdx, int toVisibleIdx) {
    if (fromVisibleIdx == toVisibleIdx) return;
    // Reorder is complex with auto+manual merge; for now just setState to rebuild
    setState(() {});
  }

  // ── Auto-scroll ─────────────────────────────────────────────────────────────
  void _startScroll(double speed) {
    _scrollTimer?.cancel();
    _scrollTimer = Timer.periodic(const Duration(milliseconds: 14), (_) {
      if (!_horizCtrl.hasClients) return;
      _horizCtrl.jumpTo(
          (_horizCtrl.offset + speed).clamp(0.0, _horizCtrl.position.maxScrollExtent));
    });
  }
  void _stopScroll() { _scrollTimer?.cancel(); _scrollTimer = null; }

  // ── Column assignment ────────────────────────────────────────────────────────
  void _assignCol(_ColEntry col, String workerId) {
    AppDatabase.instance
        .assignWorkerToScheduleColumn(col.dateKey, col.columnId, workerId)
        .then((_) {
      if (mounted) {
        setState(() {
          _compatibleWids = null;
          _dragDateKey    = null;
        });
      }
    });
    _stopScroll();
  }

  List<Color> _assignedColors(String dateKey, String workerId) {
    final cols = AppDatabase.instance.getDayColumns(dateKey);
    final colors = <Color>[];
    for (final col in cols) {
      if (col.assignedWorkerId == workerId) {
        for (final b in col.blocks) {
          final blockColor = b.entityType == 'role'
              ? getRoleColor(b.colorSlot)
              : getSkillColor(b.colorSlot);
          colors.add(blockColor);
        }
      }
    }
    return colors;
  }

  // ── Build ────────────────────────────────────────────────────────────────────
  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppDatabase.instance,
      builder: (_, __) {
        _loadData();
        return ValueListenableBuilder<(int, int)>(
          valueListenable: _monthVal,
          builder: (_, mv, __) {
            final year  = mv.$1;
            final month = mv.$2;
            final days  = DateTime(year, month + 1, 0).day;
            final visibleIds = _buildVisibleIds(year, month);
            final visible = _visibleWorkersFor(year, month);
            return Column(
              children: [
                MonthNavBar(year: year, month: month, onPrev: _prevMonth, onNext: _nextMonth),
                _buildWorkerHeader(visible, visibleIds.toSet(), year, month),
                Expanded(child: _buildBody(year, month, days, visible)),
              ],
            );
          },
        );
      },
    );
  }

  // ── Worker header row ────────────────────────────────────────────────────────
  Widget _buildWorkerHeader(List<Worker> visible, Set<String> visibleIds, int year, int month) {
    return Container(
      height: _kWkrHdrH,
      decoration: BoxDecoration(
        color: AppColors.background,
        // No dividers in header
      ),
      child: Row(
        children: [
          _CornerCell(height: _kWkrHdrH),
          Expanded(
            child: SingleChildScrollView(
              controller: _horizHdrCtrl,
              scrollDirection: Axis.horizontal,
              physics: const NeverScrollableScrollPhysics(),
              child: AnimatedSize(
                duration: const Duration(milliseconds: 180),
                curve: Curves.easeOut,
                child: Row(
                  children: [
                    ...visible.asMap().entries.map((e) => _WorkerHdrCell(
                      key: ValueKey('hdr_${e.value.id}'),
                      worker: e.value,
                      year: year,
                      month: month,
                      visibleIndex: e.key,
                      onReorder: _onWorkerReorder,
                      onRemove: () => _removeVisibleWorker(e.value.id),
                    )),
                    // "+" slot — always at the end, accepts worker drops from bottom card
                    _AddWorkerSlot(
                      onAdd: _addVisibleWorker,
                      onAddBatch: _addVisibleWorkers,
                      alreadyVisible: visibleIds,
                    ),
                  ],
                ),
              ),
            ),
          ),
          _UnitsHdrCell(
            filterActive: _filterSignature != null,
            filterLabel: _filterSignature != null
                ? _buildUniqueSignatures(year, month)
                    .where((s) => s.$1 == _filterSignature)
                    .map((s) => s.$2)
                    .firstOrNull ?? '?'
                : null,
            filterColor: _filterSignature != null
                ? _buildUniqueSignatures(year, month)
                    .where((s) => s.$1 == _filterSignature)
                    .map((s) => s.$3)
                    .firstOrNull
                : null,
            onCycle: () => _cycleFilter(year, month),
            onReset: _resetFilter,
          ),
        ],
      ),
    );
  }

  // ── Body ─────────────────────────────────────────────────────────────────────
  Widget _buildBody(int year, int month, int days, List<Worker> visible) {
    final filteredDayList = _filteredDays(year, month, days);
    final totalW = max<double>(visible.length * _kWorkerW + _kWorkerW, 1.0);

    return Row(
      children: [
        // ── Day column (frozen) — also accepts unit drops ──
        SizedBox(
          width: _kDayColW,
          child: ListView.builder(
            controller: _vertDayCtrl,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: filteredDayList.length,
            itemExtent: _kRowH,
            itemBuilder: (_, i) {
              final day = filteredDayList[i];
              final dk = _dk(year, month, day);
              return DragTarget<MenuItemEntry>(
                onWillAcceptWithDetails: (_) => true,
                onAcceptWithDetails: (d) {
                  AppDatabase.instance.addUnitToDaySchedule(dk, d.data.id).then((_) {
                    if (mounted) setState(_loadData);
                  });
                },
                builder: (_, candidates, __) {
                  final dt = DateTime(year, month, day);
                  final now = DateTime.now();
                  return _DayCell(
                    day: day,
                    wd: dt.weekday,
                    highlight: candidates.isNotEmpty,
                    isToday: dt.year == now.year && dt.month == now.month && dt.day == now.day,
                  );
                },
              );
            },
          ),
        ),

        // ── Worker grid (H+V scroll) + auto-scroll zones ──
        Expanded(
          child: DragTarget<Object>(
            onWillAcceptWithDetails: (d) {
              if (d.data is String) return !_manualWorkerIds.contains(d.data as String);
              if (d.data is TeamDragData) return true;
              return false;
            },
            onAcceptWithDetails: (d) {
              if (d.data is String) {
                _addVisibleWorker(d.data as String);
              } else if (d.data is TeamDragData) {
                _addVisibleWorkers((d.data as TeamDragData).memberIds);
              }
            },
            builder: (_, candidates, ___) {
              final workerHover = candidates.isNotEmpty;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 120),
                decoration: workerHover ? BoxDecoration(
                  borderRadius: BorderRadius.circular(_kCellR),
                  border: Border.all(
                    color: AppColors.primary,
                    width: 2.0,
                  ),
                ) : null,
                child: LayoutBuilder(
                  builder: (context, constraints) => Stack(
            children: [
              SingleChildScrollView(
                controller: _horizCtrl,
                scrollDirection: Axis.horizontal,
                child: SizedBox(
                  width: max<double>(visible.isEmpty ? _kWorkerW : totalW, constraints.maxWidth),
                  child: ListView.builder(
                          controller: _vertBodyCtrl,
                          itemCount: filteredDayList.length,
                          itemExtent: _kRowH,
                          itemBuilder: (_, dayIdx) {
                            final day = filteredDayList[dayIdx];
                            final dk = _dk(year, month, day);
                            return DragTarget<MenuItemEntry>(
                              onWillAcceptWithDetails: (_) => true,
                              onAcceptWithDetails: (d) {
                                AppDatabase.instance.addUnitToDaySchedule(dk, d.data.id).then((_) {
                                  if (mounted) setState(_loadData);
                                });
                              },
                              builder: (_, candidates, __) {
                                final rowHighlight = candidates.isNotEmpty;
                                final isDragRow = _dragDateKey == dk;
                                final workerCount = visible.length;
                                // Cells have margin: _kCellGap on all sides.
                                // Border should wrap exactly around the outer edges of first→last cell.
                                final rowCellsW = workerCount * (_kWorkerW + _kCellGap * 2);
                                return Stack(
                                  children: [
                                    Row(
                                      children: visible.map((w) => _ContentCell(
                                        key: ValueKey('${w.id}_$dk'),
                                        worker: w,
                                        dateKey: dk,
                                        dragDateKey: _dragDateKey,
                                        columns: AppDatabase.instance.getDayColumns(dk),
                                        onDrop: (col) => _assignCol(col, w.id),
                                        onColDragStart: _onColDragStart,
                                        onColDragEnd: _onColDragEnd,
                                        rowHighlight: rowHighlight,
                                        onUnassign: (colId) {
                                          AppDatabase.instance
                                              .unassignWorkerFromScheduleColumn(dk, colId)
                                              .then((_) { if (mounted) setState(() {}); });
                                        },
                                      )).toList(),
                                    ),
                                    // Row highlight border — ON TOP of cells, identical to container column border
                                    if (isDragRow || rowHighlight)
                                      Positioned(
                                        left: 0,
                                        top: 0,
                                        width: rowCellsW,
                                        height: _kRowH,
                                        child: IgnorePointer(
                                          child: Container(
                                            decoration: BoxDecoration(
                                              color: rowHighlight ? AppColors.primary.withOpacity(0.06) : null,
                                              borderRadius: BorderRadius.circular(_kCellR + _kCellGap),
                                              border: Border.all(
                                                color: AppColors.primary,
                                                width: 2.0,
                                              ),
                                            ),
                                          ),
                                        ),
                                      ),
                                  ],
                                );
                              },
                            );
                          },
                        ),
                ),
              ),

              // Auto-scroll zones — ALWAYS present, accept both drag types
              Positioned(
                left: 0, top: 0, bottom: 0, width: _kScrollZone,
                child: DragTarget<Object>(
                  onWillAcceptWithDetails: (d) =>
                      d.data is _ColEntry || d.data is String,
                  onAcceptWithDetails: (_) {},
                  onMove:  (_) => _startScroll(-6.0),
                  onLeave: (_) => _stopScroll(),
                  builder: (_, __, ___) => const SizedBox.expand(),
                ),
              ),
              Positioned(
                right: 0, top: 0, bottom: 0, width: _kScrollZone,
                child: DragTarget<Object>(
                  onWillAcceptWithDetails: (d) =>
                      d.data is _ColEntry || d.data is String,
                  onAcceptWithDetails: (_) {},
                  onMove:  (_) => _startScroll(6.0),
                  onLeave: (_) => _stopScroll(),
                  builder: (_, __, ___) => const SizedBox.expand(),
                ),
              ),
            ],
            ),   // Stack
                ),   // LayoutBuilder
              );  // AnimatedContainer
            },    // DragTarget builder
          ),      // DragTarget
        ),        // Expanded

        // ── Units column (frozen right) ──
        SizedBox(
          width: _kUnitsW,
          child: ListView.builder(
            controller: _vertUniCtrl,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: filteredDayList.length,
            itemExtent: _kRowH,
            itemBuilder: (_, dayIdx) {
              final day = filteredDayList[dayIdx];
              final dk = _dk(year, month, day);
              final dayCols = AppDatabase.instance.getDayColumns(dk);
              return _UnitsCell(
                dateKey: dk,
                columns: dayCols,
                onUnitDrop: (uid) {
                  AppDatabase.instance.addUnitToDaySchedule(dk, uid).then((_) {
                    if (mounted) setState(_loadData);
                  });
                },
                onDragStart: _onColDragStart,
                onDragEnd:   _onColDragEnd,
                onWorkerDrop: (columnId, wid) {
                  AppDatabase.instance
                      .assignWorkerToScheduleColumn(dk, columnId, wid)
                      .then((_) { if (mounted) setState(() {}); });
                },
              );
            },
          ),
        ),
      ],
    );
  }
}

// _MonthNav removed — using shared MonthNavBar

// ── Corner cell ────────────────────────────────────────────────────────────────
class _CornerCell extends StatelessWidget {
  final double height;
  const _CornerCell({required this.height});

  @override
  Widget build(BuildContext context) => SizedBox(
    width: _kDayColW, height: height,
  );
}

// ── Empty grid hint ────────────────────────────────────────────────────────────
class _EmptyGridHint extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Icon(Icons.person_add_outlined, size: 40,
            color: AppColors.textSecondary.withOpacity(0.4)),
        const SizedBox(height: 14),
        Text(
          'Húzz ide dolgozókat',
          style: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
            color: Colors.grey.shade500,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          'a bottom cardból',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 11,
            color: Colors.grey.shade400,
            height: 1.5,
          ),
        ),
      ],
    ),
  );
}

// ── Worker header cell ─────────────────────────────────────────────────────────
// LongPressDraggable<int>(visibleIndex) for reorder
// DragTarget<int> receives other index to swap within visible list
class _WorkerHdrCell extends StatelessWidget {
  final Worker worker;
  final int visibleIndex;
  final void Function(int from, int to) onReorder;
  final VoidCallback onRemove;

  final int year;
  final int month;

  const _WorkerHdrCell({super.key, required this.worker, required this.year, required this.month,
      required this.visibleIndex, required this.onReorder, required this.onRemove});

  double _calcHours() {
    final db = AppDatabase.instance;
    final prefix = '${year.toString().padLeft(4, '0')}-'
        '${month.toString().padLeft(2, '0')}-';
    int totalMins = 0;
    for (final entry in db.allDaySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      for (final col in entry.value.columns) {
        if (col.assignedWorkerId == worker.id) {
          for (final block in col.blocks) {
            totalMins += block.durationMins;
          }
        }
      }
    }
    return totalMins / 60.0;
  }

  @override
  Widget build(BuildContext context) {
    final gradient = getWorkerGradient(worker.colorSlot);
    final icon     = getIconData(worker.iconSlot);

    Widget cell({double opacity = 1.0, bool highlight = false}) {
      return Opacity(
        opacity: opacity,
        child: Container(
          width: _kWorkerW,
          height: _kWkrHdrH,
          decoration: highlight ? BoxDecoration(
            color: AppColors.primary.withValues(alpha: 0.08),
            border: Border(
              bottom: BorderSide(color: AppColors.primary, width: 2),
            ),
          ) : null,
          child: Stack(
            children: [
              Positioned.fill(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    // Circle avatar — tap to remove worker
                    GestureDetector(
                      onTap: onRemove,
                      child: Container(
                        width: 36, height: 36,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: LinearGradient(
                            colors: gradient,
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: gradient.first.withValues(alpha: 0.35),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Icon(icon, size: 17, color: Colors.white),
                      ),
                    ),
                    const SizedBox(height: 3),
                    Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      child: Text(
                        worker.name,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w600,
                          color: Color(0xFF495057),
                          letterSpacing: -0.1,
                        ),
                        textAlign: TextAlign.center,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    SizedBox(
                      height: 12,
                      child: () {
                        final hours = _calcHours();
                        if (hours <= 0) return const SizedBox.shrink();
                        final hStr = hours == hours.roundToDouble()
                            ? '${hours.round()}h'
                            : '${hours.toStringAsFixed(1)}h';
                        return Text(
                          hStr,
                          style: const TextStyle(
                            fontSize: 8,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF94a3b8),
                          ),
                        );
                      }(),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    }

    return LongPressDraggable<int>(
      data: visibleIndex,
      delay: const Duration(milliseconds: 280),
      feedback: Material(color: Colors.transparent,
          child: Transform.scale(scale: 1.08, child: cell())),
      childWhenDragging: cell(opacity: 0.3),
      child: DragTarget<int>(
        onWillAcceptWithDetails: (d) => d.data != visibleIndex,
        onAcceptWithDetails:     (d) => onReorder(d.data, visibleIndex),
        builder: (_, candidates, __) => cell(highlight: candidates.isNotEmpty),
      ),
    );
  }
}

// ── "Add worker" slot ──────────────────────────────────────────────────────────
// Always at the right end of the worker header.
// Accepts Draggable<String> (workerId) or TeamDragData from bottom card.
class _AddWorkerSlot extends StatelessWidget {
  final void Function(String workerId) onAdd;
  final void Function(List<String> workerIds) onAddBatch;
  final Set<String> alreadyVisible;

  const _AddWorkerSlot({required this.onAdd, required this.onAddBatch, required this.alreadyVisible});

  @override
  Widget build(BuildContext context) {
    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) {
        if (d.data is String) return !alreadyVisible.contains(d.data as String);
        if (d.data is TeamDragData) return true;
        return false;
      },
      onAcceptWithDetails: (d) {
        if (d.data is String) {
          onAdd(d.data as String);
        } else if (d.data is TeamDragData) {
          onAddBatch((d.data as TeamDragData).memberIds);
        }
      },
      builder: (_, candidates, __) {
        final hover = candidates.isNotEmpty;
        return Container(
          width: _kWorkerW,
          height: _kWkrHdrH,
          decoration: hover ? BoxDecoration(
            color: AppColors.primary.withValues(alpha: 0.07),
            borderRadius: BorderRadius.circular(_kCellR),
            border: Border.all(color: AppColors.primary.withValues(alpha: 0.3), width: 1.5),
          ) : null,
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              if (hover)
                Container(
                  width: 36, height: 36,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: AppColors.primary.withValues(alpha: 0.12),
                  ),
                  child: const Icon(Icons.add, size: 18, color: AppColors.primary),
                )
              else
                SizedBox(
                  width: 36, height: 36,
                  child: CustomPaint(
                    painter: _DashedCirclePainter(color: AppColors.border),
                    child: Icon(Icons.person_add_outlined, size: 16, color: Colors.grey.shade400),
                  ),
                ),
              const SizedBox(height: 3),
              Text(
                '+ dolgozó',
                style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  letterSpacing: -0.1,
                  color: hover ? AppColors.primary : Colors.grey.shade400,
                ),
              ),
              const SizedBox(height: 12), // spacer to match worker cell hours row
            ],
          ),
        );
      },
    );
  }
}

// ── Units column header — column composition filter ──────────────────────────
class _UnitsHdrCell extends StatelessWidget {
  final bool filterActive;
  final String? filterLabel;
  final Color? filterColor;
  final VoidCallback onCycle;
  final VoidCallback onReset;

  const _UnitsHdrCell({
    required this.filterActive,
    this.filterLabel,
    this.filterColor,
    required this.onCycle,
    required this.onReset,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: _kUnitsW,
      height: _kWkrHdrH,
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          // Filter cycle button — directly on header bg, no container
          GestureDetector(
            onTap: onCycle,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    filterActive ? Icons.filter_alt : Icons.filter_alt_outlined,
                    size: 12,
                    color: filterActive ? (filterColor ?? AppColors.primary) : const Color(0xFF9CA3AF),
                  ),
                  if (filterActive && filterLabel != null) ...[
                    const SizedBox(width: 3),
                    Flexible(
                      child: Text(
                        filterLabel!,
                        style: TextStyle(
                          fontSize: 7,
                          fontWeight: FontWeight.w700,
                          color: filterColor ?? AppColors.primary,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
          // Reset button (only when filter active)
          if (filterActive) ...[
            const SizedBox(height: 4),
            GestureDetector(
              onTap: onReset,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: const Color(0xFFE9ECEF),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Text(
                  'Reset',
                  style: TextStyle(fontSize: 7, fontWeight: FontWeight.w600, color: Color(0xFF6C757D)),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

// ── Day cell (frozen left) ─────────────────────────────────────────────────────
class _DayCell extends StatelessWidget {
  final int day, wd;
  final bool highlight;
  final bool isToday;
  const _DayCell({required this.day, required this.wd, this.highlight = false, this.isToday = false});

  @override
  Widget build(BuildContext context) {
    final isSunday = wd == 7;
    final dayCellBg = highlight
        ? AppColors.primary.withValues(alpha: 0.12)
        : isToday
            ? AppColors.primary.withValues(alpha: 0.06)
            : const Color(0xFFF4F5F7);
    final dayNumColor = highlight
        ? AppColors.primary
        : isSunday ? const Color(0xFFE05252) : const Color(0xFF374151);
    final wdColor = highlight
        ? AppColors.primary.withValues(alpha: 0.7)
        : isSunday
            ? const Color(0xFFE05252).withValues(alpha: 0.65)
            : const Color(0xFF9CA3AF);

    return Container(
      margin: const EdgeInsets.all(_kCellGap),
      decoration: BoxDecoration(
        color: dayCellBg,
        borderRadius: BorderRadius.circular(_kCellR),
        border: highlight
            ? Border.all(color: AppColors.primary, width: 1.5)
            : isToday
                ? Border.all(color: AppColors.primary.withValues(alpha: 0.5), width: 1.5)
                : null,
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(
            '$day',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: dayNumColor,
              height: 1.0,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            _kWd[wd],
            style: TextStyle(
              fontSize: 9,
              fontWeight: isSunday ? FontWeight.w700 : FontWeight.w500,
              color: wdColor,
            ),
          ),
        ],
      ),
    );
  }
}

// ── Content cell (worker × day) ────────────────────────────────────────────────
class _ContentCell extends StatelessWidget {
  final Worker worker;
  final String dateKey;
  final String? dragDateKey;
  final List<ScheduleColumn> columns;
  final void Function(_ColEntry) onDrop;
  final void Function(_ColEntry) onColDragStart;
  final VoidCallback onColDragEnd;
  final void Function(String columnId) onUnassign;
  final bool rowHighlight;

  const _ContentCell({super.key, required this.worker, required this.dateKey,
      required this.dragDateKey, required this.columns,
      required this.onDrop, required this.onColDragStart,
      required this.onColDragEnd, required this.onUnassign,
      this.rowHighlight = false});

  @override
  Widget build(BuildContext context) {
    return DragTarget<_ColEntry>(
      onWillAcceptWithDetails: (d) => d.data.dateKey == dateKey,
      onAcceptWithDetails:     (d) => onDrop(d.data),
      builder: (_, candidates, __) {
        final hover = candidates.isNotEmpty || rowHighlight;
        final db = AppDatabase.instance;
        final dayCard = db.getWorkerDayCard(worker.id, dateKey);
        final isRedCard = dayCard?.type == DayCardType.red;

        // Columns assigned to this worker
        final assigned = columns.where((c) => c.assignedWorkerId == worker.id).toList();

        Color cellBg;
        if (hover) {
          cellBg = AppColors.primary.withOpacity(0.08);
        } else if (dayCard != null) {
          cellBg = DayCardColors.bgTint(dayCard.type, dayCard.colorSlot);
        } else {
          cellBg = Colors.white;
        }

        Color borderColor;
        if (dayCard != null) {
          borderColor = DayCardColors.border(dayCard.type, dayCard.colorSlot);
        } else {
          borderColor = Colors.grey.shade100;
        }

        return AnimatedContainer(
          duration: const Duration(milliseconds: 100),
          width: _kWorkerW,
          height: _kRowH,
          margin: const EdgeInsets.all(_kCellGap),
          foregroundDecoration: null,
          decoration: BoxDecoration(
            color: cellBg,
            borderRadius: BorderRadius.circular(_kCellR),
            border: Border.all(
              color: borderColor,
              width: 1.0,
            ),
          ),
          child: hover
              ? Center(
                  child: Icon(Icons.add,
                      size: 22, color: AppColors.primary),
                )
              : isRedCard
                  ? Center(
                      child: Text(
                        dayCard!.abbreviation,
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: Color(0xFFC62828),
                        ),
                      ),
                    )
                  : assigned.isEmpty
                      ? const SizedBox.shrink()
                      : Column(
                          mainAxisAlignment: MainAxisAlignment.center,
                          children: assigned.take(2).map((col) {
                            final colEntry = _ColEntry(dateKey, col.id);
                            final colIdx = columns.indexOf(col);
                            final color = resolveColumnPrimaryColor(col);
                            final colName = resolveColumnName(col, index: colIdx);
                            return LongPressDraggable<_ColEntry>(
                              data: colEntry,
                              delay: const Duration(milliseconds: 200),
                              onDragStarted: () => onColDragStart(colEntry),
                              onDragEnd: (_) => onColDragEnd(),
                              onDraggableCanceled: (_, __) => onColDragEnd(),
                              feedback: Material(
                                color: Colors.transparent,
                                child: Transform.scale(
                                  scale: 1.2,
                                  child: Container(
                                    height: 22,
                                    padding: const EdgeInsets.symmetric(horizontal: 8),
                                    decoration: BoxDecoration(
                                      color: color,
                                      borderRadius: BorderRadius.circular(11),
                                    ),
                                    child: Center(child: Text(
                                      colName,
                                      style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white),
                                    )),
                                  ),
                                ),
                              ),
                              childWhenDragging: Opacity(
                                opacity: 0.3,
                                child: Container(
                                  height: 22,
                                  margin: const EdgeInsets.symmetric(vertical: 2, horizontal: 4),
                                  padding: const EdgeInsets.symmetric(horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: color,
                                    borderRadius: BorderRadius.circular(11),
                                  ),
                                  child: Center(child: Text(
                                    'C${colIdx + 1}',
                                    style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white),
                                  )),
                                ),
                              ),
                              child: GestureDetector(
                                onDoubleTap: () => onUnassign(col.id),
                                child: Container(
                                  height: 22,
                                  margin: const EdgeInsets.symmetric(vertical: 2, horizontal: 4),
                                  padding: const EdgeInsets.symmetric(horizontal: 8),
                                  decoration: BoxDecoration(
                                    color: color,
                                    borderRadius: BorderRadius.circular(11),
                                  ),
                                  child: Center(child: Text(
                                    'C${colIdx + 1}',
                                    style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w700, color: Colors.white),
                                  )),
                                ),
                              ),
                            );
                          }).toList(),
                        ),
        );
      },
    );
  }
}

// ── Units cell (frozen right) ──────────────────────────────────────────────────
class _UnitsCell extends StatefulWidget {
  final String dateKey;
  final List<ScheduleColumn> columns;
  final void Function(String) onUnitDrop;
  final void Function(_ColEntry) onDragStart;
  final VoidCallback onDragEnd;
  final void Function(String columnId, String workerId) onWorkerDrop;

  const _UnitsCell({required this.dateKey, required this.columns,
      required this.onUnitDrop, required this.onDragStart,
      required this.onDragEnd, required this.onWorkerDrop});

  @override
  State<_UnitsCell> createState() => _UnitsCellState();
}

class _UnitsCellState extends State<_UnitsCell> {
  int _page = 0;
  static const _perPage = 2;

  @override
  void didUpdateWidget(_UnitsCell old) {
    super.didUpdateWidget(old);
    if (old.columns.length != widget.columns.length) _page = 0;
  }

  List<ScheduleColumn> get _freeCols =>
      widget.columns.where((c) => c.assignedWorkerId == null).toList();

  int get _totalPages {
    final free = _freeCols;
    return free.isEmpty ? 0 : (free.length / _perPage).ceil();
  }

  void _nextPage() {
    if (_totalPages <= 1) return;
    setState(() => _page = (_page + 1) % _totalPages);
  }

  @override
  Widget build(BuildContext context) {
    return DragTarget<Object>(
      onWillAcceptWithDetails: (d) => d.data is MenuItemEntry || d.data is _ColEntry,
      onAcceptWithDetails: (d) {
        if (d.data is MenuItemEntry) {
          widget.onUnitDrop((d.data as MenuItemEntry).id);
        } else if (d.data is _ColEntry) {
          // Drop back to pool = unassign worker from this column
          final col = d.data as _ColEntry;
          AppDatabase.instance
              .unassignWorkerFromScheduleColumn(col.dateKey, col.columnId);
        }
      },
      builder: (_, candidates, __) {
        final hover = candidates.isNotEmpty;
        return GestureDetector(
          onTap: _nextPage,
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 110),
            height: _kRowH,
            margin: const EdgeInsets.only(
                top: _kCellGap, bottom: _kCellGap,
                left: 0, right: _kCellGap),
            decoration: BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.circular(_kCellR),
              border: Border.all(
                color: hover ? AppColors.primary : Colors.grey.shade400,
                width: hover ? 1.5 : 0.5,
              ),
            ),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(_kCellR - 1),
              child: _colBody(),
            ),
          ),
        );
      },
    );
  }

  Widget _unitBody() {
    if (widget.columns.isEmpty) return const SizedBox.shrink();
    final db = AppDatabase.instance;
    final schedule = db.getDaySchedule(widget.dateKey);
    if (schedule == null) return const SizedBox.shrink();

    final topLevelIds = getTopLevelUnitIds(db);
    final items = buildMenuItems(db);

    // One pill per unique top-level unit present on this day
    final unitColors = <String, Color>{};
    bool hasOrphans = false;
    for (final col in widget.columns) {
      final uid = getColumnUnitId(schedule, col);
      if (uid != null && topLevelIds.contains(uid)) {
        if (!unitColors.containsKey(uid)) {
          final item = items.where((i) => i.id == uid).firstOrNull;
          if (item != null) unitColors[uid] = item.color;
        }
      } else {
        hasOrphans = true;
      }
    }

    final colors = [...unitColors.values];
    if (hasOrphans) colors.add(const Color(0xFF94a3b8));

    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Wrap(
          spacing: 4, runSpacing: 4,
          alignment: WrapAlignment.center,
          children: colors.map((c) {
            return Container(
              width: 11, height: 11,
              decoration: BoxDecoration(
                color: c,
                borderRadius: BorderRadius.circular(3),
                boxShadow: [
                  BoxShadow(
                    color: c.withValues(alpha: 0.3),
                    blurRadius: 2,
                    offset: const Offset(0, 1),
                  ),
                ],
              ),
            );
          }).toList(),
        ),
      ),
    );
  }

  Widget _colBody() {
    final cols = _freeCols;
    if (cols.isEmpty) return const SizedBox.shrink();
    final page  = _page.clamp(0, max(0, _totalPages - 1).toInt());
    final start = page * _perPage;
    final visible = cols.sublist(start, min(start + _perPage, cols.length).toInt());

    return Column(
      mainAxisAlignment: MainAxisAlignment.center,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (_totalPages > 1)
          Padding(
            padding: const EdgeInsets.only(bottom: 2),
            child: Text(
              '${page + 1}/$_totalPages',
              style: TextStyle(
                fontSize: 7,
                fontWeight: FontWeight.w600,
                color: Colors.grey.shade400,
              ),
              textAlign: TextAlign.center,
            ),
          ),
        // Always reserve space for _perPage items so page indicator stays aligned
        ...List.generate(_perPage, (slot) {
          if (slot < visible.length) {
            final col = visible[slot];
            final colEntry = _ColEntry(widget.dateKey, col.id);
            Color color = resolveColumnPrimaryColor(col);
            return _ColCard(
              col: colEntry,
              colIndex: slot + start,
              color: color,
              displayName: resolveColumnName(col, index: slot + start),
              isAssigned: col.assignedWorkerId != null,
              onDragStart: () => widget.onDragStart(colEntry),
              onDragEnd:   widget.onDragEnd,
              onWorkerDrop: (wid) => widget.onWorkerDrop(col.id, wid),
            );
          }
          // Empty placeholder to maintain consistent height
          return const SizedBox(height: 26); // 22px chip + 4px vertical margin
        }),
      ],
    );
  }
}

// ── Column card ────────────────────────────────────────────────────────────────
// LongPressDraggable<_ColEntry> → drop on worker content cell
// DragTarget<String>            → drop workerId from bottom card
class _ColCard extends StatelessWidget {
  final _ColEntry col;
  final int colIndex;
  final Color color;
  final String displayName;
  final bool isAssigned;
  final VoidCallback onDragStart;
  final VoidCallback onDragEnd;
  final void Function(String) onWorkerDrop;

  const _ColCard({required this.col, required this.colIndex, required this.color,
      required this.displayName, required this.isAssigned, required this.onDragStart,
      required this.onDragEnd, required this.onWorkerDrop});

  Widget _chip({double opacity = 1.0, bool hover = false}) {
    return Opacity(
      opacity: opacity,
      child: Container(
        height: 22,
        margin: const EdgeInsets.symmetric(vertical: 2, horizontal: 4),
        padding: const EdgeInsets.symmetric(horizontal: 8),
        decoration: BoxDecoration(
          color: hover ? AppColors.primary : color,
          borderRadius: BorderRadius.circular(11),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              displayName,
              style: const TextStyle(
                fontSize: 9,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            if (isAssigned) ...[
              const SizedBox(width: 3),
              Container(
                width: 13, height: 13,
                decoration: BoxDecoration(
                  color: (hover ? AppColors.primary : color).withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Icon(
                  Icons.person,
                  size: 9,
                  color: (hover ? AppColors.primary : color).withValues(alpha: 0.85),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return LongPressDraggable<_ColEntry>(
      data: col,
      delay: const Duration(milliseconds: 200),
      onDragStarted: onDragStart,
      onDragEnd:           (_) => onDragEnd(),
      onDraggableCanceled: (_, __) => onDragEnd(),
      feedback: Material(color: Colors.transparent,
          child: Transform.scale(scale: 1.2, child: _chip())),
      childWhenDragging: _chip(opacity: 0.28),
      child: DragTarget<String>(
        onWillAcceptWithDetails: (_) => true,
        onAcceptWithDetails:     (d) => onWorkerDrop(d.data),
        builder: (_, candidates, __) => _chip(hover: candidates.isNotEmpty),
      ),
    );
  }
}

// ── Dashed circle painter (same as fast_column_card) ─────────────────────────
class _DashedCirclePainter extends CustomPainter {
  final Color color;
  _DashedCirclePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5;
    final radius = size.width / 2 - 1;
    final center = Offset(size.width / 2, size.height / 2);
    const dashCount = 12;
    const dashArc = (2 * 3.14159265) / dashCount;
    const gapFraction = 0.4;
    for (int i = 0; i < dashCount; i++) {
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        i * dashArc,
        dashArc * (1 - gapFraction),
        false,
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DashedCirclePainter old) => old.color != color;
}
