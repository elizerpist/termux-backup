import 'package:flutter/material.dart';
import 'dart:math';

/// Központi highlight színek — a FAB gomb gradiens kék komponenseiből.
class HighlightColors {
  HighlightColors._();

  static const Color a = Color(0xFF2ECDC4);
  static const Color b = Color(0xFF29ABE2);
  static const List<Color> gradient = [a, b];
  static Color get fill => a.withValues(alpha: 0.15);
}

/// Animált gradient keret — forgó gradiens, mint a FAB gombon.
/// Használat: `HighlightBorder(child: myWidget)` vagy `HighlightBorder(isCircle: true, child: myWidget)`
class HighlightBorder extends StatefulWidget {
  final Widget child;
  final double borderWidth;
  final double borderRadius;
  final bool isCircle;

  const HighlightBorder({
    super.key,
    required this.child,
    this.borderWidth = 2.0,
    this.borderRadius = 6.0,
    this.isCircle = false,
  });

  @override
  State<HighlightBorder> createState() => _HighlightBorderState();
}

class _HighlightBorderState extends State<HighlightBorder>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 2000),
    )..repeat();
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _ctrl,
      builder: (context, child) {
        return CustomPaint(
          foregroundPainter: _GradientBorderPainter(
            angle: _ctrl.value * 2 * pi,
            borderWidth: widget.borderWidth,
            borderRadius: widget.borderRadius,
            isCircle: widget.isCircle,
          ),
          child: child,
        );
      },
      child: widget.child,
    );
  }
}

class _GradientBorderPainter extends CustomPainter {
  final double angle;
  final double borderWidth;
  final double borderRadius;
  final bool isCircle;

  _GradientBorderPainter({
    required this.angle,
    required this.borderWidth,
    required this.borderRadius,
    required this.isCircle,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Rect.fromLTWH(
      borderWidth / 2,
      borderWidth / 2,
      size.width - borderWidth,
      size.height - borderWidth,
    );

    final paint = Paint()
      ..shader = LinearGradient(
        colors: HighlightColors.gradient,
        begin: Alignment(-cos(angle), -sin(angle)),
        end: Alignment(cos(angle), sin(angle)),
      ).createShader(rect)
      ..style = PaintingStyle.stroke
      ..strokeWidth = borderWidth;

    if (isCircle) {
      canvas.drawOval(rect, paint);
    } else {
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, Radius.circular(borderRadius)),
        paint,
      );
    }
  }

  @override
  bool shouldRepaint(covariant _GradientBorderPainter old) => old.angle != angle;
}
