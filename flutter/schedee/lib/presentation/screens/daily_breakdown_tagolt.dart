import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/breakdown_page.dart';
import '../../core/models/worker.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/id_generator.dart';
import '../../core/utils/drag_state.dart';
import '../../core/utils/column_color_resolver.dart';
import '../../core/models/event.dart';
import '../../core/utils/debug_console.dart';
import 'column_editor_dialog.dart';
import 'edit_event_screen.dart';

// ── Layout constants ──────────────────────────────────────────────────────────
const double _kTagoltColW = 86.0;
const double _kTagoltColGap = 5.0;
const double _kTagoltPxPerMin = 1.0;
const double _kTagoltStripH = 14.0;
const double _kTagoltHdrH = 80.0; // lock + avatar + name

double _tagoltMinToY(int m, int baseMin) => (m - baseMin) * _kTagoltPxPerMin;

// ── Block color resolver ──────────────────────────────────────────────────────
Color _blockColor(ScheduleBlock block) {
  return block.entityType == 'role'
      ? getRoleColor(block.colorSlot)
      : getSkillColor(block.colorSlot);
}

// ── Drag payloads ─────────────────────────────────────────────────────────────
class _BlockDrag {
  final int colIdx;
  final String colId;
  final ScheduleBlock block;
  final String shiftBoxId; // which _ShiftBlock this came from
  const _BlockDrag({required this.colIdx, required this.colId, required this.block, required this.shiftBoxId});
}

class _ShiftPageDrag {
  final String groupId; // parentShiftId or standalone column id
  final String sourcePage;
  const _ShiftPageDrag({required this.groupId, required this.sourcePage});
}

// ── Compatibility check ───────────────────────────────────────────────────────
bool _isColumnCompatible(ScheduleColumn col, String workerId) {
  final db = AppDatabase.instance;
  final w = db.getWorkerById(workerId);
  if (w == null) return false;
  final req = <String>{};
  for (final b in col.blocks) {
    if (b.skillId != null) req.add(b.skillId!);
  }
  return req.isEmpty || req.every((id) => w.competencyIds.contains(id));
}

// ══════════════════════════════════════════════════════════════════════════════
// Main widget
// ══════════════════════════════════════════════════════════════════════════════

class DailyBreakdownTagolt extends StatefulWidget {
  final String dateKey;
  final VoidCallback onChanged;
  final bool showEvents;

  const DailyBreakdownTagolt({
    super.key,
    required this.dateKey,
    required this.onChanged,
    this.showEvents = false,
  });

  @override
  State<DailyBreakdownTagolt> createState() => _DailyBreakdownTagoltState();
}

class _DailyBreakdownTagoltState extends State<DailyBreakdownTagolt> {
  late PageController _pageCtrl;
  int _currentPage = 0;

  // ── Page auto-scroll during shift drag ──
  Timer? _pageAutoScrollTimer;
  int _pageAutoScrollDir = 0;

  @override
  void initState() {
    super.initState();
    _ensurePages();
    _pageCtrl = PageController();
    DragState.shiftPageDragActive.addListener(_onShiftDragEnd);
  }

  @override
  void dispose() {
    DragState.shiftPageDragActive.removeListener(_onShiftDragEnd);
    _stopPageAutoScroll();
    _pageCtrl.dispose();
    super.dispose();
  }

  void _onShiftDragEnd() {
    if (!DragState.shiftPageDragActive.value) _stopPageAutoScroll();
  }

  void _onPointerMoveForPageScroll(PointerMoveEvent event) {
    if (!DragState.shiftPageDragActive.value) return;
    final screenWidth = MediaQuery.of(context).size.width;
    const edge = 40.0;

    int dir = 0;
    if (event.position.dx < edge) {
      dir = -1;
    } else if (event.position.dx > screenWidth - edge) {
      dir = 1;
    }

    if (dir != _pageAutoScrollDir) {
      _pageAutoScrollDir = dir;
      _pageAutoScrollTimer?.cancel();
      _pageAutoScrollTimer = null;
      if (dir != 0) {
        _doPageAutoScroll(dir);
        _pageAutoScrollTimer = Timer.periodic(
          const Duration(milliseconds: 800), (_) => _doPageAutoScroll(dir),
        );
      }
    }
  }

