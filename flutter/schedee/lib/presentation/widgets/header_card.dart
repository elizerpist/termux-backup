import 'dart:math';
// ignore: avoid_web_libraries_in_flutter
import 'dart:html' as html;
import 'package:flutter/material.dart';
import 'package:flutter_svg/flutter_svg.dart';
import '../../core/theme/app_colors.dart';
import '../../core/utils/calendar_mode.dart';
import '../../core/utils/debug_console.dart';
import '../screens/solver_settings_screen.dart';
import '../screens/manual_screen.dart';

void _toggleFullscreen() {
  if (html.document.fullscreenElement != null) {
    html.document.exitFullscreen();
  } else {
    html.document.documentElement?.requestFullscreen();
  }
}

const List<String> kModes = ['Calendar', 'List', 'Kanban', 'Worker', 'Event'];

class HeaderCard extends StatefulWidget {
  final String activeMode;
  final ValueChanged<String> onModeChange;
  final VoidCallback? onClearMonth;
  final VoidCallback? onClearAssignments;
  /// If provided, the Calendar pill shows the current calendar sub-mode name
  /// (Dots / Heatmap / Pills / Bars) reactively via ValueListenableBuilder.
  final ValueNotifier<CalendarMode>? calendarModeNotifier;
  final bool useFlipAnimation;
  final VoidCallback? onToggleAnimation;
  final bool showModePills;
  /// If provided, pills use this notifier for instant highlight (no parent rebuild).
  final ValueNotifier<String>? modeNotifier;
  /// If provided, TickerMode wraps only the animated pill (not the whole header).
  final ValueNotifier<bool>? scrollingNotifier;
  /// Bottom nav mode — controls which pill set to show.
  final ValueNotifier<String>? viewModeNotifier;

  const HeaderCard({
    super.key,
    required this.activeMode,
    required this.onModeChange,
    this.onClearMonth,
    this.onClearAssignments,
    this.calendarModeNotifier,
    this.useFlipAnimation = false,
    this.onToggleAnimation,
    this.showModePills = true,
    this.modeNotifier,
    this.scrollingNotifier,
    this.viewModeNotifier,
  });

  @override
  State<HeaderCard> createState() => _HeaderCardState();
}

