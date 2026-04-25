import 'dart:math';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'core/database/app_database.dart';
import 'core/models/day_schedule.dart';
import 'core/theme/app_colors.dart';
import 'presentation/widgets/header_card.dart';
import 'presentation/widgets/bottom_card.dart';
import 'presentation/widgets/month_carousel.dart';
import 'presentation/widgets/list_mode_grid.dart';
import 'presentation/widgets/kanban_mode_grid.dart';
import 'presentation/screens/daily_breakdown_overlay.dart';
import 'presentation/screens/worker_schedule_section.dart';
import 'presentation/screens/add_worker_screen.dart';
import 'presentation/widgets/fast_column_card.dart';
import 'presentation/screens/event_mode_view.dart';
// pull_mode_indicator removed — swipe-only mode switch
import 'presentation/widgets/cell_ripple_overlay.dart';
import 'core/utils/calendar_mode.dart';
import 'core/utils/debug_console.dart';
import 'core/solver/constraints/register_all.dart';
import 'core/solver/engine/solver_state.dart';
import 'presentation/screens/automation_section.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Fullscreen managed via dedicated button in header dropdown (not swipe).
  // SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  runApp(const SchedeeApp());
}

class SchedeeApp extends StatelessWidget {
  const SchedeeApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'Schedee',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: AppColors.primary,
          primary: AppColors.primary,
        ),
        scaffoldBackgroundColor: AppColors.background,
        fontFamily: 'Outfit',
      ),
      home: const SplashWrapper(),
    );
  }
}

// ── Splash / warm-up wrapper ──────────────────────────────────────────────────
//
// Sorrend:
//   1. Hive init + DB init → progress 0–65%
//   2. FontLoader (Outfit) → font betöltve MIELŐTT MainScreen buildel,
//      hogy _CalendarPainter TextPainter-ei ne cache-miss-eljenek első paintnél.
//   3. MainScreen hozzáadása Opacity(1/255)-vel:
//      FONTOS: Opacity(0.0) Flutter-ben KIHAGYJA a paint()-et — a raster thread
//      soha nem látja a tartalmat. 1/255 ≈ 0.4% — emberi szemmel láthatatlan,
//      de a raster thread raszterizálja és GPU-textúraként cache-eli.
//   4. 3× scheduleWarmUpFrame() + endOfFrame → raster thread GPU-textúrát
//      generál az aktuális + szomszéd PageView oldalaknak (allowImplicitScrolling).
//   5. Smooth átmenet: MainScreen 1/255→1.0 (fade-in), splash 1.0→0.0 (fade-out).
class SplashWrapper extends StatefulWidget {
  const SplashWrapper({super.key});

  @override
  State<SplashWrapper> createState() => _SplashWrapperState();
}

class _SplashWrapperState extends State<SplashWrapper> {
  bool _dbReady = false;
  bool _allReady = false;
  final ValueNotifier<double> _progress = ValueNotifier(0.0);

  @override
  void initState() {
    super.initState();
    _warmUp();
  }

  @override
  void dispose() {
    _progress.dispose();
    super.dispose();
  }