  void _doPageAutoScroll(int dir) {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    final target = _currentPage + dir;
    if (target < 0 || target >= schedule.pages.length) return;
    _pageCtrl.animateToPage(target,
        duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
  }

  void _stopPageAutoScroll() {
    _pageAutoScrollTimer?.cancel();
    _pageAutoScrollTimer = null;
    _pageAutoScrollDir = 0;
  }

  void _ensurePages() {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    // Always ensure "Összes" is at index 0 (empty blockGroupIds = show all)
    if (schedule.pages.isEmpty || schedule.pages[0].blockGroupIds.isNotEmpty) {
      schedule.pages.insert(0, BreakdownPage(
        id: generateId(),
        name: 'Összes',
        blockGroupIds: <String>[],
      ));
    }
    // Fix name if first page exists but was renamed
    if (schedule.pages[0].name != 'Összes') {
      schedule.pages[0].name = 'Összes';
    }
  }

  /// Compound group key: "shiftId:dropIndex" for shifts, shared key for all standalones
  String _groupKey(ScheduleColumn col) {
    if (col.parentShiftId != null) {
      return '${col.parentShiftId}:${col.sourceDropIndex}';
    }
    return '_standalone';
  }

  /// All unique compound keys in the schedule (excluding empty columns)
  List<String> _allGroupKeys(DaySchedule schedule) {
    final keys = <String>[];
    final seen = <String>{};
    final cols = AppDatabase.instance.getDayColumns(widget.dateKey);
    for (final col in cols) {
      final key = _groupKey(col);
      if (seen.add(key)) keys.add(key);
    }
    return keys;
  }

  /// Check if a compound key is assigned to any non-first page
  bool _isKeyOnOtherPage(DaySchedule schedule, String key) {
    for (int i = 1; i < schedule.pages.length; i++) {
      if (schedule.pages[i].blockGroupIds.contains(key)) return true;
    }
    return false;
  }

  List<MapEntry<String, List<ScheduleColumn>>> _getPageGroups(
    DaySchedule schedule, BreakdownPage page,
  ) {
    final isFirstPage = schedule.pages.indexOf(page) == 0;
    final groups = <String, List<ScheduleColumn>>{};
    final cols = AppDatabase.instance.getDayColumns(widget.dateKey);

    for (final col in cols) {
      final key = _groupKey(col);

      bool belongs;
      if (isFirstPage) {
        // "Összes" page ALWAYS shows ALL groups
        belongs = true;
      } else {
        belongs = page.blockGroupIds.contains(key);
      }

      if (belongs) {
        groups.putIfAbsent(key, () => []).add(col);
      }
    }
    return groups.entries.toList();
  }

  void _addPage() {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    // Custom page count (excluding "Összes" at index 0)
    final customCount = schedule.pages.length; // index 0 = Összes, so custom = total - 1 + 1
    schedule.pages.add(BreakdownPage(
      id: generateId(),
      name: '$customCount. oldal',
      blockGroupIds: <String>[],
    ));
    setState(() {
      _currentPage = schedule.pages.length - 1;
      _pageCtrl.animateToPage(_currentPage,
          duration: const Duration(milliseconds: 300), curve: Curves.easeInOut);
    });
  }

  void _deletePage(int pageIndex) {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    // Never delete the "Összes" page (index 0), and keep at least 1 page
    if (pageIndex == 0 || schedule.pages.length <= 1) return;
    schedule.pages.removeAt(pageIndex);
    AppDatabase.instance.saveDaySchedules();
    setState(() {
      if (_currentPage >= schedule.pages.length) {
        _currentPage = schedule.pages.length - 1;
      }
    });
  }

  void _renamePage(int pageIndex) {
    if (pageIndex == 0) return; // "Összes" page cannot be renamed
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    final page = schedule.pages[pageIndex];
    final controller = TextEditingController(text: page.name);
    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(backgroundColor: Colors.white,
        title: const Text('Oldal átnevezése',
            style: TextStyle(color: AppColors.text, fontSize: 16)),
        content: TextField(
          controller: controller,
          autofocus: true,
          style: const TextStyle(color: AppColors.text),
          decoration: const InputDecoration(
            hintText: 'Oldal neve',
            hintStyle: TextStyle(color: AppColors.textSecondary),
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Mégse')),
          TextButton(
            onPressed: () {
              page.name = controller.text;
              setState(() {});
              Navigator.pop(ctx);
            },
            child: const Text('OK'),
          ),
        ],
      ),
    );
  }

  void _moveShiftToPage(String groupKey, String sourcePageId, String targetPageId) {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) return;
    final targetPage = schedule.pages.where((p) => p.id == targetPageId).firstOrNull;
    if (targetPage == null) return;

    // Remove from all non-first pages
    for (int i = 1; i < schedule.pages.length; i++) {
      schedule.pages[i].blockGroupIds.remove(groupKey);
    }

    // If target is NOT the first page ("Összes"), add to target
    final targetIdx = schedule.pages.indexOf(targetPage);
    if (targetIdx > 0) {
      if (!targetPage.blockGroupIds.contains(groupKey)) {
        targetPage.blockGroupIds.add(groupKey);
      }
    }
    // If target IS first page, just removing from others is enough (first page shows unassigned)

    AppDatabase.instance.saveDaySchedules();
    setState(() {});
    widget.onChanged();
  }

  void _moveShiftToNewPage(String groupKey, String sourcePageId) {
    DebugConsole.log('[NEW-PAGE] ★ _moveShiftToNewPage groupKey=$groupKey sourcePageId=$sourcePageId');
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null) {
      DebugConsole.log('[NEW-PAGE] schedule is null! Aborting.');
      return;
    }

    // Create a new page with the shift already assigned
    final customCount = schedule.pages.length;
    final newPage = BreakdownPage(
      id: generateId(),
      name: '$customCount. oldal',
      blockGroupIds: <String>[groupKey],
    );
    schedule.pages.add(newPage);

    // Remove from all other non-first pages
    for (int i = 1; i < schedule.pages.length - 1; i++) {
      schedule.pages[i].blockGroupIds.remove(groupKey);
    }

    AppDatabase.instance.saveDaySchedules();
    setState(() {
      _currentPage = schedule.pages.length - 1;
      _pageCtrl.animateToPage(_currentPage,
          duration: const Duration(milliseconds: 300), curve: Curves.easeInOut);
    });
    widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
    if (schedule == null || schedule.columns.isEmpty) {
      return const Center(
        child: Text('Nincs tartalom.', style: TextStyle(color: AppColors.textSecondary)),
      );
    }
    _ensurePages();
    final pages = schedule.pages;

    return Listener(
      onPointerMove: _onPointerMoveForPageScroll,
      child: Column(
        children: [
        _PageSelector(
          pages: pages,
          currentPage: _currentPage,
          onPageTap: (idx) {
            setState(() => _currentPage = idx);
            _pageCtrl.animateToPage(idx,
                duration: const Duration(milliseconds: 150), curve: Curves.easeOut);
          },
          onAddPage: _addPage,
          onLongPress: _renamePage,
          onDeletePage: pages.length > 1 ? _deletePage : null,
          onAcceptShiftDrag: (drag, targetPageId) {
            DebugConsole.log('[PAGE-TAB] ★ accepted shift drag groupId=${drag.groupId} → page=$targetPageId');
            _moveShiftToPage(drag.groupId, drag.sourcePage, targetPageId);
          },
          onAcceptShiftDragNewPage: (drag) {
            DebugConsole.log('[+BTN] ★ creating new page for groupId=${drag.groupId}');
            _moveShiftToNewPage(drag.groupId, drag.sourcePage);
          },
        ),
        Expanded(
          child: PageView.builder(
            controller: _pageCtrl,
            itemCount: pages.length,
            allowImplicitScrolling: true, // pre-build adjacent pages
            onPageChanged: (idx) => setState(() => _currentPage = idx),
            itemBuilder: (context, idx) {
              final page = pages[idx];
              final groups = _getPageGroups(schedule, page);

              if (groups.isEmpty) {
                return Center(
                  child: Text(
                    'Üres oldal.\nHúzz ide blokkokat a többi oldalról.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
                  ),
                );
              }

              final bottomPad = MediaQuery.of(context).viewPadding.bottom + 96 + 12; // nav + bottom card + gap
              return RepaintBoundary(
                child: ListView(
                  physics: const ClampingScrollPhysics(),
                  padding: EdgeInsets.fromLTRB(8, 8, 8, bottomPad),
                  children: widget.showEvents
                      ? [
                          ...AppDatabase.instance.getEventsForDate(widget.dateKey).map((event) =>
                            _EventBlock(event: event, dateKey: widget.dateKey, onChanged: widget.onChanged),
                          ),
                        ]
                      : [
                          ...groups.map((entry) => RepaintBoundary(
                            child: _ShiftBlock(
                              key: ValueKey('sb-${entry.key}'),
                              shiftId: entry.value.first.parentShiftId,
                              columns: entry.value,
                              dateKey: widget.dateKey,
                              pageId: page.id,
                              onChanged: () {
                                widget.onChanged();
                                setState(() {});
                              },
                            ),
                          )),
                        ],
                ),
              );
            },
          ),
        ),
      ],
    ),
    );
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Page Selector (with DragTarget for shift-to-page drag)
// ══════════════════════════════════════════════════════════════════════════════

class _PageSelector extends StatelessWidget {
  final List<BreakdownPage> pages;
  final int currentPage;
  final ValueChanged<int> onPageTap;
  final VoidCallback onAddPage;
  final ValueChanged<int> onLongPress;
  final ValueChanged<int>? onDeletePage;
  final void Function(_ShiftPageDrag drag, String targetPageId) onAcceptShiftDrag;
  final void Function(_ShiftPageDrag drag) onAcceptShiftDragNewPage;