class _HeaderCardState extends State<HeaderCard>
    with SingleTickerProviderStateMixin {
  late AnimationController _rotController;

  @override
  void initState() {
    super.initState();
    _rotController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 16000),
    )..repeat();
  }

  @override
  void dispose() {
    _rotController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.of(context).viewPadding.top;

    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: const BorderRadius.only(
          bottomLeft: Radius.circular(16),
          bottomRight: Radius.circular(16),
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.1),
            offset: const Offset(0, 2),
            blurRadius: 12,
          ),
        ],
      ),
      padding: EdgeInsets.only(
        top: topPadding + 6,
        bottom: 4,
        left: 20,
        right: 20,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          _buildTopRow(),
          const SizedBox(height: 6),
          _buildModeStrip(),
          const SizedBox(height: 2),
        ],
      ),
    );
  }

  /// Builds the active pill for a given mode.
  /// When mode is 'calendar' and calendarModeNotifier is available,
  /// wraps the pill in a VLB so the label updates reactively.
  Widget _activePill(String mode, String mLower) {
    if (mLower == 'calendar' && widget.calendarModeNotifier != null) {
      return ValueListenableBuilder<CalendarMode>(
        valueListenable: widget.calendarModeNotifier!,
        builder: (_, calMode, __) => _tickerWrapped(RotatingGradientPill(
          text: calMode.displayName,
          controller: _rotController,
        )),
      );
    }
    return _tickerWrapped(RotatingGradientPill(
      text: mode,
      controller: _rotController,
    ));
  }

  /// Wraps animated pill with TickerMode scoped to scrolling state.
  /// Only this small widget pauses/resumes — not the whole header.
  Widget _tickerWrapped(Widget child) {
    final sn = widget.scrollingNotifier;
    if (sn == null) return child;
    return ValueListenableBuilder<bool>(
      valueListenable: sn,
      builder: (_, scrolling, c) => TickerMode(enabled: !scrolling, child: c!),
      child: child,
    );
  }

  Widget _buildTopRow() {
    return Row(
      children: [
        Expanded(
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              _tickerWrapped(_AnimatedLogoBall(controller: _rotController, size: 48)),
              const SizedBox(width: 8),
              const Text(
                'Schedee',
                style: TextStyle(
                  fontSize: 23,
                  fontWeight: FontWeight.w400,
                  color: AppColors.text,
                ),
              ),
            ],
          ),
        ),
        PopupMenuButton<String>(
          onSelected: (value) {
            if (value == 'fullscreen') {
              _toggleFullscreen();
            } else if (value == 'clear_assignments') {
              widget.onClearAssignments?.call();
            } else if (value == 'clear_month') {
              widget.onClearMonth?.call();
            } else if (value == 'toggle_anim') {
              widget.onToggleAnimation?.call();
            } else if (value == 'solver_settings') {
              SolverSettingsScreen.show(context);
            } else if (value == 'manual') {
              ManualScreen.show(context);
            } else if (value == 'debug_console') {
              showDialog(
                context: context,
                builder: (_) => const DebugConsoleDialog(),
              );
            }
          },
          offset: const Offset(0, 32),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          itemBuilder: (_) => [
            PopupMenuItem(
              value: 'fullscreen',
              child: Row(
                children: [
                  Icon(
                    html.document.fullscreenElement != null
                        ? Icons.fullscreen_exit
                        : Icons.fullscreen,
                    size: 18, color: const Color(0xFF2ECDC4)),
                  const SizedBox(width: 10),
                  Text(
                    html.document.fullscreenElement != null
                        ? 'Kilépés teljes képernyőből'
                        : 'Teljes képernyő',
                    style: const TextStyle(fontSize: 13)),
                ],
              ),
            ),
            const PopupMenuDivider(),
            const PopupMenuItem(
              value: 'clear_assignments',
              child: Row(
                children: [
                  Icon(Icons.person_remove_outlined, size: 18, color: Color(0xFFFF9800)),
                  SizedBox(width: 10),
                  Text('Kiosztás törlése', style: TextStyle(fontSize: 14)),
                ],
              ),
            ),
            const PopupMenuItem(
              value: 'clear_month',
              child: Row(
                children: [
                  Icon(Icons.delete_sweep_outlined, size: 18, color: Color(0xFFFF6B6B)),
                  SizedBox(width: 10),
                  Text('Hónap törlése', style: TextStyle(fontSize: 14)),
                ],
              ),
            ),
            const PopupMenuDivider(),
            PopupMenuItem(
              value: 'toggle_anim',
              child: Row(
                children: [
                  Icon(
                    widget.useFlipAnimation ? Icons.flip : Icons.blur_on,
                    size: 18,
                    color: const Color(0xFF29ABE2),
                  ),
                  const SizedBox(width: 10),
                  Text(
                    widget.useFlipAnimation ? 'Animáció: B (Flip)' : 'Animáció: A (Ripple)',
                    style: const TextStyle(fontSize: 13),
                  ),
                ],
              ),
            ),
            const PopupMenuDivider(),
            const PopupMenuItem(
              value: 'solver_settings',
              child: Row(
                children: [
                  Icon(Icons.precision_manufacturing_outlined, size: 18, color: Color(0xFF6C63FF)),
                  SizedBox(width: 10),
                  Text('Motor beállítások', style: TextStyle(fontSize: 13)),
                ],
              ),
            ),
            const PopupMenuItem(
              value: 'manual',
              child: Row(
                children: [
                  Icon(Icons.menu_book_outlined, size: 18, color: Color(0xFF2ECDC4)),
                  SizedBox(width: 10),
                  Text('Kézikönyv', style: TextStyle(fontSize: 13)),
                ],
              ),
            ),
            const PopupMenuDivider(),
            const PopupMenuItem(
              value: 'debug_console',
              child: Row(
                children: [
                  Icon(Icons.terminal, size: 18, color: Color(0xFF2ECDC4)),
                  SizedBox(width: 10),
                  Text('Debug Console', style: TextStyle(fontSize: 13)),
                ],
              ),
            ),
          ],
          child: const SizedBox(
            width: 32,
            height: 32,
            child: Icon(
              Icons.settings_outlined,
              size: 22,
              color: AppColors.textSecondary,
            ),
          ),
        ),
      ],
    );
  }

  static const _statPills = ['Áttekintés', 'Órák', 'Trendek', 'Export'];

  Widget _buildModeStrip() {
    // If viewModeNotifier available, listen and show different pill sets
    final vmn = widget.viewModeNotifier;
    if (vmn != null) {
      return ValueListenableBuilder<String>(
        valueListenable: vmn,
        builder: (_, viewMode, __) {
          if (viewMode != 'shift') {
            return _buildStatPills();
          }
          return _buildShiftPills();
        },
      );
    }
    if (!widget.showModePills) {
      return Container(
        height: 32,
        decoration: BoxDecoration(
          color: const Color(0xFFF0F0F0),
          borderRadius: BorderRadius.circular(14),
        ),
      );
    }

    // If modeNotifier is provided, pills listen to it directly (no parent rebuild).
    final notifier = widget.modeNotifier;
    if (notifier != null) {
      return Container(
        decoration: BoxDecoration(
          color: const Color(0xFFF0F0F0),
          borderRadius: BorderRadius.circular(14),
        ),
        padding: const EdgeInsets.all(3),
        child: ValueListenableBuilder<String>(
          valueListenable: notifier,
          builder: (_, activeMode, __) {
            DebugConsole.log('[ModeSwitch] pill VLB rebuild "$activeMode"');
            return Row(
            children: kModes.map((mode) {
              final mLower = mode.toLowerCase();
              final isActive = activeMode == mLower;
              return Expanded(
                child: Listener(
                  behavior: HitTestBehavior.opaque,
                  onPointerUp: (_) => widget.onModeChange(mLower),
                  child: isActive
                      ? _activePill(mode, mLower)
                      : Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Text(mode, textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.textSecondary)),
                        ),
                ),
              );
            }).toList(),
          );
          },
        ),
      );
    }

    // Fallback: use widget.activeMode (parent rebuild)
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF0F0F0),
        borderRadius: BorderRadius.circular(14),
      ),
      padding: const EdgeInsets.all(3),
      child: Row(
        children: kModes.map((mode) {
          final mLower = mode.toLowerCase();
          final isActive = widget.activeMode == mLower;
          return Expanded(
            child: Listener(
              behavior: HitTestBehavior.opaque,
              onPointerUp: (_) => widget.onModeChange(mLower),
              child: isActive
                  ? _activePill(mode, mLower)
                  : Padding(
                      padding: const EdgeInsets.symmetric(vertical: 5),
                      child: Text(mode, textAlign: TextAlign.center,
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.textSecondary)),
                    ),
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _buildShiftPills() {
    final notifier = widget.modeNotifier;
    if (notifier != null) {
      return Container(
        decoration: BoxDecoration(color: const Color(0xFFF0F0F0), borderRadius: BorderRadius.circular(14)),
        padding: const EdgeInsets.all(3),
        child: ValueListenableBuilder<String>(
          valueListenable: notifier,
          builder: (_, activeMode, __) => Row(
            children: kModes.map((mode) {
              final mLower = mode.toLowerCase();
              final isActive = activeMode == mLower;
              return Expanded(
                child: Listener(
                  behavior: HitTestBehavior.opaque,
                  onPointerUp: (_) => widget.onModeChange(mLower),
                  child: isActive
                      ? _activePill(mode, mLower)
                      : Padding(
                          padding: const EdgeInsets.symmetric(vertical: 5),
                          child: Text(mode, textAlign: TextAlign.center,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.textSecondary)),
                        ),
                ),
              );
            }).toList(),
          ),
        ),
      );
    }
    return const SizedBox(height: 32);
  }

  Widget _buildStatPills() {
    return Container(
      decoration: BoxDecoration(color: const Color(0xFFF0F0F0), borderRadius: BorderRadius.circular(14)),
      padding: const EdgeInsets.all(3),
      child: Row(
        children: _statPills.map((label) {
          return Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Text(label, textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.textSecondary)),
            ),
          );
        }).toList(),
      ),
    );
  }
}

