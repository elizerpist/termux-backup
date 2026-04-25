import 'dart:async';
import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/database/app_database.dart';
import '../../core/models/event.dart';
import '../../core/utils/calendar_mode.dart';
import '../../core/models/pattern.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/slot_manager.dart';
import '../../core/utils/debug_console.dart';
import '../../core/utils/hungarian_holidays.dart';

const int _kCols = 7;
const int _kRows = 6;
const double _kSpacing = 3.0;
// Vertical bias for drag highlight: feedback chip bottom is ~33px below pointer.
// Highlight should follow the chip's visual position, not the invisible finger.
const double _kDropBias = 33.0;
const List<String> _kWeekLabels = ['H', 'K', 'Sz', 'Cs', 'P', 'Szo', 'V'];

// Fő belépési pont.
// dayColors: "yyyy-MM-dd" → az adott napra dobott unitok első színe (dotshoz)
// onDrop: callback amikor a user egy unitot dob egy napra
//
// Teljesítmény:
//   - Egyetlen DragTarget a teljes rácsra (volt: 42 külön widget).
//   - Listener (nem GestureDetector) a long press-hez — nem versenyez a
//     PageView HorizontalDragGestureRecognizer-ével a gesture arenában.
//   - A hover highlight ValueNotifier-ből frissül — onMove NEM hív setState-et,
//     csak _hoveredDate.value-t frissíti. Ezért a LayoutBuilder és a CustomPaint
//     nem fut újra drag közben, csak a Positioned highlight widget.
//   - _CalendarPainter egyetlen Canvas hívás, shouldRepaint szigorú feltétellel.
class CalendarGrid extends StatefulWidget {
  final int year;
  final int month;
  final Map<String, List<Color>> dayColors;
  final void Function(String date, String unitId) onDrop;
  final void Function(SchedulePattern pattern)? onPatternDrop;
  final void Function(String dateKey)? onDayLongPress;
  final void Function(String dateKey)? onDayTap;
  final void Function(String dateKey, double globalCellCenterY)? onDayDoubleTap;
  final CalendarMode calendarMode;
  final bool useFlipAnimation;
  final ValueNotifier<bool>? flipAnimating;

  const CalendarGrid({
    super.key,
    required this.year,
    required this.month,
    required this.dayColors,
    required this.onDrop,
    this.onPatternDrop,
    this.onDayLongPress,
    this.onDayTap,
    this.onDayDoubleTap,
    this.calendarMode = CalendarMode.dotsEvents,
    this.useFlipAnimation = false,
    this.flipAnimating,
  });

  @override
  State<CalendarGrid> createState() => _CalendarGridState();
}

