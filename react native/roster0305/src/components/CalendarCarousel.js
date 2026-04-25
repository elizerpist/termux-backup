import React, { useMemo, useEffect, useCallback } from 'react';
import { View, StyleSheet, Dimensions, Text, TouchableOpacity, Vibration } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  useDerivedValue,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import SkiaCalendarGrid from './SkiaCalendarGrid';
import PullModeIndicator from './PullModeIndicator';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_WIDTH / 5;
const VELOCITY_THRESHOLD = 600;

/**
 * Infinite-track 5-slot horizontal carousel.
 *
 * Each slot has its own SharedValue base position (slotBases[i]).
 * All slots share dragOffset. Visual X = slotBase + dragOffset.
 *
 * At rest: bases=[0, SW, 2SW, 3SW, 4SW], dragOffset=-2SW → slot2 at left=0.
 *
 * Forward swipe (left): spring dragOffset by -SW → slot3 arrives at center.
 * Spring callback (UI thread): recycle min-base slot to max+SW, shift all bases -SW,
 * normalize dragOffset +SW → steady state restored. Only recycled slot gets React update.
 *
 * The slot sliding into center NEVER changes content during motion → zero flash.
 *
 * Gesture conflict guard: when selectedSkill or selectedWorker is set, the cell-painting
 * horizontal pan gesture (5px threshold) takes priority — carousel gesture is disabled
 * via isItemSelectedSV SharedValue to prevent simultaneous activation.
 */
// Bottom card heights (must match BottomCard.js constants)
// DRAG_HANDLE_HEIGHT(10) + SINGLE_ROW_CONTENT_HEIGHT(62) = 72
const NAV_HEIGHT = 72;

// Pull-down-to-toggle constants
// Canvas must travel PULL_TRIGGER px before release triggers mode change.
// Indicator appears once slide > ~30px (slot clears the HeaderCard bottom edge).
const PULL_TRIGGER = 54;
const PULL_VISUAL_MAX = 81;

