import 'dart:async';
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_schedule.dart';
import '../../core/models/day_card.dart';
import '../../core/models/card_pattern.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/debug_console.dart';
import '../../core/utils/column_color_resolver.dart';
import '../widgets/day_card_strip.dart';
import '../widgets/month_nav_bar.dart';

// ── Worker Schedule Section ───────────────────────────────────────────────────
//
// Worker mód fő tartalma a HeaderCard alatt.
// Lista a munkásokról, minden kártya expandálható → mini naptár.
// Manuális listener (nem ListenableBuilder) — drag közben nem rebuildelünk.

class WorkerScheduleSection extends StatefulWidget {
  const WorkerScheduleSection({super.key});

  @override
  State<WorkerScheduleSection> createState() => _WorkerScheduleSectionState();
}

class _WorkerScheduleSectionState extends State<WorkerScheduleSection> {
  late int _year;
  late int _month;

  List<Worker> _orderedWorkers = [];
  List<String> _currentOrder = [];
  bool _isDragging = false;
  Worker? _draggingWorker;
  int? _preCollapseIndex;
  Timer? _preCollapseTimer;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _year = now.year;
    _month = now.month;
    _syncFromDb();
    AppDatabase.instance.addListener(_onDbChange);
  }

  @override
  void dispose() {
    _preCollapseTimer?.cancel();
    AppDatabase.instance.removeListener(_onDbChange);
    super.dispose();
  }

  void _cancelPreCollapse() {
    _preCollapseTimer?.cancel();
    if (_preCollapseIndex != null && !_isDragging) {
      setState(() => _preCollapseIndex = null);
    }
  }

  void _onDbChange() {
    if (_isDragging) return;
    _syncFromDb();
    setState(() {});
  }

  void _syncFromDb() {
    final workers = AppDatabase.instance.workersInScheduleOrder;
    _orderedWorkers = List<Worker>.from(workers); // mutable copy!
    _currentOrder = workers.map((w) => w.id).toList();
  }

  void _prevMonth() {
    setState(() {
      if (_month == 1) { _year--; _month = 12; } else { _month--; }
    });
  }

  void _nextMonth() {
    setState(() {
      if (_month == 12) { _year++; _month = 1; } else { _month++; }
    });
  }


  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        MonthNavBar(year: _year, month: _month, onPrev: _prevMonth, onNext: _nextMonth,
          onPickMonth: (y, m) => setState(() { _year = y; _month = m; })),
        Expanded(
          child: _orderedWorkers.isEmpty
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.people_outline_rounded,
                        size: 40,
                        color: AppColors.textSecondary.withOpacity(0.4),
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'Nincsenek munkások',
                        style: TextStyle(
                          color: AppColors.textSecondary,
                          fontSize: 14,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                )
              : _buildReorderableList(),
        ),
      ],
    );
  }

  Widget _buildReorderableList() {
    return ReorderableListView.builder(
      padding: const EdgeInsets.fromLTRB(14, 8, 14, 80),
      itemCount: _orderedWorkers.length,
      proxyDecorator: (child, index, animation) {
        if (_draggingWorker != null) {
          return Material(
            color: Colors.transparent,
            elevation: 0,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: _WorkerScheduleCard(
                worker: _draggingWorker!,
                year: _year,
                month: _month,
                forceCollapsed: true,
              ),
            ),
          );
        }
        return Material(color: Colors.transparent, elevation: 0, child: child);
      },
      onReorderStart: (index) {
        _preCollapseTimer?.cancel();
        _draggingWorker = _orderedWorkers[index];
        setState(() {
          _isDragging = true;
          _preCollapseIndex = null;
        });
      },
      onReorderEnd: (index) {
        Future.delayed(const Duration(milliseconds: 400), () {
          if (!mounted) return;
          _isDragging = false;
          _draggingWorker = null;
          setState(() {});
        });
      },
      onReorder: (oldIndex, newIndex) {
        setState(() {
          if (newIndex > oldIndex) newIndex--;
          final worker = _orderedWorkers.removeAt(oldIndex);
          _orderedWorkers.insert(newIndex, worker);
          final id = _currentOrder.removeAt(oldIndex);
          _currentOrder.insert(newIndex, id);
        });
        AppDatabase.instance.persistWorkerScheduleOrder(_currentOrder.toList());
      },
      itemBuilder: (_, i) {
        final worker = _orderedWorkers[i];
        final collapsed = _isDragging || _preCollapseIndex == i;
        return RepaintBoundary(
          key: ValueKey(worker.id),
          child: Listener(
            behavior: HitTestBehavior.translucent,
            onPointerDown: (_) {
              _preCollapseTimer?.cancel();
              final idx = i;
              _preCollapseTimer = Timer(const Duration(milliseconds: 150), () {
                if (mounted && !_isDragging) {
                  setState(() => _preCollapseIndex = idx);
                }
              });
            },
            onPointerUp: (_) => _cancelPreCollapse(),
            onPointerCancel: (_) => _cancelPreCollapse(),
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: _WorkerScheduleCard(
                worker: worker,
                year: _year,
                month: _month,
                forceCollapsed: collapsed,
              ),
            ),
          ),
        );
      },
    );
  }
}

