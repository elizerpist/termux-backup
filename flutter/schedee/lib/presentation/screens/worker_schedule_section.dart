import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/worker.dart';
import '../../core/models/day_card.dart';
import '../../core/models/card_pattern.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/debug_console.dart';
import '../widgets/day_card_strip.dart';
import '../widgets/mini_calendar_canvas.dart';
import '../widgets/mini_calendar_painter.dart';
import '../widgets/month_nav_bar.dart';

// ── Worker Schedule Section ───────────────────────────────────────────────────
//
// Worker mód fő tartalma a HeaderCard alatt.
// Lista a munkásokról, minden kártya expandálható → mini naptár.
// Manuális listener (nem ListenableBuilder) — drag közben nem rebuildelünk.

class WorkerScheduleSection extends StatefulWidget {
  /// When set to true, parent should pause GPU-heavy animations (e.g. HeaderCard
  /// gradient rotation) to reduce CanvasKit compositor pressure during drag.
  final ValueNotifier<bool>? scrollingNotifier;

  const WorkerScheduleSection({super.key, this.scrollingNotifier});

  @override
  State<WorkerScheduleSection> createState() => _WorkerScheduleSectionState();
}

class _WorkerScheduleSectionState extends State<WorkerScheduleSection> {
  late int _year;
  late int _month;