  Future<void> _warmUp() async {
    // Let animation frames render between heavy steps
    Future<void> tick() => Future.delayed(Duration.zero);

    // 1. Hive init
    await Hive.initFlutter();
    await tick();
    _progress.value = 0.15;

    // 2. DB init (heaviest part)
    await AppDatabase.instance.init();
    await tick();
    registerAllConstraints();
    await tick();
    _progress.value = 0.45;

    // 3. Font preload
    final fontLoader = FontLoader('Outfit')
      ..addFont(rootBundle.load('assets/fonts/Outfit-VariableFont_wght.ttf'));
    await fontLoader.load();
    await tick();
    _progress.value = 0.65;

    // 4. MainScreen build (invisible)
    if (mounted) setState(() => _dbReady = true);
    await tick();

    // 5. GPU warm-up frames — all views pre-rasterized
    for (int i = 0; i < 10; i++) {
      SchedulerBinding.instance.scheduleWarmUpFrame();
      await WidgetsBinding.instance.endOfFrame;
      _progress.value = 0.65 + (i + 1) * (0.35 / 10);
    }

    if (mounted) setState(() => _allReady = true);
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        // Layer 1: MainScreen — Opacity(1/255) amíg warm-up folyik,
        // majd AnimatedOpacity viszi 1.0-ra (350ms easeOut fade-in).
        if (_dbReady)
          AnimatedOpacity(
            opacity: _allReady ? 1.0 : 1 / 255,
            duration: const Duration(milliseconds: 350),
            curve: Curves.easeOut,
            child: const MainScreen(),
          ),

        // Layer 1b: BottomCard + AddWorker pre-raszterizálás.
        // Views are kept alive via IndexedStack — no need to warm up here.
        if (_dbReady && !_allReady)
          Positioned.fill(
            child: Opacity(
              opacity: 1 / 255,
              child: Stack(children: [
                const BottomCardWarmUpWidget(),
                AddWorkerScreen(onWorkerCreated: () {}),
              ]),
            ),
          ),

        // Layer 2: Splash overlay — AnimatedOpacity 1.0→0.0 (300ms).
        // IgnorePointer blokkolja az interakciót a fade-out alatt.
        AnimatedOpacity(
          opacity: _allReady ? 0.0 : 1.0,
          duration: const Duration(milliseconds: 300),
          child: IgnorePointer(
            ignoring: _allReady,
            child: _SplashScreen(progress: _progress),
          ),
        ),
      ],
    );
  }
}

// ── Splash screen UI ──────────────────────────────────────────────────────────
class _SplashScreen extends StatefulWidget {
  final ValueNotifier<double> progress;
  const _SplashScreen({required this.progress});