  const _PageSelector({
    required this.pages,
    required this.currentPage,
    required this.onPageTap,
    required this.onAddPage,
    required this.onLongPress,
    this.onDeletePage,
    required this.onAcceptShiftDrag,
    required this.onAcceptShiftDragNewPage,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      decoration: BoxDecoration(
        color: AppColors.surface,
        border: Border(bottom: BorderSide(color: AppColors.border, width: 0.5)),
      ),
      child: Row(
        children: [
          Expanded(
            child: DragTarget<_ShiftPageDrag>(
              onWillAcceptWithDetails: (_) => true,
              onAcceptWithDetails: (d) {
                DebugConsole.log('[EMPTY-TAB-AREA] ★ accepted shift drag → new page! groupId=${d.data.groupId}');
                onAcceptShiftDragNewPage(d.data);
              },
              builder: (_, bgCandidates, __) {
                final bgHovering = bgCandidates.isNotEmpty;
                return Container(
                  decoration: bgHovering ? BoxDecoration(
                    color: AppColors.primary.withValues(alpha: 0.08),
                    borderRadius: BorderRadius.circular(8),
                  ) : null,
                  child: ListView.builder(
                    scrollDirection: Axis.horizontal,
                    itemCount: pages.length,
                    itemBuilder: (context, idx) {
                      final page = pages[idx];
                      final isActive = idx == currentPage;
                      return Padding(
                        padding: const EdgeInsets.only(right: 6),
                        child: DragTarget<_ShiftPageDrag>(
                          onWillAcceptWithDetails: (d) => d.data.sourcePage != page.id,
                          onAcceptWithDetails: (d) => onAcceptShiftDrag(d.data, page.id),
                          builder: (_, candidates, __) {
                            final hovering = candidates.isNotEmpty;
                            return GestureDetector(
                              onTap: () => onPageTap(idx),
                              onLongPress: () => onLongPress(idx),
                              child: Center(
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 200),
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                  decoration: BoxDecoration(
                                    color: hovering
                                        ? AppColors.primary.withValues(alpha: 0.3)
                                        : Colors.transparent,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(
                                      color: hovering
                                          ? AppColors.primary
                                          : isActive
                                              ? AppColors.primary
                                              : AppColors.border,
                                      width: hovering ? 2 : isActive ? 1.5 : 0.5,
                                    ),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      Text(
                                        page.name.isEmpty ? '${idx + 1}. oldal' : page.name,
                                        style: TextStyle(
                                          fontSize: 11,
                                          fontWeight: isActive ? FontWeight.w700 : FontWeight.w500,
                                          color: isActive ? AppColors.primary : AppColors.textSecondary,
                                        ),
                                      ),
                                      if (onDeletePage != null && pages.length > 1 && isActive && idx > 0) ...[
                                        const SizedBox(width: 4),
                                        GestureDetector(
                                          onTap: () => onDeletePage!(idx),
                                          child: Icon(Icons.close, size: 12, color: AppColors.textSecondary),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      );
                    },
                  ),
                );
              },
            ),
          ),
          DragTarget<_ShiftPageDrag>(
            onWillAcceptWithDetails: (_) => true,
            onAcceptWithDetails: (d) {
              DebugConsole.log('[+BTN] ★ accepted shift drag → new page! groupId=${d.data.groupId}');
              onAcceptShiftDragNewPage(d.data);
            },
            builder: (_, candidates, __) {
              final hovering = candidates.isNotEmpty;
              return GestureDetector(
                onTap: onAddPage,
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 200),
                  width: 32, height: 32,
                  decoration: BoxDecoration(
                    gradient: hovering ? null : const LinearGradient(
                      colors: AppColors.brandGradient,
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    color: hovering ? AppColors.primary : null,
                    shape: BoxShape.circle,
                    boxShadow: hovering ? [
                      BoxShadow(color: AppColors.primary.withValues(alpha: 0.4), blurRadius: 8, spreadRadius: 2),
                    ] : null,
                  ),
                  child: Icon(
                    hovering ? Icons.add_circle : Icons.add,
                    size: hovering ? 20 : 16,
                    color: Colors.white,
                  ),
                ),
              );
            },
          ),
        ],
      ),
    );
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Shift Block (main shift box with columns, drag, roles)
// ══════════════════════════════════════════════════════════════════════════════

class _ShiftBlock extends StatefulWidget {
  final String? shiftId;
  final List<ScheduleColumn> columns;
  final String dateKey;
  final String pageId;
  final VoidCallback onChanged;

  const _ShiftBlock({
    super.key,
    required this.shiftId,
    required this.columns,
    required this.dateKey,
    required this.pageId,
    required this.onChanged,
  });

  @override
  State<_ShiftBlock> createState() => _ShiftBlockState();
}

class _ShiftBlockState extends State<_ShiftBlock> {
  // Drag state
  bool _isDragging = false;
  _BlockDrag? _activeDrag;
  int? _insertLineIndex;
  bool _insertDropPending = false;
  int? _highlightColIdx;
  bool _canDropOnHighlight = false;

  // Autoscroll
  final ScrollController _hScrollCtrl = ScrollController();
  Timer? _autoScrollTimer;
  double _autoScrollDx = 0;

  // Subcol layout cache per column ID
  final Map<String, Map<String, (int, int)>> _subColCache = {};

  // Unique ID for this shift block (to scope drag payloads)
  late final String _boxId;

  @override
  void initState() {
    super.initState();
    _boxId = widget.shiftId ?? '_standalone';
  }


  @override
  void dispose() {
    _stopAutoScroll();
    _hScrollCtrl.dispose();
    super.dispose();
  }

  // ── Drag logic ────────────────────────────────────────────────────────────

  bool _canDrop(_BlockDrag drag, int targetIdx) {
    if (_insertDropPending) return false;
    if (drag.shiftBoxId != _boxId) return false;
    if (drag.colIdx == targetIdx) return false;
    if (targetIdx < 0 || targetIdx >= widget.columns.length) return false;
    final sourceCol = widget.columns[drag.colIdx];
    final targetCol = widget.columns[targetIdx];
    if (sourceCol.parentShiftId != targetCol.parentShiftId) return false;
    if (sourceCol.parentShiftId != null &&
        sourceCol.sourceDropIndex != targetCol.sourceDropIndex) return false;
    // Worker competency
    if (targetCol.assignedWorkerId != null && drag.block.skillId != null) {
      final worker = AppDatabase.instance.getWorkerById(targetCol.assignedWorkerId!);
      if (worker != null && !worker.competencyIds.contains(drag.block.skillId!)) return false;
    }
    return true;
  }

  (int, bool) _snapZone(double localX) {
    const colStride = _kTagoltColW + _kTagoltColGap;
    final adjusted = localX;
    final colIdx = (adjusted / colStride).floor().clamp(0, widget.columns.length - 1);
    final posInCol = adjusted - colIdx * colStride;
    if (posInCol < _kTagoltColW * 0.2) return (colIdx, true);
    if (posInCol > _kTagoltColW * 0.8) return (colIdx + 1, true);
    return (colIdx, false);
  }

  void _onDragPointerMove(Offset localPos) {
    final (rawIdx, rawIsInsert) = _snapZone(localPos.dx);
    final idx = rawIdx;
    // Insert line only meaningful if source column has >1 block
    var isInsert = rawIsInsert;
    if (isInsert && _activeDrag != null) {
      final srcIdx = _activeDrag!.colIdx;
      if (srcIdx >= 0 && srcIdx < widget.columns.length &&
          widget.columns[srcIdx].blocks.length <= 1) {
        isInsert = false;
      }
    }
    if (isInsert) {
      if (_insertLineIndex != idx || _highlightColIdx != null) {
        setState(() { _insertLineIndex = idx; _highlightColIdx = null; _canDropOnHighlight = false; });
      }
    } else {
      bool canDrop = _activeDrag != null ? _canDrop(_activeDrag!, idx) : false;
      if (_highlightColIdx != idx || _insertLineIndex != null || _canDropOnHighlight != canDrop) {
        setState(() { _highlightColIdx = idx; _insertLineIndex = null; _canDropOnHighlight = canDrop; });
      }
    }
    _updateAutoScroll(localPos.dx);
  }

  void _clearDragState() {
    _stopAutoScroll();
    if (_insertLineIndex != null || _highlightColIdx != null || _isDragging) {
      setState(() {
        _insertLineIndex = null;
        _highlightColIdx = null;
        _canDropOnHighlight = false;
        _isDragging = false;
        _activeDrag = null;
      });
    }
  }

  void _moveBlock(_BlockDrag drag, int targetIdx) {
    if (_insertDropPending) return; // insert drop in progress
    if (drag.shiftBoxId != _boxId) return;
    AppDatabase.instance
        .moveScheduleBlock(widget.dateKey, drag.colId, widget.columns[targetIdx].id, drag.block.id);
    widget.onChanged(); // immediate — in-memory data is already updated before _save()
    _clearDragState();
  }

  Future<void> _handleInsertDrop(int localInsertIdx) async {
    if (_activeDrag == null) return;
    final db = AppDatabase.instance;
    final drag = _activeDrag!;

    // Convert local box index to global RAW column index
    final allCols = db.getDayColumnsRaw(widget.dateKey);
    int globalIdx;
    if (localInsertIdx >= widget.columns.length) {
      // Inserting after last column in this box
      final lastCol = widget.columns.last;
      globalIdx = allCols.indexWhere((c) => c.id == lastCol.id) + 1;
    } else {
      final refCol = widget.columns[localInsertIdx];
      globalIdx = allCols.indexWhere((c) => c.id == refCol.id);
      if (globalIdx < 0) globalIdx = allCols.length;
    }

    // Force the new column to belong to the same shift instance
    final srcCol = widget.columns[drag.colIdx.clamp(0, widget.columns.length - 1)];
    final forceShiftId = srcCol.parentShiftId;
    final forceDropIndex = srcCol.sourceDropIndex;

    await db.insertEmptyColumn(widget.dateKey, globalIdx,
        forceShiftId: forceShiftId, forceDropIndex: forceDropIndex);
    // Use RAW columns to find the newly inserted empty column (before block is moved into it)
    final rawCols = db.getDayColumnsRaw(widget.dateKey);
    if (globalIdx >= rawCols.length) return;
    final newColId = rawCols[globalIdx].id;
    await db.moveScheduleBlock(widget.dateKey, drag.colId, newColId, drag.block.id);
    _insertDropPending = false;
    widget.onChanged();
    _clearDragState();
  }

  // ── Autoscroll ────────────────────────────────────────────────────────────

  void _updateAutoScroll(double localX) {
    if (!_hScrollCtrl.hasClients) return;
    final viewportW = _hScrollCtrl.position.viewportDimension;
    final scrollOffset = _hScrollCtrl.offset;
    final maxScroll = _hScrollCtrl.position.maxScrollExtent;
    const edge = 40.0;
    const speed = 4.0;

    double dx = 0;
    if (localX < edge && scrollOffset > 0) {
      dx = -speed;
    } else if (localX > viewportW - edge && scrollOffset < maxScroll) {
      dx = speed;
    }

    if (dx != 0 && _autoScrollDx == 0) {
      _autoScrollDx = dx;
      _autoScrollTimer?.cancel();
      _autoScrollTimer = Timer.periodic(const Duration(milliseconds: 16), (_) => _tickAutoScroll());
    } else if (dx == 0 && _autoScrollDx != 0) {
      _stopAutoScroll();
    } else {
      _autoScrollDx = dx;
    }
  }

  void _tickAutoScroll() {
    final isWorkerDrag = DragState.draggedWorkerId.value != null;
    if (_autoScrollDx == 0 || (!_isDragging && !isWorkerDrag) || !_hScrollCtrl.hasClients) {
      _stopAutoScroll();
      return;
    }
    _hScrollCtrl.jumpTo(
      (_hScrollCtrl.offset + _autoScrollDx).clamp(0.0, _hScrollCtrl.position.maxScrollExtent),
    );
  }

  void _stopAutoScroll() {
    _autoScrollTimer?.cancel();
    _autoScrollTimer = null;
    _autoScrollDx = 0;
  }

  // ── Sub-column layout for overlapping blocks ──────────────────────────────

  Map<String, (int, int)> _calcSubColumns(List<ScheduleBlock> blocks) {
    final subColMap = <String, (int, int)>{};
    if (blocks.isEmpty) return subColMap;
    final sorted = [...blocks]..sort((a, b) => a.startMins.compareTo(b.startMins));
    final assigned = <String, int>{};

    for (int i = 0; i < sorted.length; i++) {
      final b = sorted[i];
      final overlapping = sorted.where((o) => o.id != b.id && o.overlapsWith(b)).toList();
      if (overlapping.isEmpty) {
        subColMap[b.id] = (0, 1);
      } else {
        final group = [b, ...overlapping];
        int maxOverlap = 1;
        for (final g in group) {
          int concurrent = 1;
          for (final other in group) {
            if (other.id != g.id && other.overlapsWith(g)) concurrent++;
          }
          if (concurrent > maxOverlap) maxOverlap = concurrent;
        }
        for (final g in group) {
          if (assigned.containsKey(g.id)) continue;
          int subCol = 0;
          while (group.any((o) =>
              o.id != g.id && assigned[o.id] == subCol && o.overlapsWith(g))) {
            subCol++;
          }
          assigned[g.id] = subCol;
          subColMap[g.id] = (subCol, maxOverlap);
        }
      }
    }
    return subColMap;
  }

  // ── Build ─────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    final columns = widget.columns;

    // Time range (overnight blocks wrap past midnight)
    int minStart = 24 * 60, maxEnd = 0;
    for (final col in columns) {
      for (final b in col.blocks) {
        if (b.startMins < minStart) minStart = b.startMins;
        final effectiveEnd = b.isOvernight ? b.endMins + 1440 : b.endMins;
        if (effectiveEnd > maxEnd) maxEnd = effectiveEnd;
      }
    }
    if (minStart >= maxEnd) return const SizedBox();
    minStart = (minStart ~/ 60) * 60;
    maxEnd = ((maxEnd + 59) ~/ 60) * 60;
    final totalH = (maxEnd - minStart) * _kTagoltPxPerMin;
    final hours = List.generate((maxEnd - minStart) ~/ 60 + 1, (i) => minStart ~/ 60 + i);

    // Shift info
    final shift = widget.shiftId != null
        ? db.shifts.where((s) => s.id == widget.shiftId).firstOrNull
        : null;
    final shiftName = shift?.name ?? 'Egyedi';
    final shiftColor = shift != null
        ? getShiftColor(shift.colorSlot)
        : Colors.grey;
    final shiftGrad = shift != null
        ? getShiftAvatarGradient(shift.colorSlot)
        : [Colors.grey, Colors.grey];
    final borderColor = shiftColor;
    // Compound key matching _groupKey(): "shiftId:dropIndex" or "_standalone"
    final firstCol = columns.first;
    final groupId = firstCol.parentShiftId != null
        ? '${firstCol.parentShiftId}:${firstCol.sourceDropIndex}'
        : '_standalone';

    // Strip area height (role strip + gap below it, like sum view)
    final hasRoles = columns.any((c) => c.blocks.any((b) => b.roleId != null));
    const roleGap = 16.0; // gap between role strip and first block (matches sum view)
    final stripAreaH = hasRoles ? _kTagoltStripH + roleGap : 0.0;

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        border: Border.all(color: borderColor, width: 1.5),
        borderRadius: BorderRadius.circular(10),
        color: Colors.white,
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // ── Shift name label (draggable to move between pages) ──
          LongPressDraggable<_ShiftPageDrag>(
            data: _ShiftPageDrag(groupId: groupId, sourcePage: widget.pageId),
            delay: const Duration(milliseconds: 300),
            onDragStarted: () {
              DebugConsole.log('[SHIFT-DRAG] ★ onDragStarted groupId=$groupId page=${widget.pageId}');
              DragState.shiftPageDragActive.value = true;
            },
            onDragEnd: (details) {
              DebugConsole.log('[SHIFT-DRAG] ★ onDragEnd wasAccepted=${details.wasAccepted} offset=${details.offset}');
              DragState.shiftPageDragActive.value = false;
            },
            onDragCompleted: () {
              DebugConsole.log('[SHIFT-DRAG] ★ onDragCompleted — drop was ACCEPTED');
            },
            onDraggableCanceled: (velocity, offset) {
              DebugConsole.log('[SHIFT-DRAG] ★ onDraggableCanceled vel=$velocity offset=$offset');
            },
            feedback: Material(
              color: Colors.transparent,
              child: Opacity(
                opacity: 0.85,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: shiftGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.drag_indicator, size: 12, color: Colors.white70),
                      const SizedBox(width: 4),
                      Text(shiftName, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white)),
                    ],
                  ),
                ),
              ),
            ),
            childWhenDragging: Opacity(
              opacity: 0.3,
              child: Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  gradient: LinearGradient(colors: shiftGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                  borderRadius: const BorderRadius.only(
                    topLeft: Radius.circular(8.5),
                    topRight: Radius.circular(8.5),
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.drag_indicator, size: 12, color: Colors.white70),
                    const SizedBox(width: 4),
                    Text(shiftName, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white)),
                  ],
                ),
              ),
            ),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: shiftGrad, begin: Alignment.topLeft, end: Alignment.bottomRight),
                borderRadius: const BorderRadius.only(
                  topLeft: Radius.circular(8.5),
                  topRight: Radius.circular(8.5),
                ),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.drag_indicator, size: 12, color: Colors.white70),
                  const SizedBox(width: 4),
                  Text(shiftName, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Colors.white)),
                ],
              ),
            ),
          ),

          // ── Gantt chart ──
          SizedBox(
            height: _kTagoltHdrH + stripAreaH + totalH + 8,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Time axis
                SizedBox(
                  width: 44,
                  child: Padding(
                    padding: EdgeInsets.only(top: _kTagoltHdrH + stripAreaH),
                    child: Stack(
                      children: hours.map((h) {
                        final y = _tagoltMinToY(h * 60, minStart);
                        return Positioned(
                          top: y - 6, left: 0, right: 4,
                          child: Text(
                            '${(h % 24).toString().padLeft(2, '0')}:00',
                            textAlign: TextAlign.right,
                            style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
                          ),
                        );
                      }).toList(),
                    ),
                  ),
                ),
                // Columns area
                Expanded(
                  child: Listener(
                    behavior: HitTestBehavior.translucent,
                    onPointerMove: (e) {
                      if (_isDragging) {
                        final box = context.findRenderObject() as RenderBox?;
                        if (box == null) return;
                        final local = box.globalToLocal(e.position);
                        _onDragPointerMove(Offset(local.dx - 44, 0)); // subtract time axis width
                      }
                      if (DragState.draggedWorkerId.value != null) {
                        final box = context.findRenderObject() as RenderBox?;
                        if (box != null) {
                          final local = box.globalToLocal(e.position);
                          _updateAutoScroll(local.dx - 44);
                        }
                      }
                    },
                    onPointerUp: (e) {
                      if (_isDragging && _insertLineIndex != null) {
                        _insertDropPending = true;
                        _handleInsertDrop(_insertLineIndex!);
                      }
                      if (_isDragging) _clearDragState();
                    },
                    child: SingleChildScrollView(
                      controller: _hScrollCtrl,
                      scrollDirection: Axis.horizontal,
                      child: SizedBox(
                        width: columns.length * (_kTagoltColW + _kTagoltColGap),
                        height: _kTagoltHdrH + stripAreaH + totalH + 8,
                        child: Stack(
                          clipBehavior: Clip.none,
                          children: [
                            // ── Role overlays (fátyol) — behind everything, covers gap too ──
                            ..._buildRoleOverlays(columns, db, _kTagoltHdrH + _kTagoltStripH, totalH + (stripAreaH - _kTagoltStripH)),

                            // ── Column headers + blocks ──
                            ...List.generate(columns.length, (i) {
                              final col = columns[i];
                              final left = i * (_kTagoltColW + _kTagoltColGap);

                              return Positioned(
                                left: left.toDouble(), top: 0,
                                width: _kTagoltColW, height: _kTagoltHdrH + stripAreaH + totalH,
                                child: Column(
                                  children: [
                                    // ── Header (lock + avatar + name) ──
                                    SizedBox(
                                      height: _kTagoltHdrH,
                                      child: _buildColumnHeader(col, i),
                                    ),
                                    // ── Strip spacer + Blocks area (highlight covers both) ──
                                    SizedBox(
                                      height: stripAreaH + totalH,
                                      child: _buildColumnBlocks(col, i, minStart, totalH, hours, stripAreaH),
                                    ),
                                  ],
                                ),
                              );
                            }),

                            // ── Role strips — ON TOP of columns for touch events ──
                            ..._buildRoleStrips(columns, db, _kTagoltHdrH),

                            // ── Break bands — full shift width, on top of columns ──
                            ..._buildShiftBreakBands(columns, minStart, _kTagoltHdrH + stripAreaH),

                            // ── Insert line ──
                            if (_insertLineIndex != null)
                              Positioned(
                                left: _insertLineIndex! * (_kTagoltColW + _kTagoltColGap) - _kTagoltColGap / 2 - 1,
                                top: _kTagoltHdrH,
                                width: 2,
                                height: stripAreaH + totalH,
                                child: Container(
                                  decoration: BoxDecoration(
                                    color: AppColors.primary,
                                    borderRadius: BorderRadius.circular(1),
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  // ── Column header (lock + avatar + names) ─────────────────────────────────

  Widget _buildColumnHeader(ScheduleColumn col, int colIdx) {
    final db = AppDatabase.instance;
    final worker = col.assignedWorkerId != null ? db.getWorkerById(col.assignedWorkerId!) : null;
    final colColor = worker != null
        ? resolveColumnColor(col)
        : (col.customColorSlot != null
            ? resolveColumnColor(col)
            : const Color(0xFFADB5BD));
    final customName = col.name.isNotEmpty ? col.name : null;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Lock button
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () {
            col.locked = !col.locked;
            setState(() {});
            AppDatabase.instance.saveDaySchedules();
          },
          child: SizedBox(
            width: 24, height: 18,
            child: Center(
              child: Icon(
                col.locked ? Icons.lock : Icons.lock_open,
                size: 12,
                color: col.locked ? const Color(0xFFADB5BD) : const Color(0xFFD1D5DB),
              ),
            ),
          ),
        ),
        // Worker avatar slot
        GestureDetector(
          onLongPress: () {
            final schedule = AppDatabase.instance.getDaySchedule(widget.dateKey);
            final idx = schedule?.columns.indexWhere((c) => c.id == col.id) ?? 0;
            showColumnEditorDialog(context, dateKey: widget.dateKey, columnId: col.id, columnIndex: idx, onChanged: widget.onChanged);
          },
          onTap: worker != null && !col.locked
              ? () {
                  AppDatabase.instance.unassignWorkerFromScheduleColumn(widget.dateKey, col.id);
                  widget.onChanged();
                }
              : null,
          child: DragTarget<String>(
            onWillAcceptWithDetails: (d) =>
                !col.locked && _isColumnCompatible(col, d.data) && col.assignedWorkerId == null,
            onAcceptWithDetails: (d) {
              AppDatabase.instance.assignWorkerToScheduleColumn(widget.dateKey, col.id, d.data);
              widget.onChanged();
            },
            builder: (_, candidates, rejected) {
              final hovering = candidates.isNotEmpty;
              return worker != null
                  ? Container(
                      width: 36, height: 36,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: getWorkerGradient(worker.colorSlot),
                          begin: Alignment.topLeft, end: Alignment.bottomRight,
                        ),
                        border: col.customColorSlot != null
                            ? Border.all(color: colColor, width: 2)
                            : null,
                      ),
                      child: Icon(getIconData(worker.iconSlot), size: 16, color: Colors.white),
                    )
                  : Container(
                      width: 36, height: 36,
                      decoration: hovering
                          ? BoxDecoration(
                              shape: BoxShape.circle,
                              color: AppColors.primary.withOpacity(0.12),
                              border: Border.all(color: AppColors.primary, width: 2),
                            )
                          : rejected.isNotEmpty
                              ? BoxDecoration(
                                  shape: BoxShape.circle,
                                  border: Border.all(color: Colors.red.withOpacity(0.5), width: 2),
                                )
                              : const BoxDecoration(shape: BoxShape.circle),
                      child: CustomPaint(
                        painter: (candidates.isEmpty && rejected.isEmpty)
                            ? _DashedCirclePainter(color: colColor.withOpacity(0.4))
                            : null,
                        child: Icon(
                          Icons.person_add_outlined,
                          color: hovering ? AppColors.primary : colColor.withOpacity(0.5),
                          size: 14,
                        ),
                      ),
                    );
            },
          ),
        ),
        const SizedBox(height: 1),
        // Worker name
        if (worker != null)
          Text(worker.name, style: const TextStyle(fontSize: 8, fontWeight: FontWeight.w600, color: AppColors.text),
            maxLines: 1, overflow: TextOverflow.ellipsis),
        // Column name
        if (customName != null)
          Text(customName, style: TextStyle(fontSize: 7, color: colColor, fontWeight: FontWeight.w500),
            maxLines: 1, overflow: TextOverflow.ellipsis),
      ],
    );
  }

  // ── Column blocks (DragTarget + skill blocks) ─────────────────────────────

  Widget _buildColumnBlocks(ScheduleColumn col, int colIdx, int minStart, double totalH, List<int> hours, [double stripOffset = 0]) {
    final subColMap = _subColCache.putIfAbsent(col.id, () => _calcSubColumns(col.blocks));
    final isHighlighted = _highlightColIdx == colIdx && _insertLineIndex == null;

    return DragTarget<_BlockDrag>(
      onWillAcceptWithDetails: (d) {
        if (d.data.shiftBoxId != _boxId) return false;
        return _canDrop(d.data, colIdx);
      },
      onAcceptWithDetails: (d) => _moveBlock(d.data, colIdx),
      builder: (_, candidates, __) {
        final hovering = candidates.isNotEmpty || isHighlighted;
        final highlightColor = isHighlighted
            ? (_canDropOnHighlight ? AppColors.primary : const Color(0xFFE53935))
            : AppColors.primary;

        return Container(
          width: _kTagoltColW,
          decoration: BoxDecoration(
            color: hovering ? highlightColor.withValues(alpha: 0.1) : null,
            border: hovering ? Border.all(color: highlightColor.withValues(alpha: 0.3), width: 1.5) : null,
          ),
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              // Grid lines (offset by stripOffset)
              ...hours.map((h) {
                final y = stripOffset + _tagoltMinToY(h * 60, minStart);
                return Positioned(
                  top: y, left: 0, right: 0,
                  child: Container(height: 0.5, color: AppColors.textSecondary.withValues(alpha: 0.15)),
                );
              }),
              // Skill blocks (offset by stripOffset)
              ...col.blocks.map((block) {
                final top = stripOffset + _tagoltMinToY(block.startMins, minStart);
                final height = max(block.durationMins * _kTagoltPxPerMin, 16.0);
                final (subIdx, totalSubs) = subColMap[block.id] ?? (0, 1);
                final subWidth = _kTagoltColW / totalSubs;
                final leftOffset = subIdx * subWidth;
                final blockClr = _blockColor(block);

                return Positioned(
                  left: leftOffset,
                  width: subWidth,
                  top: top,
                  height: height,
                  child: col.locked
                      ? Opacity(opacity: 0.35, child: _TagoltBlockChip(block: block, color: blockClr))
                      : LongPressDraggable<_BlockDrag>(
                          data: _BlockDrag(colIdx: colIdx, colId: col.id, block: block, shiftBoxId: _boxId),
                          delay: const Duration(milliseconds: 400),
                          dragAnchorStrategy: (draggable, context, position) {
                            final renderObject = context.findRenderObject()! as RenderBox;
                            final local = renderObject.globalToLocal(position);
                            return Offset(local.dx, 0); // anchor ghost top at finger
                          },
                          onDragStarted: () {
                            setState(() {
                              _isDragging = true;
                              _activeDrag = _BlockDrag(colIdx: colIdx, colId: col.id, block: block, shiftBoxId: _boxId);
                            });
                          },
                          onDragEnd: (_) => _clearDragState(),
                          onDraggableCanceled: (_, __) => _clearDragState(),
                          feedback: Material(
                            color: Colors.transparent,
                            child: Opacity(
                              opacity: 0.7,
                              child: SizedBox(
                                width: subWidth,
                                height: height,
                                child: _TagoltBlockChip(block: block, color: blockClr),
                              ),
                            ),
                          ),
                          childWhenDragging: Opacity(
                            opacity: 0.3,
                            child: _TagoltBlockChip(block: block, color: blockClr),
                          ),
                          child: _TagoltBlockChip(block: block, color: blockClr),
                        ),
                );
              }),
              // Break bands — on top of blocks
            ],
          ),
        );
      },
    );
  }

  /// Break bands inside each column's Stack (on top of blocks).
  /// Full-width break bands covering the entire shift box.
  List<Widget> _buildShiftBreakBands(List<ScheduleColumn> columns, int minStart, double topOffset) {
    if (columns.isEmpty) return [];
    final col0 = columns.first;
    if (col0.parentShiftId == null) return [];
    final db = AppDatabase.instance;
    final shift = db.shifts.where((s) => s.id == col0.parentShiftId).firstOrNull;
    if (shift == null || shift.breaks.isEmpty) return [];

    final shiftColor = getShiftColor(shift.colorSlot);
    final totalWidth = columns.length * (_kTagoltColW + _kTagoltColGap) - _kTagoltColGap;

    return shift.breaks.map((brk) {
      final topPx = topOffset + _tagoltMinToY(brk.startMins, minStart);
      final height = brk.durationMins * _kTagoltPxPerMin;
      return Positioned(
        left: 0,
        width: totalWidth,
        top: topPx,
        height: height,
        child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white.withOpacity(0.5),
            ),
            child: Container(
              decoration: BoxDecoration(
                color: shiftColor.withOpacity(0.12),
                border: Border.all(
                  color: shiftColor.withOpacity(0.5),
                  width: 1.0,
                ),
              ),
              child: CustomPaint(
                painter: _DashedLinePainter(color: shiftColor.withOpacity(0.3)),
              ),
            ),
          ),
        ),
      );
    }).toList();
  }

  List<Widget> _buildColumnBreakBands(ScheduleColumn col, int colIdx, int minStart, double stripOffset) {
    if (col.parentShiftId == null) return [];
    final db = AppDatabase.instance;
    final shift = db.shifts.where((s) => s.id == col.parentShiftId).firstOrNull;
    if (shift == null || shift.breaks.isEmpty) return [];

    // Determine if this column is first/last in its shift instance within this box
    final cols = widget.columns;
    final isFirst = colIdx == 0 ||
        cols[colIdx - 1].parentShiftId != col.parentShiftId ||
        cols[colIdx - 1].sourceDropIndex != col.sourceDropIndex;
    final isLast = colIdx == cols.length - 1 ||
        cols[colIdx + 1].parentShiftId != col.parentShiftId ||
        cols[colIdx + 1].sourceDropIndex != col.sourceDropIndex;

    final shiftColor = getShiftColor(shift.colorSlot);
    return shift.breaks.map((brk) {
      final topPx = stripOffset + _tagoltMinToY(brk.startMins, minStart);
      final height = brk.durationMins * _kTagoltPxPerMin;
      return Positioned(
        left: isFirst ? 0.0 : -_kTagoltColGap,
        right: isLast ? 0.0 : -_kTagoltColGap,
        top: topPx,
        height: height,
        child: IgnorePointer(
          child: Container(
            color: Colors.white.withOpacity(0.45),
          ),
        ),
      );
    }).toList();
  }

  // ── Role strips ───────────────────────────────────────────────────────────

  List<Widget> _buildRoleStrips(List<ScheduleColumn> columns, AppDatabase db, double topOffset) {
    final widgets = <Widget>[];
    final seenRoles = <String>{}; // compound: "roleId:dropIndex"

    for (int ci = 0; ci < columns.length; ci++) {
      final col = columns[ci];
      final roleIds = col.blocks.where((b) => b.roleId != null).map((b) => b.roleId!).toSet();
      for (final roleId in roleIds) {
        final roleKey = '$roleId:${col.sourceDropIndex}';
        if (seenRoles.contains(roleKey)) continue;
        seenRoles.add(roleKey);

        final role = db.roles.where((r) => r.id == roleId).firstOrNull;
        if (role == null) continue;
        final roleColor = getRoleColor(role.colorSlot);
        final left = ci * (_kTagoltColW + _kTagoltColGap);

        final roleBlocks = col.blocks.where((b) => b.roleId == roleId).toList();
        widgets.add(Positioned(
          left: left.toDouble(), top: topOffset - 4,
          width: _kTagoltColW, height: _kTagoltStripH + 8,
          child: Center(
            child: SizedBox(
              height: _kTagoltStripH,
              child: Container(
                decoration: BoxDecoration(
                  color: roleColor,
                  borderRadius: BorderRadius.zero,
                ),
                alignment: Alignment.centerLeft,
                padding: const EdgeInsets.only(left: 4),
                child: Text(role.name, style: const TextStyle(fontSize: 7, fontWeight: FontWeight.w700, color: Colors.white),
                  maxLines: 1, overflow: TextOverflow.ellipsis),
              ),
            ),
          ),
        ));
      }
    }
    return widgets;
  }

  // ── Role overlays (fátyol) ────────────────────────────────────────────────

  List<Widget> _buildRoleOverlays(List<ScheduleColumn> columns, AppDatabase db, double topOffset, double height) {
    final widgets = <Widget>[];
    for (int ci = 0; ci < columns.length; ci++) {
      final col = columns[ci];
      final roleId = col.blocks.where((b) => b.roleId != null).map((b) => b.roleId!).firstOrNull;
      if (roleId == null) continue;
      final role = db.roles.where((r) => r.id == roleId).firstOrNull;
      if (role == null) continue;
      final roleColor = getRoleColor(role.colorSlot);
      final left = ci * (_kTagoltColW + _kTagoltColGap);

      widgets.add(Positioned(
        left: left.toDouble(), top: topOffset,
        width: _kTagoltColW, height: height,
        child: IgnorePointer(
          child: Container(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                colors: [roleColor.withOpacity(0.08), roleColor.withOpacity(0.04)],
                begin: Alignment.topCenter, end: Alignment.bottomCenter,
              ),
            ),
          ),
        ),
      ));
    }
    return widgets;
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Block chip (skill block with tag badge)
// ══════════════════════════════════════════════════════════════════════════════