  List<Worker> _orderedWorkers = [];
  List<String> _currentOrder = [];
  bool _isDragging = false;
  int _dbGen = 0; // incremented on every DB change → cache invalidation key for children
  // Expanded state stored here so it survives card State disposal during drag
  final Set<String> _expandedIds = {};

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
    AppDatabase.instance.removeListener(_onDbChange);
    super.dispose();
  }

  void _onDbChange() {
    if (_isDragging) return;
    _syncFromDb();
    _dbGen++;
    DebugConsole.log('[WorkerSection] DB change → dbGen=$_dbGen');
    _scheduleHeightCheck(); // re-measure on data change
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

  String? _draggingId;
  Offset _lastPointerPos = Offset.zero;
  Offset _dragOffset = Offset.zero;
  final Map<String, GlobalKey> _cardKeys = {};
  final Map<String, double> _measuredHeights = {};
  final Map<String, double> _targetTops = {};
  double _stackGlobalTop = 0;
  bool _heightCheckScheduled = false;
  int _heightCheckCooldownUntil = 0; // ms — skip height checks during expand/collapse animation

  GlobalKey _keyFor(String id) => _cardKeys.putIfAbsent(id, () => GlobalKey());

  /// Predict expanded content height for a worker card.
  double _predictExpandedHeight() {
    final daysInMonth = DateTime(_year, _month + 1, 0).day;
    final leadingEmpty = DateTime(_year, _month, 1).weekday - 1;
    final rowCount = ((leadingEmpty + daysInMonth + 6) ~/ 7);
    final calHeight = MiniCalendarPainter.totalHeight(rowCount);
    // header(~64+20pad) + AnimatedContainer(DayCardStrip 36 + canvas padding 18 + calHeight)
    return 84 + 36 + 18 + calHeight;
  }

  void _scheduleHeightCheck() {
    if (_heightCheckScheduled) return;
    final now = DateTime.now().millisecondsSinceEpoch;
    if (now < _heightCheckCooldownUntil) return; // skip during animation cooldown
    _heightCheckScheduled = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _heightCheckScheduled = false;
      if (!mounted) return;
      if (DateTime.now().millisecondsSinceEpoch < _heightCheckCooldownUntil) return;
      bool changed = false;
      for (final entry in _cardKeys.entries) {
        final key = entry.value;
        if (key.currentContext != null) {
          final box = key.currentContext!.findRenderObject() as RenderBox?;
          if (box != null && box.hasSize) {
            final h = box.size.height;
            if ((_measuredHeights[entry.key] ?? -1) != h) {
              _measuredHeights[entry.key] = h;
              changed = true;
            }
          }
        }
      }
      if (changed) setState(() {});
    });
  }

  void _onDragEnd() {
    if (!_isDragging) return; // guard against double fire (onDragEnd + onDraggableCanceled)
    _isDragging = false;
    widget.scrollingNotifier?.value = false; // resume parent animations
    final id = _draggingId;
    setState(() => _draggingId = null);
    _scheduleHeightCheck(); // re-measure after drag
    AppDatabase.instance.persistWorkerScheduleOrder(
      _orderedWorkers.map((w) => w.id).toList(),
    );
    DebugConsole.log('[Drag] END "$id"');
  }

  int _dragLogThrottle = 0;

  void _updateDragState(Offset pointer) {
    if (_draggingId == null) return;
    _lastPointerPos = pointer;

    final dragIdx = _orderedWorkers.indexWhere((w) => w.id == _draggingId);
    if (dragIdx == -1) return;

    final ghostCenterLocal = pointer.dy - _dragOffset.dy + 37 - _stackGlobalTop;
    const hysteresis = 8.0;

    if (++_dragLogThrottle % 20 == 0) {
      DebugConsole.log('[Drag] pos: pointer=${pointer.dy.round()} ghost=${ghostCenterLocal.round()} '
          'stackTop=${_stackGlobalTop.round()} dragIdx=$dragIdx');
    }

    for (final dir in [-1, 1]) {
      final neighborIdx = dragIdx + dir;
      if (neighborIdx < 0 || neighborIdx >= _orderedWorkers.length) continue;

      final neighborId = _orderedWorkers[neighborIdx].id;
      final neighborTop = _targetTops[neighborId];
      if (neighborTop == null) continue;
      final neighborH = _measuredHeights[neighborId] ?? 74;
      final neighborCenter = neighborTop + neighborH / 2;

      final shouldSwap = (dir == -1 && ghostCenterLocal < neighborCenter - hysteresis) ||
                          (dir ==  1 && ghostCenterLocal > neighborCenter + hysteresis);
      if (shouldSwap) {
        final w = _orderedWorkers.removeAt(dragIdx);
        _orderedWorkers.insert(neighborIdx, w);
        final id = _currentOrder.removeAt(dragIdx);
        _currentOrder.insert(neighborIdx, id);
        // Recalc target positions immediately
        double ty = 0;
        _targetTops.clear();
        for (final wk in _orderedWorkers) {
          _targetTops[wk.id] = ty;
          ty += _measuredHeights[wk.id] ?? 74;
        }
        DebugConsole.log('[Drag] SWAP $dragIdx↔$neighborIdx');
        setState(() {});
        break;
      }
    }
  }

  Widget _buildReorderableList() {
    return Listener(
      onPointerDown: (e) {
        _lastPointerPos = e.position;
        // Pause parent animations (HeaderCard gradient rotation etc.) immediately
        // on touch — BEFORE LongPressDraggable creates its Overlay entry 300ms later.
        // This prevents CanvasKit compositor flush artifacts caused by adding a new
        // compositing layer while GPU-heavy animations are actively painting.
        widget.scrollingNotifier?.value = true;
      },
      onPointerUp: (_) {
        // Resume animations if not dragging (simple tap or scroll end).
        if (!_isDragging) widget.scrollingNotifier?.value = false;
      },
      onPointerCancel: (_) {
        if (!_isDragging) widget.scrollingNotifier?.value = false;
      },
      onPointerMove: (e) => _updateDragState(e.position),
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 80),
        child: Builder(builder: (stackCtx) {
          // Compute positions from measured heights (same as automation section)
          double y = 0;
          _targetTops.clear();
          final positions = <int, double>{};
          for (int i = 0; i < _orderedWorkers.length; i++) {
            final w = _orderedWorkers[i];
            positions[i] = y;
            _targetTops[w.id] = y;
            final h = _measuredHeights[w.id] ?? 74.0;
            y += h;
          }
          // Height check only on explicit events (DB change, drag end), not every build
          // _scheduleHeightCheck(); // DISABLED — predicted heights from expand/collapse are trusted
          WidgetsBinding.instance.addPostFrameCallback((_) {
            final rb = stackCtx.findRenderObject() as RenderBox?;
            if (rb != null && rb.attached) {
              _stackGlobalTop = rb.localToGlobal(Offset.zero).dy;
            }
          });

          return SizedBox(
            height: y,
            child: Stack(
              clipBehavior: Clip.hardEdge,
              children: List.generate(_orderedWorkers.length, (i) {
                final worker = _orderedWorkers[i];
                final isDragging = _draggingId == worker.id;
                final isExpanded = _expandedIds.contains(worker.id);

                Widget buildCard({required bool forceCollapsed, required bool expanded}) {
                  return _WorkerScheduleCard(
                    key: ValueKey('wcard_${worker.id}'),
                    worker: worker,
                    year: _year,
                    month: _month,
                    forceCollapsed: forceCollapsed,
                    dbGeneration: _dbGen,
                    initialExpanded: expanded,
                    onExpandChanged: (exp) {
                      // Cooldown: don't let _scheduleHeightCheck override predicted
                      // height during AnimatedContainer animation — prevents cascade.
                      _heightCheckCooldownUntil = DateTime.now().millisecondsSinceEpoch + 400;
                      if (exp) {
                        _expandedIds.add(worker.id);
                        _measuredHeights[worker.id] = _predictExpandedHeight();
                      } else {
                        _expandedIds.remove(worker.id);
                        _measuredHeights[worker.id] = 74; // collapsed height
                      }
                      setState(() {});
                    },
                  );
                }

                // Current height BEFORE any drag collapse — captured now so
                // childWhenDragging can maintain the exact same footprint in the
                // same frame the ghost appears (zero visual jump).
                final currentH = _measuredHeights[worker.id] ?? 74.0;

                final child = KeyedSubtree(
                  key: _keyFor(worker.id),
                  child: isDragging
                      ? SizedBox(height: currentH)
                      : buildCard(forceCollapsed: false, expanded: isExpanded),
                );

                // ALWAYS keep LongPressDraggable in the tree — even when isDragging.
                // Removing it mid-drag (old code: `isDragging ? child : LongPressDraggable(...)`)
                // disposed the widget in the SAME frame as our onDragStarted setState,
                // so childWhenDragging never actually displayed → 1-frame flash where
                // ghost + original were both painted then abruptly swapped for SizedBox.
                //
                // With LongPressDraggable always present, childWhenDragging is shown
                // atomically in the same frame as the ghost, eliminating the flash.
                final wrappedChild = LongPressDraggable<String>(
                  key: ValueKey('drag_${worker.id}'),
                  data: worker.id,
                  delay: const Duration(milliseconds: 300),
                  hapticFeedbackOnStart: true,
                  onDragStarted: () {
                    final key = _cardKeys[worker.id];
                    if (key?.currentContext != null) {
                      final box = key!.currentContext!.findRenderObject() as RenderBox?;
                      if (box != null && box.hasSize && box.attached) {
                        _dragOffset = _lastPointerPos - box.localToGlobal(Offset.zero);
                      }
                    }
                    _isDragging = true;
                    _heightCheckCooldownUntil = DateTime.now().millisecondsSinceEpoch + 400;
                    _expandedIds.remove(worker.id);
                    // DON'T set _measuredHeights to 74 yet — keep expanded height
                    // so childWhenDragging matches the card's footprint in frame 0.
                    // Collapse to 74 in the next frame → AnimatedPositioned animates.
                    DebugConsole.log('[Drag] START "${worker.name}"');
                    setState(() => _draggingId = worker.id);
                    WidgetsBinding.instance.addPostFrameCallback((_) {
                      if (!mounted || _draggingId != worker.id) return;
                      _measuredHeights[worker.id] = 74;
                      setState(() {});
                    });
                  },
                  onDragEnd: (_) => _onDragEnd(),
                  onDraggableCanceled: (_, __) => _onDragEnd(),
                  childWhenDragging: KeyedSubtree(
                    key: _keyFor(worker.id),
                    child: SizedBox(height: currentH),
                  ),
                  feedback: RepaintBoundary(
                    child: Material(
                      // MaterialType.canvas (not transparency) — avoids an extra
                      // compositing layer in CanvasKit, reducing Overlay insertion
                      // pressure that causes single-frame GPU flush artifacts.
                      type: MaterialType.canvas,
                      color: Colors.transparent,
                      child: Opacity(
                        opacity: 0.88,
                        child: SizedBox(
                          width: MediaQuery.of(context).size.width - 28,
                          child: _WorkerScheduleCard(
                            worker: worker,
                            year: _year,
                            month: _month,
                            forceCollapsed: true,
                            dbGeneration: _dbGen,
                          ),
                        ),
                      ),
                    ),
                  ),
                  child: child,
                );

                return AnimatedPositioned(
                  key: ValueKey('apos_${worker.id}'),
                  duration: const Duration(milliseconds: 260),
                  curve: Curves.easeInOut,
                  left: 0,
                  right: 0,
                  top: positions[i]!,
                  child: RepaintBoundary(child: wrappedChild),
                );
              }),
            ),
          );
        }),
      ),
    );
  }
}

