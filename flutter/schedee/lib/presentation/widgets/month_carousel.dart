import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../../core/utils/calendar_mode.dart';
import '../../core/models/pattern.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/debug_console.dart';
import 'calendar_grid.dart';
import 'month_nav_bar.dart';

// Teljesítmény-optimalizált hónapváltó.
//
// Optimalizációk:
// 1. Egyetlen dayColors map — _buildDayColors() egyszer fut, shared minden oldalon.
// 2. ValueNotifier fejléc — lapozáskor csak _MonthHeader rebuild, PageView nem.
// 3. AutomaticKeepAliveClientMixin — cache-eli az egyszer buildelt hónapokat.
// 4. RepaintBoundary — elszigeteli az oldalak újrarajzolását.
// 5. IgnorePointer ScrollStartNotification-kor aktivál (nem pointer down-kor):
//    tapnál nincs ValueListenableBuilder rebuild; scroll esetén 1-2 frame késéssel
//    aktivál — ekkor viszont a PageView már biztosan nyerte a gesture arenát.
// 6. addPostFrameCallback deduplication: gyors swipe-nál pageChanged sokszor sül el,
//    de csak EGY callback fut le frame-enként (a legutolsó dátummal).

class _SmoothDragPhysics extends ClampingScrollPhysics {
  const _SmoothDragPhysics({super.parent});

  @override
  _SmoothDragPhysics applyTo(ScrollPhysics? ancestor) {
    return _SmoothDragPhysics(parent: buildParent(ancestor));
  }

  @override
  Tolerance toleranceFor(ScrollMetrics metrics) {
    return const Tolerance(velocity: 0.5, distance: 0.1);
  }

  @override
  double get dragStartDistanceMotionThreshold => 18.0;
}

const int _kInitialPage = 1200;

class MonthCarousel extends StatefulWidget {
  final int refreshToken;
  final void Function(int year, int month)? onMonthChanged;
  final void Function(String dateKey)? onDayLongPress;
  final void Function(String dateKey)? onDayTap;
  final void Function(String dateKey, double globalCellCenterY)? onDayDoubleTap;
  final void Function(SchedulePattern pattern)? onPatternDrop;
  final CalendarMode calendarMode;
  final bool useFlipAnimation;
  final ValueNotifier<bool>? flipAnimating;
  final ValueNotifier<bool>? scrollLocked;

  const MonthCarousel({
    super.key,
    this.refreshToken = 0,
    this.onMonthChanged,
    this.onDayLongPress,
    this.onDayTap,
    this.onDayDoubleTap,
    this.onPatternDrop,
    this.calendarMode = CalendarMode.dotsEvents,
    this.useFlipAnimation = false,
    this.flipAnimating,
    this.scrollLocked,
  });

  @override
  State<MonthCarousel> createState() => _MonthCarouselState();
}

class _MonthCarouselState extends State<MonthCarousel> {
  late final PageController _ctrl;
  late final ValueNotifier<(int, int)> _headerVal;

  Map<String, List<Color>> _dayColors = {};

  // Swipe velocity tracking
  double _dragStartX = 0;
  double _releaseVelocityPxPerSec = 0;
  double _lastMoveX = 0;
  int _lastMoveMs = 0; // 0 = nincs még move mérés az aktuális gesture-ben
  int _swipeFrameGaps = 0;
  final Set<int> _activePointerIds = {}; // track active pointers to ignore multi-touch swipe

  // IgnorePointer a CalendarGrid DragTarget-ekre scroll közben.
  // FONTOS: ScrollStartNotification-kor aktivál, NEM pointer down-kor.
  // Így tapnál nulla ValueListenableBuilder rebuild, scroll esetén
  // csak akkor kapcsol be amikor a PageView már nyerte a gesture arenát.
  final _pagesScrolling = ValueNotifier(false);

