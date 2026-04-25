import React, { useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { useCarousel } from '../hooks/useCarousel';
import { useSchedule } from '../hooks/useSchedule';
import CalendarCarousel from '../components/CalendarCarousel';
import SkiaListView from '../components/SkiaListView';
import { ScheduleDB } from '../database/ScheduleDB';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const MainScreen = ({ navigation, selectedItem, refreshKey, highlightedPill, onHighlightPill, onSelectItem, scheduleRefreshRef, clearMonthRef, onSkillDropRef, applyPatternRef, onWorkerHoursChange, viewMode = 'calendar', listWorkerColumns, highlightedListCell, onHighlightListCell }) => {
  const {
    slotMonths,
    centerSlotIndex,
    slotBases,
    dragOffset,
    onSwipeForward,
    onSwipeBackward,
    currentMonth,
    currentYear,
    resetToToday,
  } = useCarousel();

  const {
    entries: scheduleEntries,
    addItemToDate,
    addRoleToDate,
    removeOneRoleFromDate,
    toggleRoleOnDate,
    refreshEntries,
  } = useSchedule(currentYear, currentMonth);

  // Debug: log when scheduleEntries changes
  React.useEffect(() => {
    const total = Object.values(scheduleEntries).reduce((s, a) => s + a.length, 0);
    console.log('MainScreen: scheduleEntries changed -', Object.keys(scheduleEntries).length, 'dates,', total, 'pills');
  }, [scheduleEntries]);

  // Set the ref so BottomCard can refresh schedule without remounting
  useEffect(() => {
    if (scheduleRefreshRef) {
      scheduleRefreshRef.current = refreshEntries;
    }
  }, [refreshEntries, scheduleRefreshRef]);

  // Expose clearMonth function to App.js via ref
  useEffect(() => {
    if (clearMonthRef) {
      clearMonthRef.current = async () => {
        await ScheduleDB.clearMonth(currentYear, currentMonth);
        refreshEntries();
      };
    }
  }, [clearMonthRef, currentYear, currentMonth, refreshEntries]);

  // Apply a pattern to the current month (and optionally all remaining months of the year)
  const applyPatternToMonth = async (pattern, year, month) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate(); // month is 0-indexed

    // Helper: apply one pattern entry to a date
    const applyEntry = async (dateStr, entry) => {
      const item = { type: entry.entry_type, id: entry.reference_id };
      await addItemToDate(dateStr, item, true);
    };

    if (pattern.type === 'continuous') {
      // Group entries by (entry_type, reference_id, sort_order) — each unique combo is an independent cycle
      const groups = {};
      (pattern.entries || []).forEach(entry => {
        const key = `${entry.entry_type}_${entry.reference_id}_${entry.sort_order}`;
        if (!groups[key]) groups[key] = { entry_type: entry.entry_type, reference_id: entry.reference_id, slots: [] };
        groups[key].slots.push(entry);
      });

      for (const group of Object.values(groups)) {
        const slots = group.slots.slice().sort((a, b) => a.position - b.position);
        if (slots.length === 0) continue;

        const maxPos = slots[slots.length - 1].position;
        const slotArray = new Array(maxPos + 1).fill({ is_active: 0 });
        slots.forEach(s => { slotArray[s.position] = s; });

        const slotCount = slotArray.length;
        const hasActive = slotArray.some(s => s.is_active);
        if (!hasActive) continue;

        for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
          const slotIdx = dayIdx % slotCount;
          if (slotArray[slotIdx].is_active) {
            const date = new Date(year, month, dayIdx + 1);
            const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            await applyEntry(dateStr, { entry_type: group.entry_type, reference_id: group.reference_id });
          }
        }
      }
    } else if (pattern.type === 'weekly') {
      // Each entry: position = day_of_week (0=Mon...6=Sun), is_active 0/1
      const activeEntries = (pattern.entries || []).filter(e => e.is_active);

      for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
        const date = new Date(year, month, dayIdx + 1);
        const jsDay = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat
        const patternDay = (jsDay + 6) % 7; // Convert: 0=Mon, ..., 6=Sun
        const matchingEntries = activeEntries.filter(e => e.position === patternDay);
        for (const entry of matchingEntries) {
          const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
          await applyEntry(dateStr, entry);
        }
      }
    }
  };

  // Expose applyPattern function to App.js via ref
  useEffect(() => {
    if (applyPatternRef) {
      applyPatternRef.current = async (pattern) => {
        try {
          await applyPatternToMonth(pattern, currentYear, currentMonth);
          if (pattern.is_yearly) {
            for (let m = currentMonth + 1; m <= 11; m++) {
              await applyPatternToMonth(pattern, currentYear, m);
            }
          }
          refreshEntries();
        } catch (error) {
          console.error('MainScreen: applyPattern error', error);
        }
      };
    }
  }, [applyPatternRef, currentYear, currentMonth, refreshEntries]);

  // Set the onSkillDrop ref callback (forward to calendar for coordinate-to-date conversion)
  const calendarDropCallbackRef = React.useRef(null);

  useEffect(() => {
    if (onSkillDropRef) {
      onSkillDropRef.current = (x, y, skill) => {
        // Forward to CalendarCarousel/SkiaCalendarGrid
        if (calendarDropCallbackRef.current) {
          calendarDropCallbackRef.current(x, y, skill);
        }
      };
    }
  }, [onSkillDropRef]);

  // Note: useSchedule already has its own useEffect([year, month]) that calls loadEntries.
  // No need to call refreshEntries() here - would cause duplicate DB queries on month change.

  // Refresh schedule when data changes (skills/workers edited)
  useEffect(() => {
    if (refreshKey > 0) {
      refreshEntries();
    }
  }, [refreshKey]);

  // Handle cell touch - add or remove item on date
  const handleCellTouch = async (dateStr, shouldRemove = false) => {
    if (selectedItem?.type === 'role' || selectedItem?.type === 'skill' ||
        selectedItem?.type === 'timeslot' || selectedItem?.type === 'shift') {
      const isMultiAddMode = selectedItem.multiAddMode === true;

      if (isMultiAddMode) {
        // Multi-add mode: ALWAYS add (force=true), never remove
        await addItemToDate(dateStr, selectedItem, true);
      } else {
        // Normal mode
        if (shouldRemove) {
          if (selectedItem.type === 'role') {
            await removeOneRoleFromDate(dateStr, selectedItem.id);
          }
          // For skill/timeslot/shift: can't remove individual roles; ignore shouldRemove
        } else {
          await addItemToDate(dateStr, selectedItem, false);
        }
      }
    }
  };

  // Calculate and report monthly worker hours whenever entries or selected worker changes
  useEffect(() => {
    if (!onWorkerHoursChange) return;
    if (selectedItem?.type !== 'worker') {
      onWorkerHoursChange(null);
      return;
    }
    const workerId = selectedItem.id;
    let totalMinutes = 0;
    Object.values(scheduleEntries).forEach(dayEntries => {
      dayEntries.forEach(entry => {
        if (entry.worker_id === workerId && entry.start_time && entry.end_time) {
          const [startH, startM] = entry.start_time.split(':').map(Number);
          const [endH, endM] = entry.end_time.split(':').map(Number);
          const minutes = (endH * 60 + endM) - (startH * 60 + startM);
          if (minutes > 0) totalMinutes += minutes;
        }
      });
    });
    const hours = totalMinutes / 60;
    const hoursText = Number.isInteger(hours) ? `${hours} h` : `${hours.toFixed(1)} h`;
    onWorkerHoursChange(hoursText);
  }, [scheduleEntries, selectedItem, onWorkerHoursChange]);

  // Handle item drop from drag'n'drop (item has { type, id, ... })
  const handleSkillDrop = async (dateStr, item) => {
    console.log('MainScreen: handleSkillDrop', dateStr, item?.type, item?.id);
    try {
      await addItemToDate(dateStr, item, true);
      console.log('MainScreen: handleSkillDrop SUCCESS', dateStr);
    } catch (e) {
      console.error('MainScreen: handleSkillDrop ERROR', e.message);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={[]}>
      <View style={styles.content}>
        {viewMode === 'list' ? (
          <SkiaListView
            month={currentMonth}
            year={currentYear}
            scheduleEntries={scheduleEntries}
            listWorkerColumns={listWorkerColumns}
            highlightedListCell={highlightedListCell}
            onHighlightListCell={onHighlightListCell}
            selectedItem={selectedItem}
            onNextMonth={onSwipeForward}
            onPrevMonth={onSwipeBackward}
          />
        ) : (
          <CalendarCarousel
            slotMonths={slotMonths}
            centerSlotIndex={centerSlotIndex}
            slotBases={slotBases}
            dragOffset={dragOffset}
            onSwipeForward={onSwipeForward}
            onSwipeBackward={onSwipeBackward}
            scheduleEntries={scheduleEntries}
            selectedSkill={['role', 'skill', 'timeslot', 'shift'].includes(selectedItem?.type) ? selectedItem : null}
            selectedWorker={selectedItem?.type === 'worker' ? selectedItem : null}
            onCellTouch={handleCellTouch}
            highlightedPill={highlightedPill}
            onHighlightPill={onHighlightPill}
            onSelectItem={onSelectItem}
            onWorkerChange={refreshEntries}
            onSkillDrop={handleSkillDrop}
            calendarDropCallbackRef={calendarDropCallbackRef}
            currentMonth={currentMonth}
            currentYear={currentYear}
          />
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    paddingTop: 88, // Space for HeaderCard (top:-5 + height:88 = bottom at y:83) + 5px gap
  },
  content: {
    flex: 1,
  },
});

export default MainScreen;