// _MonthNavBar + _NavButton removed — using shared MonthNavBar

// ── Worker Schedule Card ──────────────────────────────────────────────────────

// Cached today key — recomputed only once per frame.
String _cachedTodayKey = '';
int _cachedTodayMs = 0;
String _todayKeyGlobal() {
  final nowMs = DateTime.now().millisecondsSinceEpoch ~/ 60000; // per minute
  if (nowMs != _cachedTodayMs) {
    _cachedTodayMs = nowMs;
    final now = DateTime.now();
    _cachedTodayKey = '${now.year.toString().padLeft(4, '0')}-'
        '${now.month.toString().padLeft(2, '0')}-'
        '${now.day.toString().padLeft(2, '0')}';
  }
  return _cachedTodayKey;
}

class _WorkerScheduleCard extends StatefulWidget {
  final Worker worker;
  final int year;
  final int month;
  final bool forceCollapsed;

  const _WorkerScheduleCard({
    super.key,
    required this.worker,
    required this.year,
    required this.month,
    this.forceCollapsed = false,
  });

  @override
  State<_WorkerScheduleCard> createState() => _WorkerScheduleCardState();
}

class _WorkerScheduleCardState extends State<_WorkerScheduleCard> {
  bool _expanded = false;
  String? _activeCardId;

  int _cachedAssignedCount = 0;
  double _cachedMonthlyHours = 0;

  void _refreshCacheIfNeeded() {
    final db = AppDatabase.instance;
    final prefix = '${widget.year.toString().padLeft(4, '0')}-'
        '${widget.month.toString().padLeft(2, '0')}-';
    final wId = widget.worker.id;
    int count = 0;
    int totalMins = 0;
    for (final entry in db.allDaySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      for (final col in entry.value.columns) {
        if (col.assignedWorkerId == wId) {
          count++;
          for (final block in col.blocks) {
            totalMins += block.durationMins;
          }
        }
      }
    }
    _cachedAssignedCount = count;
    _cachedMonthlyHours = totalMins / 60.0;
  }