const CalendarCarousel = ({
  slotMonths,
  centerSlotIndex,
  slotBases,
  dragOffset,
  onSwipeForward,
  onSwipeBackward,
  scheduleEntries,
  selectedSkill,
  selectedWorker,
  onCellTouch,
  highlightedPill,
  onHighlightPill,
  onSelectItem,
  onWorkerChange,
  onSkillDrop,
  calendarDropCallbackRef,
  currentMonth,
  currentYear,
  isExpanded = true,
  isMicro = false,
  calendarScrollY: scrollY,
  calNavRef,  // optional ref — exposes { goNext, goPrev } for list mode month sync
  availabilityMap,
  onAvailabilityDrop,
  microProgressSV,
  onDayLongPress,
  calendarMode = 'shift',
  layoutRefreshKey = 0,
}) => {
  const insets = useSafeAreaInsets();
  const bottomInset = insets.bottom;

  const isTransitioning = useSharedValue(false);
  const gestureStartDrag = useSharedValue(-2 * SCREEN_WIDTH);

  // Disable carousel gesture when a skill/worker is selected so the cell-painting
  // horizontal pan gesture (activeOffsetX 5px) can activate without interference.
  const isItemSelectedSV = useSharedValue(false);
  isItemSelectedSV.value = !!(selectedSkill || selectedWorker);

  // ── Pull-down-to-toggle mode ──────────────────────────────────────────────
  // pullDownSV: raw canvas travel in pixels (0 → PULL_VISUAL_MAX).
  // pullProgressSV: normalised 0–1 value derived from pullDownSV.
  const pullDownSV = useSharedValue(0);
  const pullProgressSV = useDerivedValue(() =>
    Math.min(Math.max(pullDownSV.value / PULL_TRIGGER, 0), 1)
  );

  // extraPhaseSV: 0→1 during the "extra pull" phase beyond the trigger point.
  // Drives pill scale-up animation in PullModeIndicator.
  const extraPhaseSV = useDerivedValue(() =>
    Math.min(Math.max((pullDownSV.value - PULL_TRIGGER) / (PULL_VISUAL_MAX - PULL_TRIGGER), 0), 1)
  );

  // shiftRoleMode: sub-mode within calendarMode='shift'.
  //   'pills' → shows shift/skill pills (default)
  //   'role'  → shows role count numbers (X/Y per cell)
  const [shiftRoleMode, setShiftRoleMode] = React.useState('pills');

  const toggleShiftRoleMode = React.useCallback(() => {
    Vibration.vibrate(30);
    setShiftRoleMode(prev => (prev === 'pills' ? 'role' : 'pills'));
  }, []);

  // Reset sub-mode when user switches away from shift base mode
  useEffect(() => {
    if (calendarMode !== 'shift') setShiftRoleMode('pills');
  }, [calendarMode]);

  // Pull-down gesture — only active in shift base mode.
  // Downward swipe on the canvas slides it down. Release at threshold → toggle.
  // failOffsetX prevents conflict with horizontal carousel swipe.
  const pullDownGesture = Gesture.Pan()
    .enabled(calendarMode === 'shift')
    .activeOffsetY([-SCREEN_HEIGHT, 5])
    .failOffsetX([-20, 20])
    .onUpdate((e) => {
      if (e.translationY > 0) {
        pullDownSV.value = Math.min(e.translationY, PULL_VISUAL_MAX);
      }
    })
    .onEnd(() => {
      const triggered = pullDownSV.value >= PULL_TRIGGER;
      pullDownSV.value = withSpring(0, { damping: 20, stiffness: 280, overshootClamping: true });
      if (triggered) runOnJS(toggleShiftRoleMode)();
    });

  const gesture = Gesture.Pan()
    .onBegin(() => {
      if (isTransitioning.value || isItemSelectedSV.value) return;
      gestureStartDrag.value = dragOffset.value;
    })
    .onUpdate((e) => {
      if (isTransitioning.value || isItemSelectedSV.value) return;
      dragOffset.value = gestureStartDrag.value + e.translationX;
    })
    .onEnd((e) => {
      if (isTransitioning.value || isItemSelectedSV.value) {
        // Snap back to rest if we somehow started tracking before item was selected
        dragOffset.value = withSpring(gestureStartDrag.value, {
          damping: 35,
          stiffness: 300,
          overshootClamping: true,
        });
        return;
      }
      const fastForward = e.velocityX < -VELOCITY_THRESHOLD && e.translationX < -30;
      const fastBackward = e.velocityX > VELOCITY_THRESHOLD && e.translationX > 30;

      if (e.translationX < -SWIPE_THRESHOLD || fastForward) {
        isTransitioning.value = true;
        dragOffset.value = withSpring(gestureStartDrag.value - SCREEN_WIDTH, {
          damping: 50,
          stiffness: 500,
          overshootClamping: true,
          velocity: e.velocityX,
        }, () => {
          // Read current bases
          const b0 = slotBases[0].value, b1 = slotBases[1].value, b2 = slotBases[2].value;
          const b3 = slotBases[3].value, b4 = slotBases[4].value;
          const bases = [b0, b1, b2, b3, b4];
          // Find min-base slot to recycle and the current max base value
          let minIdx = 0, maxVal = b0;
          for (let i = 1; i < 5; i++) {
            if (bases[i] < bases[minIdx]) minIdx = i;
            if (bases[i] > maxVal) maxVal = bases[i];
          }
          // Move recycled slot to end, then shift all bases left by SW
          slotBases[minIdx].value = maxVal + SCREEN_WIDTH;
          slotBases[0].value -= SCREEN_WIDTH;
          slotBases[1].value -= SCREEN_WIDTH;
          slotBases[2].value -= SCREEN_WIDTH;
          slotBases[3].value -= SCREEN_WIDTH;
          slotBases[4].value -= SCREEN_WIDTH;
          // Normalize dragOffset back to rest position
          dragOffset.value += SCREEN_WIDTH;
          scrollY.value = 0; // Reset vertical scroll on month change
          isTransitioning.value = false;
          runOnJS(onSwipeForward)();
        });
      } else if (e.translationX > SWIPE_THRESHOLD || fastBackward) {
        isTransitioning.value = true;
        dragOffset.value = withSpring(gestureStartDrag.value + SCREEN_WIDTH, {
          damping: 50,
          stiffness: 500,
          overshootClamping: true,
          velocity: e.velocityX,
        }, () => {
          const b0 = slotBases[0].value, b1 = slotBases[1].value, b2 = slotBases[2].value;
          const b3 = slotBases[3].value, b4 = slotBases[4].value;
          const bases = [b0, b1, b2, b3, b4];
          let maxIdx = 0, minVal = b0;
          for (let i = 1; i < 5; i++) {
            if (bases[i] > bases[maxIdx]) maxIdx = i;
            if (bases[i] < minVal) minVal = bases[i];
          }
          // Move recycled slot to front, then shift all bases right by SW
          slotBases[maxIdx].value = minVal - SCREEN_WIDTH;
          slotBases[0].value += SCREEN_WIDTH;
          slotBases[1].value += SCREEN_WIDTH;
          slotBases[2].value += SCREEN_WIDTH;
          slotBases[3].value += SCREEN_WIDTH;
          slotBases[4].value += SCREEN_WIDTH;
          dragOffset.value -= SCREEN_WIDTH;
          scrollY.value = 0; // Reset vertical scroll on month change
          isTransitioning.value = false;
          runOnJS(onSwipeBackward)();
        });
      } else {
        dragOffset.value = withSpring(gestureStartDrag.value, {
          damping: 35,
          stiffness: 300,
          overshootClamping: true,
          velocity: e.velocityX,
        });
      }
    });

  const monthSlices = useMemo(() =>
    slotMonths.map(slot => {
      const prefix = `${slot.year}-${String(slot.month + 1).padStart(2, '0')}`;
      const slice = {};
      for (const [date, entries] of Object.entries(scheduleEntries)) {
        if (date.startsWith(prefix)) slice[date] = entries;
      }
      return slice;
    }),
    [scheduleEntries, slotMonths]
  );

  // Programmatic forward/backward transitions for chevron buttons
  // Must fully replicate the gesture handler recycling logic so SharedValues stay consistent.
  const handleGoNext = useCallback(() => {
    if (isTransitioning.value) return;
    const currentDrag = dragOffset.value;
    isTransitioning.value = true;
    dragOffset.value = withSpring(currentDrag - SCREEN_WIDTH, {
      damping: 50, stiffness: 500, overshootClamping: true,
    }, () => {
      'worklet';
      const b0 = slotBases[0].value, b1 = slotBases[1].value, b2 = slotBases[2].value;
      const b3 = slotBases[3].value, b4 = slotBases[4].value;
      const bases = [b0, b1, b2, b3, b4];
      let minIdx = 0, maxVal = b0;
      for (let i = 1; i < 5; i++) {
        if (bases[i] < bases[minIdx]) minIdx = i;
        if (bases[i] > maxVal) maxVal = bases[i];
      }
      slotBases[minIdx].value = maxVal + SCREEN_WIDTH;
      slotBases[0].value -= SCREEN_WIDTH;
      slotBases[1].value -= SCREEN_WIDTH;
      slotBases[2].value -= SCREEN_WIDTH;
      slotBases[3].value -= SCREEN_WIDTH;
      slotBases[4].value -= SCREEN_WIDTH;
      dragOffset.value += SCREEN_WIDTH;
      scrollY.value = 0;
      isTransitioning.value = false;
      runOnJS(onSwipeForward)();
    });
  }, [dragOffset, slotBases, isTransitioning, onSwipeForward, scrollY]);

  const handleGoPrev = useCallback(() => {
    if (isTransitioning.value) return;
    const currentDrag = dragOffset.value;
    isTransitioning.value = true;
    dragOffset.value = withSpring(currentDrag + SCREEN_WIDTH, {
      damping: 50, stiffness: 500, overshootClamping: true,
    }, () => {
      'worklet';
      const b0 = slotBases[0].value, b1 = slotBases[1].value, b2 = slotBases[2].value;
      const b3 = slotBases[3].value, b4 = slotBases[4].value;
      const bases = [b0, b1, b2, b3, b4];
      let maxIdx = 0, minVal = b0;
      for (let i = 1; i < 5; i++) {
        if (bases[i] > bases[maxIdx]) maxIdx = i;
        if (bases[i] < minVal) minVal = bases[i];
      }
      slotBases[maxIdx].value = minVal - SCREEN_WIDTH;
      slotBases[0].value += SCREEN_WIDTH;
      slotBases[1].value += SCREEN_WIDTH;
      slotBases[2].value += SCREEN_WIDTH;
      slotBases[3].value += SCREEN_WIDTH;
      slotBases[4].value += SCREEN_WIDTH;
      dragOffset.value -= SCREEN_WIDTH;
      scrollY.value = 0;
      isTransitioning.value = false;
      runOnJS(onSwipeBackward)();
    });
  }, [dragOffset, slotBases, isTransitioning, onSwipeBackward, scrollY]);

  // Expose navigation methods so list mode can trigger full carousel transitions
  useEffect(() => {
    if (calNavRef) {
      calNavRef.current = { goNext: handleGoNext, goPrev: handleGoPrev };
    }
  }, [calNavRef, handleGoNext, handleGoPrev]);

  // Pull-down takes priority; if it fails (horizontal movement), carousel pan activates
  const combinedGesture = Gesture.Exclusive(pullDownGesture, gesture);

  // When shiftRoleMode='role', override the effective calendarMode to 'role'
  // so SkiaCalendarGrid switches to count-number display without any
  // changes to its own calendarMode logic.
  const effectiveCalendarMode = (shiftRoleMode === 'role' && calendarMode === 'shift')
    ? 'role'
    : calendarMode;

  return (
    <GestureDetector gesture={combinedGesture}>
      <View style={styles.container}>
        {slotMonths.map((monthData, index) => (
          <SlotView
            key={index}
            slotBase={slotBases[index]}
            dragOffset={dragOffset}
            pullDownSV={pullDownSV}
            pullProgressSV={pullProgressSV}
            extraPhaseSV={extraPhaseSV}
            month={monthData.month}
            year={monthData.year}
            scheduleEntries={monthSlices[index]}
            selectedSkill={selectedSkill}
            selectedWorker={selectedWorker}
            onCellTouch={onCellTouch}
            highlightedPill={highlightedPill}
            onHighlightPill={onHighlightPill}
            onSelectItem={onSelectItem}
            onWorkerChange={onWorkerChange}
            onSkillDrop={onSkillDrop}
            calendarDropCallbackRef={index === centerSlotIndex ? calendarDropCallbackRef : null}
            onNextMonth={handleGoNext}
            onPrevMonth={handleGoPrev}
            availabilityMap={availabilityMap}
            onAvailabilityDrop={onAvailabilityDrop}
            isMicro={isMicro}
            microProgressSV={microProgressSV}
            onDayLongPress={onDayLongPress}
            calendarMode={effectiveCalendarMode}
            layoutRefreshKey={layoutRefreshKey}
          />
        ))}
      </View>
    </GestureDetector>
  );
};

