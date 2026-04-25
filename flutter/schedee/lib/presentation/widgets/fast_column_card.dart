import 'package:flutter/material.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'dart:math';
import '../../core/database/app_database.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/event.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/drag_state.dart';

// ─── Constants ───────────────────────────────────────────────────────────────

const int _kMaxVisibleCols = 7;
const double _kColBarWidth = 36.0;
const double _kColBarGap = 4.0;
const double _kCardPadding = 12.0;
const double _kWorkerSlotSize = 32.0;
const double _kBarAreaHeight = 120.0;

// Fixed dimensions — always 7-column size
const double _kCardInnerWidth =
    _kMaxVisibleCols * _kColBarWidth + (_kMaxVisibleCols - 1) * _kColBarGap;
const double _kContentHeight = _kBarAreaHeight + 6 + _kWorkerSlotSize;

// Autoscroll
const double _kAutoScrollEdge = 32.0;
const double _kAutoScrollSpeed = 150.0;

// ─── _CardPage model ─────────────────────────────────────────────────────────

class _CardPage {
  final String name;
  final String? shiftId;
  final List<ScheduleColumn> columns;
  const _CardPage({required this.name, this.shiftId, required this.columns});
}

// ─── FastColumnCard ──────────────────────────────────────────────────────────

class FastColumnCard extends StatefulWidget {
  final DaySchedule daySchedule;
  final VoidCallback? onChanged;

  const FastColumnCard({
    super.key,
    required this.daySchedule,
    this.onChanged,
  });

  @override
  State<FastColumnCard> createState() => _FastColumnCardState();
}

class _FastColumnCardState extends State<FastColumnCard> {
  int _currentPageIndex = 0;
  int _currentEventPageIndex = 0;
  bool _showEvents = false;

  List<_CardPage> _buildSchedulePages() {
    final db = AppDatabase.instance;
    final schedule = widget.daySchedule;
    final columns = schedule.columns;

    // One page per drop (unit drop). A drop may create multiple columns.
    // Group columns by their sourceDropIndex.
    final Map<int, List<ScheduleColumn>> byDrop = {};
    for (final col in columns) {
      byDrop.putIfAbsent(col.sourceDropIndex, () => []).add(col);
    }

    final List<_CardPage> pages = [];
    final sortedDropIndices = byDrop.keys.toList()..sort();

    for (final dropIdx in sortedDropIndices) {
      final dropCols = byDrop[dropIdx]!;
      String name;
      if (dropIdx < schedule.dropHistory.length) {
        final drop = schedule.dropHistory[dropIdx];
        if (drop.unitType == 'shift') {
          final shift = db.getShiftById(drop.unitId);
          name = shift?.name ?? drop.unitId;
        } else if (drop.unitType == 'role') {
          final role = db.getRoleById(drop.unitId);
          name = role?.name ?? drop.unitId;
        } else {
          final skill = db.getSkillById(drop.unitId);
          name = skill?.name ?? drop.unitId;
        }
      } else {
        // Fallback — use column name, then role name, then shift name
        final first = dropCols.first;
        if (first.name.isNotEmpty) {
          name = first.name;
        } else if (first.blocks.isNotEmpty && first.blocks.first.roleId != null) {
          final role = db.getRoleById(first.blocks.first.roleId!);
          name = role?.name ?? 'Role';
        } else if (first.parentShiftId != null) {
          final shift = db.getShiftById(first.parentShiftId!);
          name = shift?.name ?? 'Shift';
        } else {
          name = 'Egyeb';
        }
      }
      pages.add(_CardPage(
        name: name,
        shiftId: dropCols.first.parentShiftId,
        columns: dropCols,
      ));
    }

    return pages;
  }

  List<Event> _getEvents() {
    return AppDatabase.instance.getEventsForDate(widget.daySchedule.dateKey);
  }

