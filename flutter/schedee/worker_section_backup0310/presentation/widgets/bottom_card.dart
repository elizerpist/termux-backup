import 'dart:math';
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../../core/theme/app_colors.dart';
import '../../core/database/app_database.dart';
import '../../core/utils/menu_item_watcher.dart';
import '../../core/utils/team_worker_watcher.dart';
import 'header_card.dart' show RotatingGradientPill;
import '../screens/worker_section.dart';
import '../screens/role_section.dart';

const double kNavHeight = 76.0;
const double kFabSize = 60.0;

enum BottomCardMode { nav, closedCard, fullCard }

class BottomCard extends StatefulWidget {
  final String viewMode;
  final ValueChanged<String> onViewModeChange;
  final VoidCallback? onFabPress;

  const BottomCard({
    super.key,
    required this.viewMode,
    required this.onViewModeChange,
    this.onFabPress,
  });

  @override
  State<BottomCard> createState() => _BottomCardState();
}

class _BottomCardState extends State<BottomCard>
    with TickerProviderStateMixin {
  BottomCardMode _mode = BottomCardMode.nav;

  late AnimationController _expandCtrl;
  late Animation<double> _expandAnim; // 0 = nav/closed, 1 = full

  late AnimationController _gradCtrl;

  @override
  void initState() {
    super.initState();
    _expandCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 380),
    );
    _expandAnim = CurvedAnimation(
      parent: _expandCtrl,
      curve: Curves.easeOutCubic,
    );
    _gradCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 16000),
    )..repeat();
  }

  @override
  void dispose() {
    _expandCtrl.dispose();
    _gradCtrl.dispose();
    super.dispose();
  }

  void _setMode(BottomCardMode mode) {
    setState(() => _mode = mode);
    if (mode == BottomCardMode.fullCard) {
      _expandCtrl.forward();
    } else {
      _expandCtrl.reverse();
    }
  }

  @override
  Widget build(BuildContext context) {
    final sh = MediaQuery.of(context).size.height;
    final bottomInset = MediaQuery.of(context).viewPadding.bottom;
    final navH = kNavHeight + bottomInset;

    return AnimatedBuilder(
      animation: _expandAnim,
      builder: (ctx, _) {
        final cardH = navH + _expandAnim.value * (sh - navH);
        final isExpanded = _expandAnim.value > 0.02;
        final fabOpacity = (1.0 - _expandAnim.value * 4).clamp(0.0, 1.0);

        return Stack(
          clipBehavior: Clip.none,
          children: [
            // ── Card panel ──
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                height: cardH,
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: isExpanded
                      ? null
                      : const BorderRadius.only(
                          topLeft: Radius.circular(16),
                          topRight: Radius.circular(16),
                        ),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x1A000000),
                      offset: Offset(0, -2),
                      blurRadius: 8,
                    ),
                  ],
                ),
                child: _buildContent(navH, bottomInset, sh),
              ),
            ),

            // ── FAB (rotating gradient circle + schedee icon) ──
            Positioned(
              left: 0,
              right: 0,
              bottom: navH - kFabSize / 2,
              child: IgnorePointer(
                ignoring: fabOpacity < 0.01,
                child: Opacity(
                  opacity: fabOpacity,
                  child: Center(
                    child: GestureDetector(
                      onTap: widget.onFabPress,
                      child: _GradCircle(
                        ctrl: _gradCtrl,
                        size: kFabSize,
                        child: SvgPicture.asset(
                          'assets/icons/schedee_vector_onlyikon_plain.svg',
                          width: kFabSize * 1.45,
                          height: kFabSize * 1.45,
                          fit: BoxFit.contain,
                          colorFilter: const ColorFilter.mode(
                            Colors.white,
                            BlendMode.srcIn,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }

  Widget _buildContent(double navH, double bottomInset, double sh) {
    switch (_mode) {
      case BottomCardMode.nav:
        return _NavContent(
          viewMode: widget.viewMode,
          onViewModeChange: widget.onViewModeChange,
          gradCtrl: _gradCtrl,
          bottomInset: bottomInset,
          onChevronUp: () => _setMode(BottomCardMode.closedCard),
        );
      case BottomCardMode.closedCard:
        return _ClosedCardContent(
          bottomInset: bottomInset,
          onChevronUp: () => _setMode(BottomCardMode.fullCard),
          onChevronDown: () => _setMode(BottomCardMode.nav),
        );
      case BottomCardMode.fullCard:
        return _FullCardContent(
          onChevronDown: () => _setMode(BottomCardMode.closedCard),
        );
    }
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
    {'mode': 'calendar',   'icon': Icons.calendar_today_outlined,   'active': Icons.calendar_today},
    {'mode': 'statistics', 'icon': Icons.bar_chart_outlined,        'active': Icons.bar_chart},
    {'mode': 'event',      'icon': Icons.article_outlined,           'active': Icons.article},
    {'mode': 'attendance', 'icon': Icons.check_circle_outline,      'active': Icons.check_circle},
  ];

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // Drag handle + chevron up
        Padding(
          padding: const EdgeInsets.only(top: 6, bottom: 2),
          child: Row(
            children: [
              const SizedBox(width: 48),
              Expanded(
                child: Center(
                  child: Container(
                    width: 36, height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFDDDDDD),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ),
              SizedBox(
                width: 48,
                child: GestureDetector(
                  onTap: onChevronUp,
                  child: const Icon(Icons.keyboard_arrow_up, color: Color(0xFFBBBBBB), size: 22),
                ),
              ),
            ],
          ),
        ),
        // Nav buttons: 2 | FAB gap | 2
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: bottomInset),
            child: Row(
              children: [
                ..._modes.sublist(0, 2).map((m) => _NavBtn(
                  mode: m['mode'] as String,
                  icon: m['icon'] as IconData,
                  activeIcon: m['active'] as IconData,
                  active: viewMode == m['mode'],
                  onPress: () => onViewModeChange(m['mode'] as String),
                  gradCtrl: gradCtrl,
                )),
                const SizedBox(width: kFabSize + 8),
                ..._modes.sublist(2).map((m) => _NavBtn(
                  mode: m['mode'] as String,
                  icon: m['icon'] as IconData,
                  activeIcon: m['active'] as IconData,
                  active: viewMode == m['mode'],
                  onPress: () => onViewModeChange(m['mode'] as String),
                  gradCtrl: gradCtrl,
                )),
              ],
            ),
          ),
        ),
      ],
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
              ? _GradCircle(ctrl: gradCtrl, child: Icon(activeIcon, size: 22, color: Colors.white))
              : Icon(icon, size: 24, color: const Color(0xFFAAAAAA)),
        ),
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
  /// 0 = skills/roles/shifts, 1 = workers/teams
  int _cycleIndex = 0;

  List<MenuItemEntry> get _menuItems =>
      buildMenuItems(AppDatabase.instance).where((e) => e.depth == 0).toList();
  List<TeamWorkerEntry> get _teamItems => buildTeamWorkerItems(AppDatabase.instance);

  @override
  Widget build(BuildContext context) {
    final items = _cycleIndex == 0 ? _menuItems : null;
    final teamItems = _cycleIndex == 1 ? _teamItems : null;

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        // ── Chevron row ───────────────────────────────────────────────────────
        Padding(
          padding: const EdgeInsets.only(top: 6, bottom: 2),
          child: Row(
            children: [
              SizedBox(
                width: 48,
                child: GestureDetector(
                  onTap: widget.onChevronDown,
                  child: const Icon(Icons.keyboard_arrow_down, color: Color(0xFFBBBBBB), size: 22),
                ),
              ),
              Expanded(
                child: Center(
                  child: Container(
                    width: 36, height: 4,
                    decoration: BoxDecoration(
                      color: const Color(0xFFDDDDDD),
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                ),
              ),
              SizedBox(
                width: 48,
                child: GestureDetector(
                  onTap: widget.onChevronUp,
                  child: const Icon(Icons.keyboard_arrow_up, color: Color(0xFFBBBBBB), size: 22),
                ),
              ),
            ],
          ),
        ),
        // ── Item strip ────────────────────────────────────────────────────────
        Expanded(
          child: Padding(
            padding: EdgeInsets.only(bottom: widget.bottomInset, left: 4, right: 4),
            child: Row(
              children: [
                // Scrollable chips
                Expanded(
                  child: _cycleIndex == 0
                      ? _MenuItemStrip(items: items!)
                      : _TeamWorkerStrip(items: teamItems!),
                ),
                // Cycle button — infinite loop between modes
                GestureDetector(
                  onTap: () => setState(() => _cycleIndex = (_cycleIndex + 1) % 2),
                  child: Container(
                    width: 36, height: 36,
                    margin: const EdgeInsets.only(left: 4),
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      color: const Color(0xFFF0F0F0),
                      border: Border.all(color: const Color(0xFFE0E0E0)),
                    ),
                    child: Icon(
                      _cycleIndex == 0 ? Icons.people_outline : Icons.category_outlined,
                      size: 16,
                      color: AppColors.textSecondary,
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

// ── Horizontal scrollable strip of menu items (skills/roles/shifts) ───────────
class _MenuItemStrip extends StatelessWidget {
  final List<MenuItemEntry> items;
  const _MenuItemStrip({required this.items});

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const Center(
        child: Text('Nincs elem', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }
    return ListView.separated(
      scrollDirection: Axis.horizontal,
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(width: 4),
      itemBuilder: (ctx, i) => _MenuChip(item: items[i]),
    );
  }
}

class _MenuChip extends StatelessWidget {
  final MenuItemEntry item;
  const _MenuChip({required this.item});

  @override
  Widget build(BuildContext context) {
    final chip = Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        gradient: LinearGradient(
          colors: item.colors,
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(20),
        boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(item.icon, size: 11, color: Colors.white),
          const SizedBox(width: 4),
          ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 72),
            child: Text(
              item.name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w500, color: Colors.white),
            ),
          ),
        ],
      ),
    );

    return Draggable<MenuItemEntry>(
      data: item,
      feedback: Material(
        color: Colors.transparent,
        child: Transform.scale(
          scale: 1.15,
          child: Opacity(opacity: 0.92, child: chip),
        ),
      ),
      childWhenDragging: Opacity(opacity: 0.35, child: chip),
      child: chip,
    );
  }
}

// ── Horizontal scrollable strip of team/worker items ─────────────────────────
class _TeamWorkerStrip extends StatelessWidget {
  final List<TeamWorkerEntry> items;
  const _TeamWorkerStrip({required this.items});

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) {
      return const Center(
        child: Text('Nincs munkavállaló', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
      );
    }
    return ListView.separated(
      scrollDirection: Axis.horizontal,
      itemCount: items.length,
      separatorBuilder: (_, __) => const SizedBox(width: 4),
      itemBuilder: (ctx, i) => _TeamWorkerChip(item: items[i]),
    );
  }
}

class _TeamWorkerChip extends StatelessWidget {
  final TeamWorkerEntry item;
  const _TeamWorkerChip({required this.item});

  @override
  Widget build(BuildContext context) {
    final leftPad = item.depth * 4.0;
    final isTeam = item.type == TeamWorkerItemType.team;

    final chip = Padding(
      padding: EdgeInsets.only(left: leftPad),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        decoration: BoxDecoration(
          gradient: isTeam
              ? LinearGradient(colors: item.colors, begin: Alignment.topLeft, end: Alignment.bottomRight)
              : null,
          color: isTeam ? null : Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: isTeam ? null : Border.all(
            color: item.colors.isNotEmpty ? item.colors[0].withOpacity(0.6) : const Color(0xFFDDDDDD),
          ),
          boxShadow: const [BoxShadow(color: Color(0x1A000000), blurRadius: 3, offset: Offset(0, 1))],
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (item.photoDataUrl != null)
              CircleAvatar(radius: 8, backgroundImage: NetworkImage(item.photoDataUrl!))
            else
              Container(
                width: 16, height: 16,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(colors: item.colors, begin: Alignment.topLeft, end: Alignment.bottomRight),
                ),
                child: Center(child: Icon(item.icon, size: 9, color: Colors.white)),
              ),
            const SizedBox(width: 4),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 72),
              child: Text(
                item.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: isTeam ? FontWeight.w600 : FontWeight.w500,
                  color: isTeam ? Colors.white : AppColors.text,
                ),
              ),
            ),
          ],
        ),
      ),
    );

    // Worker chips are draggable (workerId String) for list-mode column assignment
    if (!isTeam) {
      return Draggable<String>(
        data: item.id,
        feedback: Material(
          color: Colors.transparent,
          child: Transform.scale(scale: 1.12, child: Opacity(opacity: 0.9, child: chip)),
        ),
        childWhenDragging: Opacity(opacity: 0.35, child: chip),
        child: chip,
      );
    }
    return chip;
  }
}

// ── Mode 3: Full screen expanded card ──
const List<String> _kDrawerTabs = ['Worker', 'Role', 'Pattern', 'Automatizálás'];

class _FullCardContent extends StatefulWidget {
  final VoidCallback onChevronDown;
  const _FullCardContent({required this.onChevronDown});

  @override
  State<_FullCardContent> createState() => _FullCardContentState();
}

class _FullCardContentState extends State<_FullCardContent>
    with SingleTickerProviderStateMixin {
  int _tabIndex = 0;
  late AnimationController _rotCtrl;

  @override
  void initState() {
    super.initState();
    _rotCtrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 16000),
    )..repeat();
  }

  @override
  void dispose() {
    _rotCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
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
                        onTap: () => setState(() => _tabIndex = i),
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
        // Tab content — gray background matching calendar canvas
        Expanded(
          child: Container(
            decoration: const BoxDecoration(
              color: AppColors.background,
              borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
            ),
            clipBehavior: Clip.antiAlias,
            child: IndexedStack(
              index: _tabIndex,
              children: const [
                WorkerSection(),
                RoleSection(),
                _PlaceholderTab('Pattern — hamarosan'),
                _PlaceholderTab('Automatizálás — hamarosan'),
              ],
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
