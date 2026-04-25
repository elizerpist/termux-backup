/**
 * PullModeIndicator
 *
 * Pill-shaped indicator with animated outline + gradient fill.
 * The pill outline draws progressively as pullProgressSV goes 0→1
 * (same `end` prop mechanism as the original ∩ arch, now tracing the pill shape).
 * Color matches HeaderCard modestrip's rotating gradient (#2ECDC4 → #29ABE2).
 *
 * Visual states:
 *   progress 0     → invisible
 *   progress 0→1   → two half-paths draw from bottom-center outward around each cap
 *   progress = 1   → outline complete, pill fill fades in, text turns white
 *   extraPhase 0→1 → filled pill scales up to 1.35× (extra pull beyond trigger)
 *
 * Path layout (PILL_W=80, PILL_H=30, PILL_R=15):
 *   Right half: (40,28.5) → along bottom → right semicircle → (40,1.5)
 *   Left half:  mirror of right half (built via horizontal flip transform)
 */
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import {
  Canvas,
  Path,
  RoundedRect,
  LinearGradient as SkiaLinearGradient,
  Skia,
} from '@shopify/react-native-skia';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  interpolateColor,
} from 'react-native-reanimated';

const PILL_W = 80;
const PILL_H = 30;
const PILL_R = 15;
const STROKE_W = 3;
const GRADIENT_PERIOD = 16000;
const GRAD_COLORS = ['#2ECDC4', '#29ABE2'];

// Right half of the pill: bottom-center → bottom-right edge → right semicircle → top-center.
// Inset by STROKE_W/2 so the stroke stays within the canvas bounds.
const buildRightPillPath = () => {
  const pad = STROKE_W / 2;            // 1.5
  const r   = PILL_R - pad;            // 13.5  — effective arc radius
  const cx  = PILL_W / 2;              // 40    — horizontal centre
  const right  = PILL_W - pad;         // 78.5
  const bottom = PILL_H - pad;         // 28.5
  const top    = pad;                  // 1.5
  const p = Skia.Path.Make();
  p.moveTo(cx, bottom);                // start: bottom-centre
  p.lineTo(PILL_W - PILL_R, bottom);   // → bottom-right before cap  (65, 28.5)
  p.rArcTo(r, r, 0, true, true,  r, -r); // clockwise 90°  → right-middle  (78.5, 15)
  p.rArcTo(r, r, 0, true, true, -r, -r); // clockwise 90°  → top-right cap (65,  1.5)
  p.lineTo(cx, top);                   // → top-centre
  return p;
};

const PullModeIndicator = ({ pullProgressSV, extraPhaseSV, targetMode }) => {
  // Rotating gradient angle — identical RAF pattern to HeaderCard's RotatingGradientPill.
  const [angle, setAngle] = useState(Math.PI / 4);
  const frameRef = useRef(null);
  const startRef = useRef(null);

  useEffect(() => {
    startRef.current = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startRef.current) % GRADIENT_PERIOD;
      const p = (elapsed / GRADIENT_PERIOD) * 2 * Math.PI;
      const A = 0.42;
      const distorted = p - A * Math.sin(2 * (p + Math.PI / 4));
      setAngle(Math.PI / 4 + distorted);
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, []);

  const rightPath = useMemo(() => buildRightPillPath(), []);

  // Left path = right path mirrored around x = PILL_W/2.
  // transform: translate(+PILL_W, 0) then scale(-1, 1)  →  x' = PILL_W - x
  const leftPath = useMemo(() => {
    const p = Skia.Path.Make();
    p.addPath(rightPath);
    p.transform(Skia.Matrix().translate(PILL_W, 0).scale(-1, 1));
    return p;
  }, [rightPath]);

  // Gradient start/end in pixel space (canvas is PILL_W × PILL_H).
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const gradStart = { x: PILL_W * (0.5 - cosA * 0.5), y: PILL_H * (0.5 - sinA * 0.5) };
  const gradEnd   = { x: PILL_W * (0.5 + cosA * 0.5), y: PILL_H * (0.5 + sinA * 0.5) };

  // Fill fades in once progress crosses 0.95.
  const activated  = useDerivedValue(() => pullProgressSV.value > 0.95);
  const rectOpacity = useDerivedValue(() =>
    withTiming(activated.value ? 1 : 0, { duration: 120 })
  );

  // Wrapper: fade in as pull starts, scale up during extra phase.
  const wrapperStyle = useAnimatedStyle(() => ({
    opacity: Math.min(pullProgressSV.value * 1.6, 1),
    transform: [{ scale: 1.0 + extraPhaseSV.value * 0.35 }],
  }));

  // Text color: stays gradient blue while outline is drawing, snaps to white
  // only once the fill activates (progress crosses ~0.95).
  const textStyle = useAnimatedStyle(() => ({
    color: interpolateColor(pullProgressSV.value, [0.93, 0.97], ['#29ABE2', '#FFFFFF']),
  }));

  const label = targetMode === 'role' ? 'Role' : 'Shift';

  return (
    <Animated.View style={[styles.wrapper, wrapperStyle]}>
      {/* Canvas defines the size; label is absolute on top. */}
      <Canvas style={styles.canvas}>
        {/* Left half — draws from bottom-centre around left cap to top-centre */}
        <Path
          path={leftPath}
          style="stroke"
          strokeWidth={STROKE_W}
          strokeCap="round"
          end={pullProgressSV}
        >
          <SkiaLinearGradient start={gradStart} end={gradEnd} colors={GRAD_COLORS} />
        </Path>
        {/* Right half — mirrors left */}
        <Path
          path={rightPath}
          style="stroke"
          strokeWidth={STROKE_W}
          strokeCap="round"
          end={pullProgressSV}
        >
          <SkiaLinearGradient start={gradStart} end={gradEnd} colors={GRAD_COLORS} />
        </Path>
        {/* Gradient fill — fades in on activation */}
        <RoundedRect x={0} y={0} width={PILL_W} height={PILL_H} r={PILL_R} opacity={rectOpacity}>
          <SkiaLinearGradient start={gradStart} end={gradEnd} colors={GRAD_COLORS} />
        </RoundedRect>
      </Canvas>
      {/* Label rendered after Canvas → appears on top in React Native z-order */}
      <Animated.Text style={[styles.label, textStyle]}>{label}</Animated.Text>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
  },
  canvas: {
    width: PILL_W,
    height: PILL_H,
  },
  label: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

export default PullModeIndicator;
