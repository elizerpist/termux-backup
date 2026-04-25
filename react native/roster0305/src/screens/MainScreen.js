import React, { useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { useCarousel } from '../hooks/useCarousel';
import { useSchedule } from '../hooks/useSchedule';
import CalendarCarousel from '../components/CalendarCarousel';
import SkiaListView from '../components/SkiaListView';
import WorkerCalendarView from '../components/WorkerCalendarView';
import KanbanView from '../components/KanbanView';
import { ScheduleDB } from '../database/ScheduleDB';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const MainScreen = ({ navigation, selectedItem, refreshKey, highlightedPill, onHighlightPill, onSelectItem, scheduleRefreshRef, clearMonthRef, onSkillDropRef, applyPatternRef, onWorkerHoursChange, viewMode = 'calendar', listWorkerColumns, highlightedListCell, onHighlightListCell, isExpanded = true, isMicro = false, calendarScrollY, microProgressSV, listDragX, listDragY, isListDragging, onListDragStart, onListDragEnd, onRefreshEntries, listWorkerDropRef, onListColumnWorkerAssign, availabilityMap, onAvailabilityDrop, onDayLongPress, calendarMode = 'shift', layoutRefreshKey = 0 }) => {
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

  // calNavRef lets SkiaListView trigger full carousel transitions (SharedValue sync + month update)
  const calNavRef = useRef(null);

  // Wrappers used by SkiaListView chevrons — prefer calNavRef (full spring + SharedValue recycling)
  // Falls back to onSwipeForward/Backward if carousel not yet initialised.
  const listGoNext = useCallback(() => {
    if (calNavRef.current?.goNext) calNavRef.current.goNext();
    else onSwipeForward();
  }, [onSwipeForward]);

  const listGoPrev = useCallback(() => {
    if (calNavRef.current?.goPrev) calNavRef.current.goPrev();
    else onSwipeBackward();
  }, [onSwipeBackward]);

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

  // Apply a pattern to the current month — batch approach: single bulk INSERT, single loadEntries
  const applyPatternToMonth = async (pattern, year, month) => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // 1. Pre-fetch role mappings for all unique (entry_type, reference_id) combos in this pattern
    const seen = new Set();
    const roleMappings = {}; // key → [{roleId, sourceType, sourceId}]
    for (const entry of (pattern.entries || [])) {
      const key = `${entry.entry_type}_${entry.reference_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (entry.entry_type === 'role') {
        roleMappings[key] = [{ roleId: entry.reference_id, sourceType: 'role', sourceId: null }];
      } else if (entry.entry_type === 'skill') {
        const roleIds = await ScheduleDB.getRoleIdsForSkill(entry.reference_id);
        roleMappings[key] = roleIds.map(rid => ({ roleId: rid, sourceType: 'skill', sourceId: entry.reference_id }));
      } else if (entry.entry_type === 'shift') {
        // Per-skill: preserve skill affiliation (mirrors addShiftEntries fix)
        const shiftId = entry.reference_id;
        const tuples = [];
        const skillRoleRows = await ScheduleDB.getSkillRoleTuplesForShift(shiftId);
        for (const r of skillRoleRows) {
          tuples.push({ roleId: r.role_id, sourceType: 'skill', sourceId: r.skill_id });
        }
        const tsRoleRows = await ScheduleDB.getTimeslotRoleTuplesForShift(shiftId);
        for (const r of tsRoleRows) {
          tuples.push({ roleId: r.role_id, sourceType: 'timeslot', sourceId: r.timeslot_id });
        }
        const directRoleIds = await ScheduleDB.getDirectShiftRoleIds(shiftId);
        for (const rid of directRoleIds) {
          tuples.push({ roleId: rid, sourceType: 'shift', sourceId: shiftId });
        }
        roleMappings[key] = tuples;
      }
    }

    // 2. Build all (date, roleId, sourceType, sourceId) tuples without any DB calls
    const allTuples = [];
    const addTuples = (dateStr, entryType, referenceId) => {
      const key = `${entryType}_${referenceId}`;
      for (const m of (roleMappings[key] || [])) {
        allTuples.push({ date: dateStr, ...m });
      }
    };

    const fmt = (date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

    if (pattern.type === 'continuous') {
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
        if (!slotArray.some(s => s.is_active)) continue;

        for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
          if (slotArray[dayIdx % slotCount].is_active) {
            addTuples(fmt(new Date(year, month, dayIdx + 1)), group.entry_type, group.reference_id);
          }
        }
      }
    } else if (pattern.type === 'weekly') {
      const activeEntries = (pattern.entries || []).filter(e => e.is_active);
      for (let dayIdx = 0; dayIdx < daysInMonth; dayIdx++) {
        const date = new Date(year, month, dayIdx + 1);
        const patternDay = (date.getDay() + 6) % 7; // 0=Mon..6=Sun
        for (const entry of activeEntries.filter(e => e.position === patternDay)) {
          addTuples(fmt(date), entry.entry_type, entry.reference_id);
        }
      }
    }

    // 3. Single bulk insert — duplicate check + all INSERTs in one DB round-trip each
    await ScheduleDB.addRoleEntriesBatch(allTuples);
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
          let minutes = (endH * 60 + endM) - (startH * 60 + startM);
          if (minutes < 0) minutes += 1440; // overnight shift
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
        {/* CalendarCarousel — default shift/event mode */}
        {/* Only passes calendarDropCallbackRef when active (avoids conflict with KanbanView) */}
        <View style={[StyleSheet.absoluteFill, (viewMode === 'list' || calendarMode === 'worker' || calendarMode === 'kanban') && styles.hidden]}>
          <CalendarCarousel
            slotMonths={slotMonths}
            centerSlotIndex={centerSlotIndex}
            slotBases={slotBases}
            dragOffset={dragOffset}
            onSwipeForward={onSwipeForward}
            onSwipeBackward={onSwipeBackward}
            calNavRef={calNavRef}
            scheduleEntries={scheduleEntries}
            selectedSkill={['role', 'skill', 'timeslot', 'shift'].includes(selectedItem?.type) ? selectedItem : null}
            selectedWorker={selectedItem?.type === 'worker' ? selectedItem : null}
            onCellTouch={handleCellTouch}
            highlightedPill={highlightedPill}
            onHighlightPill={onHighlightPill}
            onSelectItem={onSelectItem}
            onWorkerChange={refreshEntries}
            onSkillDrop={handleSkillDrop}
            calendarDropCallbackRef={calendarMode !== 'kanban' ? calendarDropCallbackRef : null}
            availabilityMap={availabilityMap}
            onAvailabilityDrop={onAvailabilityDrop}
            currentMonth={currentMonth}
            currentYear={currentYear}
            isExpanded={isExpanded}
            isMicro={isMicro}
            calendarScrollY={calendarScrollY}
            microProgressSV={microProgressSV}
            onDayLongPress={onDayLongPress}
            calendarMode={calendarMode}
            layoutRefreshKey={layoutRefreshKey}
          />
        </View>

        {/* SkiaListView — list mode */}
        {viewMode === 'list' && (
          <SkiaListView
            month={currentMonth}
            year={currentYear}
            scheduleEntries={scheduleEntries}
            listWorkerColumns={listWorkerColumns}
            highlightedListCell={highlightedListCell}
            onHighlightListCell={onHighlightListCell}
            selectedItem={selectedItem}
            onNextMonth={listGoNext}
            onPrevMonth={listGoPrev}
            calendarScrollY={calendarScrollY}
            isExpanded={isExpanded}
            isMicro={isMicro}
            listDragX={listDragX}
            listDragY={listDragY}
            isListDragging={isListDragging}
            onListDragStart={onListDragStart}
            onListDragEnd={onListDragEnd}
            onRefreshEntries={onRefreshEntries}
            listWorkerDropRef={listWorkerDropRef}
            onListColumnWorkerAssign={onListColumnWorkerAssign}
          />
        )}

        {/* WorkerCalendarView — always mounted to avoid cold-start DB queries */}
        <View style={[StyleSheet.absoluteFill, (viewMode === 'list' || calendarMode !== 'worker') && styles.hidden]}>
          <WorkerCalendarView
            refreshKey={refreshKey}
            scheduleRefreshRef={scheduleRefreshRef}
          />
        </View>

        {/* KanbanView — always mounted to avoid cold-start DB queries */}
        <View style={[StyleSheet.absoluteFill, (viewMode === 'list' || calendarMode !== 'kanban') && styles.hidden]}>
          <KanbanView
            refreshKey={refreshKey}
            scheduleRefreshRef={scheduleRefreshRef}
            calendarDropCallbackRef={calendarMode === 'kanban' ? calendarDropCallbackRef : null}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    // No paddingTop here — CalendarCarousel starts at y=0 behind HeaderCard.
    // SlideContent inside CalendarCarousel has paddingTop:68 to push content below HeaderCard at rest.
    // When user scrolls up, cells slide directly behind the HeaderCard (no gray strip).
  },
  content: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});

export default MainScreen;