class _TagoltBlockChip extends StatelessWidget {
  final ScheduleBlock block;
  final Color color;

  const _TagoltBlockChip({required this.block, required this.color});

  @override
  Widget build(BuildContext context) {
    final chip = Container(
      constraints: const BoxConstraints.expand(),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(5),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
      child: Text(
        block.name,
        style: const TextStyle(fontSize: 8, color: Colors.white, fontWeight: FontWeight.w600, height: 1.2,
          shadows: [Shadow(color: Color(0x66000000), blurRadius: 2)]),
        maxLines: 3, overflow: TextOverflow.ellipsis,
      ),
    );

    // Tag badge
    if (block.tagId == null) return chip;
    final tag = AppDatabase.instance.tags.where((t) => t.id == block.tagId).firstOrNull;
    if (tag == null) return chip;
    final tagGradient = getTagGradient(tag.colorSlot);

    return Stack(
      fit: StackFit.expand,
      clipBehavior: Clip.none,
      children: [
        chip,
        Positioned(
          top: -4, right: -4,
          child: Container(
            width: 14, height: 14,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(colors: tagGradient),
              border: Border.all(color: Colors.white, width: 1),
            ),
            child: const Icon(Icons.local_offer, size: 7, color: Colors.white),
          ),
        ),
      ],
    );
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Event Block (unchanged from original)
// ══════════════════════════════════════════════════════════════════════════════

class _EventBlock extends StatelessWidget {
  final Event event;
  final String dateKey;
  final VoidCallback onChanged;