  @override
  Widget build(BuildContext context) {
    final gradient = getWorkerGradient(widget.worker.colorSlot);
    final accentColor = gradient.isNotEmpty ? gradient.first : AppColors.primary;

    return DragTarget<CardPattern>(
      onWillAcceptWithDetails: (_) => true,
      onAcceptWithDetails: (details) {
        AppDatabase.instance.applyCardPatternToWorker(
          details.data, widget.worker.id, widget.year, widget.month,
        );
      },
      builder: (_, cardCandidates, __) {
        final cardHover = cardCandidates.isNotEmpty;
        return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: cardHover ? Border.all(color: const Color(0xFF2ECDC4), width: 2) : null,
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A000000),
            offset: Offset(0, 2),
            blurRadius: 10,
          ),
          BoxShadow(
            color: Color(0x05000000),
            offset: Offset(0, 1),
            blurRadius: 3,
          ),
        ],
      ),
      clipBehavior: Clip.hardEdge,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _buildHeader(accentColor),
          AnimatedSize(
            duration: const Duration(milliseconds: 260),
            curve: Curves.easeInOut,
            clipBehavior: Clip.antiAlias,
            child: (_expanded && !widget.forceCollapsed)
                ? RepaintBoundary(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(10, 4, 10, 0),
                          child: DayCardStrip(
                            activeCardId: _activeCardId,
                            onCardSelected: (id) => setState(() => _activeCardId = id),
                          ),
                        ),
                        _WorkerMiniCalendar(
                          worker: widget.worker,
                          year: widget.year,
                          month: widget.month,
                          activeCardId: _activeCardId,
                        ),
                      ],
                    ),
                  )
                : const SizedBox.shrink(),
          ),
        ],
      ),
    );  // Container
      },  // DragTarget builder
    );  // DragTarget
  }

  List<Widget> _buildCardStats() {
    final w = widget.worker;
    final db = AppDatabase.instance;
    final monthCards = db.getWorkerDayCardsForMonth(w.id, widget.year, widget.month);
    final yearCards = db.getWorkerDayCardsForYear(w.id, widget.year);

    if (monthCards.isEmpty && yearCards.isEmpty && w.allowedCardIds.isEmpty) return [];

    final monthCounts = <String, int>{};
    for (final cardId in monthCards.values) {
      monthCounts[cardId] = (monthCounts[cardId] ?? 0) + 1;
    }
    final yearCounts = <String, int>{};
    for (final cardId in yearCards.values) {
      yearCounts[cardId] = (yearCounts[cardId] ?? 0) + 1;
    }

    // Only show cards that have actual usage (month or year)
    final usedIds = <String>{...monthCounts.keys, ...yearCounts.keys};
    if (usedIds.isEmpty) return [];
    final cards = usedIds
        .map((id) => db.getDayCardById(id))
        .where((c) => c != null)
        .cast<DayCard>()
        .toList();

    if (cards.isEmpty) return [];

    return [
      const SizedBox(height: 3),
      ...cards.map((card) {
        final ratio = w.cardRatio(card.id);
        final maxDays = w.cardMaxDays[card.id] ?? 0;
        final monthRaw = monthCounts[card.id] ?? 0;
        final yearRaw = yearCounts[card.id] ?? 0;
        // Apply ratio: each day dropped costs ratio cards
        final monthUsed = (monthRaw * ratio).round();
        final yearUsed = (yearRaw * ratio).round();
        final overLimit = maxDays > 0 && yearUsed >= maxDays;
        final ratioStr = ratio != 1.0 ? ' (×${ratio.toStringAsFixed(1)})' : '';
        final cardColor = DayCardColors.solid(card.type);
        return Padding(
          padding: const EdgeInsets.only(top: 3),
          child: SizedBox(
            height: 22,
            child: Row(
              children: [
                Container(
                  width: 8, height: 8,
                  decoration: BoxDecoration(color: cardColor, borderRadius: BorderRadius.circular(2)),
                ),
                const SizedBox(width: 4),
                Flexible(
                  child: Text(
                    '${card.name}  havi: $monthUsed  éves: $yearUsed${maxDays > 0 ? '/$maxDays' : ''}$ratioStr',
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: overLimit ? const Color(0xFFE53935) : const Color(0xFF64748b),
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (monthUsed > 0)
                  GestureDetector(
                    onTap: () {
                      AppDatabase.instance.clearWorkerMonthCardById(
                        w.id, widget.year, widget.month, card.id);
                    },
                    child: Padding(
                      padding: const EdgeInsets.only(left: 6),
                      child: Icon(Icons.delete_outline, size: 15, color: cardColor),
                    ),
                  ),
              ],
            ),
          ),
        );
      }),
    ];
  }

  Widget _buildHeader(Color accentColor) {
    final gradient = getWorkerGradient(widget.worker.colorSlot);
    final shadowColor = Color.fromRGBO(
      (gradient.isNotEmpty ? gradient.first : AppColors.primary).red,
      (gradient.isNotEmpty ? gradient.first : AppColors.primary).green,
      (gradient.isNotEmpty ? gradient.first : AppColors.primary).blue,
      0.30,
    );
    _refreshCacheIfNeeded();
    final count = _cachedAssignedCount;
    final hours = _cachedMonthlyHours;
    final hStr = hours == hours.roundToDouble()
        ? '${hours.round()}h'
        : '${hours.toStringAsFixed(1)}h';

    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => setState(() {
        _expanded = !_expanded;
        if (!_expanded) _activeCardId = null;
      }),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LinearGradient(
                  colors: gradient,
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                boxShadow: [
                  BoxShadow(
                    color: shadowColor,
                    offset: const Offset(0, 3),
                    blurRadius: 6,
                  ),
                ],
              ),
              child: Center(
                child: Icon(
                  getIconData(widget.worker.iconSlot),
                  size: 20,
                  color: Colors.white,
                ),
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    widget.worker.name,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: AppColors.text,
                      letterSpacing: -0.1,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  const SizedBox(height: 1),
                  Text(
                    count > 0 ? '$count műszak' : 'Nincs műszak',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w500,
                      color: Color(0xFF94a3b8),
                      height: 1.3,
                    ),
                  ),
                  if (hours > 0)
                    Text(
                      hStr,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF64748b),
                        height: 1.3,
                      ),
                    ),
                  ..._buildCardStats(),
                ],
              ),
            ),
            AnimatedRotation(
              turns: _expanded ? 0.75 : 0.25,
              duration: const Duration(milliseconds: 250),
              child: Container(
                width: 26,
                height: 26,
                decoration: BoxDecoration(
                  color: const Color(0xFFF4F4F4),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: const Padding(
                  padding: EdgeInsets.only(left: 2),
                  child: Center(
                    child: Text(
                      '›',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textSecondary,
                        height: 1.0,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ── Mini Calendar ─────────────────────────────────────────────────────────────

class _WorkerMiniCalendar extends StatelessWidget {
  final Worker worker;
  final int year;
  final int month;
  final String? activeCardId;

  static const _dayHeaders = ['H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

  static String _dk(int y, int m, int d) =>
      '${y.toString().padLeft(4, '0')}-'
      '${m.toString().padLeft(2, '0')}-'
      '${d.toString().padLeft(2, '0')}';

  const _WorkerMiniCalendar({
    required this.worker,
    required this.year,
    required this.month,
    required this.activeCardId,
  });

  @override
  Widget build(BuildContext context) {
    final daysInMonth = DateTime(year, month + 1, 0).day;
    final leadingEmpty = DateTime(year, month, 1).weekday - 1;
    final totalCells = leadingEmpty + daysInMonth;
    final rowCount = (totalCells / 7).ceil();

    final db = AppDatabase.instance;
    final Map<String, List<ScheduleColumn>> cache = {};
    for (int d = 1; d <= daysInMonth; d++) {
      final dk = _dk(year, month, d);
      final cols = db.getDayColumns(dk);
      if (cols.isNotEmpty) cache[dk] = cols;
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
          child: Column(
            children: [
              Row(
                children: _dayHeaders.map((d) => Expanded(
                  child: Text(
                    d,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 9,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textSecondary,
                      letterSpacing: 0.5,
                    ),
                  ),
                )).toList(),
              ),
              const SizedBox(height: 5),
              ...List.generate(rowCount, (row) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 3),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: List.generate(7, (col) {
                      final cellIdx = row * 7 + col;
                      if (cellIdx < leadingEmpty || cellIdx >= leadingEmpty + daysInMonth) {
                        return const Expanded(child: SizedBox());
                      }
                      final day = cellIdx - leadingEmpty + 1;
                      final dk = _dk(year, month, day);
                      return Expanded(
                        child: RepaintBoundary(
                          child: Padding(
                            padding: EdgeInsets.only(left: col > 0 ? 3 : 0),
                            child: _DayCell(
                              day: day,
                              dateKey: dk,
                              worker: worker,
                              columns: cache[dk] ?? const [],
                              activeCardId: activeCardId,
                            ),
                          ),
                        ),
                      );
                    }),
                  ),
                );
              }),
            ],
          ),
        ),
      ],
    );
  }
}

