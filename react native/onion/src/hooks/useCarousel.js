import { useState, useCallback, useRef } from 'react';
import { Dimensions } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { calculateMonthYear } from '../utils/carouselBuffer';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * Infinite-track carousel hook.
 *
 * Architecture: each physical slot (0-4) has its own SharedValue for base position.
 * Drag/spring animates a shared dragOffset. All positions are on the UI thread.
 *
 * Recycling (UI thread worklet, NO React state during motion):
 *   Forward: min-base slot jumps to max+SH, all bases -= SH, dragOffset += SH
 *   After: runOnJS updates only the recycled slot's month in React state
 *
 * The slot that slides to center NEVER changes content at snap time → zero flash.
 *
 * Slot cycle pattern (forward):
 *   center index:   2→3→4→0→1→2→...
 *   recycled index: 0→1→2→3→4→0→...
 */
export function useCarousel() {
  const today = new Date();
  const m = today.getMonth();
  const y = today.getFullYear();

  // Month data for each physical slot (index 0-4)
  const [slotMonths, setSlotMonths] = useState(() =>
    Array.from({ length: 5 }, (_, i) => calculateMonthYear(m, y, i - 2))
  );

  // Which physical slot is currently at center
  const [centerSlotIndex, setCenterSlotIndex] = useState(2);

  // Refs for use in stable callbacks (no stale closure issues)
  const slotMonthsRef = useRef(null);
  slotMonthsRef.current = slotMonths;
  const centerSlotRef = useRef(2);
  centerSlotRef.current = centerSlotIndex;

  // Per-slot base Y positions (UI thread SharedValues — updated atomically in worklet)
  const slotBase0 = useSharedValue(0);
  const slotBase1 = useSharedValue(SCREEN_HEIGHT);
  const slotBase2 = useSharedValue(2 * SCREEN_HEIGHT);
  const slotBase3 = useSharedValue(3 * SCREEN_HEIGHT);
  const slotBase4 = useSharedValue(4 * SCREEN_HEIGHT);

  // Drag offset applied to all slots (live gesture/spring value)
  // At rest: always -2*SH (so center slot with base=2*SH is at visual pos 0)
  const dragOffset = useSharedValue(-2 * SCREEN_HEIGHT);

  // Current month = center slot's month data
  const currentMonth = slotMonths[centerSlotIndex].month;
  const currentYear = slotMonths[centerSlotIndex].year;

  /**
   * Called from worklet (via runOnJS) after forward spring + recycling complete.
   * Updates ONLY the recycled slot's month in React state. Slot is off-screen at this point.
   */
  const onSwipeForward = useCallback(() => {
    const curCenter = centerSlotRef.current;
    const months = slotMonthsRef.current;

    const newCenter = (curCenter + 1) % 5;
    // Recycled slot = the one that was 2 behind old center (now 3 screens below)
    const recycledSlot = (curCenter + 3) % 5;
    // New tail = one month after the current front slot
    const front = months[(curCenter + 2) % 5];
    const newTail = calculateMonthYear(front.month, front.year, 1);

    setSlotMonths(prev => {
      const next = [...prev];
      next[recycledSlot] = newTail;
      return next;
    });
    setCenterSlotIndex(newCenter);
  }, []);

  /**
   * Called from worklet (via runOnJS) after backward spring + recycling complete.
   */
  const onSwipeBackward = useCallback(() => {
    const curCenter = centerSlotRef.current;
    const months = slotMonthsRef.current;

    const newCenter = (curCenter + 4) % 5;
    // Recycled slot = the one that was 2 ahead of old center (now 3 screens above)
    const recycledSlot = (curCenter + 2) % 5;
    // New head = one month before the current rear slot
    const rear = months[(curCenter + 3) % 5];
    const newHead = calculateMonthYear(rear.month, rear.year, -1);

    setSlotMonths(prev => {
      const next = [...prev];
      next[recycledSlot] = newHead;
      return next;
    });
    setCenterSlotIndex(newCenter);
  }, []);

  const resetToToday = useCallback(() => {
    const now = new Date();
    const nm = now.getMonth();
    const ny = now.getFullYear();
    setSlotMonths(Array.from({ length: 5 }, (_, i) => calculateMonthYear(nm, ny, i - 2)));
    setCenterSlotIndex(2);
    slotBase0.value = 0;
    slotBase1.value = SCREEN_HEIGHT;
    slotBase2.value = 2 * SCREEN_HEIGHT;
    slotBase3.value = 3 * SCREEN_HEIGHT;
    slotBase4.value = 4 * SCREEN_HEIGHT;
    dragOffset.value = -2 * SCREEN_HEIGHT;
  }, [slotBase0, slotBase1, slotBase2, slotBase3, slotBase4, dragOffset]);

  return {
    slotMonths,
    centerSlotIndex,
    currentMonth,
    currentYear,
    slotBases: [slotBase0, slotBase1, slotBase2, slotBase3, slotBase4],
    dragOffset,
    onSwipeForward,
    onSwipeBackward,
    resetToToday,
  };
}