const SlotView = React.memo(function SlotView({
  slotBase,
  dragOffset,
  pullDownSV,
  pullProgressSV,
  extraPhaseSV,
  month,
  year,
  scheduleEntries,
  selectedSkill,
  selectedWorker,
  onCellTouch,
  highlightedPill,
  onHighlightPill,
  onSelectItem,
  onWorkerChange,
  onSkillDrop,
  calendarDropCallbackRef,
  onNextMonth,
  onPrevMonth,
  availabilityMap,
  onAvailabilityDrop,
  isMicro,
  microProgressSV,
  onDayLongPress,
  calendarMode,
  layoutRefreshKey,
}) {
  // Canvas translates DOWN with pullDownSV (the "pull to reveal" drag).
  // scrollY (vertical scroll) is no longer applied — see calendarScrollSaved.js.
  const animatedStyle = useAnimatedStyle(() => ({
    left: slotBase.value + dragOffset.value,
    transform: [{ translateY: pullDownSV.value }],
  }));

  const monthNames = [
    'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
    'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
  ];

  // Show indicator when in shift base mode ('shift' or 'role' via shiftRoleMode).
  // calendarMode here is effectiveCalendarMode from the parent.
  const showIndicator = calendarMode === 'shift' || calendarMode === 'role';
  // targetMode: what will be activated if the user releases at trigger.
  const targetMode = calendarMode === 'role' ? 'shift' : 'role';

  return (
    <Animated.View style={[styles.slot, animatedStyle]}>
      <View style={styles.slideContent}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onPrevMonth} style={styles.chevronBtn} hitSlop={12}>
            <Ionicons name="chevron-back" size={20} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.monthText}>{monthNames[month]} {year}</Text>
          <TouchableOpacity onPress={onNextMonth} style={styles.chevronBtn} hitSlop={12}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>
        <View style={styles.gridContainer}>
          <SkiaCalendarGrid
            month={month}
            year={year}
            scheduleEntries={scheduleEntries}
            selectedSkill={selectedSkill}
            selectedWorker={selectedWorker}
            onCellTouch={onCellTouch}
            highlightedPill={highlightedPill}
            onHighlightPill={onHighlightPill}
            onSelectItem={onSelectItem}
            onWorkerChange={onWorkerChange}
            onSkillDrop={onSkillDrop}
            calendarDropCallbackRef={calendarDropCallbackRef}
            availabilityMap={availabilityMap}
            onAvailabilityDrop={onAvailabilityDrop}
            isMicro={isMicro}
            microProgressSV={microProgressSV}
            onDayLongPress={onDayLongPress}
            calendarMode={calendarMode}
            layoutRefreshKey={layoutRefreshKey}
          />
        </View>
      </View>

      {/* Pull-down indicator: absolutely positioned above slideContent.
          Rendered AFTER slideContent so it layers on top.
          At rest it is behind the HeaderCard (top ~0-117px on screen).
          As the slot slides down ~50px+ it emerges below the HeaderCard.  */}
      {showIndicator && (
        <View style={styles.pullIndicatorContainer} pointerEvents="none">
          <PullModeIndicator
            pullProgressSV={pullProgressSV}
            extraPhaseSV={extraPhaseSV}
            targetMode={targetMode}
          />
        </View>
      )}
    </Animated.View>
  );
}, (prev, next) => {
  if (prev.month !== next.month || prev.year !== next.year) return false;
  if (prev.selectedSkill !== next.selectedSkill) return false;
  if (prev.selectedWorker !== next.selectedWorker) return false;
  if (prev.highlightedPill !== next.highlightedPill) return false;
  if (prev.calendarDropCallbackRef !== next.calendarDropCallbackRef) return false;
  if (prev.availabilityMap !== next.availabilityMap) return false;
  if (prev.onNextMonth !== next.onNextMonth) return false;
  if (prev.onPrevMonth !== next.onPrevMonth) return false;
  if (prev.isMicro !== next.isMicro) return false;
  if (prev.microProgressSV !== next.microProgressSV) return false;
  if (prev.onDayLongPress !== next.onDayLongPress) return false;
  if (prev.calendarMode !== next.calendarMode) return false;
  if (prev.layoutRefreshKey !== next.layoutRefreshKey) return false;
  const prevDates = Object.keys(prev.scheduleEntries);
  const nextDates = Object.keys(next.scheduleEntries);
  if (prevDates.length !== nextDates.length) return false;
  const prevTotal = prevDates.reduce((s, d) => s + prev.scheduleEntries[d].length, 0);
  const nextTotal = nextDates.reduce((s, d) => s + next.scheduleEntries[d].length, 0);
  return prevTotal === nextTotal;
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  slot: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: SCREEN_WIDTH,
  },
  slideContent: {
    flex: 1,
    paddingTop: 100, // Pushes content below HeaderCard (68 base + 32 mode strip height)
    paddingHorizontal: 16,
    backgroundColor: '#F5F5F5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 1,
  },
  chevronBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  monthText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.text,
  },
  gridContainer: {
    flex: 1,
  },
  // Pull indicator: absolutely positioned inside the slot so it moves WITH the canvas.
  // Sits at slot y=42, which is hidden behind the HeaderCard at rest.
  // Once the user pulls ~75px the slot clears the HeaderCard and the indicator
  // becomes visible. Rendered after slideContent so it layers on top of the grid.
  pullIndicatorContainer: {
    position: 'absolute',
    top: 47,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});

export default CalendarCarousel;