  // addPostFrameCallback deduplication:
  // pageChanged sokszor sülhet el gyors swipe-nál. _headerUpdatePending=true
  // jelzi hogy már van egy queued callback — újat nem schedulelünk.
  // A callback mindig _pendingHeaderDate-et olvassa (a legutolsó értéket).
  bool _headerUpdatePending = false;
  DateTime? _pendingHeaderDate;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _headerVal = ValueNotifier((now.year, now.month));
    _ctrl = PageController(initialPage: _kInitialPage);
    _dayColors = _buildDayColors();
    AppDatabase.instance.addListener(_onDbChange);
  }

  bool _dbChangePending = false;
  void _onDbChange() {
    if (!mounted || _dbChangePending) return;
    _dbChangePending = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _dbChangePending = false;
      if (!mounted) return;
      setState(() => _dayColors = _buildDayColors());
    });
  }

  @override
  void didUpdateWidget(MonthCarousel old) {
    super.didUpdateWidget(old);
    if (old.refreshToken != widget.refreshToken ||
        old.calendarMode != widget.calendarMode) {
      setState(() => _dayColors = _buildDayColors());
    }
  }

  @override
  void dispose() {
    AppDatabase.instance.removeListener(_onDbChange);
    _ctrl.dispose();
    _headerVal.dispose();
    _pagesScrolling.dispose();
    super.dispose();
  }

  Map<String, List<Color>> _buildDayColors() {
    final db = AppDatabase.instance;
    final schedules = db.allDaySchedules;
    final items = buildMenuItems(db);
    final result = <String, List<Color>>{};
    for (final entry in schedules.entries) {
      final schedule = entry.value;
      // One dot per drop (unit drop), not per column.
      // A shift drop with 3 columns = 1 dot. 3× same shift drop = 3 dots.
      final colors = <Color>[];
      for (final drop in schedule.dropHistory) {
        if (drop.unitType == 'migration') continue;
        final item = items.where((i) => i.id == drop.unitId).firstOrNull;
        if (item != null) {
          colors.add(item.color);
        } else {
          colors.add(const Color(0xFF94a3b8));
        }
      }
      if (colors.isNotEmpty) result[entry.key] = colors;
    }
    return result;
  }

  DateTime _dateForPage(int page) {
    final now = DateTime.now();
    return DateTime(now.year, now.month + (page - _kInitialPage));
  }

  void _goToPrev() => _ctrl.previousPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
      );

  void _goToNext() => _ctrl.nextPage(
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
      );

  void _goToMonth(int year, int month) {
    final now = DateTime.now();
    final diffMonths = (year - now.year) * 12 + (month - now.month);
    final targetPage = _kInitialPage + diffMonths;
    _ctrl.jumpToPage(targetPage);
    _headerVal.value = (year, month);
    widget.onMonthChanged?.call(year, month);
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        ValueListenableBuilder<(int, int)>(
          valueListenable: _headerVal,
          builder: (ctx, val, _) => MonthNavBar(
            year: val.$1,
            month: val.$2,
            onPrev: _goToPrev,
            onNext: _goToNext,
            onPickMonth: _goToMonth,
          ),
        ),
        Expanded(
          child: NotificationListener<ScrollStartNotification>(
            onNotification: (n) {
              if (n.depth == 0 && !_pagesScrolling.value) {
                _pagesScrolling.value = true;
                DebugConsole.log('scroll START');
              }
              return false;
            },
            child: NotificationListener<ScrollEndNotification>(
              onNotification: (n) {
                if (n.depth == 0) {
                  _pagesScrolling.value = false;
                  DebugConsole.log(
                    'scroll END  page=${_ctrl.page?.toStringAsFixed(3)}  '
                    'frameGaps=$_swipeFrameGaps',
                  );
                  _swipeFrameGaps = 0;
                }
                return false;
              },
              child: Listener(
                behavior: HitTestBehavior.translucent,
                onPointerCancel: (e) => _activePointerIds.remove(e.pointer),
                onPointerDown: (e) {
                  _activePointerIds.add(e.pointer);
                  if (_activePointerIds.length > 1) return; // multi-touch → skip swipe
                  _dragStartX = e.position.dx;
                  _lastMoveX = e.position.dx;
                  _lastMoveMs = 0; // 0 = első move-tól mérünk, nem pointer down-tól
                  _releaseVelocityPxPerSec = 0;
                  _swipeFrameGaps = 0;
                  DebugConsole.log(
                    'swipe↓ x=${e.position.dx.toStringAsFixed(0)}  '
                    'page=${_ctrl.page?.toStringAsFixed(3)}',
                  );
                },
                onPointerMove: (e) {
                  if (_activePointerIds.length > 1) return; // multi-touch → skip swipe
                  final nowMs = e.timeStamp.inMilliseconds;
                  if (_lastMoveMs > 0) {
                    final dt = nowMs - _lastMoveMs;
                    if (dt > 22) {
                      _swipeFrameGaps++;
                      DebugConsole.log(
                        '⚠ swipe frame gap ${dt}ms  '
                        'vel=${_releaseVelocityPxPerSec.toStringAsFixed(0)}px/s',
                      );
                    }
                    _releaseVelocityPxPerSec =
                        (e.position.dx - _lastMoveX) / (dt / 1000.0);
                  }
                  _lastMoveX = e.position.dx;
                  _lastMoveMs = nowMs;
                },
                onPointerUp: (e) {
                  _activePointerIds.remove(e.pointer);
                  final rawPage = _ctrl.page;
                  if (rawPage == null) return;
                  final dx = e.position.dx - _dragStartX;

                  if (dx.abs() < 8) {
                    // Tap: ha valahogy mégis true lenne (pl. ScrollStart tüzelt), reset
                    _pagesScrolling.value = false;
                    DebugConsole.log('swipe↑ tap (dx<8) → no snap');
                    return;
                  }

                  final capturedVelocity = _releaseVelocityPxPerSec;
                  final capturedPage = rawPage;

                  DebugConsole.log(
                    'swipe↑ dx=${dx.toStringAsFixed(0)}  '
                    'vel=${capturedVelocity.toStringAsFixed(0)}px/s  '
                    'page=${capturedPage.toStringAsFixed(3)}',
                  );

                  Future.microtask(() {
                    if (!mounted) return;
                    final page = _ctrl.page ?? capturedPage;

                    DebugConsole.log(
                      'microtask: page=${page.toStringAsFixed(3)}  '
                      '(captured=${capturedPage.toStringAsFixed(3)})',
                    );

                    final swipeToNext = dx < 0;
                    final fractional = page - page.floor();
                    final progressInSwipeDir =
                        swipeToNext ? fractional : (1.0 - fractional);
                    final velInSwipeDir =
                        swipeToNext ? -capturedVelocity : capturedVelocity;
                    final isFastFlick = velInSwipeDir > 400.0;

                    final startRounded = capturedPage.round();
                    int target;
                    if (progressInSwipeDir > 0.5 || isFastFlick) {
                      target = swipeToNext ? page.ceil() : page.floor();
                    } else {
                      target = startRounded;
                    }
                    target = target.clamp(startRounded - 1, startRounded + 1);

                    final remaining = (target - page).abs().clamp(0.0, 1.0);
                    final durationMs =
                        (remaining * 280).clamp(80.0, 300.0).round();

                    DebugConsole.log(
                      'snap→page $target  dur=${durationMs}ms  '
                      'progress=${progressInSwipeDir.toStringAsFixed(2)}  '
                      'flick=$isFastFlick',
                    );

                    _ctrl.animateToPage(
                      target,
                      duration: Duration(milliseconds: durationMs),
                      curve: Curves.easeOutCubic,
                    );
                  });
                },
                child: ValueListenableBuilder<bool>(
                  valueListenable: widget.scrollLocked ?? ValueNotifier(false),
                  builder: (_, locked, __) => PageView.builder(
                  controller: _ctrl,
                  physics: locked ? const NeverScrollableScrollPhysics() : const _SmoothDragPhysics(),
                  allowImplicitScrolling: true,
                  clipBehavior: Clip.none,
                  onPageChanged: (page) {
                    final d = _dateForPage(page);
                    // Deduplication: ha már van pending callback, csak a dátumot
                    // frissítjük. Új callbacket NEM schedulelünk — az egyetlen
                    // pending callback a legutolsó _pendingHeaderDate-et fogja olvasni.
                    // Gyors swipe-nál ez megakadályozza a callback halmozódást.
                    _pendingHeaderDate = d;
                    if (!_headerUpdatePending) {
                      _headerUpdatePending = true;
                      WidgetsBinding.instance.addPostFrameCallback((_) {
                        _headerUpdatePending = false;
                        if (!mounted) return;
                        final date = _pendingHeaderDate;
                        if (date == null) return;
                        _pendingHeaderDate = null;
                        _headerVal.value = (date.year, date.month);
                        widget.onMonthChanged?.call(date.year, date.month);
                        DebugConsole.log(
                          'header→${date.year}-${date.month.toString().padLeft(2, '0')}',
                        );
                      });
                    }
                  },
                  itemBuilder: (ctx, page) {
                    final d = _dateForPage(page);
                    return RepaintBoundary(
                      child: ValueListenableBuilder<bool>(
                        valueListenable: _pagesScrolling,
                        builder: (_, scrolling, child) =>
                            IgnorePointer(ignoring: scrolling, child: child!),
                        child: _CachedCalendarPage(
                          year: d.year,
                          month: d.month,
                          dayColors: _dayColors,
                          calendarMode: widget.calendarMode,
                          useFlipAnimation: widget.useFlipAnimation,
                          flipAnimating: widget.flipAnimating,
                          onDrop: (date, unitId) {
                            AppDatabase.instance.addUnitToDaySchedule(date, unitId).then((_) {
                              if (mounted) setState(() => _dayColors = _buildDayColors());
                            });
                          },
                          onPatternDrop: widget.onPatternDrop,
                          onDayLongPress: widget.onDayLongPress,
                          onDayTap: widget.onDayTap,
                          onDayDoubleTap: widget.onDayDoubleTap,
                        ),
                      ),
                    );
                  },
                ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _CachedCalendarPage extends StatefulWidget {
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

  const _CachedCalendarPage({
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
  State<_CachedCalendarPage> createState() => _CachedCalendarPageState();
}

class _CachedCalendarPageState extends State<_CachedCalendarPage>
    with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  void didUpdateWidget(_CachedCalendarPage old) {
    super.didUpdateWidget(old);
    // Force rebuild when data changes, even if kept alive
    if (!identical(widget.dayColors, old.dayColors) ||
        widget.calendarMode != old.calendarMode) {
      setState(() {});
    }
  }

  @override
  Widget build(BuildContext context) {
    super.build(context);
    return CalendarGrid(
      year: widget.year,
      month: widget.month,
      dayColors: widget.dayColors,
      calendarMode: widget.calendarMode,
      useFlipAnimation: widget.useFlipAnimation,
      flipAnimating: widget.flipAnimating,
      onDrop: widget.onDrop,
      onPatternDrop: widget.onPatternDrop,
      onDayLongPress: widget.onDayLongPress,
      onDayTap: widget.onDayTap,
      onDayDoubleTap: widget.onDayDoubleTap,
    );
  }
}

// _MonthHeader removed — using shared MonthNavBar from month_nav_bar.dart