class _CalendarGridState extends State<CalendarGrid>
    with SingleTickerProviderStateMixin {
  // Layout params — LayoutBuilder tölti fel, drag callback-ok biztonságosan olvassák.
  double _cellW = 0, _cellH = 0;
  int _startOffset = 0, _daysInMonth = 0;

  // Globális kulcs a Listener-en — global→local koordináta konverzióhoz.
  final _gridKey = GlobalKey();

  // ValueNotifier a hover dátumhoz: onMove NEM hív setState-et, csak ezt frissíti.
  // Csak a Positioned highlight subscribálja — LayoutBuilder, CustomPaint érintetlen.
  final _hoveredDate = ValueNotifier<String?>(null);

  // Long press emulálása Listener-rel (nem vesz részt a gesture arenában,
  // ezért a PageView HorizontalDragGestureRecognizer azonnal győz).
  Timer? _lpTimer;
  Offset? _lpDownLocal;

  // Paging state: dateKey → current page index (for cycling through pages on tap)
  final Map<String, int> _pagingState = {};
  int _pagingToken = 0;
  // Double-tap detection: track last tap dateKey and time
  String? _lastTapDateKey;
  DateTime? _lastTapTime;

  // Flip animation state
  late final AnimationController _flipCtrl;
  CalendarMode? _flipOldMode;

  // Debug: frame gap tracking drag közben
  int _lastMoveMs = 0;

  // Mode cache: per year/month, survives mode switches
  static final _modeCaches = <String, MonthModeCache>{};
  static int _modeCacheToken = 0;
  int _lastCacheToken = -1;
  MonthModeCache _getOrCreateCache(int year, int month) {
    final key = '$year-$month';
    if (_lastCacheToken != _modeCacheToken) {
      _modeCaches.clear();
      _lastCacheToken = _modeCacheToken;
    }
    return _modeCaches.putIfAbsent(key, () => MonthModeCache(year, month));
  }

  @override
  void initState() {
    super.initState();
    _flipCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 250),
    )..addStatusListener((status) {
      if (status == AnimationStatus.completed) {
        setState(() => _flipOldMode = null);
        widget.flipAnimating?.value = false;
      }
    });
  }

  @override
  void didUpdateWidget(CalendarGrid old) {
    super.didUpdateWidget(old);
    // Invalidate mode caches when data changes (dayColors new identity)
    if (!identical(widget.dayColors, old.dayColors)) {
      _modeCacheToken++;
    }
    if (widget.calendarMode != old.calendarMode) {
      _flipOldMode = old.calendarMode;
      _flipCtrl.duration = widget.useFlipAnimation
          ? const Duration(milliseconds: 250)
          : const Duration(milliseconds: 300);
      _flipCtrl.reset();
      _flipCtrl.forward();
      widget.flipAnimating?.value = true;
    }
  }

  @override
  void dispose() {
    _flipCtrl.dispose();
    _hoveredDate.dispose();
    _lpTimer?.cancel();
    super.dispose();
  }

  void _onPointerDown(PointerDownEvent e) {
    _lpDownLocal = e.localPosition;
    _lastMoveMs = 0; // 0 = "nincs még move" — az első move-tól mérünk, nem pointer down-tól
    _lpTimer?.cancel();
    _lpTimer = Timer(const Duration(milliseconds: 500), () {
      final local = _lpDownLocal;
      if (local == null) return;
      final date = _dateFromLocal(local);
      if (date != null && widget.onDayLongPress != null) {
        DebugConsole.log('longPress→$date');
        widget.onDayLongPress!(date);
      }
      _lpDownLocal = null;
    });
  }

  void _onPointerMove(PointerMoveEvent e) {
    // Frame gap tracking: ha pointer eventek között >20ms telik el, az frame drop
    final nowMs = e.timeStamp.inMilliseconds;
    if (_lastMoveMs > 0) {
      final gap = nowMs - _lastMoveMs;
      if (gap > 22) {
        DebugConsole.log('⚠ drag frame gap ${gap}ms (>${(gap / 16.7).toStringAsFixed(1)} frame)');
      }
    }
    _lastMoveMs = nowMs;

    if (_lpDownLocal == null) return;
    // Ha a finger mozdul (drag indul), a long press törlődik.
    if ((e.localPosition - _lpDownLocal!).distance > 8.0) {
      _lpTimer?.cancel();
      _lpTimer = null;
      _lpDownLocal = null;
    }
  }

  void _cancelLongPress() {
    _lpTimer?.cancel();
    _lpTimer = null;
    _lpDownLocal = null;
    _lastMoveMs = 0;
  }

  void _onPointerUp(PointerUpEvent e) {
    // Ha a long press timer még aktív (finger nem mozdult el és <500ms),
    // az egy tap gesztus. Double-tap detekció + page cycling.
    if (_lpTimer != null && _lpTimer!.isActive && _lpDownLocal != null) {
      final date = _dateFromLocal(_lpDownLocal!);
      if (date != null) {
        _handleCellTap(date);
      }
    }
    _cancelLongPress();
  }

  void _handleCellTap(String dateKey) {
    final now = DateTime.now();
    if (_lastTapDateKey == dateKey &&
        _lastTapTime != null &&
        now.difference(_lastTapTime!).inMilliseconds < 250) {
      // DOUBLE TAP → fast card
      _lastTapDateKey = null;
      _lastTapTime = null;
      DebugConsole.log('doubleTap→$dateKey');
      // Calculate global Y center of tapped cell
      double globalY = 0;
      if (_lpDownLocal != null && _cellH > 0) {
        final row = (_lpDownLocal!.dy / (_cellH + _kSpacing)).floor();
        final cellLocalCenterY = row * (_cellH + _kSpacing) + _cellH / 2;
        final box = _gridKey.currentContext?.findRenderObject() as RenderBox?;
        if (box != null && box.attached) {
          globalY = box.localToGlobal(Offset(0, cellLocalCenterY)).dy;
        }
      }
      widget.onDayDoubleTap?.call(dateKey, globalY);
    } else {
      // Potential single tap — wait to confirm
      _lastTapDateKey = dateKey;
      _lastTapTime = now;
      Future.delayed(const Duration(milliseconds: 260), () {
        if (_lastTapDateKey == dateKey) {
          _cyclePage(dateKey);
          _lastTapDateKey = null;
        }
      });
    }
  }

  void _cyclePage(String dateKey) {
    DebugConsole.log('cyclePage→$dateKey page=${(_pagingState[dateKey] ?? 0) + 1}');
    setState(() {
      _pagingState[dateKey] = (_pagingState[dateKey] ?? 0) + 1;
      _pagingToken++;
    });
  }

  /// Global drag-pozíciót konvertál a rács lokális koordinátáivá.
  /// Manual subtraction instead of globalToLocal — avoids Viewport
  /// transform chain issues on Flutter Web inside PageView.
  Offset? _globalToGrid(Offset global) {
    final box = _gridKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize || !box.attached) return null;
    try {
      final origin = box.localToGlobal(Offset.zero);
      return global - origin;
    } catch (_) { return null; }
  }

  /// Lokális koordinátából kiszámolja az adott hónap "yyyy-MM-dd" kulcsát,
  /// vagy null-t ad vissza ha a pont nem az aktuális hónap celláján van.
  String? _dateFromLocal(Offset local) {
    if (_cellW == 0 || _cellH == 0) return null;
    final col = (local.dx / (_cellW + _kSpacing)).floor();
    final row = (local.dy / (_cellH + _kSpacing)).floor();
    if (col < 0 || col >= _kCols || row < 0 || row >= _kRows) return null;
    final i = row * _kCols + col;
    if (i < _startOffset || i >= _startOffset + _daysInMonth) return null;
    final day = i - _startOffset + 1;
    return '${widget.year.toString().padLeft(4, '0')}-'
        '${widget.month.toString().padLeft(2, '0')}-'
        '${day.toString().padLeft(2, '0')}';
  }

  /// Event pill-ek generálása az adott hónap napjaihoz.
  /// Max 2 pill jelenik meg cellánként, utána "+N" overflow.
  List<Widget> _buildEventPills(double cellW, double cellH, int startOffset, int daysInMonth) {
    final db = AppDatabase.instance;
    final pills = <Widget>[];
    const double pillH = 11.0;
    const double pillGap = 1.5;
    const double topOffset = 26.0; // below today circle
    const int maxPerPage = 2;

    for (int d = 1; d <= daysInMonth; d++) {
      final dateKey =
          '${widget.year.toString().padLeft(4, '0')}-'
          '${widget.month.toString().padLeft(2, '0')}-'
          '${d.toString().padLeft(2, '0')}';
      final events = db.getEventsForDate(dateKey);
      if (events.isEmpty) continue;

      final cellIdx = startOffset + d - 1;
      final col = cellIdx % _kCols;
      final row = cellIdx ~/ _kCols;
      final x = col * (cellW + _kSpacing);
      final y = row * (cellH + _kSpacing);

      final totalPages = (events.length / maxPerPage).ceil();
      final hasPages = totalPages > 1;
      final pageIdx = hasPages ? (_pagingState[dateKey] ?? 0) % totalPages : 0;
      final startIdx = pageIdx * maxPerPage;
      final endIdx = min(startIdx + maxPerPage, events.length);

      for (int i = startIdx; i < endIdx; i++) {
        final event = events[i];
        final eventColor = getEventColor(event.colorSlot);
        final pillTop = y + topOffset + (i - startIdx) * (pillH + pillGap);
        pills.add(
          Positioned(
            left: x + 1.5,
            top: pillTop,
            width: cellW - 3.0,
            height: pillH,
            child: IgnorePointer(
              child: Container(
                decoration: BoxDecoration(
                  color: eventColor.withValues(alpha: 0.85),
                  borderRadius: BorderRadius.circular(3),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 2.5),
                alignment: Alignment.centerLeft,
                child: Text(
                  event.name,
                  maxLines: 1,
                  overflow: TextOverflow.clip,
                  style: const TextStyle(
                    fontSize: 7.5,
                    fontWeight: FontWeight.w600,
                    color: Colors.white,
                    height: 1.1,
                    letterSpacing: -0.2,
                  ),
                ),
              ),
            ),
          ),
        );
      }

      // Page indicator
      if (hasPages) {
        pills.add(
          Positioned(
            left: x,
            top: y + cellH - 11,
            width: cellW,
            height: 10,
            child: IgnorePointer(
              child: Center(
                child: Text(
                  '${pageIdx + 1}/$totalPages',
                  style: const TextStyle(fontSize: 7, color: Color(0xFF888888)),
                ),
              ),
            ),
          ),
        );
      }
    }
    return pills;
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6),
      child: Column(
        children: [
          const _WeekHeader(),
          Expanded(
            child: LayoutBuilder(
              builder: (ctx, constraints) {
                final w = constraints.maxWidth;
                final h = constraints.maxHeight;

                // Layout params mentése — drag callback-ok innen olvassák.
                // Ez csak constraint-változáskor fut újra, nem hover-kor.
                _cellW = (w - _kSpacing * (_kCols - 1)) / _kCols;
                _cellH = (h - _kSpacing * (_kRows - 1)) / _kRows;
                final firstDay = DateTime(widget.year, widget.month, 1);
                _startOffset = firstDay.weekday - 1;
                _daysInMonth = DateTime(widget.year, widget.month + 1, 0).day;

                // Listener: nem vesz részt a gesture arenában → PageView
                // HorizontalDragGestureRecognizer azonnal, késés nélkül győz.
                return Listener(
                  key: _gridKey,
                  behavior: HitTestBehavior.opaque,
                  onPointerDown: _onPointerDown,
                  onPointerMove: _onPointerMove,
                  onPointerUp: (e) => _onPointerUp(e),
                  onPointerCancel: (_) => _cancelLongPress(),
                  child: DragTarget<Object>(
                    onWillAcceptWithDetails: (d) =>
                        d.data is MenuItemEntry || d.data is SchedulePattern,
                    onMove: (details) {
                      // Bias Y by chip-bottom offset: highlight follows the
                      // visual card bottom, not the invisible finger.
                      final biased = Offset(details.offset.dx, details.offset.dy + _kDropBias);
                      final local = _globalToGrid(biased);
                      if (local == null) return;
                      final date = _dateFromLocal(local);
                      if (date != _hoveredDate.value) {
                        _hoveredDate.value = date;
                      }
                    },
                    onLeave: (_) {
                      _hoveredDate.value = null;
                    },
                    onAcceptWithDetails: (details) {
                      if (details.data is MenuItemEntry) {
                        final item = details.data as MenuItemEntry;
                        final biased = Offset(details.offset.dx, details.offset.dy + _kDropBias);
                        final local = _globalToGrid(biased);
                        if (local == null) return;
                        final date = _dateFromLocal(local);
                        if (date != null) {
                          DebugConsole.log('drop $date ← ${item.id}');
                          widget.onDrop(date, item.id);
                        }
                      } else if (details.data is SchedulePattern) {
                        final pattern = details.data as SchedulePattern;
                        DebugConsole.log('pattern drop ← ${pattern.name}');
                        widget.onPatternDrop?.call(pattern);
                      }
                    },
                    builder: (dctx, candidates, _) {
                      // Pre-compute mode cache once for this year/month
                      final modeCache = _getOrCreateCache(widget.year, widget.month);

                      return Stack(
                        children: [
                          if (_flipOldMode != null)
                            // Flip animation: single painter draws both modes per-cell
                            AnimatedBuilder(
                              animation: _flipCtrl,
                              builder: (_, __) => CustomPaint(
                                size: Size(w, h),
                                painter: _CalendarPainter(
                                  year: widget.year,
                                  month: widget.month,
                                  today: DateTime.now(),
                                  dayColors: widget.dayColors,
                                  calendarMode: widget.calendarMode,
                                  modeCache: modeCache,
                                  flipOldMode: _flipOldMode,
                                  flipProgress: _flipCtrl.value,
                                  flipWithTransform: widget.useFlipAnimation,
                                  pagingState: _pagingState,
                                  pagingToken: _pagingToken,
                                ),
                              ),
                            )
                          else
                            // 4 stacked CustomPaint layers — one per mode.
                            // All render once (cached by RepaintBoundary).
                            // Mode switch = Opacity toggle only (no repaint).
                            ...CalendarMode.values.map((mode) => Opacity(
                              opacity: widget.calendarMode == mode ? 1.0 : 0.0,
                              child: RepaintBoundary(
                                child: CustomPaint(
                                  size: Size(w, h),
                                  isComplex: true,
                                  painter: _CalendarPainter(
                                    year: widget.year,
                                    month: widget.month,
                                    today: DateTime.now(),
                                    dayColors: widget.dayColors,
                                    calendarMode: mode,
                                    modeCache: modeCache,
                                    pagingState: _pagingState,
                                    pagingToken: _pagingToken,
                                  ),
                                ),
                              ),
                            )),
                          // Layer 2: drag hover highlight.
                          // Pattern drag → full grid border. Unit drag → single cell highlight.
                          if (candidates.isNotEmpty && candidates.any((c) => c is SchedulePattern))
                            Positioned.fill(
                              child: IgnorePointer(
                                child: Container(
                                  decoration: BoxDecoration(
                                    color: const Color(0xFF2ECDC4).withValues(alpha: 0.08),
                                    borderRadius: BorderRadius.circular(10),
                                    border: Border.all(
                                      color: const Color(0xFF2ECDC4).withValues(alpha: 0.7),
                                      width: 2,
                                    ),
                                  ),
                                ),
                              ),
                            )
                          else if (candidates.isNotEmpty)
                            ValueListenableBuilder<String?>(
                              valueListenable: _hoveredDate,
                              builder: (_, hovered, __) {
                                if (hovered == null) return const SizedBox.shrink();
                                final day = int.tryParse(hovered.substring(8));
                                if (day == null) return const SizedBox.shrink();
                                final hovIdx = _startOffset + day - 1;
                                return Positioned(
                                  left: (hovIdx % _kCols) * (_cellW + _kSpacing),
                                  top: (hovIdx ~/ _kCols) * (_cellH + _kSpacing),
                                  width: _cellW,
                                  height: _cellH,
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF2ECDC4).withValues(alpha: 0.18),
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(
                                        color: const Color(0xFF2ECDC4).withValues(alpha: 0.6),
                                        width: 1.5,
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                          // Layer 3: event pills overlay.
                          // During flip: pills are painted in canvas (inside transform).
                          // After flip: widget-based pills.
                          if (widget.calendarMode == CalendarMode.dotsEvents && _flipOldMode == null)
                            ..._buildEventPills(_cellW, _cellH, _startOffset, _daysInMonth),
                        ],
                      );
                    },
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

// ── Hét napjainak fejléce ─────────────────────────────────────────────────────
class _WeekHeader extends StatelessWidget {
  const _WeekHeader();

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 22,
      child: Row(
        children: List.generate(_kCols, (i) {
          final isSunday = i == 6;
          return Expanded(
            child: Center(
              child: Text(
                _kWeekLabels[i],
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: isSunday
                      ? const Color(0xFFFF6B6B).withValues(alpha: 0.7)
                      : const Color(0xFF6C757D),
                ),
              ),
            ),
          );
        }),
      ),
    );
  }
}

// ── CustomPainter: egyetlen canvas hívás rajzol mindent ──────────────────────
// shouldRepaint: csak akkor rajzol újra ha year/month/dayColors ténylegesen változott.
class _CalendarPainter extends CustomPainter {
  final int year;
  final int month;
  final DateTime today;
  final Map<String, List<Color>> dayColors;
  final CalendarMode calendarMode;
  final CalendarMode? flipOldMode;
  final double flipProgress;
  final bool flipWithTransform;

  late final int _startOffset;
  late final int _daysInMonth;
  late final int _daysInPrev;
  late final bool _isThisMonth;

  static final _cellPaint = Paint()..color = Colors.white;
  // TextPainter cache: méret + szín kombináció alapján, az app életciklusán át megmarad.
  static final _textPainterCache = <String, TextPainter>{};
  // Dot Paint cache: szín → Paint, elkerüli az allokációt a paint loop-ban.
  static final _dotPaintCache = <Color, Paint>{};
  // Today gradient shader cache: createShader() GPU allokáció — csak akkor
  // újítjuk, ha a cella pozíciója változik (havonta egyszer max).
  static final _todayPaint = Paint();
  static Offset _todayCenter = Offset.zero;
  static bool _todayIsRedDay = false;
  final MonthModeCache? modeCache;
  final Map<String, int> pagingState;
  final int pagingToken;

  _CalendarPainter({
    required this.year,
    required this.month,
    required this.today,
    required this.dayColors,
    this.calendarMode = CalendarMode.dotsEvents,
    this.modeCache,
    this.flipOldMode,
    this.flipProgress = 0.0,
    this.flipWithTransform = false,
    this.pagingState = const {},
    this.pagingToken = 0,
  }) {
    final firstDay = DateTime(year, month, 1);
    _startOffset = firstDay.weekday - 1;
    _daysInMonth = DateTime(year, month + 1, 0).day;
    _daysInPrev  = DateTime(year, month, 0).day;
    _isThisMonth = today.year == year && today.month == month;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final cellW = (size.width - _kSpacing * (_kCols - 1)) / _kCols;
    final cellH = (size.height - _kSpacing * (_kRows - 1)) / _kRows;
    final radius = const Radius.circular(8);
    final isFlip = flipOldMode != null;
    final maxDist = isFlip ? (_kRows - 1 + _kCols - 1).toDouble() : 0.0;

    for (int i = 0; i < _kRows * _kCols; i++) {
      final col = i % _kCols;
      final row = i ~/ _kCols;
      final x = col * (cellW + _kSpacing);
      final y = row * (cellH + _kSpacing);

      // Per-cell diagonal cascade progress (top-left → bottom-right)
      double cellFlip = 1.0; // 1.0 = fully new mode (or no flip)
      bool isFlipping = false;
      if (isFlip) {
        final dist = (row + col) / maxDist;
        // Flip mode: tighter window. Ripple mode: matches CellRippleOverlay timing.
        final cellStart = flipWithTransform ? dist * 0.7 : dist * 0.6;
        final cellEnd = cellStart + (flipWithTransform ? 0.3 : 0.4);
        cellFlip = ((flipProgress - cellStart) / (cellEnd - cellStart)).clamp(0.0, 1.0);
        isFlipping = cellFlip > 0.0 && cellFlip < 1.0;
      }

      // 3D flip transform only in flip mode (ripple mode: content switches without transform)
      if (isFlipping && flipWithTransform) {
        canvas.save();
        final angle = cellFlip * pi;
        final scaleX = cos(angle).abs().clamp(0.05, 1.0);
        final centerX = x + cellW / 2;
        canvas.translate(centerX, 0);
        canvas.scale(scaleX, 1.0);
        canvas.translate(-centerX, 0);
      }

      // White cell background
      canvas.drawRRect(
        RRect.fromLTRBR(x, y, x + cellW, y + cellH, radius),
        _cellPaint,
      );

      int day;
      bool isCurrentMonth;
      if (i < _startOffset) {
        day = _daysInPrev - _startOffset + i + 1;
        isCurrentMonth = false;
      } else if (i < _startOffset + _daysInMonth) {
        day = i - _startOffset + 1;
        isCurrentMonth = true;
      } else {
        day = i - _startOffset - _daysInMonth + 1;
        isCurrentMonth = false;
      }

      final isSunday = col == 6;
      final isToday = isCurrentMonth && _isThisMonth && today.day == day;
      final isHoliday = isCurrentMonth && isHungarianHoliday(year, month, day);
      final isRedDay = isSunday || isHoliday;

      // Day number — horizontally centered, near top
      final Color textColor;
      if (!isCurrentMonth) {
        textColor = const Color(0xFFCCCCCC);
      } else if (isToday) {
        textColor = Colors.white;
      } else if (isRedDay) {
        textColor = const Color(0xFFFF6B6B);
      } else {
        textColor = const Color(0xFF212529);
      }

      final fontSize = isToday ? 11.0 : 12.0;
      final cacheKey = '$day:${textColor.value}:$fontSize';
      final tp = _textPainterCache.putIfAbsent(cacheKey, () {
        return TextPainter(
          text: TextSpan(
            text: '$day',
            style: TextStyle(
              fontSize: fontSize,
              fontWeight: FontWeight.w600,
              color: textColor,
            ),
          ),
          textDirection: TextDirection.ltr,
        )..layout();
      });

      // Center text horizontally, 5px from top
      final textX = x + (cellW - tp.width) / 2;
      const textY = 5.0;

      // Mode content FIRST (heatmap bg, dots, pills, bars)
      if (isCurrentMonth) {
        final dateKey =
            '${year.toString().padLeft(4, '0')}-'
            '${month.toString().padLeft(2, '0')}-'
            '${day.toString().padLeft(2, '0')}';

        // During flip: old mode for first half, new mode for second half
        final effectiveMode = (isFlip && cellFlip < 0.5) ? flipOldMode! : calendarMode;
        _paintModeContent(canvas, effectiveMode, x, y, cellW, cellH, dateKey);
      }

      // Today circle + day number ON TOP of mode content
      if (isToday) {
        final center = Offset(x + cellW / 2, y + textY + tp.height / 2);
        final needsUpdate = center != _todayCenter || _todayIsRedDay != isRedDay;
        if (needsUpdate) {
          _todayCenter = center;
          _todayIsRedDay = isRedDay;
          _todayPaint.shader = LinearGradient(
            colors: isRedDay
                ? const [Color(0xFFFF9500), Color(0xFFFF3B30)]
                : const [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          ).createShader(Rect.fromCircle(center: center, radius: 11));
        }
        canvas.drawCircle(center, 11, _todayPaint);
      }

      tp.paint(canvas, Offset(textX, y + textY));

      if (isFlipping && flipWithTransform) {
        canvas.restore();
      }
    }
  }

  void _paintModeContent(Canvas canvas, CalendarMode mode, double x, double y, double cellW, double cellH, String dateKey) {
    switch (mode) {
      case CalendarMode.dotsEvents:
        final colors = dayColors[dateKey];
        if (colors != null && colors.isNotEmpty) {
          const dotR = 2.5;
          const dotStep = 6.0;
          final dotsPerRow = max(1, ((cellW - 4) / dotStep).floor());
          final maxDots = dotsPerRow * 2; // 2 rows per page
          final totalPages = (colors.length / maxDots).ceil();
          final hasPages = totalPages > 1;
          final pageIdx = hasPages ? (pagingState[dateKey] ?? 0) % totalPages : 0;
          final startIdx = pageIdx * maxDots;
          final endIdx = min(startIdx + maxDots, colors.length);
          final pageColors = colors.sublist(startIdx, endIdx);
          final visibleCount = pageColors.length;

          // Row 1
          final row1Count = min(visibleCount, dotsPerRow);
          final row1W = row1Count * dotR * 2 + (row1Count - 1) * (dotStep - dotR * 2);
          final row1X = x + (cellW - row1W) / 2 + dotR;
          final row1Y = y + cellH - (hasPages ? 19.0 : 11.0);
          for (int d = 0; d < row1Count; d++) {
            final dotPaint = _dotPaintCache.putIfAbsent(pageColors[d], () => Paint()..color = pageColors[d]);
            canvas.drawCircle(Offset(row1X + d * dotStep, row1Y), dotR, dotPaint);
          }

          // Row 2
          if (visibleCount > dotsPerRow) {
            final row2Count = visibleCount - dotsPerRow;
            final row2W = row2Count * dotR * 2 + (row2Count - 1) * (dotStep - dotR * 2);
            final row2X = x + (cellW - row2W) / 2 + dotR;
            final row2Y = row1Y + dotStep;
            for (int d = 0; d < row2Count; d++) {
              final dotPaint = _dotPaintCache.putIfAbsent(pageColors[dotsPerRow + d], () => Paint()..color = pageColors[dotsPerRow + d]);
              canvas.drawCircle(Offset(row2X + d * dotStep, row2Y), dotR, dotPaint);
            }
          }

          // Page indicator
          if (hasPages) {
            final tp = TextPainter(
              text: TextSpan(
                text: '${pageIdx + 1}/$totalPages',
                style: const TextStyle(fontSize: 7, color: Color(0xFF888888)),
              ),
              textDirection: TextDirection.ltr,
            )..layout();
            tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, y + cellH - tp.height - 1));
          }
        }
        // During flip: paint event pills in canvas (so they transform with the cell)
        if (flipOldMode != null) {
          _paintEventPills(canvas, x, y, cellW, cellH, dateKey);
        }
        break;
      case CalendarMode.heatmap:
        _paintHeatmap(canvas, x, y, cellW, cellH, dateKey);
        break;
      case CalendarMode.unitPills:
        _paintUnitPills(canvas, x, y, cellW, cellH, dateKey);
        break;
      case CalendarMode.miniBars:
        _paintMiniBars(canvas, x, y, cellW, cellH, dateKey);
        break;
    }
  }

  void _paintEventPills(Canvas canvas, double x, double y, double cellW, double cellH, String dateKey) {
    final db = AppDatabase.instance;
    final events = db.getEventsForDate(dateKey);
    if (events.isEmpty) return;

    const double pillH = 11.0;
    const double pillGap = 1.5;
    const double topOff = 26.0;
    const int maxPerPage = 2;

    final totalPages = (events.length / maxPerPage).ceil();
    final hasPages = totalPages > 1;
    final pageIdx = hasPages ? (pagingState[dateKey] ?? 0) % totalPages : 0;
    final startIdx = pageIdx * maxPerPage;
    final endIdx = min(startIdx + maxPerPage, events.length);

    for (int i = startIdx; i < endIdx; i++) {
      final event = events[i];
      final color = getEventColor(event.colorSlot);
      final py = y + topOff + (i - startIdx) * (pillH + pillGap);
      final px = x + 1.5;
      final pw = cellW - 3.0;
      final rect = RRect.fromRectAndRadius(
        Rect.fromLTWH(px, py, pw, pillH),
        const Radius.circular(3),
      );

      canvas.drawRRect(rect, Paint()..color = color.withValues(alpha: 0.85));

      final tp = TextPainter(
        text: TextSpan(
          text: event.name,
          style: const TextStyle(
            fontSize: 7.5, fontWeight: FontWeight.w600,
            color: Colors.white, height: 1.1, letterSpacing: -0.2,
          ),
        ),
        textDirection: TextDirection.ltr,
        maxLines: 1,
      )..layout(maxWidth: pw - 5.0);
      canvas.save();
      canvas.clipRRect(rect);
      tp.paint(canvas, Offset(px + 2.5, py + (pillH - tp.height) / 2));
      canvas.restore();
    }

    if (hasPages) {
      final tp = TextPainter(
        text: TextSpan(
          text: '${pageIdx + 1}/$totalPages',
          style: const TextStyle(fontSize: 7, color: Color(0xFF888888)),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(x + (cellW - tp.width) / 2, y + cellH - tp.height - 1));
    }
  }

  void _paintHeatmap(Canvas canvas, double x, double y, double w, double h, String dateKey) {
    final data = modeCache?.heatmaps[dateKey] ?? const HeatmapData(0, 0);
    if (data.totalCols == 0) return;

    // Background color based on ratio
    Color bgColor;
    if (data.ratio >= 0.8) bgColor = const Color(0xFF50b060);
    else if (data.ratio >= 0.4) bgColor = const Color(0xFFe8a040);
    else bgColor = const Color(0xFFe06040);

    canvas.drawRRect(
      RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, h), const Radius.circular(8)),
      Paint()..color = bgColor.withOpacity(0.2),
    );

    // "3/5" centered in cell body (below day number)
    final tp = TextPainter(
      text: TextSpan(
        text: '${data.filledCols}/${data.totalCols}',
        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: bgColor),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(canvas, Offset(x + (w - tp.width) / 2, y + (h - tp.height) / 2 + 4));
  }

  void _paintUnitPills(Canvas canvas, double x, double y, double w, double h, String dateKey) {
    final pills = modeCache?.unitPills[dateKey] ?? const [];
    if (pills.isEmpty) return;

    const pillH = 8.0;
    const pillGap = 2.0;
    const topOff = 26.0; // below today circle
    const pageIndH = 10.0; // space reserved for page indicator

    // Calculate max pills that fit, reserving space for indicator if needed
    final availH = h - topOff - 2;
    final maxPillsFull = max(1, (availH / (pillH + pillGap)).floor());
    final totalPages = (pills.length / maxPillsFull).ceil();
    final hasPages = totalPages > 1;
    final maxPills = hasPages
        ? max(1, ((availH - pageIndH) / (pillH + pillGap)).floor())
        : maxPillsFull;
    final pageIdx = hasPages ? (pagingState[dateKey] ?? 0) % totalPages : 0;
    final startIdx = pageIdx * maxPills;
    final endIdx = min(startIdx + maxPills, pills.length);
    final visible = pills.sublist(startIdx, endIdx);

    for (int i = 0; i < visible.length; i++) {
      final pill = visible[i];
      final py = y + topOff + i * (pillH + pillGap);
      final pw = w - 6;
      final px = x + 3;

      final skillColor = getSkillColor(pill.colorSlot);
      final hasWorkers = pill.filledCols > 0;
      final pillRRect = RRect.fromRectAndRadius(Rect.fromLTWH(px, py, pw, pillH), const Radius.circular(4));

      canvas.drawRRect(
        pillRRect,
        Paint()..color = hasWorkers ? skillColor.withOpacity(0.25) : const Color(0xFF888888).withOpacity(0.15),
      );

      // Progress fill — clipped to pill shape so both ends stay rounded
      if (hasWorkers) {
        final fillW = pw * pill.ratio;
        canvas.save();
        canvas.clipRRect(pillRRect);
        canvas.drawRect(
          Rect.fromLTWH(px, py, fillW, pillH),
          Paint()..color = skillColor,
        );
        canvas.restore();
      }
    }

    // Page indicator
    if (hasPages) {
      final tp = TextPainter(
        text: TextSpan(
          text: '${pageIdx + 1}/$totalPages',
          style: const TextStyle(fontSize: 7, color: Color(0xFF888888)),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(x + (w - tp.width) / 2, y + h - tp.height - 1));
    }
  }

  void _paintMiniBars(Canvas canvas, double x, double y, double w, double h, String dateKey) {
    final bars = modeCache?.miniBars[dateKey] ?? const [];
    if (bars.isEmpty) return;

    final barAreaW = w - 8;
    final barAreaH = h - 28; // top 26px reserved for day number + today circle
    const minBarW = 5.0; // minimum bar width for readability
    final maxBars = max(1, (barAreaW / minBarW).floor());

    // Paging: determine which slice of bars to show
    final totalPages = (bars.length / maxBars).ceil();
    final hasPages = totalPages > 1;
    final pageIdx = hasPages ? (pagingState[dateKey] ?? 0) % totalPages : 0;
    final startIdx = pageIdx * maxBars;
    final endIdx = min(startIdx + maxBars, bars.length);
    final visible = bars.sublist(startIdx, endIdx);

    final barW = (barAreaW / visible.length).clamp(3.0, 12.0);
    final totalBarsW = barW * visible.length;
    final startX = x + (w - totalBarsW) / 2;
    final bottomY = y + h - (hasPages ? 12 : 4);

    for (int i = 0; i < visible.length; i++) {
      final bar = visible[i];
      final bx = startX + i * barW;

      Color color;
      if (bar.customColorSlot != null) {
        color = getColumnGradient(bar.customColorSlot!)[0];
      } else {
        color = getSkillColor(bar.colorSlot);
      }

      if (bar.filled) {
        final barH = barAreaH - (hasPages ? 8 : 0);
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(bx + 0.5, bottomY - barH, barW - 1, barH),
            const Radius.circular(3),
          ),
          Paint()..color = color,
        );
      } else {
        // Empty: thin strip at bottom in column color
        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(bx + 0.5, bottomY - 3, barW - 1, 3),
            const Radius.circular(1.5),
          ),
          Paint()..color = color.withOpacity(0.4),
        );
      }
    }

    // Page indicator text "1/2"
    if (hasPages) {
      final tp = TextPainter(
        text: TextSpan(
          text: '${pageIdx + 1}/$totalPages',
          style: const TextStyle(fontSize: 7, color: Color(0xFF888888)),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      tp.paint(canvas, Offset(x + (w - tp.width) / 2, y + h - tp.height - 1));
    }
  }

  @override
  bool shouldRepaint(_CalendarPainter old) =>
      old.year != year ||
      old.month != month ||
      !identical(old.dayColors, dayColors) ||
      !identical(old.modeCache, modeCache) ||
      old.flipProgress != flipProgress ||
      old.flipOldMode != flipOldMode ||
      old.flipWithTransform != flipWithTransform ||
      old.pagingToken != pagingToken;
}
