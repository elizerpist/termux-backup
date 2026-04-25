import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import 'package:lucide_icons/lucide_icons.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../painters/menu_chip_painter.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/team_worker_watcher.dart';
import 'header_card.dart' show RotatingGradientPill;
import '../screens/worker_section.dart';
import '../screens/role_section.dart';
import '../screens/automation_section.dart';
import '../screens/pattern_section.dart';
import '../screens/card_section.dart';
import '../../core/utils/drag_state.dart';
import '../../core/utils/debug_console.dart';
import '../../core/models/pattern.dart';
import '../../core/models/card_pattern.dart';
import '../../core/models/day_card.dart';
import '../../core/utils/slot_manager.dart';

const double kNavHeight = 96.0;
const double kFabSize = 58.0;

enum BottomCardMode { nav, closedCard, fullCard }

class BottomCard extends StatefulWidget {
  final String viewMode;
  final ValueChanged<String> onViewModeChange;
  final VoidCallback? onFabPress;
  final VoidCallback? onFabLongPress;

  const BottomCard({
    super.key,
    required this.viewMode,
    required this.onViewModeChange,
    this.onFabPress,
    this.onFabLongPress,
  });

  @override
  State<BottomCard> createState() => _BottomCardState();
}

class _BottomCardState extends State<BottomCard>
    with TickerProviderStateMixin {
  // ── Animated state — ValueNotifier, NO setState during animation ──
  final ValueNotifier<double> _drawerOffsetN = ValueNotifier(0.0);
  final ValueNotifier<bool> _isExpandedN = ValueNotifier(false);

  // ── Layout state (setState only on threshold cross / rare gestures) ──
  bool _isDragging = false;
  bool _navVisible = true;
  double _drawerBottom = 0;
  String? _activeGesture;
  bool _gestureConsumed = false;
  int _gestureCooldownUntil = 0;
  double _dragStartY = 0;
  double _dragStartOffset = 0;
  int _dragStartTime = 0;

  late AnimationController _drawerCtrl;
  late AnimationController _navCtrl;
  late AnimationController _gradCtrl;

  static const _kFlickVelocity = 600.0;
  static const _kCollapsedDecor = BoxDecoration(
    color: AppColors.surface,
    borderRadius: BorderRadius.only(topLeft: Radius.circular(16), topRight: Radius.circular(16)),
    boxShadow: [BoxShadow(color: Color(0x1A000000), offset: Offset(0, -2), blurRadius: 8)],
  );
  static const _kExpandedDecor = BoxDecoration(
    color: AppColors.surface,
    boxShadow: [BoxShadow(color: Color(0x1A000000), offset: Offset(0, -2), blurRadius: 8)],
  );


  @override
  void initState() {
    super.initState();
    _drawerCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 300));
    _drawerCtrl.addListener(_onAnimTick);
    _drawerCtrl.addStatusListener(_onAnimStatus);
    _navCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 250));
    // _navCtrl does NOT call _onAnimTick — nav/FAB use AnimatedBuilder
    _gradCtrl = AnimationController(vsync: this, duration: const Duration(milliseconds: 16000))..repeat();
  }

  @override
  void dispose() {
    _drawerCtrl.dispose();
    _navCtrl.dispose();
    _gradCtrl.dispose();
    _drawerOffsetN.dispose();
    _isExpandedN.dispose();
    super.dispose();
  }

  late final _fullCard = _FullCardContent(
    onChevronDown: () => _slideDrawerTo(0),
    onNavMode: () => _slideDrawerTo(0),
  );

  // Cached closed card — avoid rebuild during drag animation
  _ClosedCardContent? _closedCardCache;
  double _closedCardBottomInset = 0;

  double _maxDrawer = 0;
  double _navH = 0; // cached for use outside build

  void _onAnimTick() {
    if (!_isDragging) {
      _drawerOffsetN.value = _drawerCtrl.value * _maxDrawer;
    }
  }

  void _onAnimStatus(AnimationStatus status) {
    if (status == AnimationStatus.completed) {
      _isExpandedN.value = _drawerCtrl.value >= 1.0;
    } else if (status == AnimationStatus.dismissed) {
      _isExpandedN.value = false;
    }
  }

  void _slideDrawerTo(double target) {
    _drawerCtrl.stop();
    final from = _drawerOffsetN.value / _maxDrawer;
    final to = (target / _maxDrawer).clamp(0.0, 1.0);
    final ms = target < _drawerOffsetN.value ? 330 : 300;
    _drawerCtrl.duration = Duration(milliseconds: ms);
    _drawerCtrl.value = from;
    _drawerCtrl.animateTo(to, curve: Curves.easeOut);
  }

  void _showNav() {
    if (_navCtrl.value < 0.1) return; // already visible
    _navVisible = true;
    _navCtrl.value = 1.0; // start hidden
    _navCtrl.animateTo(0.0, curve: Curves.easeOut); // slide up
  }

  void _hideNav() {
    _navCtrl.animateTo(1.0, curve: Curves.easeIn); // slide down
  }

  @override
  Widget build(BuildContext context) {
    DebugConsole.log('[BC] ★ build() called — drawerBottom=$_drawerBottom navVisible=$_navVisible');
    final sh = MediaQuery.of(context).size.height;
    final bottomInset = MediaQuery.of(context).viewPadding.bottom;
    final topPad = MediaQuery.of(context).viewPadding.top;
    final navH = kNavHeight + bottomInset;
    _navH = navH;
    _maxDrawer = sh - topPad;

    // ── Pre-build drawer content — cache children to avoid rebuild during drag ──
    if (_closedCardCache == null || _closedCardBottomInset != bottomInset) {
      _closedCardBottomInset = bottomInset;
      _closedCardCache = _ClosedCardContent(
        bottomInset: bottomInset,
        onChevronUp: () {
          _slideDrawerTo(_maxDrawer);
        },
        onChevronDown: () {
          _slideDrawerTo(0);
          _showNav();
        },
      );
    }

    // Drawer content — built ONCE, cached via ValueListenableBuilder child parameter.
    // Only _isExpandedN changes trigger decoration/TickerMode switch.
    final drawerContent = ValueListenableBuilder<bool>(
      valueListenable: _isExpandedN,
      builder: (_, isExpanded, child) {
        return Container(
        clipBehavior: Clip.hardEdge,
        decoration: isExpanded ? _kExpandedDecor : _kCollapsedDecor,
        child: Column(
          children: [
            SizedBox(
              height: navH,
              child: RepaintBoundary(child: _closedCardCache!),
            ),
            Expanded(
              child: TickerMode(
                enabled: isExpanded,
                child: Column(
                  children: [
                    if (topPad > 0) SizedBox(height: topPad),
                    Expanded(child: RepaintBoundary(child: _fullCard)),
                  ],
                ),
              ),
            ),
          ],
        ),
      );
      },
    );

    return Stack(
      clipBehavior: Clip.hardEdge,
      children: [
        // ── DRAWER — fixed height, position-only animation (no layout cascade) ──
        ValueListenableBuilder<double>(
          valueListenable: _drawerOffsetN,
          builder: (_, offset, child) {
            // Positioned height is CONSTANT → child never re-layouts.
            // Only bottom changes → Stack repositions, no child layout pass.
            final fullH = _maxDrawer + navH;
            return Positioned(
              left: 0, right: 0,
              bottom: _drawerBottom - (_maxDrawer - offset),
              height: fullH,
              child: child!,
            );
          },
          child: RepaintBoundary(
            child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onVerticalDragStart: (d) {
              if (_activeGesture != null) return;
              if (_drawerCtrl.isAnimating || _navCtrl.isAnimating) return;
              if (DateTime.now().millisecondsSinceEpoch < _gestureCooldownUntil) return;
              _activeGesture = 'drawer';
              _gestureConsumed = false;
              _isDragging = true;
              _dragStartY = d.globalPosition.dy;
              _dragStartOffset = _drawerOffsetN.value;
              _dragStartTime = DateTime.now().millisecondsSinceEpoch;
            },
            onVerticalDragUpdate: (d) {
              if (_gestureConsumed) return;
              if (_activeGesture != 'drawer') return;
              final delta = d.primaryDelta!;
              if (_drawerOffsetN.value < 2 && delta > 0) {
                setState(() {
                  _drawerBottom = (_drawerBottom - delta * 0.8).clamp(-40.0, 0.0);
                });
                if (_drawerBottom <= -30) {
                  _gestureConsumed = true;
                  _isDragging = false;
                  _activeGesture = null;
                  setState(() => _drawerBottom = 0);
                  _showNav();
                }
                return;
              }
              _drawerOffsetN.value = (_drawerOffsetN.value - delta).clamp(0.0, _maxDrawer);
            },
            onVerticalDragEnd: (d) {
              _gestureCooldownUntil = DateTime.now().millisecondsSinceEpoch + 150;
              if (_gestureConsumed) {
                _gestureConsumed = false;
                _activeGesture = null;
                _isDragging = false;
                return;
              }
              _activeGesture = null;
              _isDragging = false;
              if (_drawerBottom < 0) {
                setState(() => _drawerBottom = 0);
                return;
              }
              final totalDrag = _drawerOffsetN.value - _dragStartOffset;
              final platformVel = d.primaryVelocity ?? 0;
              final elapsedMs = DateTime.now().millisecondsSinceEpoch - _dragStartTime;
              final manualVel = elapsedMs > 30 ? (-totalDrag / elapsedMs * 1000) : 0.0;
              final vel = platformVel.abs() > 50 ? platformVel : manualVel;
              final fastFlickDown = vel > _kFlickVelocity;
              final fastFlickUp = vel < -_kFlickVelocity;
              final draggedUp = totalDrag > 20;
              final draggedDown = totalDrag < -20;
              if (fastFlickDown) {
                _slideDrawerTo(0);
                Future.delayed(const Duration(milliseconds: 250), () {
                  if (mounted) _showNav();
                });
              } else if (fastFlickUp) {
                _drawerBottom = 0;
                _slideDrawerTo(_maxDrawer);
              } else if (draggedDown) {
                _slideDrawerTo(0);
              } else if (draggedUp) {
                _drawerBottom = 0;
                _slideDrawerTo(_maxDrawer);
              } else if (_drawerOffsetN.value > _maxDrawer * 0.15) {
                _slideDrawerTo(_maxDrawer);
              } else {
                _slideDrawerTo(0);
              }
            },
            child: drawerContent,
          ),            // GestureDetector
          ),            // RepaintBoundary
        ),              // Positioned

        // ── NAV BAR — AnimatedBuilder on _navCtrl, no setState ──
        if (_navVisible)
          AnimatedBuilder(
            animation: _navCtrl,
            builder: (_, child) => Positioned(
              left: 0, right: 0,
              bottom: -(_navCtrl.value * navH),
              height: navH,
              child: IgnorePointer(
                ignoring: _navCtrl.value > 0.3 || _drawerCtrl.isAnimating,
                child: child!,
              ),
            ),
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onVerticalDragStart: (_) {
                if (_activeGesture != null) return;
                if (_drawerCtrl.isAnimating || _navCtrl.isAnimating) return;
                if (DateTime.now().millisecondsSinceEpoch < _gestureCooldownUntil) return;
                _activeGesture = 'nav';
              },
              onVerticalDragUpdate: (d) {
                if (_activeGesture != 'nav') return;
                if (d.primaryDelta! > 5) {
                  _activeGesture = null;
                  _hideNav();
                  setState(() => _drawerBottom = 0);
                }
              },
              onVerticalDragEnd: (_) {
                _activeGesture = null;
              },
              child: Container(
                decoration: const BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.only(topLeft: Radius.circular(16), topRight: Radius.circular(16)),
                ),
                child: _NavContent(
                  viewMode: widget.viewMode,
                  onViewModeChange: widget.onViewModeChange,
                  gradCtrl: _gradCtrl,
                  bottomInset: bottomInset,
                  onChevronUp: () {},
                ),
              ),
            ),
          ),

        // ── FAB — AnimatedBuilder on _navCtrl, no setState ──
        if (_navVisible)
          AnimatedBuilder(
            animation: _navCtrl,
            builder: (_, child) => Positioned(
              left: 0, right: 0,
              bottom: (navH - kFabSize) / 2 - (_navCtrl.value * navH),
              child: child!,
            ),
            child: Center(
              child: _TapScaleFab(
                onTap: widget.onFabPress,
                onLongPress: () {
                  widget.onFabLongPress?.call();
                  _persistedTabIndex = 4;
                  _slideDrawerTo(_maxDrawer);
                },
                child: _GradCircle(
                  ctrl: _gradCtrl,
                  size: kFabSize,
                  child: SvgPicture.asset(
                    'assets/icons/schedee_vector_onlyikon_plain.svg',
                    width: kFabSize * 1.45, height: kFabSize * 1.45,
                    fit: BoxFit.contain,
                    colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

// ── Mode 1: Nav bar ──
class _NavContent extends StatelessWidget {
  final String viewMode;
  final ValueChanged<String> onViewModeChange;
  final AnimationController gradCtrl;
  final double bottomInset;
  final VoidCallback onChevronUp;

  const _NavContent({
    required this.viewMode,
    required this.onViewModeChange,
    required this.gradCtrl,
    required this.bottomInset,
    required this.onChevronUp,
  });

  static const _modes = [
    {'mode': 'shift',      'icon': Icons.calendar_today_outlined,   'active': Icons.calendar_today_outlined},
    {'mode': 'statistics', 'icon': Icons.bar_chart_outlined,        'active': Icons.bar_chart_outlined},
    {'mode': 'event',      'icon': Icons.article_outlined,           'active': Icons.article_outlined},
    {'mode': 'attendance', 'icon': Icons.check_circle_outline,      'active': Icons.check_circle_outline},
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const SizedBox(height: 4),
        // Nav buttons: 2 | FAB gap | 2 | chevron up
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: bottomInset),
            child: Row(
              children: [
                _NavBtn(
                  mode: 'shift',
                  icon: LucideIcons.calendarClock,
                  activeIcon: LucideIcons.calendarClock,
                  active: viewMode == 'shift',
                  onPress: () => onViewModeChange('shift'),
                  gradCtrl: gradCtrl,
                ),
                // 2nd button: statistics
                _NavBtn(
                  mode: 'statistics',
                  icon: Icons.bar_chart_outlined,
                  activeIcon: Icons.bar_chart_outlined,
                  active: viewMode == 'statistics',
                  onPress: () => onViewModeChange('statistics'),
                  gradCtrl: gradCtrl,
                ),
                const SizedBox(width: kFabSize + 8),
                ..._modes.sublist(2).map((m) => _NavBtn(
                  mode: m['mode'] as String,
                  icon: m['icon'] as IconData,
                  activeIcon: m['active'] as IconData,
                  active: viewMode == m['mode'],
                  onPress: () => onViewModeChange(m['mode'] as String),
                  gradCtrl: gradCtrl,
                )),
                // Chevron up — open closed card
                GestureDetector(
                  onTap: onChevronUp,
                  child: const SizedBox(
                    width: 36,
                    child: Center(
                      child: Icon(Icons.keyboard_arrow_up, color: Color(0xFFBBBBBB), size: 22),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _SvgNavBtn extends StatelessWidget {
  final bool active;
  final VoidCallback onPress;
  final AnimationController gradCtrl;
  final String activeAsset;
  final String inactiveAsset;

  const _SvgNavBtn({
    required this.active,
    required this.onPress,
    required this.gradCtrl,
    required this.activeAsset,
    required this.inactiveAsset,
  });

  @override
  Widget build(BuildContext context) {
    final svgWidget = SvgPicture.asset(
      active ? activeAsset : inactiveAsset,
      width: active ? 26 : 28,
      height: active ? 26 : 28,
    );
    return Expanded(
      child: GestureDetector(
        onTap: onPress,
        child: Center(
          child: active
              ? _GradCircle(ctrl: gradCtrl, child: svgWidget)
              : svgWidget,
        ),
      ),
    );
  }
}

class _NavBtn extends StatelessWidget {
  final String mode;
  final IconData icon;
  final IconData activeIcon;
  final bool active;
  final VoidCallback onPress;
  final AnimationController gradCtrl;

  const _NavBtn({
    required this.mode,
    required this.icon,
    required this.activeIcon,
    required this.active,
    required this.onPress,
    required this.gradCtrl,
  });

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onPress,
        child: Center(
          child: active
              ? _AnimatedGradIcon(ctrl: gradCtrl, icon: icon, size: 29)
              : Icon(icon, size: 29, color: const Color(0xFFAAAAAA)),
        ),
      ),
    );
  }
}

/// FAB with tap scale feedback — shrinks on press, bounces back on release.
class _TapScaleFab extends StatefulWidget {
  final VoidCallback? onTap;
  final VoidCallback? onLongPress;
  final Widget child;
  const _TapScaleFab({this.onTap, this.onLongPress, required this.child});
  @override
  State<_TapScaleFab> createState() => _TapScaleFabState();
}

class _TapScaleFabState extends State<_TapScaleFab> {
  bool _pressed = false;
  DateTime _downAt = DateTime(0);

  void _release({bool fire = false}) {
    final elapsed = DateTime.now().difference(_downAt);
    final remaining = const Duration(milliseconds: 120) - elapsed;
    if (remaining > Duration.zero) {
      Future.delayed(remaining, () {
        if (mounted) setState(() => _pressed = false);
        if (fire) widget.onTap?.call();
      });
    } else {
      setState(() => _pressed = false);
      if (fire) widget.onTap?.call();
    }
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTapDown: (_) {
        _downAt = DateTime.now();
        setState(() => _pressed = true);
      },
      onTapUp: (_) => _release(fire: true),
      onTapCancel: () => _release(),
      onLongPress: () {
        setState(() => _pressed = false);
        widget.onLongPress?.call();
      },
      child: AnimatedScale(
        scale: _pressed ? 0.88 : 1.0,
        duration: const Duration(milliseconds: 100),
        child: ClipOval(
          child: Stack(
            children: [
              widget.child,
              Positioned.fill(
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 100),
                  color: _pressed ? Colors.white38 : Colors.transparent,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AnimatedGradIcon extends StatelessWidget {
  final AnimationController ctrl;
  final IconData icon;
  final double size;
  const _AnimatedGradIcon({required this.ctrl, required this.icon, required this.size});

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: ctrl,
        builder: (ctx, _) {
          final angle = ctrl.value * 2 * pi;
          return ShaderMask(
            shaderCallback: (bounds) => LinearGradient(
              colors: AppColors.brandGradient,
              begin: Alignment(-cos(angle), -sin(angle)),
              end: Alignment(cos(angle), sin(angle)),
            ).createShader(bounds),
            blendMode: BlendMode.srcIn,
            child: Icon(icon, size: size, color: Colors.white),
          );
        },
      ),
    );
  }
}

class _GradCircle extends StatelessWidget {
  final AnimationController ctrl;
  final Widget child;
  final double size;
  const _GradCircle({required this.ctrl, required this.child, this.size = 40});

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: ctrl,
        builder: (ctx, _) {
          final angle = ctrl.value * 2 * pi;
          return Container(
            width: size,
            height: size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: LinearGradient(
                colors: AppColors.brandGradient,
                begin: Alignment(-cos(angle), -sin(angle)),
                end: Alignment(cos(angle), sin(angle)),
              ),
            ),
            child: Center(child: child),
          );
        },
      ),
    );
  }
}

// ── Mode 2: Closed card — scrollable item strip with cycle button ─────────────
class _ClosedCardContent extends StatefulWidget {
  final double bottomInset;
  final VoidCallback onChevronUp;
  final VoidCallback onChevronDown;

  const _ClosedCardContent({
    required this.bottomInset,
    required this.onChevronUp,
    required this.onChevronDown,
  });

  @override
  State<_ClosedCardContent> createState() => _ClosedCardContentState();
}

class _ClosedCardContentState extends State<_ClosedCardContent> {
  /// 0 = skills/roles/shifts, 1 = workers/teams, 2 = patterns
  int _cycleIndex = 0;

  List<MenuItemEntry> _menuItems = [];
  List<TeamWorkerEntry> _teamItems = [];
  List<SchedulePattern> _patternItems = [];
  List<CardPattern> _cardPatternItems = [];

  @override
  void initState() {
    super.initState();
    _reload();
    AppDatabase.instance.addListener(_onDbChange);
  }

  @override
  void dispose() {
    AppDatabase.instance.removeListener(_onDbChange);
    super.dispose();
  }

  void _onDbChange() {
    if (!mounted) return;
    _reload();
    setState(() {});
  }

  void _reload() {
    _menuItems = buildMenuItems(AppDatabase.instance).where((e) => e.depth == 0).toList();
    _teamItems = buildTeamWorkerItems(AppDatabase.instance);
    _patternItems = AppDatabase.instance.patterns;
    _cardPatternItems = AppDatabase.instance.cardPatterns;
  }

  @override
  Widget build(BuildContext context) {
    final items = _cycleIndex == 0 ? _menuItems : null;
    final teamItems = _cycleIndex == 1 ? _teamItems : null;
    final patternItems = _cycleIndex == 2 ? _patternItems : null;

    return Padding(
      padding: EdgeInsets.only(bottom: widget.bottomInset, left: 6, right: 2, top: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Scrollable cards
          Expanded(
            child: _cycleIndex == 0
                ? _MenuItemStrip(items: items!)
                : _cycleIndex == 1
                    ? _TeamWorkerStrip(items: teamItems!)
                    : _PatternStrip(patterns: patternItems!, cardPatterns: _cardPatternItems),
          ),
          // Right column: cycle button — aligned to avatar center (top:10 = avatar 52px center - button 32px center)
          Padding(
            padding: const EdgeInsets.only(left: 4, right: 4, top: 10),
            child: Material(
              color: Colors.transparent,
              shape: const CircleBorder(),
              clipBehavior: Clip.hardEdge,
              child: InkWell(
                onTap: () => setState(() => _cycleIndex = (_cycleIndex + 1) % 3),
                splashColor: AppColors.border,
                highlightColor: AppColors.border.withOpacity(0.3),
                child: Container(
                  width: 32,
                  height: 32,
                  child: Center(
                    child: Icon(
                      _cycleIndex == 0 ? LucideIcons.layoutPanelLeft // skill/unit mode
                          : _cycleIndex == 1 ? Icons.people        // worker mode (team icon)
                          : LucideIcons.layers,                      // pattern mode
                      size: 22,
                      color: AppColors.textSecondary,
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

// ── Horizontal scrollable strip of menu items (skills/roles/shifts) ───────────
class _MenuItemStrip extends StatefulWidget {
  final List<MenuItemEntry> items;
  const _MenuItemStrip({required this.items});

  @override
  State<_MenuItemStrip> createState() => _MenuItemStripState();
}

class _MenuItemStripState extends State<_MenuItemStrip> {
  bool _dragPending = false;

  void _onDragPending(bool v) {
    if (v != _dragPending) setState(() => _dragPending = v);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.items.isEmpty) {
      return const Center(
        child: Text('Nincs elem', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }
    return ListView.separated(
      scrollDirection: Axis.horizontal,
      physics: _dragPending ? const NeverScrollableScrollPhysics() : null,
      itemCount: widget.items.length,
      separatorBuilder: (_, __) => const SizedBox(width: 4),
      itemBuilder: (ctx, i) => Align(
        alignment: Alignment.topCenter,
        child: _MenuChip(
          item: widget.items[i],
          onDragPending: _onDragPending,
        ),
      ),
    );
  }
}

class _MenuChip extends StatelessWidget {
  final MenuItemEntry item;
  final void Function(bool)? onDragPending;
  const _MenuChip({required this.item, this.onDragPending});

  @override
  Widget build(BuildContext context) {
    // Unit cards: CustomPaint for minimal widget count
    final chip = SizedBox(
      width: 60,
      height: 68,
      child: RepaintBoundary(
        child: CustomPaint(
          painter: MenuChipPainter(
            gradient: item.avatarGradient,
            iconData: item.icon,
            name: item.name,
          ),
        ),
      ),
    );

    return Listener(
      onPointerDown: (_) => onDragPending?.call(true),
      onPointerUp: (_) => onDragPending?.call(false),
      onPointerCancel: (_) => onDragPending?.call(false),
      onPointerMove: (e) {
        // If pointer moves horizontally, user wants to scroll → release drag lock
        if (e.delta.dx.abs() > e.delta.dy.abs() && e.delta.dx.abs() > 2) {
          onDragPending?.call(false);
        }
      },
      child: LongPressDraggable<MenuItemEntry>(
        data: item,
        hapticFeedbackOnStart: true,
        delay: const Duration(milliseconds: 350),
        dragAnchorStrategy: (draggable, context, position) {
          return const Offset(26 * 1.1, (16 + 16 + 52) * 1.1 - 26 * 1.1);
        },
        onDragStarted: () => onDragPending?.call(false),
        onDragEnd: (_) {},
        feedback: Material(
          color: Colors.transparent,
          child: Transform.scale(
            scale: 1.1,
            child: Opacity(
              opacity: 0.92,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.black87,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      item.name,
                      style: const TextStyle(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w600, decoration: TextDecoration.none),
                    ),
                  ),
                  const SizedBox(height: 16),
                  chip,
                ],
              ),
            ),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: chip),
        child: chip,
      ),
    );
  }
}

// ── Horizontal scrollable strip of team/worker items ─────────────────────────
class _TeamWorkerStrip extends StatefulWidget {
  final List<TeamWorkerEntry> items;
  const _TeamWorkerStrip({required this.items});

  @override
  State<_TeamWorkerStrip> createState() => _TeamWorkerStripState();
}

class _TeamWorkerStripState extends State<_TeamWorkerStrip> {
  bool _dragPending = false;
  final Set<String> _expandedTeams = {};
  final _listKey = GlobalKey<AnimatedListState>();
  List<TeamWorkerEntry> _visible = [];

  void _onDragPending(bool v) {
    if (v != _dragPending) setState(() => _dragPending = v);
  }

  @override
  void initState() {
    super.initState();
    _visible = _buildVisibleItems();
  }

  void _toggleTeam(String teamId) {
    final oldVisible = List<TeamWorkerEntry>.from(_visible);

    if (_expandedTeams.contains(teamId)) {
      _expandedTeams.remove(teamId);
    } else {
      _expandedTeams.add(teamId);
    }

    final newVisible = _buildVisibleItems();

    // Find removed items (in old but not new) — animate out
    for (int i = oldVisible.length - 1; i >= 0; i--) {
      if (!newVisible.any((e) => e.id == oldVisible[i].id && e.type == oldVisible[i].type)) {
        _listKey.currentState?.removeItem(
          i,
          (ctx, anim) => _buildAnimatedItem(oldVisible[i], anim),
          duration: const Duration(milliseconds: 200),
        );
      }
    }

    // Find added items (in new but not old) — animate in
    for (int i = 0; i < newVisible.length; i++) {
      if (!oldVisible.any((e) => e.id == newVisible[i].id && e.type == newVisible[i].type)) {
        _listKey.currentState?.insertItem(i, duration: const Duration(milliseconds: 200));
      }
    }

    _visible = newVisible;
  }

  List<TeamWorkerEntry> _buildVisibleItems() {
    final visible = <TeamWorkerEntry>[];
    bool teamExpanded = false;

    for (final item in widget.items) {
      if (item.type == TeamWorkerItemType.team) {
        teamExpanded = _expandedTeams.contains(item.id);
        visible.add(item);
      } else {
        if (item.depth == 0 || teamExpanded) {
          visible.add(item);
        }
      }
    }
    return visible;
  }

  Widget _buildAnimatedItem(TeamWorkerEntry item, Animation<double> anim) {
    return SizeTransition(
      axis: Axis.horizontal,
      sizeFactor: CurvedAnimation(parent: anim, curve: Curves.easeOutCubic),
      child: Align(
        alignment: Alignment.topCenter,
        child: Padding(
          padding: const EdgeInsets.only(right: 6),
          child: item.type == TeamWorkerItemType.team
              ? _TeamCard(
                  item: item,
                  expanded: _expandedTeams.contains(item.id),
                  onTap: () => _toggleTeam(item.id),
                )
              : _WorkerCard(item: item, onDragPending: _onDragPending),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (widget.items.isEmpty) {
      return const Center(
        child: Text('Nincs munkavállaló', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }

    return AnimatedList(
      key: _listKey,
      scrollDirection: Axis.horizontal,
      physics: _dragPending ? const NeverScrollableScrollPhysics() : null,
      initialItemCount: _visible.length,
      itemBuilder: (ctx, i, anim) {
        if (i >= _visible.length) return const SizedBox.shrink();
        return _buildAnimatedItem(_visible[i], anim);
      },
    );
  }
}

// ── Worker card: large circle avatar ──
class _WorkerCard extends StatelessWidget {
  final TeamWorkerEntry item;
  final void Function(bool)? onDragPending;
  const _WorkerCard({required this.item, this.onDragPending});

  @override
  Widget build(BuildContext context) {
    final hasPhoto = item.photoDataUrl != null;
    final card = SizedBox(
      width: 60,
      height: 68,
      child: RepaintBoundary(
        child: Stack(children: [
          CustomPaint(
            painter: WorkerChipPainter(
              gradient: item.colors,
              iconData: item.icon,
              name: item.name.split(' ').first,
              hasPhoto: hasPhoto,
            ),
            size: const Size(60, 68),
          ),
          // Photo overlay (can't be painted — async image)
          if (hasPhoto)
            Positioned(
              left: 4, top: 0,
              child: CircleAvatar(radius: 26, backgroundImage: NetworkImage(item.photoDataUrl!)),
            ),
        ]),
      ),
    );

    return Listener(
      onPointerDown: (_) => onDragPending?.call(true),
      onPointerUp: (_) => onDragPending?.call(false),
      onPointerCancel: (_) => onDragPending?.call(false),
      onPointerMove: (e) {
        if (e.delta.dx.abs() > e.delta.dy.abs() && e.delta.dx.abs() > 2) {
          onDragPending?.call(false);
        }
      },
      child: LongPressDraggable<String>(
        data: item.id,
        hapticFeedbackOnStart: true,
        delay: const Duration(milliseconds: 350),
        dragAnchorStrategy: (draggable, context, position) {
          // Anchor at bottom of feedback (name label level) — triggers slot earlier
          return const Offset(26 * 1.1, (16 + 16 + 52 + 14) * 1.1);
        },
        onDragStarted: () {
          DragState.draggedWorkerId.value = item.id;
          onDragPending?.call(false);
        },
        onDragEnd: (_) => DragState.draggedWorkerId.value = null,
        feedback: Material(
          color: Colors.transparent,
          child: Transform.scale(
            scale: 1.1,
            child: Opacity(
              opacity: 0.5,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: Colors.black87,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      item.name,
                      style: const TextStyle(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w600, decoration: TextDecoration.none),
                    ),
                  ),
                  const SizedBox(height: 16),
                  card,
                ],
              ),
            ),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: card),
        child: card,
      ),
    );
  }
}

// ── Team card: rounded square, tap to expand/collapse ──
/// Data passed when dragging a team card — contains all member worker IDs.
class TeamDragData {
  final String teamId;
  final List<String> memberIds;
  const TeamDragData({required this.teamId, required this.memberIds});
}

class _TeamCard extends StatelessWidget {
  final TeamWorkerEntry item;
  final bool expanded;
  final VoidCallback onTap;
  const _TeamCard({required this.item, required this.expanded, required this.onTap});

  List<String> _getMemberIds() {
    final db = AppDatabase.instance;
    return db.workers
        .where((w) => db.getWorkerTeam(w.id) == item.id)
        .map((w) => w.id)
        .toList();
  }

  @override
  Widget build(BuildContext context) {
    final card = SizedBox(
      width: 60,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          AnimatedContainer(
            duration: const Duration(milliseconds: 200),
            width: 52, height: 52,
            decoration: BoxDecoration(
              gradient: LinearGradient(colors: item.colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
              borderRadius: BorderRadius.circular(14),
              boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
              border: expanded ? Border.all(color: Colors.white, width: 2) : null,
            ),
            child: Center(child: Icon(item.icon, size: 20, color: Colors.white)),
          ),
          const SizedBox(height: 3),
          Text(
            item.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
          ),
        ],
      ),
    );

    return GestureDetector(
      onTap: onTap,
      child: LongPressDraggable<TeamDragData>(
        data: TeamDragData(teamId: item.id, memberIds: _getMemberIds()),
        delay: const Duration(milliseconds: 350),
        hapticFeedbackOnStart: true,
        feedback: Material(
          color: Colors.transparent,
          child: Transform.scale(
            scale: 1.1,
            child: Opacity(
              opacity: 0.92,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: Colors.black87,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(item.name,
                      style: const TextStyle(fontSize: 10, color: Colors.white, fontWeight: FontWeight.w600, decoration: TextDecoration.none)),
                  ),
                  const SizedBox(height: 8),
                  Container(
                    width: 52, height: 52,
                    decoration: BoxDecoration(
                      gradient: LinearGradient(colors: item.colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Center(child: Icon(item.icon, size: 20, color: Colors.white)),
                  ),
                ],
              ),
            ),
          ),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: card),
        child: card,
      ),
    );
  }
}

// ── Mode 3: Full screen expanded card ──
final ValueNotifier<int> _persistedTabNotifier = ValueNotifier(0); // module-level — survives widget rebuild
int get _persistedTabIndex => _persistedTabNotifier.value;
set _persistedTabIndex(int v) => _persistedTabNotifier.value = v;

const List<String> _kDrawerTabs = ['Skill', 'Worker', 'Card', 'Pattern', 'Auto'];

class _FullCardContent extends StatefulWidget {
  final VoidCallback onChevronDown;
  final VoidCallback? onNavMode;
  const _FullCardContent({required this.onChevronDown, this.onNavMode});

  @override
  State<_FullCardContent> createState() => _FullCardContentState();
}

class _FullCardContentState extends State<_FullCardContent>
    with SingleTickerProviderStateMixin {
  int _tabIndex = _persistedTabIndex; // init from persisted
  late AnimationController _rotCtrl;

  @override
  void initState() {
    super.initState();
    _rotCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 16000),
    )..repeat();
    _persistedTabNotifier.addListener(_onTabChanged);
  }

  void _onTabChanged() {
    if (_persistedTabNotifier.value != _tabIndex && mounted) {
      setState(() => _tabIndex = _persistedTabNotifier.value);
    }
  }

  @override
  void dispose() {
    _persistedTabNotifier.removeListener(_onTabChanged);
    _rotCtrl.dispose();
    super.dispose();
  }

  // All tabs pre-built and kept alive via IndexedStack — no rebuild on tab switch or expand
  static const _tabWidgets = <Widget>[
    RoleSection(),
    WorkerSection(),
    CardSection(),
    PatternSection(),
    AutomationSection(),
  ];

  @override
  Widget build(BuildContext context) {
    DebugConsole.log('[BC] _FullCardContent.build() tab=$_tabIndex');
    return Column(
      children: [
        // Tab strip: Worker | Role | Pattern | Automatizálás
        Stack(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 39, 12, 19),
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFF0F0F0),
                  borderRadius: BorderRadius.circular(14),
                ),
                padding: const EdgeInsets.all(3),
                child: Row(
                  children: List.generate(_kDrawerTabs.length, (i) {
                    final active = _tabIndex == i;
                    return Expanded(
                      child: GestureDetector(
                        onTap: () => setState(() {
                          _tabIndex = i;
                          _persistedTabIndex = i; // persist across collapse/expand
                        }),
                        child: active
                            ? RotatingGradientPill(
                                text: _kDrawerTabs[i],
                                controller: _rotCtrl,
                              )
                            : Padding(
                                padding: const EdgeInsets.symmetric(vertical: 5),
                                child: Text(
                                  _kDrawerTabs[i],
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w500,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ),
                      ),
                    );
                  }),
                ),
              ),
            ),
            // Left chevron → collapse to nav mode
            Positioned(
              top: 0,
              left: 0,
              child: GestureDetector(
                onTap: widget.onNavMode ?? widget.onChevronDown,
                child: const SizedBox(
                  width: 48, height: 48,
                  child: Icon(Icons.keyboard_arrow_down, color: Color(0xFFBBBBBB), size: 22),
                ),
              ),
            ),
            // Right chevron → collapse to closed card mode
            Positioned(
              top: 0,
              right: 0,
              child: GestureDetector(
                onTap: widget.onChevronDown,
                child: const SizedBox(
                  width: 48, height: 48,
                  child: Icon(Icons.keyboard_arrow_down, color: Color(0xFFBBBBBB), size: 22),
                ),
              ),
            ),
          ],
        ),
        // Tab content — IndexedStack keeps all tabs alive, no rebuild on switch
        Expanded(
          child: Container(
            decoration: const BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
            ),
            clipBehavior: Clip.hardEdge,
            child: IndexedStack(
              index: _tabIndex,
              children: _tabWidgets,
            ),
          ),
        ),
      ],
    );
  }
}

class _PlaceholderTab extends StatelessWidget {
  final String text;
  const _PlaceholderTab(this.text);

  @override
  Widget build(BuildContext context) {
    return Center(child: Text(text, style: const TextStyle(color: AppColors.textSecondary)));
  }
}

// ── Public warm-up widget ─────────────────────────────────────────────────────
// Splash képernyőn Opacity(1/255)-vel a Stack-be kerül, hogy a raster thread
// GPU-textúraként cache-elje a FullCard tartalmát MIELŐTT a user interakcióba lép.
// Így az expand animáció frame-drop nélkül fut le.
class BottomCardWarmUpWidget extends StatelessWidget {
  const BottomCardWarmUpWidget({super.key});

  @override
  Widget build(BuildContext context) {
    return _FullCardContent(onChevronDown: () {});
  }
}

// ── Pattern strip (collapsed bottom card, cycle index 2) ─────────────────────

class _PatternStrip extends StatelessWidget {
  final List<SchedulePattern> patterns;
  final List<CardPattern> cardPatterns;
  const _PatternStrip({required this.patterns, required this.cardPatterns});

  @override
  Widget build(BuildContext context) {
    if (patterns.isEmpty && cardPatterns.isEmpty) {
      return const Center(
        child: Text('Még nincs pattern',
          style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          ...patterns.map((p) => Padding(
            padding: const EdgeInsets.only(right: 8),
            child: _PatternChip(pattern: p),
          )),
          ...cardPatterns.map((p) => Padding(
            padding: const EdgeInsets.only(right: 8),
            child: _CardPatternChip(pattern: p),
          )),
        ],
      ),
    );
  }
}

class _PatternChip extends StatelessWidget {
  final SchedulePattern pattern;
  const _PatternChip({required this.pattern});

  Color _rowColor(PatternRow row) {
    final db = AppDatabase.instance;
    switch (row.unitType) {
      case 'shift':
        final s = db.shifts.where((s) => s.id == row.unitId).firstOrNull;
        return s != null ? getShiftColor(s.colorSlot) : Colors.grey;
      case 'role':
        final r = db.roles.where((r) => r.id == row.unitId).firstOrNull;
        return r != null ? getRoleColor(r.colorSlot) : Colors.grey;
      default:
        final sk = db.skills.where((s) => s.id == row.unitId).firstOrNull;
        return sk != null ? getSkillColor(sk.colorSlot) : Colors.grey;
    }
  }

  @override
  Widget build(BuildContext context) {
    final previewRows = pattern.rows.take(3).toList();
    final maxSlots = pattern.type == PatternType.weekly ? 7 : 8;

    final card = Container(
      width: 52, height: 52,
      decoration: BoxDecoration(
        color: const Color(0xFFF0F0F0),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: const Color(0xFFD0D0D0)),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: previewRows.map((row) {
          final slots = row.slots.take(maxSlots).toList();
          final color = _rowColor(row);
          return Padding(
            padding: const EdgeInsets.only(bottom: 2),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: slots.map((active) => Container(
                width: 6, height: 6,
                margin: const EdgeInsets.symmetric(horizontal: 0.5),
                decoration: BoxDecoration(
                  color: active ? color : const Color(0xFFD0D0D0),
                  borderRadius: BorderRadius.circular(1),
                ),
              )).toList(),
            ),
          );
        }).toList(),
      ),
    );

    final chipWithLabel = SizedBox(
      width: 60,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          card,
          const SizedBox(height: 3),
          Text(
            pattern.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
          ),
        ],
      ),
    );

    return LongPressDraggable<SchedulePattern>(
      data: pattern,
      hapticFeedbackOnStart: true,
      feedback: Material(
        color: Colors.transparent,
        child: Opacity(opacity: 0.85, child: card),
      ),
      childWhenDragging: Opacity(opacity: 0.3, child: chipWithLabel),
      child: chipWithLabel,
    );
  }
}

// ── Card pattern chip (collapsed bottom card) ────────────────────────────────

class _CardPatternChip extends StatelessWidget {
  final CardPattern pattern;
  const _CardPatternChip({required this.pattern});

  Color get _color {
    final card = AppDatabase.instance.dayCards.where((c) => c.id == pattern.cardTypeId).firstOrNull;
    if (card == null) return Colors.grey;
    return card.color;
  }

  @override
  Widget build(BuildContext context) {
    final color = _color;
    final isWeekly = pattern.type == CardPatternType.weekly;
    final maxSlots = isWeekly ? 7 : 8;
    final slots = pattern.slots.take(maxSlots).toList();

    final card = Container(
      width: 52, height: 52,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: color, width: 2),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
      ),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: slots.map((active) => Container(
              width: 6, height: 6,
              margin: const EdgeInsets.symmetric(horizontal: 0.5),
              decoration: BoxDecoration(
                color: active ? color : const Color(0xFFD0D0D0),
                borderRadius: BorderRadius.circular(1),
              ),
            )).toList(),
          ),
        ],
      ),
    );

    final chipWithLabel = SizedBox(
      width: 60,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          card,
          const SizedBox(height: 3),
          Text(
            pattern.name,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 9, color: AppColors.textSecondary),
          ),
        ],
      ),
    );

    return LongPressDraggable<CardPattern>(
      data: pattern,
      hapticFeedbackOnStart: true,
      feedback: Material(
        color: Colors.transparent,
        child: Opacity(opacity: 0.85, child: card),
      ),
      childWhenDragging: Opacity(opacity: 0.3, child: chipWithLabel),
      child: chipWithLabel,
    );
  }
}