// Gradiens forgás: LinearGradient begin/end alignment animálva,
// NEM a container forgatása — így sosem látszanak üres sarkok.
class RotatingGradientPill extends StatelessWidget {
  final String text;
  final AnimationController controller;
  final double height;
  final double borderRadius;

  const RotatingGradientPill({
    super.key,
    required this.text,
    required this.controller,
    this.height = 26,
    this.borderRadius = 11,
  });

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: controller,
        builder: (ctx, _) {
          final angle = controller.value * 2 * pi;
          return Container(
            height: height,
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(borderRadius),
              gradient: LinearGradient(
                colors: AppColors.brandGradient,
                begin: Alignment(-cos(angle), -sin(angle)),
                end: Alignment(cos(angle), sin(angle)),
              ),
            ),
            child: Center(
              child: Text(
                text,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: Colors.white,
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

// ─── Animated logo ball (same gradient as FAB, with schedee icon) ────────────
class _AnimatedLogoBall extends StatelessWidget {
  final AnimationController controller;
  final double size;
  const _AnimatedLogoBall({required this.controller, this.size = 48});

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: AnimatedBuilder(
        animation: controller,
        builder: (_, __) {
          final angle = controller.value * 2 * 3.14159265;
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
            child: Center(
              child: SvgPicture.asset(
                'assets/icons/schedee_vector_onlyikon_plain.svg',
                width: size * 1.3,
                height: size * 1.3,
                fit: BoxFit.contain,
                colorFilter: const ColorFilter.mode(Colors.white, BlendMode.srcIn),
              ),
            ),
          );
        },
      ),
    );
  }
}

