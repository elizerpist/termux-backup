import 'dart:math';
import 'package:flutter/material.dart';
import '../../core/utils/calendar_mode.dart';

/// Pull-down mode switch indicator — progress ring + mode icon.
/// The icon slides down from behind the header card.
/// Ring border is INVISIBLE at 0%, draws progressively, fills at 100%.
/// Grid stays STATIC — only this indicator moves vertically.
class PullModeIndicator extends StatelessWidget {
  final double pullProgress;  // 0.0 → 1.0 (normalized to trigger)
  final double extraPhase;    // 0.0 → 1.0 (beyond trigger to max)
  final CalendarMode nextMode;

  const PullModeIndicator({
    super.key,
    required this.pullProgress,
    required this.extraPhase,
    required this.nextMode,
  });

  static const double size = 44.0;
  static const double strokeW = 3.0;
  static const double iconSize = 20.0;

  static const _gradientColors = [Color(0xFF2ECDC4), Color(0xFF29ABE2)];

  static IconData _modeIcon(CalendarMode mode) {
    switch (mode) {
      case CalendarMode.dotsEvents: return Icons.grain;
      case CalendarMode.heatmap: return Icons.thermostat;
      case CalendarMode.unitPills: return Icons.linear_scale;
      case CalendarMode.miniBars: return Icons.bar_chart;
    }
  }

  @override
  Widget build(BuildContext context) {
    final scale = 1.0 + extraPhase * 0.35;
    final activated = pullProgress > 0.95;

    return Transform.scale(
      scale: scale,
      child: SizedBox(
        width: size,
        height: size,
        child: Stack(
          alignment: Alignment.center,
          children: [
            // Progress ring stroke — ONLY visible when progress > 0
            // NO background border at 0% — completely invisible
            if (!activated && pullProgress > 0)
              CustomPaint(
                size: const Size(size, size),
                painter: _RingStrokePainter(progress: pullProgress),
              ),

            // Filled circle (when activated / 100%+)
            if (activated)
              Container(
                width: size,
                height: size,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: LinearGradient(
                    colors: _gradientColors,
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
              ),

            // Icon — gradient outlined while pulling, solid white when activated
            if (activated)
              Icon(
                _modeIcon(nextMode),
                size: iconSize,
                color: Colors.white,
              )
            else
              ShaderMask(
                shaderCallback: (bounds) => const LinearGradient(
                  colors: _gradientColors,
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ).createShader(bounds),
                child: Icon(
                  _modeIcon(nextMode),
                  size: iconSize,
                  color: Colors.white,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _RingStrokePainter extends CustomPainter {
  final double progress;
  _RingStrokePainter({required this.progress});

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0) return;

    final center = Offset(size.width / 2, size.height / 2);
    final radius = (size.width - PullModeIndicator.strokeW) / 2;
    final sweepAngle = 2 * pi * progress;

    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = PullModeIndicator.strokeW
      ..strokeCap = StrokeCap.round
      ..shader = const LinearGradient(
        colors: PullModeIndicator._gradientColors,
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
      ).createShader(Rect.fromCircle(center: center, radius: radius));

    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -pi / 2,
      sweepAngle,
      false,
      paint,
    );
  }

  @override
  bool shouldRepaint(covariant _RingStrokePainter old) => progress != old.progress;
}