// _MonthNavBar + _NavButton removed — using shared MonthNavBar

// ── Worker Schedule Card ──────────────────────────────────────────────────────

class _WorkerScheduleCard extends StatefulWidget {
  final Worker worker;
  final int year;
  final int month;
  final bool forceCollapsed;
  final int dbGeneration;
  final bool initialExpanded;
  final ValueChanged<bool>? onExpandChanged;

  const _WorkerScheduleCard({
    super.key,
    required this.worker,
    required this.year,
    required this.month,
    this.forceCollapsed = false,
    this.dbGeneration = 0,
    this.initialExpanded = false,
    this.onExpandChanged,
  });

  @override
  State<_WorkerScheduleCard> createState() => _WorkerScheduleCardState();
}

class _WorkerScheduleCardState extends State<_WorkerScheduleCard> {
  late bool _expanded = widget.initialExpanded;
  String? _activeCardId;

  @override
  void didUpdateWidget(covariant _WorkerScheduleCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    // Sync expanded state from parent (e.g. drag collapse)
    if (widget.initialExpanded != oldWidget.initialExpanded) {
      _expanded = widget.initialExpanded;
      if (!_expanded) _activeCardId = null;
    }
  }

  // ── Cache keys ──
  int _cacheYear = -1;
  int _cacheMonth = -1;
  String _cacheWorkerId = '';
  int _cacheDbGen = -1;