  @override
  Widget build(BuildContext context) {
    final schedulePages = _buildSchedulePages();
    final events = _getEvents();
    final hasEvents = events.isNotEmpty;
    final hasSchedule = schedulePages.isNotEmpty;

    if (!hasSchedule && hasEvents) _showEvents = true;

    if (_showEvents) {
      if (_currentEventPageIndex >= events.length) {
        _currentEventPageIndex = max(0, events.length - 1);
      }
    } else {
      if (schedulePages.isEmpty) return const SizedBox.shrink();
      if (_currentPageIndex >= schedulePages.length) {
        _currentPageIndex = schedulePages.length - 1;
      }
    }

    final currentSchedulePage = (!_showEvents && hasSchedule)
        ? schedulePages[_currentPageIndex]
        : null;
    final currentEvent = (_showEvents && hasEvents)
        ? events[_currentEventPageIndex]
        : null;

    return ValueListenableBuilder<String?>(
      valueListenable: DragState.draggedWorkerId,
      builder: (context, draggedId, _) {
        return Container(
          width: _kCardInnerWidth + 2 * _kCardPadding,
          decoration: BoxDecoration(
            color: AppColors.surface,
            borderRadius: BorderRadius.circular(14),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.08),
                blurRadius: 12,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          padding: const EdgeInsets.all(_kCardPadding),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildHeader(
                schedulePages: schedulePages,
                events: events,
                hasEvents: hasEvents,
                hasSchedule: hasSchedule,
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: _kContentHeight,
                width: _kCardInnerWidth,
                child: _showEvents && currentEvent != null
                    ? _EventPageContent(
                        event: currentEvent,
                        dateKey: widget.daySchedule.dateKey,
                        onChanged: () {
                          setState(() {});
                          widget.onChanged?.call();
                        },
                      )
                    : currentSchedulePage != null
                        ? _ColumnsArea(
                            columns: currentSchedulePage.columns,
                            dateKey: widget.daySchedule.dateKey,
                            draggedWorkerId: draggedId,
                            onChanged: () {
                              setState(() {});
                              widget.onChanged?.call();
                            },
                          )
                        : const SizedBox.shrink(),
              ),
            ],
          ),
        );
      },
    );
  }

  Widget _buildHeader({
    required List<_CardPage> schedulePages,
    required List<Event> events,
    required bool hasEvents,
    required bool hasSchedule,
  }) {
    final String pageName;
    final int currentIndex;
    final int totalPages;
    final VoidCallback? onPrevious;
    final VoidCallback? onNext;

    if (_showEvents) {
      pageName = events.isNotEmpty ? events[_currentEventPageIndex].name : '';
      currentIndex = _currentEventPageIndex;
      totalPages = events.length;
      onPrevious = _currentEventPageIndex > 0
          ? () => setState(() => _currentEventPageIndex--)
          : null;
      onNext = _currentEventPageIndex < events.length - 1
          ? () => setState(() => _currentEventPageIndex++)
          : null;
    } else {
      pageName = schedulePages.isNotEmpty
          ? schedulePages[_currentPageIndex].name
          : '';
      currentIndex = _currentPageIndex;
      totalPages = schedulePages.length;
      onPrevious = _currentPageIndex > 0
          ? () => setState(() => _currentPageIndex--)
          : null;
      onNext = _currentPageIndex < schedulePages.length - 1
          ? () => setState(() => _currentPageIndex++)
          : null;
    }

    final showToggle = hasEvents && hasSchedule;

    return SizedBox(
      width: _kCardInnerWidth,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          // Centered nav — chevrons beside title, counter below
          Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: onPrevious,
                      child: SizedBox(
                        width: 32, height: 28,
                        child: Center(
                          child: Text('‹', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: onPrevious != null ? AppColors.textSecondary : AppColors.border)),
                        ),
                      ),
                    ),
                    ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: showToggle ? _kCardInnerWidth - 120 : _kCardInnerWidth - 60),
                      child: Text(
                        pageName,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.text,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                      ),
                    ),
                    GestureDetector(
                      behavior: HitTestBehavior.opaque,
                      onTap: onNext,
                      child: SizedBox(
                        width: 32, height: 28,
                        child: Center(
                          child: Text('›', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: onNext != null ? AppColors.textSecondary : AppColors.border)),
                        ),
                      ),
                    ),
                  ],
                ),
                // Always reserve space for counter to keep card height constant
                const SizedBox(height: 2),
                SizedBox(
                  height: 14,
                  child: totalPages > 1
                      ? Text(
                          '${currentIndex + 1}/$totalPages',
                          style: const TextStyle(fontSize: 11, color: AppColors.textSecondary),
                        )
                      : null,
                ),
              ],
            ),
          ),
          // Toggle button — floating, right edge, doesn't affect layout
          if (showToggle)
            Positioned(
              right: 0,
              top: 0,
              child: Material(
                color: Colors.transparent,
                shape: const CircleBorder(),
                clipBehavior: Clip.hardEdge,
                child: InkWell(
                  onTap: () => setState(() => _showEvents = !_showEvents),
                  splashColor: AppColors.border,
                  highlightColor: AppColors.border.withOpacity(0.3),
                  child: Container(
                    width: 28,
                    height: 28,
                    child: Center(
                      child: SvgPicture.asset(
                        _showEvents
                            ? 'assets/icons/lucide_calendar_1.svg'
                            : 'assets/icons/lucide_chart_column_stacked.svg',
                        width: _showEvents ? 14 : 15.4,
                        height: _showEvents ? 14 : 15.4,
                        colorFilter: ColorFilter.mode(AppColors.textSecondary, BlendMode.srcIn),
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

// ─── _ColumnsArea (combined bars + slots, global pointer autoscroll) ─────────

class _ColumnsArea extends StatefulWidget {
  final List<ScheduleColumn> columns;
  final String dateKey;
  final String? draggedWorkerId;
  final VoidCallback onChanged;

  const _ColumnsArea({
    required this.columns,
    required this.dateKey,
    this.draggedWorkerId,
    required this.onChanged,
  });

  @override
  State<_ColumnsArea> createState() => _ColumnsAreaState();
}

class _ColumnsAreaState extends State<_ColumnsArea>
    with SingleTickerProviderStateMixin {
  final ScrollController _scrollCtrl = ScrollController();
  late final Ticker _ticker;
  double _autoScrollDir = 0;
  Duration _lastTick = Duration.zero;
  final GlobalKey _areaKey = GlobalKey();

  @override
  void initState() {
    super.initState();
    _ticker = createTicker(_onTick);
    GestureBinding.instance.pointerRouter.addGlobalRoute(_globalPointerRoute);
  }

  @override
  void dispose() {
    GestureBinding.instance.pointerRouter.removeGlobalRoute(_globalPointerRoute);
    _ticker.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  void _globalPointerRoute(PointerEvent event) {
    // Only autoscroll during worker drag
    if (widget.draggedWorkerId == null) {
      if (_ticker.isActive) _stopAutoScroll();
      return;
    }
    if (event is PointerMoveEvent) {
      _handleDragMove(event.position);
    } else if (event is PointerUpEvent || event is PointerCancelEvent) {
      _stopAutoScroll();
    }
  }

  void _handleDragMove(Offset globalPos) {
    final box = _areaKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.attached) return;
    final local = box.globalToLocal(globalPos);
    final w = box.size.width;

    // Only autoscroll when pointer is within vertical bounds of the area
    if (local.dy < 0 || local.dy > box.size.height) {
      if (_ticker.isActive) _stopAutoScroll();
      return;
    }

    double dir = 0;
    if (local.dx < _kAutoScrollEdge && local.dx > -_kAutoScrollEdge) {
      dir = -1;
    } else if (local.dx > w - _kAutoScrollEdge && local.dx < w + _kAutoScrollEdge) {
      dir = 1;
    }

    if (dir != 0 && !_ticker.isActive) {
      _lastTick = Duration.zero;
      _ticker.start();
    } else if (dir == 0 && _ticker.isActive) {
      _ticker.stop();
    }
    _autoScrollDir = dir;
  }

  void _onTick(Duration elapsed) {
    if (_autoScrollDir == 0 || !_scrollCtrl.hasClients) return;
    final dt = _lastTick == Duration.zero
        ? 0.016
        : (elapsed - _lastTick).inMicroseconds / 1e6;
    _lastTick = elapsed;
    final offset = _scrollCtrl.offset + _autoScrollDir * _kAutoScrollSpeed * dt;
    _scrollCtrl.jumpTo(offset.clamp(0.0, _scrollCtrl.position.maxScrollExtent));
  }

  void _stopAutoScroll() {
    _autoScrollDir = 0;
    if (_ticker.isActive) _ticker.stop();
  }

  @override
  Widget build(BuildContext context) {
    // Filter out empty columns (no blocks)
    final visibleColumns = widget.columns.where((c) => c.blocks.isNotEmpty).toList();
    if (visibleColumns.isEmpty) return const SizedBox.shrink();

    int globalStart = 24 * 60;
    int globalEnd = 0;

    for (final col in visibleColumns) {
      for (final block in col.blocks) {
        if (block.startMins < globalStart) globalStart = block.startMins;
        // Overnight blocks: effective end extends past midnight
        final effectiveEnd = block.endMins < block.startMins
            ? block.endMins + 1440
            : block.endMins;
        if (effectiveEnd > globalEnd) globalEnd = effectiveEnd;
      }
    }

    if (globalStart >= globalEnd) {
      globalStart = 8 * 60;
      globalEnd = 20 * 60;
    }

    final needsScroll = visibleColumns.length > _kMaxVisibleCols;
    final isDragging = widget.draggedWorkerId != null;

    Widget row = Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        for (int i = 0; i < visibleColumns.length; i++) ...[
          if (i > 0) SizedBox(width: _kColBarGap),
          _ColumnWithSlot(
            column: visibleColumns[i],
            globalStart: globalStart,
            globalEnd: globalEnd,
            dateKey: widget.dateKey,
            isDragging: isDragging,
            draggedWorkerId: widget.draggedWorkerId,
            onChanged: widget.onChanged,
          ),
        ],
      ],
    );

    if (needsScroll) {
      return SizedBox(
        key: _areaKey,
        width: _kCardInnerWidth,
        child: SingleChildScrollView(
          controller: _scrollCtrl,
          scrollDirection: Axis.horizontal,
          child: row,
        ),
      );
    }

    return SizedBox(
      key: _areaKey,
      width: _kCardInnerWidth,
      child: Center(child: row),
    );
  }
}

// ─── _ColumnWithSlot (bar + avatar combined, single DragTarget) ──────────────

class _ColumnWithSlot extends StatelessWidget {
  final ScheduleColumn column;
  final int globalStart;
  final int globalEnd;
  final String dateKey;
  final bool isDragging;
  final String? draggedWorkerId;
  final VoidCallback onChanged;

  const _ColumnWithSlot({
    required this.column,
    required this.globalStart,
    required this.globalEnd,
    required this.dateKey,
    required this.isDragging,
    this.draggedWorkerId,
    required this.onChanged,
  });

  bool _canWorkerDrop() {
    if (draggedWorkerId == null) return false;
    final db = AppDatabase.instance;
    final worker = db.getWorkerById(draggedWorkerId!);
    if (worker == null) return false;

    final requiredSkillIds = <String>{};
    for (final b in column.blocks) {
      if (b.skillId != null) requiredSkillIds.add(b.skillId!);
    }
    if (requiredSkillIds.isEmpty) return true;
    return requiredSkillIds.every((id) => worker.competencyIds.contains(id));
  }

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    final workerId = column.assignedWorkerId;
    final worker = workerId != null ? db.getWorkerById(workerId) : null;
    final isAssigned = worker != null;

    // ── Assigned column: hidden during drag ──
    if (isAssigned) {
      return AnimatedOpacity(
        duration: const Duration(milliseconds: 200),
        opacity: isDragging ? 0.0 : 1.0,
        child: SizedBox(
          width: _kColBarWidth,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildBar(highlight: false),
              const SizedBox(height: 6),
              _buildAssignedSlot(worker),
            ],
          ),
        ),
      );
    }

    // ── Empty: check competency ──
    final canDrop = !isDragging || _canWorkerDrop();

    // No competency → hidden
    if (isDragging && !canDrop) {
      return AnimatedOpacity(
        duration: const Duration(milliseconds: 200),
        opacity: 0.0,
        child: SizedBox(
          width: _kColBarWidth,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildBar(highlight: false),
              const SizedBox(height: 6),
              _buildEmptySlot(highlight: false),
            ],
          ),
        ),
      );
    }

    // Has competency → DragTarget, highlight on hover
    return DragTarget<String>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (details) async {
        final success = await db.assignWorkerToScheduleColumn(
          dateKey,
          column.id,
          details.data,
        );
        if (success) onChanged();
      },
      builder: (context, candidateData, rejectedData) {
        final isHovering = candidateData.isNotEmpty;

        return SizedBox(
          width: _kColBarWidth,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              _buildBar(highlight: isHovering),
              const SizedBox(height: 6),
              _buildEmptySlot(highlight: isHovering),
            ],
          ),
        );
      },
    );
  }

  Widget _buildBar({required bool highlight}) {
    final totalRange = globalEnd - globalStart;

    final sortedBlocks = List<ScheduleBlock>.from(column.blocks)
      ..sort((a, b) => a.startMins.compareTo(b.startMins));

    // Assign lanes for parallel (overlapping) blocks
    final lanes = _assignLanes(sortedBlocks);
    // Per-block concurrent count (how many lanes are active during this block)
    final concurrentMap = _concurrentPerBlock(sortedBlocks, lanes);

    Widget bar = Container(
      width: _kColBarWidth,
      height: _kBarAreaHeight,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(6),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(6),
        child: Stack(
          children: [
            Container(color: const Color(0xFFE9ECEF)),
            for (final block in sortedBlocks)
              _buildBlockBar(block, totalRange, lanes[block.id] ?? 0, concurrentMap[block.id] ?? 1),
          ],
        ),
      ),
    );

    if (highlight) {
      bar = Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(8),
          border: Border.all(color: AppColors.primary, width: 2),
        ),
        child: bar,
      );
    }

    return bar;
  }

  /// Assign each block to a lane (0-based) so overlapping blocks sit side-by-side.
  Map<String, int> _assignLanes(List<ScheduleBlock> sortedBlocks) {
    final Map<String, int> lanes = {};
    // Each lane tracks the effective end of its last block
    final List<int> laneEnds = [];
    for (final block in sortedBlocks) {
      final effectiveEnd = block.endMins < block.startMins
          ? block.endMins + 1440
          : block.endMins;
      int assignedLane = -1;
      for (int i = 0; i < laneEnds.length; i++) {
        if (laneEnds[i] <= block.startMins) {
          assignedLane = i;
          laneEnds[i] = effectiveEnd;
          break;
        }
      }
      if (assignedLane < 0) {
        assignedLane = laneEnds.length;
        laneEnds.add(effectiveEnd);
      }
      lanes[block.id] = assignedLane;
    }
    return lanes;
  }

  /// For each block, count how many blocks overlap with it (including itself).
  Map<String, int> _concurrentPerBlock(List<ScheduleBlock> blocks, Map<String, int> lanes) {
    final Map<String, int> result = {};
    for (final block in blocks) {
      final bEnd = block.endMins < block.startMins
          ? block.endMins + 1440
          : block.endMins;
      int concurrent = 1;
      for (final other in blocks) {
        if (other.id == block.id) continue;
        final oEnd = other.endMins < other.startMins
            ? other.endMins + 1440
            : other.endMins;
        if (block.startMins < oEnd && bEnd > other.startMins) {
          concurrent++;
        }
      }
      result[block.id] = concurrent;
    }
    return result;
  }

  Widget _buildBlockBar(ScheduleBlock block, int totalRange, int lane, int numLanes) {
    if (totalRange <= 0) return const SizedBox.shrink();

    // Overnight blocks: effective end extends past midnight
    final effectiveEnd = block.endMins < block.startMins
        ? block.endMins + 1440
        : block.endMins;
    final topFraction = (block.startMins - globalStart) / totalRange;
    final heightFraction = (effectiveEnd - block.startMins) / totalRange;
    final skillColor = getSkillColor(block.colorSlot);
    final laneWidth = _kColBarWidth / numLanes;

    return Positioned(
      bottom: topFraction * _kBarAreaHeight,
      left: lane * laneWidth,
      width: laneWidth,
      height: max(2.0, heightFraction * _kBarAreaHeight),
      child: Container(
        color: skillColor,
        alignment: Alignment.topCenter,
        padding: const EdgeInsets.only(top: 1),
        child: Text(
          block.name,
          style: const TextStyle(
            fontSize: 6,
            color: Colors.white,
            fontWeight: FontWeight.w600,
            height: 1.1,
          ),
          maxLines: 1,
          overflow: TextOverflow.clip,
          textAlign: TextAlign.center,
        ),
      ),
    );
  }

  Widget _buildAssignedSlot(dynamic worker) {
    final colors = getWorkerGradient(worker.colorSlot);
    final icon = getIconData(worker.iconSlot);
    final hasCustomColor = column.customColorSlot != null;
    final colColor = hasCustomColor ? getColumnGradient(column.customColorSlot!)[0] : null;

    return GestureDetector(
      onTap: () async {
        await AppDatabase.instance.unassignWorkerFromScheduleColumn(
          dateKey,
          column.id,
        );
        onChanged();
      },
      child: Container(
        width: _kWorkerSlotSize,
        height: _kWorkerSlotSize,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: colors,
          ),
          border: hasCustomColor
              ? Border.all(color: colColor!, width: 2.5)
              : null,
        ),
        child: Center(
          child: Icon(icon, size: 16, color: Colors.white),
        ),
      ),
    );
  }

  Widget _buildEmptySlot({required bool highlight}) {
    final hasCustomColor = column.customColorSlot != null;
    final colColor = hasCustomColor
        ? getColumnGradient(column.customColorSlot!)[0]
        : const Color(0xFFADB5BD);

    Widget slot = Container(
      width: _kWorkerSlotSize,
      height: _kWorkerSlotSize,
      decoration: highlight
          ? BoxDecoration(
              shape: BoxShape.circle,
              border: Border.all(color: AppColors.primary, width: 2),
            )
          : const BoxDecoration(shape: BoxShape.circle),
      child: CustomPaint(
        painter: highlight ? null : _DashedCirclePainter(color: colColor.withOpacity(0.4)),
        child: Center(
          child: Icon(
            Icons.person_add,
            size: 14,
            color: highlight ? AppColors.primary : colColor.withOpacity(0.5),
          ),
        ),
      ),
    );

    return slot;
  }
}