// ── Day Cell ──────────────────────────────────────────────────────────────────

class _DayCell extends StatefulWidget {
  final int day;
  final String dateKey;
  final Worker worker;
  final List<ScheduleColumn> columns;
  final String? activeCardId;

  const _DayCell({
    required this.day,
    required this.dateKey,
    required this.worker,
    required this.columns,
    required this.activeCardId,
  });

  @override
  State<_DayCell> createState() => _DayCellState();
}

class _DayCellState extends State<_DayCell> {
  int _page = 0;

  /// Check if worker is competent for all blocks in a column.
  /// Uses block skillId directly — each block represents one skill.
  bool _isCompatible(ScheduleColumn col) {
    final req = <String>{};
    for (final b in col.blocks) {
      if (b.skillId != null) req.add(b.skillId!);
    }
    return req.isEmpty || req.every((id) => widget.worker.competencyIds.contains(id));
  }

  @override
  Widget build(BuildContext context) {
    final db = AppDatabase.instance;
    final isToday = widget.dateKey == _todayKeyGlobal();
    final isPainting = widget.activeCardId != null;

    final dayCard = db.getWorkerDayCard(widget.worker.id, widget.dateKey);
    final hasCard = dayCard != null;
    final isRedCard = hasCard && dayCard.type == DayCardType.red;

    // Build eligible columns (only for non-red days)
    // Skip empty columns (no shift, no role, no blocks) — only show assignable slots
    final eligibleCols = <(ScheduleColumn, bool)>[];
    if (!isRedCard) {
      for (final col in widget.columns) {
        final isAssignedToMe = col.assignedWorkerId == widget.worker.id;
        // Always show columns where this worker is already assigned
        if (!isAssignedToMe) {
          // Skip empty columns (no shift and no blocks)
          if (col.parentShiftId == null && col.blocks.isEmpty) continue;
          if (!_isCompatible(col)) continue;
          final isTakenByOther = col.assignedWorkerId != null;
          if (isTakenByOther) continue;
        }
        eligibleCols.add((col, isAssignedToMe));
      }
    }

    // 1 worker = max 1 oszlop/nap: ha már be van osztva, csak az assigned pill marad
    final isAssignedToAny = eligibleCols.any((e) => e.$2);
    if (isAssignedToAny) {
      eligibleCols.removeWhere((e) => !e.$2);
    }

    final totalPages = eligibleCols.isEmpty ? 1 : ((eligibleCols.length + 2) ~/ 3);
    final page = _page.clamp(0, totalPages - 1);
    final pageStart = page * 3;
    final pageEnd = (pageStart + 3).clamp(0, eligibleCols.length);
    final pageItems = eligibleCols.sublist(pageStart, pageEnd);

    final chips = <Widget>[];
    for (int ci = 0; ci < pageItems.length; ci++) {
      final (col, isAssignedToMe) = pageItems[ci];
      final blockColor = resolveColumnPrimaryColor(col);
      final colIdx = pageStart + ci;
      final colName = resolveColumnName(col, index: colIdx);
      final colId = col.id;
      final bgColor = isAssignedToMe ? blockColor : Color.fromRGBO(blockColor.red, blockColor.green, blockColor.blue, 0.18);
      final borderColor = isAssignedToMe ? null : Color.fromRGBO(blockColor.red, blockColor.green, blockColor.blue, 0.40);
      chips.add(GestureDetector(
        onTap: isPainting
            ? null
            : () {
                if (isAssignedToMe) {
                  db.unassignWorkerFromScheduleColumn(widget.dateKey, colId);
                } else {
                  db.assignWorkerToScheduleColumn(widget.dateKey, colId, widget.worker.id);
                }
              },
        child: Container(
          margin: const EdgeInsets.only(top: 2),
          height: 16,
          padding: const EdgeInsets.symmetric(horizontal: 4),
          decoration: BoxDecoration(
            color: bgColor,
            borderRadius: BorderRadius.circular(99),
            border: borderColor != null
                ? Border.all(color: borderColor, width: 0.5)
                : null,
          ),
          child: Center(
            child: Text(
              colName,
              style: TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w600,
                color: isAssignedToMe ? Colors.white : blockColor,
                height: 1.0,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
        ),
      ));
    }

    // Build cell content — fixed height 84
    Widget cellContent = Container(
      height: 84,
      decoration: BoxDecoration(
        color: isToday
            ? const Color(0xFFE8FAF9)
            : hasCard
                ? DayCardColors.veil(dayCard.type)
                : (eligibleCols.isNotEmpty ? const Color(0xFFF8F9FA) : const Color(0xFFF2F3F4)),
        borderRadius: BorderRadius.circular(6),
        border: isToday
            ? Border.all(color: AppColors.primary.withOpacity(0.40), width: 1)
            : null,
      ),
      clipBehavior: Clip.hardEdge,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          // Header: day number
          Stack(
            children: [
              Padding(
                padding: EdgeInsets.only(left: 3, top: hasCard ? 4 : 6),
                child: Text(
                  '${widget.day}',
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: (isToday || hasCard) ? FontWeight.w800 : FontWeight.w500,
                    color: hasCard
                        ? DayCardColors.text(dayCard.type)
                        : isToday ? AppColors.primary : AppColors.textSecondary,
                    height: 1.1,
                  ),
                ),
              ),
              if (totalPages > 1)
                Positioned(
                  right: 2,
                  top: 1,
                  child: Text(
                    '${page + 1}/$totalPages',
                    style: const TextStyle(
                      fontSize: 7,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textSecondary,
                      height: 1.0,
                    ),
                  ),
                ),
            ],
          ),
          // Body: chips (columns)
          if (!hasCard)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 3),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: chips,
              ),
            ),
          // Card name at bottom of cell — all card types
          if (hasCard)
            const Spacer(),
          if (hasCard)
            Padding(
              padding: const EdgeInsets.only(left: 3, right: 3, bottom: 3),
              child: Text(
                dayCard.name,
                style: TextStyle(
                  fontSize: 7,
                  fontWeight: FontWeight.w700,
                  color: DayCardColors.text(dayCard.type),
                  height: 1.1,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
        ],
      ),
    );

    // Paging tap: tap cell (not pill) → next page (cyclic)
    if (totalPages > 1 && !isPainting) {
      cellContent = GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => setState(() {
          _page = (page + 1) % totalPages;
        }),
        child: cellContent,
      );
    }

    // Wrap in GestureDetector for painting mode
    if (isPainting) {
      cellContent = GestureDetector(
        onTap: () async {
          await db.toggleWorkerDayCard(widget.worker.id, widget.dateKey, widget.activeCardId!);
        },
        child: cellContent,
      );
    }

    return cellContent;
  }
}