  @override
  State<_SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<_SplashScreen> {

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      child: Column(
        children: [
          // Logo + name centered
          Expanded(
            child: Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  SizedBox(
                    width: 70,
                    height: 76,
                    child: Stack(
                      alignment: Alignment.topCenter,
                      children: [
                        // Shadow layer
                        Positioned(
                          top: 4,
                          child: ImageFiltered(
                            imageFilter: ImageFilter.blur(sigmaX: 8, sigmaY: 8),
                            child: Container(
                              width: 58,
                              height: 58,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                gradient: LinearGradient(
                                  colors: [
                                    AppColors.brandGradient[0].withOpacity(0.30),
                                    AppColors.brandGradient[1].withOpacity(0.30),
                                  ],
                                  begin: Alignment.topLeft,
                                  end: Alignment.bottomRight,
                                ),
                              ),
                            ),
                          ),
                        ),
                        // Gradient circle background
                        Center(
                          child: Container(
                            width: 58,
                            height: 58,
                            decoration: const BoxDecoration(
                              shape: BoxShape.circle,
                              gradient: LinearGradient(
                                colors: AppColors.brandGradient,
                                begin: Alignment.topLeft,
                                end: Alignment.bottomRight,
                              ),
                            ),
                          ),
                        ),
                        // White icon on top
                        Center(
                          child: SvgPicture.asset(
                            'assets/icons/schedee_vector_onlyikon_plain.svg',
                            width: 58 * 1.45,
                            height: 58 * 1.45,
                            fit: BoxFit.contain,
                            colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text('Schedee', style: TextStyle(fontSize: 23, fontWeight: FontWeight.w400, color: AppColors.text)),
                ],
              ),
            ),
          ),
          // Progress bar at bottom
          Padding(
            padding: EdgeInsets.only(bottom: MediaQuery.of(context).viewPadding.bottom + 16),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 40),
              child: ValueListenableBuilder<double>(
                valueListenable: widget.progress,
                builder: (_, value, __) => LayoutBuilder(
                  builder: (_, constraints) {
                    final barW = constraints.maxWidth * value.clamp(0.0, 1.0);
                    return ClipRRect(
                      borderRadius: BorderRadius.circular(3),
                      child: Container(
                        height: 3,
                        color: AppColors.border,
                        alignment: Alignment.centerLeft,
                        child: AnimatedContainer(
                          duration: const Duration(milliseconds: 300),
                          curve: Curves.easeOut,
                          width: barW,
                          height: 3,
                          decoration: const BoxDecoration(
                            gradient: LinearGradient(colors: AppColors.brandGradient),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}


class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  final ValueNotifier<String> _headerModeNotifier = ValueNotifier('calendar');
  String get _headerMode => _headerModeNotifier.value;
  set _headerMode(String v) => _headerModeNotifier.value = v;
  final ValueNotifier<String> _viewModeNotifier = ValueNotifier('shift');
  String get _viewMode => _viewModeNotifier.value;
  set _viewMode(String v) => _viewModeNotifier.value = v;
  int _currentYear = DateTime.now().year;
  int _currentMonth = DateTime.now().month;
  int _calRefreshToken = 0;
  // ValueNotifier: breakdown open/close doesn't rebuild the entire widget tree
  // (calendar, bottom card, etc.) — only the ValueListenableBuilder portion.
  final ValueNotifier<String?> _breakdownDateKeyNotifier = ValueNotifier(null);
  String? _fastCardDateKey;  // non-null → FastColumnCard látszik
  double _fastCardCellY = 0; // global Y center of tapped cell

  // Pull-down mode switching — ValueNotifier to avoid full subtree rebuild
  final _calendarModeNotifier = ValueNotifier(CalendarMode.dotsEvents);
  CalendarMode get _calendarMode => _calendarModeNotifier.value;
  set _calendarMode(CalendarMode v) => _calendarModeNotifier.value = v;
  final _showRipple = ValueNotifier(false);
  final _calendarGridKey = GlobalKey();
  final _scrollLocked = ValueNotifier(false);
  bool _useFlipAnimation = false; // A=ripple(false), B=flip(true) — toggled from header dropdown
  final _flipAnimating = ValueNotifier(false);

  double _getRippleTop() {
    final box = _calendarGridKey.currentContext?.findRenderObject() as RenderBox?;
    if (box == null || !box.hasSize) return 170;
    final pos = box.localToGlobal(Offset.zero);
    return pos.dy;
  }

  // Scroll alatt a folyamatosan animáló gradient widgetek (HeaderCard
  // RotatingGradientPill, BottomCard _GradCircle) TickerMode-dal pause-olva
  // lesznek — felszabadítja a GPU raster thread-et a PageView-nak.
  final _scrolling = ValueNotifier(false);
  // onPointerDown azonnali pause-hoz: tap esetén (nincs tényleges scroll)
  // a reset onPointerUp-kor történik, scroll esetén ScrollEndNotification-kor.
  bool _didScrollStart = false;

  @override
  void initState() {
    super.initState();
    // Only preview manager — fires rarely (completed, accept, reject).
    // Solver controller ticks are handled by ListenableBuilder in the tree.
    AutomationSection.previewManager.addListener(_onPreviewChanged);
  }

  void _onPreviewChanged() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    AutomationSection.previewManager.removeListener(_onPreviewChanged);
    _headerModeNotifier.dispose();
    _viewModeNotifier.dispose();
    _scrolling.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final bottomInset = MediaQuery.of(context).viewPadding.bottom;
    final topPad = MediaQuery.of(context).viewPadding.top;
    final navReserve = kNavHeight + bottomInset;
    // Grid cells start after: HeaderCard (topPad+98) + MonthNavBar (56) + _WeekHeader (22)
    final gridTop = topPad + 98.0 + 56.0 + 22.0;

    return Scaffold(
      backgroundColor: AppColors.background,
      resizeToAvoidBottomInset: false,
      body: Stack(
        children: [
          // ── Fő tartalom: header + naptár (grid statikus, NEM mozdul) ──
          Positioned.fill(
            child: Column(
              children: [
                HeaderCard(
                  activeMode: _headerMode,
                  calendarModeNotifier: _calendarModeNotifier,
                  showModePills: _viewMode == 'shift',
                  useFlipAnimation: _useFlipAnimation,
                  modeNotifier: _headerModeNotifier,
                  viewModeNotifier: _viewModeNotifier,
                  scrollingNotifier: _scrolling,
                  onToggleAnimation: () => setState(() => _useFlipAnimation = !_useFlipAnimation),
                  onModeChange: (m) => _headerMode = m,
                  onClearAssignments: () {
                    AppDatabase.instance.clearMonthAssignments(_currentYear, _currentMonth).then((_) {
                      if (mounted) setState(() => _calRefreshToken++);
                    });
                  },
                  onClearMonth: () {
                    AppDatabase.instance.clearMonthSchedule(_currentYear, _currentMonth).then((_) {
                      if (mounted) setState(() => _calRefreshToken++);
                    });
                  },
                ),
                // ── Body: _ModeBody always in tree (never disposed on bottom nav switch) ──
                Expanded(
                  child: _ModeBody(
                    modeNotifier: _headerModeNotifier,
                    viewModeNotifier: _viewModeNotifier,
                    calendarModeNotifier: _calendarModeNotifier,
                    calendarGridKey: _calendarGridKey,
                    scrollLocked: _scrollLocked,
                    flipAnimating: _flipAnimating,
                    scrolling: _scrolling,
                    calRefreshToken: _calRefreshToken,
                    useFlipAnimation: _useFlipAnimation,
                    onCalRefresh: () { if (mounted) setState(() => _calRefreshToken++); },
                    onSwipeUp: () { if (_flipAnimating.value) return; _calendarMode = _calendarMode.next; if (!_useFlipAnimation) _showRipple.value = true; },
                    onSwipeDown: () { if (_flipAnimating.value) return; final modes = CalendarMode.values; _calendarMode = modes[(_calendarMode.index - 1 + modes.length) % modes.length]; if (!_useFlipAnimation) _showRipple.value = true; },
                    onMonthChanged: (y, m) { _currentYear = y; _currentMonth = m; },
                    onPatternDrop: (pattern) {
                      AppDatabase.instance.applyPatternToMonth(pattern, _currentYear, _currentMonth).then((_) {
                        if (mounted) setState(() => _calRefreshToken++);
                      });
                    },
                    onDayLongPress: (dateKey) {
                      if (_fastCardDateKey != null) setState(() => _fastCardDateKey = null);
                      _breakdownDateKeyNotifier.value = dateKey;
                    },
                    onDayDoubleTap: (dateKey, globalCellCenterY) {
                      setState(() {
                        if (_fastCardDateKey == dateKey) { _fastCardDateKey = null; }
                        else { _fastCardDateKey = dateKey; _fastCardCellY = globalCellCenterY; }
                      });
                    },
                  ),
                ),
                // Helyfoglaló a bottom nav barnak
                SizedBox(height: navReserve),
              ],
            ),
          ),

          // ── Cell ripple overlay — ValueListenableBuilder (ZERO setState) ──
          Positioned(
            top: gridTop,
            left: 0,
            right: 0,
            bottom: navReserve,
            child: ValueListenableBuilder<bool>(
              valueListenable: _showRipple,
              builder: (_, show, __) {
                if (!show) return const SizedBox.shrink();
                return CellRippleOverlay(
                  topOffset: 0,
                  horizontalPadding: 6,
                  onComplete: () => _showRipple.value = false,
                );
              },
            ),
          ),

          // ── FastColumnCard overlay (naptár tap-re, a BottomCard ALÁ kerül) ──
          if (_fastCardDateKey != null &&
              _headerMode == 'calendar' &&
              _viewMode == 'shift' &&
              ((AppDatabase.instance.getDaySchedule(_fastCardDateKey!)?.columns.isNotEmpty ?? false) ||
               AppDatabase.instance.getEventsForDate(_fastCardDateKey!).isNotEmpty))
            Builder(
              builder: (context) {
                const cardH = 230.0;
                final screenH = MediaQuery.of(context).size.height;
                final bottomLimit = screenH - kNavHeight - MediaQuery.of(context).viewPadding.bottom - 8;
                double top = _fastCardCellY + 8;
                if (top + cardH > bottomLimit) {
                  top = _fastCardCellY - cardH - 8;
                }
                top = top.clamp(MediaQuery.of(context).viewPadding.top + 8, bottomLimit - cardH);

                final daySchedule = AppDatabase.instance.getDaySchedule(_fastCardDateKey!)
                    ?? DaySchedule(dateKey: _fastCardDateKey!, columns: [], dropHistory: []);

                return Positioned(
                  left: 0,
                  right: 0,
                  top: top,
                  child: Center(
                    child: TapRegion(
                      groupId: 'fastCard',
                      onTapOutside: (_) => setState(() => _fastCardDateKey = null),
                      child: FastColumnCard(
                        daySchedule: daySchedule,
                        onChanged: () => setState(() => _calRefreshToken++),
                      ),
                    ),
                  ),
                );
              },
            ),

          // ── Daily Breakdown Overlay (a BottomCard ALÁ kerül) ──
          // ValueListenableBuilder: opening/closing doesn't rebuild calendar or bottom card.
          Positioned.fill(
            child: ValueListenableBuilder<String?>(
              valueListenable: _breakdownDateKeyNotifier,
              builder: (_, dateKey, __) {
                if (dateKey == null) return const IgnorePointer(child: SizedBox.shrink());
                return DailyBreakdownOverlay(
                  key: ValueKey(dateKey),
                  dateKey: dateKey,
                  onClose: () => _breakdownDateKeyNotifier.value = null,
                  scrollLocked: _scrollLocked,
                );
              },
            ),
          ),

          // ── Bottom card overlay (MINDIG a legfelső réteg — collapsed fedve, expanded fedi az overlay-t) ──
          Positioned.fill(
            child: ValueListenableBuilder<bool>(
              valueListenable: _scrolling,
              builder: (_, scrolling, child) => ValueListenableBuilder<String?>(
                valueListenable: _breakdownDateKeyNotifier,
                builder: (_, dateKey, child) => TickerMode(
                  enabled: !scrolling && dateKey == null, // pause tickers during overlay scroll too
                  child: child!,
                ),
                child: child,
              ),
              child: TapRegion(
                groupId: 'fastCard',
                child: ValueListenableBuilder<String>(
                  valueListenable: _viewModeNotifier,
                  builder: (_, vm, __) => BottomCard(
                  viewMode: vm,
                  onViewModeChange: (m) => _viewMode = m,
                  onFabPress: () {
                    // Tap: trigger autosolver for the currently viewed month
                    AutomationSection.startSolverExternal(
                      year: _currentYear,
                      month: _currentMonth,
                    );
                  },
                ),
              ),
              ),
            ),
          ),

          // ── Solver slide-up card (covers bottom card area) ──
          ValueListenableBuilder<String?>(
            valueListenable: _breakdownDateKeyNotifier,
            builder: (_, dateKey, __) => TickerMode(
              enabled: dateKey == null, // pause spinner when overlay is open
              child: ListenableBuilder(
            listenable: AutomationSection.solverController,
            builder: (_, __) {
              final state = AutomationSection.solverController.state;
              final hasProposal = AutomationSection.previewManager.hasProposal;
              final isActive = state == SolverState.running ||
                  state == SolverState.paused ||
                  state == SolverState.completed ||
                  hasProposal;

              return AnimatedPositioned(
                duration: const Duration(milliseconds: 300),
                curve: Curves.easeInOut,
                left: 0, right: 0,
                bottom: isActive ? 0 : -(navReserve + 20),
                height: navReserve,
                child: _SolverSlideCard(
                  navReserve: navReserve,
                  onAccept: () {
                    AutomationSection.acceptResult();
                    setState(() {});
                  },
                  onReject: () {
                    AutomationSection.rejectResult();
                    setState(() => _calRefreshToken++);
                  },
                  onCancel: () {
                    AutomationSection.cancelSolver();
                    setState(() => _calRefreshToken++);
                  },
                ),
              );
            },
          ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─── Solver slide-up card (bottom area, covers bottom card) ─────────────────
class _SolverSlideCard extends StatefulWidget {
  final double navReserve;
  final VoidCallback onAccept;
  final VoidCallback onReject;
  final VoidCallback onCancel;
  const _SolverSlideCard({required this.navReserve, required this.onAccept, required this.onReject, required this.onCancel});
  @override
  State<_SolverSlideCard> createState() => _SolverSlideCardState();
}

class _SolverSlideCardState extends State<_SolverSlideCard>
    with SingleTickerProviderStateMixin {
  late AnimationController _spinCtrl;

  @override
  void initState() {
    super.initState();
    _spinCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat();
  }

  @override
  void dispose() {
    _spinCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AutomationSection.solverController.state;
    final feedback = AutomationSection.solverController.lastFeedback;
    final hasProposal = AutomationSection.previewManager.hasProposal;
    final isRunning = state == SolverState.running || state == SolverState.paused;

    final elapsed = feedback != null
        ? '${(feedback.elapsedMs / 1000).toStringAsFixed(1)}s'
        : '0.0s';
    final score = feedback?.currentScore.total.toStringAsFixed(1) ?? '–';
    final bestScore = feedback?.bestScore?.total.toStringAsFixed(1);
    final steps = feedback?.stepCount ?? 0;

    return Container(
      decoration: const BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Info row
              Expanded(
                child: Row(
                  children: [
                    // Spinner (running) or status icon (completed)
                    if (isRunning)
                      RepaintBoundary(
                        child: AnimatedBuilder(
                          animation: _spinCtrl,
                          builder: (_, __) => Transform.rotate(
                            angle: _spinCtrl.value * 2 * 3.14159,
                            child: SizedBox(
                              width: 48, height: 48,
                              child: CustomPaint(
                                painter: _GradientArcPainter(
                                  strokeWidth: 3.5,
                                  colorA: const Color(0xFF2ECDC4),
                                  colorB: const Color(0xFF29ABE2),
                                ),
                              ),
                            ),
                          ),
                        ),
                      )
                    else
                      ShaderMask(
                        shaderCallback: (bounds) => const LinearGradient(
                          colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ).createShader(bounds),
                        blendMode: BlendMode.srcIn,
                        child: SvgPicture.asset(
                          'assets/icons/schedee_vector_onlyikon_plain.svg',
                          width: 56, height: 56,
                          fit: BoxFit.contain,
                          colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
                        ),
                      ),

                    const SizedBox(width: 12),

                    // Stats — 3 rows
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            isRunning ? 'Optimalizálás...' : 'Tervezet kész',
                            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.text),
                          ),
                          const SizedBox(height: 2),
                          Row(
                            children: [
                              Text('Score: $score', style: const TextStyle(fontSize: 11, color: AppColors.textSecondary)),
                              if (bestScore != null) ...[
                                const SizedBox(width: 8),
                                Text('Best: $bestScore', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFF4CAF50))),
                              ],
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text('$steps lépés  ·  $elapsed', style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
                        ],
                      ),
                    ),

                    // Cancel button (while running)
                    if (isRunning)
                      GestureDetector(
                        onTap: widget.onCancel,
                        child: Container(
                          width: 36, height: 36,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(colors: [Color(0xFFFF9500), Color(0xFFFF3B30)]),
                          ),
                          child: const Icon(Icons.stop_rounded, size: 20, color: Colors.white),
                        ),
                      ),

                    // Accept / Reject buttons (only when proposal ready)
                    if (hasProposal) ...[
                      GestureDetector(
                        onTap: widget.onReject,
                        child: Container(
                          width: 36, height: 36,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(colors: [Color(0xFFFF9500), Color(0xFFFF3B30)]),
                          ),
                          child: const Icon(Icons.close, size: 18, color: Colors.white),
                        ),
                      ),
                      const SizedBox(width: 8),
                      GestureDetector(
                        onTap: widget.onAccept,
                        child: Container(
                          width: 36, height: 36,
                          decoration: const BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: LinearGradient(colors: [Color(0xFF2ECDC4), Color(0xFF29ABE2)]),
                          ),
                          child: const Icon(Icons.check, size: 18, color: Colors.white),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// GPU-friendly gradient arc — no setState, pure canvas paint.
class _GradientArcPainter extends CustomPainter {
  final double strokeWidth;
  final Color colorA;
  final Color colorB;

  _GradientArcPainter({
    required this.strokeWidth,
    required this.colorA,
    required this.colorB,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final paint = Paint()
      ..shader = SweepGradient(
        colors: [colorA, colorB, colorA.withOpacity(0.0)],
        stops: const [0.0, 0.5, 1.0],
      ).createShader(rect)
      ..strokeWidth = strokeWidth
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;

    const startAngle = -0.5 * 3.14159;
    const sweepAngle = 1.5 * 3.14159; // 270°
    canvas.drawArc(rect.deflate(strokeWidth / 2), startAngle, sweepAngle, false, paint);
  }

  @override
  bool shouldRepaint(covariant _GradientArcPainter old) => false;
}


// ─── Mode body: children built ONCE, only visibility switches ────────────────
class _ModeBody extends StatefulWidget {
  final ValueNotifier<String> modeNotifier;
  final ValueNotifier<String> viewModeNotifier;
  final ValueNotifier<CalendarMode> calendarModeNotifier;
  final GlobalKey calendarGridKey;
  final ValueNotifier<bool> scrollLocked;
  final ValueNotifier<bool> flipAnimating;
  final ValueNotifier<bool> scrolling;
  final int calRefreshToken;
  final bool useFlipAnimation;
  final VoidCallback onCalRefresh;
  final VoidCallback onSwipeUp;
  final VoidCallback onSwipeDown;
  final void Function(int, int) onMonthChanged;
  final void Function(dynamic) onPatternDrop;
  final void Function(String) onDayLongPress;
  final void Function(String, double) onDayDoubleTap;

  const _ModeBody({
    required this.modeNotifier, required this.viewModeNotifier, required this.calendarModeNotifier,
    required this.calendarGridKey, required this.scrollLocked,
    required this.flipAnimating, required this.scrolling,
    required this.calRefreshToken, required this.useFlipAnimation,
    required this.onCalRefresh, required this.onSwipeUp, required this.onSwipeDown,
    required this.onMonthChanged, required this.onPatternDrop,
    required this.onDayLongPress, required this.onDayDoubleTap,
  });

  @override
  State<_ModeBody> createState() => _ModeBodyState();
}

class _ModeBodyState extends State<_ModeBody> {
  static const _shiftModes = ['calendar', 'list', 'kanban', 'worker', 'event'];
  static const _statModes = ['stat1', 'stat2', 'stat3', 'stat4'];
  int _activeIdx = 0;
  String _viewMode = 'shift';
  bool _didScrollStart = false;

  @override
  void initState() {
    super.initState();
    _viewMode = widget.viewModeNotifier.value;
    _activeIdx = _shiftModes.indexOf(widget.modeNotifier.value).clamp(0, 4);
    widget.modeNotifier.addListener(_onModeChanged);
    widget.viewModeNotifier.addListener(_onViewModeChanged);
  }

  @override
  void dispose() {
    widget.modeNotifier.removeListener(_onModeChanged);
    widget.viewModeNotifier.removeListener(_onViewModeChanged);
    super.dispose();
  }

  void _onModeChanged() {
    final newIdx = _shiftModes.indexOf(widget.modeNotifier.value).clamp(0, 4);
    if (newIdx != _activeIdx) setState(() => _activeIdx = newIdx);
  }

  void _onViewModeChanged() {
    final vm = widget.viewModeNotifier.value;
    if (vm != _viewMode) setState(() => _viewMode = vm);
  }

  // Children stored as fields — NOT recreated on build.
  late final _calendarView = Listener(
    behavior: HitTestBehavior.translucent,
    onPointerDown: (_) { _didScrollStart = false; widget.scrolling.value = true; },
    onPointerUp: (_) { if (!_didScrollStart) widget.scrolling.value = false; },
    onPointerCancel: (_) { if (!_didScrollStart) widget.scrolling.value = false; },
    child: NotificationListener<ScrollStartNotification>(
      onNotification: (n) { if (n.depth == 0) _didScrollStart = true; return false; },
      child: NotificationListener<ScrollEndNotification>(
        onNotification: (n) { if (n.depth == 0) { _didScrollStart = false; widget.scrolling.value = false; } return false; },
        child: _VerticalSwipeDetector(
          scrollLocked: widget.scrollLocked,
          onSwipeUp: widget.onSwipeUp,
          onSwipeDown: widget.onSwipeDown,
          child: ValueListenableBuilder<CalendarMode>(
            valueListenable: widget.calendarModeNotifier,
            builder: (_, calMode, __) => MonthCarousel(
              key: widget.calendarGridKey,
              refreshToken: widget.calRefreshToken,
              calendarMode: calMode,
              useFlipAnimation: widget.useFlipAnimation,
              flipAnimating: widget.flipAnimating,
              scrollLocked: widget.scrollLocked,
              onMonthChanged: widget.onMonthChanged,
              onPatternDrop: widget.onPatternDrop,
              onDayLongPress: widget.onDayLongPress,
              onDayDoubleTap: widget.onDayDoubleTap,
            ),
          ),
        ),
      ),
    ),
  );
  late final _listView = ListModeGrid(refreshToken: widget.calRefreshToken);
  late final _kanbanView = KanbanModeGrid(refreshToken: widget.calRefreshToken);
  late final _workerView = WorkerScheduleSection(scrollingNotifier: widget.scrolling);
  late final _eventView = EventModeView(refreshToken: widget.calRefreshToken);

  // Statistics placeholders
  Widget _statPage(String title) => Center(
    child: Column(mainAxisSize: MainAxisSize.min, children: [
      Icon(Icons.bar_chart, size: 48, color: AppColors.textSecondary.withOpacity(0.3)),
      const SizedBox(height: 12),
      Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
      const SizedBox(height: 4),
      const Text('Hamarosan...', style: TextStyle(fontSize: 12, color: AppColors.textSecondary)),
    ]),
  );

  @override
  Widget build(BuildContext context) {
    final isShift = _viewMode == 'shift';
    // Children are stored fields — build only creates Offstage wrappers.
    return Stack(
      children: [
        // Shift mode views
        Offstage(offstage: !isShift || _activeIdx != 0, child: _calendarView),
        Offstage(offstage: !isShift || _activeIdx != 1, child: _listView),
        Offstage(offstage: !isShift || _activeIdx != 2, child: _kanbanView),
        Offstage(offstage: !isShift || _activeIdx != 3, child: _workerView),
        Offstage(offstage: !isShift || _activeIdx != 4, child: _eventView),
        // Statistics mode placeholder
        if (_viewMode == 'statistics')
          Center(child: _statPage('Statisztika')),
        // Other modes placeholder
        if (_viewMode == 'event')
          Center(child: _statPage('Események')),
        if (_viewMode == 'attendance')
          Center(child: _statPage('Jelenlét')),
      ],
    );
  }
}

/// Raw pointer-based vertical swipe detector.
/// Bypasses gesture arena — works alongside PageView horizontal swipe.
/// Detects fast vertical flicks (dy > dx * 1.5 && velocity > threshold).
class _VerticalSwipeDetector extends StatefulWidget {
  final VoidCallback onSwipeUp;
  final VoidCallback onSwipeDown;
  final ValueNotifier<bool>? scrollLocked;
  final Widget child;

  const _VerticalSwipeDetector({
    required this.onSwipeUp,
    required this.onSwipeDown,
    this.scrollLocked,
    required this.child,
  });

  @override
  State<_VerticalSwipeDetector> createState() => _VerticalSwipeDetectorState();
}

class _VerticalSwipeDetectorState extends State<_VerticalSwipeDetector> {
  Offset? _start;
  DateTime? _startTime;
  bool _handled = false;
  bool _directionLocked = false;
  bool _isVertical = false;

  @override
  Widget build(BuildContext context) {
    return Listener(
      behavior: HitTestBehavior.translucent,
      onPointerDown: (e) {
        _start = e.position;
        _startTime = DateTime.now();
        _handled = false;
        _directionLocked = false;
        _isVertical = false;
      },
      onPointerMove: (e) {
        if (_handled || _start == null || _startTime == null) return;

        final dx = (e.position.dx - _start!.dx).abs();
        final dy = e.position.dy - _start!.dy;
        final dyAbs = dy.abs();

        // Lock direction after first 10px of movement
        if (!_directionLocked && (dx > 10 || dyAbs > 10)) {
          _directionLocked = true;
          _isVertical = dyAbs > dx * 2;
          if (_isVertical) {
            // Lock PageView horizontal scroll while vertical swipe active
            widget.scrollLocked?.value = true;
          }
        }

        if (!_directionLocked || !_isVertical) return;

        final elapsed = DateTime.now().difference(_startTime!).inMilliseconds;

        // Vertical swipe: 40px min, within 500ms
        if (dyAbs > 40 && elapsed < 500) {
          _handled = true;
          if (dy < 0) {
            widget.onSwipeUp();
          } else {
            widget.onSwipeDown();
          }
        }
      },
      onPointerUp: (_) => _reset(),
      onPointerCancel: (_) => _reset(),
      child: widget.child,
    );
  }

  void _reset() {
    _start = null;
    _startTime = null;
    _handled = false;
    _directionLocked = false;
    _isVertical = false;
    widget.scrollLocked?.value = false;
  }
}