  const _EventBlock({required this.event, required this.dateKey, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    final eventColor = getEventColor(event.colorSlot);
    final workers = event.assignedWorkerIds
        .map((id) => db.getWorkerById(id))
        .where((w) => w != null)
        .toList();

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        border: Border.all(color: eventColor.withValues(alpha: 0.5), width: 1.5),
        borderRadius: BorderRadius.circular(10),
        color: AppColors.background,
      ),
      padding: const EdgeInsets.all(8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          GestureDetector(
            onTap: () {
              Navigator.of(context).push(MaterialPageRoute(
                builder: (_) => EditEventScreen(eventId: event.id, onEventUpdated: onChanged),
              ));
            },
            child: Row(
              children: [
                Container(width: 8, height: 8, decoration: BoxDecoration(shape: BoxShape.circle, color: eventColor)),
                const SizedBox(width: 6),
                Expanded(child: Text(event.name, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: eventColor))),
                Text(
                  '${event.startDateTime.hour.toString().padLeft(2, '0')}:${event.startDateTime.minute.toString().padLeft(2, '0')} – ${event.endDateTime.hour.toString().padLeft(2, '0')}:${event.endDateTime.minute.toString().padLeft(2, '0')}',
                  style: TextStyle(fontSize: 9, color: AppColors.textSecondary),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          DragTarget<String>(
            onWillAcceptWithDetails: (_) => true,
            onAcceptWithDetails: (d) {
              db.assignWorkerToEvent(event.id, d.data).then((_) => onChanged());
            },
            builder: (_, candidates, __) {
              final hovering = candidates.isNotEmpty;
              return Container(
                constraints: const BoxConstraints(minHeight: 36),
                padding: const EdgeInsets.all(4),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  border: hovering
                      ? Border.all(color: eventColor, width: 1.5)
                      : Border.all(color: AppColors.border, width: 0.5),
                  color: hovering ? eventColor.withValues(alpha: 0.1) : null,
                ),
                child: workers.isEmpty
                    ? Center(child: Text('Húzz ide workert', style: TextStyle(fontSize: 9, color: AppColors.textSecondary)))
                    : Wrap(
                        spacing: 4, runSpacing: 4,
                        children: workers.map((w) {
                          final wGrad = getWorkerGradient(w!.colorSlot);
                          return Stack(
                            children: [
                              Container(
                                width: 28, height: 28,
                                decoration: BoxDecoration(shape: BoxShape.circle, gradient: LinearGradient(colors: wGrad)),
                                child: Icon(getIconData(w.iconSlot), size: 12, color: Colors.white),
                              ),
                              Positioned(
                                top: 0, right: 0,
                                child: GestureDetector(
                                  onTap: () => db.removeWorkerFromEvent(event.id, w.id).then((_) => onChanged()),
                                  child: Container(
                                    width: 12, height: 12,
                                    decoration: const BoxDecoration(color: Colors.red, shape: BoxShape.circle),
                                    child: const Icon(Icons.close, size: 8, color: Colors.white),
                                  ),
                                ),
                              ),
                            ],
                          );
                        }).toList(),
                      ),
              );
            },
          ),
        ],
      ),
    );
  }
}

// ── Dashed circle painter for empty worker slots ────────────────────────────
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

/// Horizontal dashed line painter for break bands.
class _DashedLinePainter extends CustomPainter {
  final Color color;
  const _DashedLinePainter({required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1.0
      ..style = PaintingStyle.stroke;
    const dashW = 6.0, gapW = 4.0;
    final y = size.height / 2;
    double x = 0;
    while (x < size.width) {
      canvas.drawLine(Offset(x, y), Offset(min(x + dashW, size.width), y), paint);
      x += dashW + gapW;
    }
  }

  @override
  bool shouldRepaint(covariant _DashedLinePainter old) => old.color != color;
}
