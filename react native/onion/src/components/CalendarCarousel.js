import React, { useMemo } from 'react';
import { View, StyleSheet, Dimensions, Text, TouchableOpacity } from 'react-native';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  runOnJS,
} from 'react-native-reanimated';
import SkiaCalendarGrid from './SkiaCalendarGrid';
import { COLORS } from '../constants/colors';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = SCREEN_HEIGHT / 5;
const VELOCITY_THRESHOLD = 600;

/**
 * Infinite-track 5-slot vertical carousel.
 *
 * Each slot has its own SharedValue base position (slotBases[i]).
 * All slots share dragOffset. Visual Y = slotBase + dragOffset.
 *
 * At rest: bases=[0, SH, 2SH, 3SH, 4SH], dragOffset=-2SH → slot2 at top=0.
 *
 * Forward swipe: spring dragOffset by -SH → slot3 arrives at center.
 * Spring callback (UI thread): recycle min-base slot to max+SH, shift all bases -SH,
 * normalize dragOffset +SH → steady state restored. Only recycled slot gets React update.
 *
 * The slot sliding into center NEVER changes content during motion → zero flash.
 */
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
  onNextMonth,
  onPrevMonth,
}) => {
  const isTransitioning = useSharedValue(false);
  const gestureStartDrag = useSharedValue(-2 * SCREEN_HEIGHT);

  const gesture = Gesture.Pan()
    .onBegin(() => {
      if (isTransitioning.value) return;
      gestureStartDrag.value = dragOffset.value;
    })
    .onUpdate((e) => {
      if (isTransitioning.value) return;
      dragOffset.value = gestureStartDrag.value + e.translationY;
    })
    .onEnd((e) => {
      if (isTransitioning.value) return;
      const fastForward = e.velocityY < -VELOCITY_THRESHOLD && e.translationY < -30;
      const fastBackward = e.velocityY > VELOCITY_THRESHOLD && e.translationY > 30;

      if (e.translationY < -SWIPE_THRESHOLD || fastForward) {
        isTransitioning.value = true;
        dragOffset.value = withSpring(gestureStartDrag.value - SCREEN_HEIGHT, {
          damping: 50,
          stiffness: 500,
          overshootClamping: true,
          velocity: e.velocityY,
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
          // Move recycled slot to end, then shift all bases down by SH
          slotBases[minIdx].value = maxVal + SCREEN_HEIGHT;
          slotBases[0].value -= SCREEN_HEIGHT;
          slotBases[1].value -= SCREEN_HEIGHT;
          slotBases[2].value -= SCREEN_HEIGHT;
          slotBases[3].value -= SCREEN_HEIGHT;
          slotBases[4].value -= SCREEN_HEIGHT;
          // Normalize dragOffset back to rest position
          dragOffset.value += SCREEN_HEIGHT;
          isTransitioning.value = false;
          runOnJS(onSwipeForward)();
        });
      } else if (e.translationY > SWIPE_THRESHOLD || fastBackward) {
        isTransitioning.value = true;
        dragOffset.value = withSpring(gestureStartDrag.value + SCREEN_HEIGHT, {
          damping: 50,
          stiffness: 500,
          overshootClamping: true,
          velocity: e.velocityY,
        }, () => {
          const b0 = slotBases[0].value, b1 = slotBases[1].value, b2 = slotBases[2].value;
          const b3 = slotBases[3].value, b4 = slotBases[4].value;
          const bases = [b0, b1, b2, b3, b4];
          let maxIdx = 0, minVal = b0;
          for (let i = 1; i < 5; i++) {
            if (bases[i] > bases[maxIdx]) maxIdx = i;
            if (bases[i] < minVal) minVal = bases[i];
          }
          // Move recycled slot to front, then shift all bases up by SH
          slotBases[maxIdx].value = minVal - SCREEN_HEIGHT;
          slotBases[0].value += SCREEN_HEIGHT;
          slotBases[1].value += SCREEN_HEIGHT;
          slotBases[2].value += SCREEN_HEIGHT;
          slotBases[3].value += SCREEN_HEIGHT;
          slotBases[4].value += SCREEN_HEIGHT;
          dragOffset.value -= SCREEN_HEIGHT;
          isTransitioning.value = false;
          runOnJS(onSwipeBackward)();
        });
      } else {
        dragOffset.value = withSpring(gestureStartDrag.value, {
          damping: 35,
          stiffness: 300,
          overshootClamping: true,
          velocity: e.velocityY,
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

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.container}>
        {slotMonths.map((monthData, index) => (
          <SlotView
            key={index}
            slotBase={slotBases[index]}
            dragOffset={dragOffset}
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
            onNextMonth={onSwipeForward}
            onPrevMonth={onSwipeBackward}
          />
        ))}
      </View>
    </GestureDetector>
  );
};

const SlotView = React.memo(function SlotView({
  slotBase,
  dragOffset,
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
}) {
  const animatedStyle = useAnimatedStyle(() => ({
    top: slotBase.value + dragOffset.value,
  }));

  const monthNames = [
    'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
    'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
  ];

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
          />
        </View>
      </View>
    </Animated.View>
  );
}, (prev, next) => {
  if (prev.month !== next.month || prev.year !== next.year) return false;
  if (prev.selectedSkill !== next.selectedSkill) return false;
  if (prev.selectedWorker !== next.selectedWorker) return false;
  if (prev.highlightedPill !== next.highlightedPill) return false;
  if (prev.calendarDropCallbackRef !== next.calendarDropCallbackRef) return false;
  if (prev.onNextMonth !== next.onNextMonth) return false;
  if (prev.onPrevMonth !== next.onPrevMonth) return false;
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
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT,
  },
  slideContent: {
    flex: 1,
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
});

export default CalendarCarousel;