// ─── _EventPageContent ────────────────────────────────────────────────────────

class _EventPageContent extends StatefulWidget {
  final Event event;
  final String dateKey;
  final VoidCallback onChanged;

  const _EventPageContent({required this.event, required this.dateKey, required this.onChanged});

  @override
  State<_EventPageContent> createState() => _EventPageContentState();
}

class _EventPageContentState extends State<_EventPageContent> {
  int _workerPage = 0;

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    final event = widget.event;
    final eventColor = getEventColor(event.colorSlot);
    final workers = event.assignedWorkerIds
        .map((id) => db.getWorkerById(id))
        .where((w) => w != null)
        .toList();

    // Calculate grid: how many workers per row, 3 rows per page
    const slotW = _kWorkerSlotSize + 4; // 36px per slot (32 + 2px padding each side)
    final workersPerRow = (_kCardInnerWidth - 16) ~/ slotW; // ~7
    final workersPerPage = workersPerRow * 3;
    final totalWorkerPages = workers.isEmpty ? 0 : ((workers.length - 1) ~/ workersPerPage) + 1;
    if (_workerPage >= totalWorkerPages) _workerPage = max(0, totalWorkerPages - 1);

    final pageStart = _workerPage * workersPerPage;
    final pageEnd = min(pageStart + workersPerPage, workers.length);
    final pageWorkers = workers.isNotEmpty ? workers.sublist(pageStart, pageEnd) : <dynamic>[];

