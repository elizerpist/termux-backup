import 'package:flutter/material.dart';

class CellRippleOverlay extends StatefulWidget {
  final int rows;
  final int cols;
  final double spacing;
  final double horizontalPadding;
  final double topOffset;  // weekHeader height
  final VoidCallback onComplete;

  const CellRippleOverlay({
    super.key,
    this.rows = 6,
    this.cols = 7,
    this.spacing = 3.0,
    this.horizontalPadding = 6.0,
    this.topOffset = 22.0,
    required this.onComplete,
  });

  @override
  State<CellRippleOverlay> createState() => _CellRippleOverlayState();
}

class _CellRippleOverlayState extends State<CellRippleOverlay>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 300),
    )..forward().then((_) => widget.onComplete());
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
      builder: (context, _) {
        return CustomPaint(
          size: Size.infinite,
          painter: _RipplePainter(
            progress: _ctrl.value,
            rows: widget.rows,
            cols: widget.cols,
            spacing: widget.spacing,
            horizontalPadding: widget.horizontalPadding,
            topOffset: widget.topOffset,
          ),
        );
      },
    );
  }
}

class _RipplePainter extends CustomPainter {
  final double progress;
  final int rows, cols;
  final double spacing;
  final double horizontalPadding;
  final double topOffset;

  _RipplePainter({
    required this.progress,
    required this.rows,
    required this.cols,
    required this.spacing,
    required this.horizontalPadding,
    required this.topOffset,
  });

  @override
  void paint(Canvas canvas, Size size) {
    // Match calendar_grid.dart layout exactly:
    // Available width = size.width - 2 * horizontalPadding
    // cellW = (availW - spacing * (cols - 1)) / cols
    // cellH = (availH - spacing * (rows - 1)) / rows
    // x = horizontalPadding + col * (cellW + spacing)
    // y = topOffset + row * (cellH + spacing)

    final availW = size.width - 2 * horizontalPadding;
    final availH = size.height - topOffset;
    final cellW = (availW - spacing * (cols - 1)) / cols;
    final cellH = (availH - spacing * (rows - 1)) / rows;
    final maxDist = (rows - 1 + cols - 1).toDouble();

    for (int r = 0; r < rows; r++) {
      for (int c = 0; c < cols; c++) {
        final dist = (r + c) / maxDist;
        final cellProgress = ((progress - dist * 0.6) * 2.5).clamp(0.0, 1.0);

        if (cellProgress > 0 && cellProgress < 1) {
          final opacity = (0.2 * (1.0 - (cellProgress - 0.5).abs() * 2.0)).clamp(0.0, 0.2);
          final x = horizontalPadding + c * (cellW + spacing);
          final y = topOffset + r * (cellH + spacing);
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(x, y, cellW, cellH),
              const Radius.circular(8),
            ),
            Paint()..color = Color.fromRGBO(46, 205, 196, opacity),
          );
        }
      }
    }
  }

  @override
  bool shouldRepaint(covariant _RipplePainter old) => progress != old.progress;
}