  // ── Header stats cache ──
  int _cachedAssignedCount = 0;
  double _cachedMonthlyHours = 0;

  // ── Card stats widget cache ──
  List<Widget>? _cachedStatWidgets;

  // ── Expanded content widget cache ──
  // Same widget instance → Flutter skips subtree rebuild during scroll frames.
  Widget? _cachedExpandedWidget;
  String _expandedCacheKey = '';

  bool get _cacheValid =>
      _cacheYear == widget.year &&
      _cacheMonth == widget.month &&
      _cacheWorkerId == widget.worker.id &&
      _cacheDbGen == widget.dbGeneration;

  void _invalidateCache() {
    _cacheYear = -1;
    _cachedStatWidgets = null;
    _cachedExpandedWidget = null;
    _expandedCacheKey = '';
  }

  void _refreshCacheIfNeeded() {
    if (_cacheValid) {
      DebugConsole.log('[WorkerCard] cache HIT "${widget.worker.name}"');
      return;
    }
    final sw = Stopwatch()..start();
    final db = AppDatabase.instance;
    final prefix = '${widget.year.toString().padLeft(4, '0')}-'
        '${widget.month.toString().padLeft(2, '0')}-';
    final wId = widget.worker.id;
    int count = 0;
    int totalMins = 0;
    int entriesScanned = 0;
    for (final entry in db.allDaySchedules.entries) {
      if (!entry.key.startsWith(prefix)) continue;
      entriesScanned++;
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
    // Update cache keys
    _cacheYear = widget.year;
    _cacheMonth = widget.month;
    _cacheWorkerId = widget.worker.id;
    _cacheDbGen = widget.dbGeneration;
    // Invalidate dependent caches
    _cachedStatWidgets = null;
    _cachedExpandedWidget = null;
    _expandedCacheKey = '';
    DebugConsole.log('[WorkerCard] cache MISS "${widget.worker.name}" '
        '${sw.elapsedMicroseconds}µs (scanned $entriesScanned days, '
        'total ${db.allDaySchedules.length} entries)');
  }

  @override
  Widget build(BuildContext context) {
    final sw = Stopwatch()..start();
    final gradient = getWorkerGradient(widget.worker.colorSlot);
    final accentColor = gradient.isNotEmpty ? gradient.first : AppColors.primary;
    final showExpanded = _expanded && !widget.forceCollapsed;

    final result = DragTarget<CardPattern>(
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
          RepaintBoundary(
            child: AnimatedSize(
              duration: const Duration(milliseconds: 260),
              curve: Curves.easeInOut,
              clipBehavior: Clip.hardEdge,
              child: showExpanded
                  ? _getExpandedContent()
                  : const SizedBox.shrink(),
            ),
          ),
        ],
      ),
    );  // Container
      },  // DragTarget builder
    );  // DragTarget
    DebugConsole.log('[WorkerCard] build "${widget.worker.name}" '
        '${sw.elapsedMicroseconds}µs expanded=$_expanded shown=$showExpanded');
    return result;
  }

  List<Widget> _buildCardStats() {
    if (_cachedStatWidgets != null) {
      DebugConsole.log('[WorkerCard] stats cache HIT "${widget.worker.name}"');
      return _cachedStatWidgets!;
    }
    final sw = Stopwatch()..start();
    final w = widget.worker;
    final db = AppDatabase.instance;
    final monthCards = db.getWorkerDayCardsForMonth(w.id, widget.year, widget.month);
    final yearCards = db.getWorkerDayCardsForYear(w.id, widget.year);

    if (monthCards.isEmpty && yearCards.isEmpty && w.allowedCardIds.isEmpty) {
      _cachedStatWidgets = const [];
      DebugConsole.log('[WorkerCard] stats EMPTY "${widget.worker.name}" ${sw.elapsedMicroseconds}µs');
      return _cachedStatWidgets!;
    }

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
    if (usedIds.isEmpty) {
      _cachedStatWidgets = const [];
      DebugConsole.log('[WorkerCard] stats NO USAGE "${widget.worker.name}" ${sw.elapsedMicroseconds}µs');
      return _cachedStatWidgets!;
    }
    final cards = usedIds
        .map((id) => db.getDayCardById(id))
        .where((c) => c != null)
        .cast<DayCard>()
        .toList();

    if (cards.isEmpty) {
      _cachedStatWidgets = const [];
      return _cachedStatWidgets!;
    }

    final result = <Widget>[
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
        final cardColor = card.color;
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
    _cachedStatWidgets = result;
    DebugConsole.log('[WorkerCard] stats BUILT "${widget.worker.name}" '
        '${sw.elapsedMicroseconds}µs (${cards.length} cards)');
    return result;
  }

  /// Returns cached expanded content widget. Same instance → Flutter skips
  /// full MiniCalendar subtree rebuild during scroll frames.
  Widget _getExpandedContent() {
    final key = '${widget.year}-${widget.month}-${widget.worker.id}'
        '-$_activeCardId-${widget.dbGeneration}';
    if (key == _expandedCacheKey && _cachedExpandedWidget != null) {
      DebugConsole.log('[WorkerCard] expanded widget CACHED "${widget.worker.name}"');
      return _cachedExpandedWidget!;
    }
    final sw = Stopwatch()..start();
    _expandedCacheKey = key;
    _cachedExpandedWidget = RepaintBoundary(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(10, 4, 10, 0),
            child: DayCardStrip(
              activeCardId: _activeCardId,
              onCardSelected: (id) => setState(() {
                _activeCardId = id;
                _cachedExpandedWidget = null; // invalidate on card selection change
              }),
            ),
          ),
          MiniCalendarCanvas(
            worker: widget.worker,
            year: widget.year,
            month: widget.month,
            activeCardId: _activeCardId,
          ),
        ],
      ),
    );
    DebugConsole.log('[WorkerCard] expanded widget BUILT "${widget.worker.name}" '
        '${sw.elapsedMicroseconds}µs');
    return _cachedExpandedWidget!;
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
      onTap: () {
        final wasExpanded = _expanded;
        DebugConsole.log('[WorkerCard] TAP "${widget.worker.name}" '
            '${wasExpanded ? "COLLAPSE" : "EXPAND"} (cacheValid=$_cacheValid)');
        setState(() {
          _expanded = !_expanded;
          if (!_expanded) _activeCardId = null;
        });
        widget.onExpandChanged?.call(_expanded);
      },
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

// _WorkerMiniCalendar + _DayCell removed — replaced by MiniCalendarCanvas (CustomPaint)
// See lib/presentation/widgets/mini_calendar_canvas.dart + mini_calendar_painter.dart