    // Entire card is the drop zone
    return DragTarget<String>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (d) {
        db.assignWorkerToEvent(event.id, d.data).then((_) {
          widget.onChanged();
          setState(() {});
        });
      },
      builder: (_, candidates, __) {
        final hovering = candidates.isNotEmpty;
        return GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: totalWorkerPages > 1
              ? () => setState(() => _workerPage = (_workerPage + 1) % totalWorkerPages)
              : null,
          child: Container(
            width: double.infinity,
            height: double.infinity,
            decoration: hovering
                ? BoxDecoration(
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: AppColors.primary, width: 2),
                    color: AppColors.primary.withOpacity(0.1),
                  )
                : null,
            padding: EdgeInsets.all(hovering ? 6 : 8),
            child: Column(
              children: [
                // Event info bar
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: eventColor,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(event.name, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w700, fontSize: 13)),
                      Text(
                        '${event.startDateTime.hour.toString().padLeft(2, '0')}:${event.startDateTime.minute.toString().padLeft(2, '0')} – ${event.endDateTime.hour.toString().padLeft(2, '0')}:${event.endDateTime.minute.toString().padLeft(2, '0')}',
                        style: TextStyle(color: Colors.white.withValues(alpha: 0.7), fontSize: 10),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                // Worker grid — 3 rows, paginated by card tap
                Expanded(
                  child: pageWorkers.isEmpty
                      ? const SizedBox.shrink()
                      : Column(
                          children: [
                            Expanded(
                              child: Wrap(
                                spacing: 4,
                                runSpacing: 4,
                                children: pageWorkers.map((w) {
                                  final wGrad = getWorkerGradient(w!.colorSlot);
                                  final wIcon = getIconData(w.iconSlot);
                                  return GestureDetector(
                                    onTap: () {
                                      db.removeWorkerFromEvent(event.id, w.id).then((_) {
                                        widget.onChanged();
                                        setState(() {});
                                      });
                                    },
                                    child: Container(
                                      width: _kWorkerSlotSize,
                                      height: _kWorkerSlotSize,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        gradient: LinearGradient(colors: wGrad),
                                      ),
                                      child: Icon(wIcon, size: 14, color: Colors.white),
                                    ),
                                  );
                                }).toList(),
                              ),
                            ),
                            if (totalWorkerPages > 1)
                              Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  '${_workerPage + 1}/$totalWorkerPages',
                                  style: const TextStyle(fontSize: 10, color: AppColors.textSecondary),
                                ),
                              ),
                          ],
                        ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

// ─── Dashed circle painter ───────────────────────────────────────────────────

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
      final startAngle = i * dashArc;
      final sweepAngle = dashArc * (1 - gapFraction);
      canvas.drawArc(
        Rect.fromCircle(center: center, radius: radius),
        startAngle,
        sweepAngle,
        false,
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _DashedCirclePainter old) => old.color != color;
}
