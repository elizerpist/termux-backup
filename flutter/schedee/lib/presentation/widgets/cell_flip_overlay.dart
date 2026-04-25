import 'dart:math';
import 'package:flutter/material.dart';

/// Cascade card-flip animation overlay.
/// Cards flip one by one from top-left to bottom-right.
/// At 50% progress, upper-left cells show new content (flipped),
/// lower-right cells show old content (not yet flipped).
class CellFlipOverlay extends StatefulWidget {
  final int rows;
  final int cols;
  final double spacing;
  final double horizontalPadding;
  final double topOffset;
  final VoidCallback onComplete;

  const CellFlipOverlay({
    super.key,
    this.rows = 6,
    this.cols = 7,
    this.spacing = 3.0,
    this.horizontalPadding = 6.0,
    this.topOffset = 22.0,
    required this.onComplete,
  });

  @override
  State<CellFlipOverlay> createState() => _CellFlipOverlayState();
}

class _CellFlipOverlayState extends State<CellFlipOverlay>
    with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 500),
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
          painter: _FlipPainter(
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

class _FlipPainter extends CustomPainter {
  final double progress;
  final int rows, cols;
  final double spacing;
  final double horizontalPadding;
  final double topOffset;

  _FlipPainter({
    required this.progress,
    required this.rows,
    required this.cols,
    required this.spacing,
    required this.horizontalPadding,
    required this.topOffset,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final availW = size.width - 2 * horizontalPadding;
    final availH = size.height - topOffset;
    final cellW = (availW - spacing * (cols - 1)) / cols;
    final cellH = (availH - spacing * (rows - 1)) / rows;
    final maxDist = (rows - 1 + cols - 1).toDouble();

    for (int r = 0; r < rows; r++) {
      for (int c = 0; c < cols; c++) {
        final dist = (r + c) / maxDist;
        // Each cell flips over a 0.3 window, cascading by distance
        final cellStart = dist * 0.7;
        final cellEnd = cellStart + 0.3;
        final cellProgress = ((progress - cellStart) / (cellEnd - cellStart)).clamp(0.0, 1.0);

        if (cellProgress <= 0 || cellProgress >= 1) continue;

        final x = horizontalPadding + c * (cellW + spacing);
        final y = topOffset + r * (cellH + spacing);
        final centerY = y + cellH / 2;

        // Flip angle: 0 → pi (flat → edge → flat)
        final angle = cellProgress * pi;
        // Scale Y to simulate 3D flip (1.0 at flat, 0.0 at edge)
        final scaleY = cos(angle).abs();

        canvas.save();

        // Clip to cell bounds
        canvas.clipRRect(RRect.fromRectAndRadius(
          Rect.fromLTWH(x, y, cellW, cellH),
          const Radius.circular(8),
        ));

        // Scale vertically around center (simulates card flip)
        canvas.translate(0, centerY);
        canvas.scale(1.0, scaleY.clamp(0.05, 1.0));
        canvas.translate(0, -centerY);

        // Draw card surface
        // First half of flip (0→0.5): old side fading, teal tint
        // Second half (0.5→1): new side appearing, teal tint fading
        final isFirstHalf = cellProgress < 0.5;
        final tealOpacity = isFirstHalf
            ? (cellProgress * 2.0 * 0.25)  // 0→0.25
            : ((1.0 - cellProgress) * 2.0 * 0.25);  // 0.25→0

        canvas.drawRRect(
          RRect.fromRectAndRadius(
            Rect.fromLTWH(x, y, cellW, cellH),
            const Radius.circular(8),
          ),
          Paint()..color = Color.fromRGBO(46, 205, 196, tealOpacity),
        );

        // Edge highlight at midpoint (when card is on edge)
        if (scaleY < 0.3) {
          canvas.drawRRect(
            RRect.fromRectAndRadius(
              Rect.fromLTWH(x, centerY - 1, cellW, 2),
              const Radius.circular(1),
            ),
            Paint()..color = Color.fromRGBO(46, 205, 196, 0.4),
          );
        }

        canvas.restore();
      }
    }
  }

  @override
  bool shouldRepaint(covariant _FlipPainter old) => progress != old.progress;
}
