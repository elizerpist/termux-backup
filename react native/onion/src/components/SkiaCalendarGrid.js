import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, Dimensions } from 'react-native';
import { Canvas, Group, RoundedRect, Text as SkiaText, matchFont, Circle, useCanvasRef, Image as SkiaImage } from '@shopify/react-native-skia';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { getCalendarGrid } from '../utils/carouselBuffer';
import { isHungarianHoliday } from '../utils/hungarianHolidays';
import { getColorForSlot } from '../utils/slotManager';
import { COLORS } from '../constants/colors';
import { ScheduleDB } from '../database/ScheduleDB';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CALENDAR_PADDING = 4;
const CALENDAR_WIDTH = SCREEN_WIDTH - (CALENDAR_PADDING * 2);
const CELL_GAP = 3; // Gap between cells (halved)
const DAY_CELL_WIDTH = (CALENDAR_WIDTH - (CELL_GAP * 6)) / 7; // 6 gaps for 7 cells
const DAY_CELL_HEIGHT = 107; // unchanged

const SkiaCalendarGrid = ({ month, year, scheduleEntries = {}, selectedSkill: selectedItem, selectedWorker, onCellTouch, highlightedPill, onHighlightPill, onSelectItem, onWorkerChange, onSkillDrop, calendarDropCallbackRef, slideRef, snapshotOverlay }) => {
  const grid = getCalendarGrid(month, year);
  // Header height (40) + grid rows with gaps + extra padding for bottom border
  const canvasHeight = 35 + (grid.length * DAY_CELL_HEIGHT) + ((grid.length - 1) * CELL_GAP) + 2;

  const canvasRef = useCanvasRef();
  // Expose makeImageSnapshot so CalendarCarousel can capture this slide for seamless transitions
  if (slideRef) {
    slideRef.current = { makeImageSnapshot: () => canvasRef.current?.makeImageSnapshot() };
  }

  const lastTouchedCell = useRef(null);
  const touchedCellsInGesture = useRef(new Set()); // Track all cells touched in current gesture
  const gestureMode = useRef(null); // 'add' or 'remove' - determined by first touched cell

  // Pagination state: { 'YYYY-MM-DD': currentPage }
  const [cellPages, setCellPages] = useState({});

  // Pulse animation state (overlay approach)
  const [pulsedCell, setPulsedCell] = useState(null); // { dateStr, x, y }
  const [pulseScale, setPulseScale] = useState(1);

  // Note: highlightedPill is now a prop from parent (App.js)

  // Debug: log when scheduleEntries changes (is the data propagating?)
  useEffect(() => {
    const total = Object.values(scheduleEntries).reduce((s, a) => s + a.length, 0);
    console.log(`SkiaCalendarGrid[${month+1}/${year}]: entries updated - ${Object.keys(scheduleEntries).length} dates, ${total} pills`);
  }, [scheduleEntries]);

  // Set up drop callback ref for drag'n'drop (handles both skill and worker drops)
  useEffect(() => {
    if (calendarDropCallbackRef) {
      calendarDropCallbackRef.current = (x, y, item) => {
        console.log('SkiaCalendarGrid: Drop callback', x, y, item.name, 'type:', item.type || 'skill');

        // Convert screen coordinates to cell indices
        // localX/localY are relative to the top-left of the cell area (below day headers)
        const localX = x - CALENDAR_PADDING;
        const localY = y - 35 - 156; // Subtract status bar (~43) + MainScreen paddingTop (83) + month header (~30) and canvas day headers (35)

        console.log('SkiaCalendarGrid: Local coords', localX, localY);

        if (localX < 0 || localY < 0) {
          console.log('SkiaCalendarGrid: Coords out of bounds (negative)');
          return;
        }

        const col = Math.floor(localX / (DAY_CELL_WIDTH + CELL_GAP));
        const row = Math.floor(localY / (DAY_CELL_HEIGHT + CELL_GAP));

        console.log('SkiaCalendarGrid: Cell indices', row, col);

        if (col < 0 || col > 6 || row < 0 || row >= grid.length) {
          console.log('SkiaCalendarGrid: Cell indices out of bounds');
          return;
        }

        if (item.type === 'worker') {
          // Worker drop: use cell-level detection (not precise pill coords).
          // Find the first unassigned entry in the cell that the worker can be assigned to.
          const cell = getCellFromIndices(row, col);
          if (!cell) {
            console.log('SkiaCalendarGrid: Worker drop → no cell');
            return;
          }
          const dateStr = formatDate(cell.date);
          const cellEntries = scheduleEntries[dateStr] || [];
          // Prefer entries without a worker (assignable), fall back to first entry
          const targetEntry = cellEntries.find(e => !e.worker_id) || cellEntries[0];
          if (targetEntry) {
            console.log('SkiaCalendarGrid: Worker drop → entry', targetEntry.id, 'date', dateStr);
            ScheduleDB.assignWorkerToEntry(targetEntry.id, item.id)
              .then(() => { if (onWorkerChange) onWorkerChange(); })
              .catch(err => console.error('SkiaCalendarGrid: Worker drop error', err));
          } else {
            console.log('SkiaCalendarGrid: Worker drop → no entries in cell');
          }
          return;
        }

        // Item drop: add item (role/skill/timeslot/shift) to the date
        const cell = getCellFromIndices(row, col);
        if (!cell) {
          console.log('SkiaCalendarGrid: Cell not found');
          return;
        }

        const dateStr = formatDate(cell.date);
        console.log('SkiaCalendarGrid: Target date', dateStr);

        if (onSkillDrop) {
          onSkillDrop(dateStr, item); // pass full item object
        }
      };
    }
  }, [calendarDropCallbackRef, onSkillDrop, onWorkerChange, grid]);

  // Auto-reset pages when pills are added/removed
  useEffect(() => {
    setCellPages(prev => {
      const newPages = { ...prev };
      let hasChanges = false;

      Object.keys(newPages).forEach(dateStr => {
        const entries = scheduleEntries[dateStr] || [];
        const totalPages = Math.ceil(entries.length / 3);
        const currentPage = newPages[dateStr];

        // Reset to page 1 if current page exceeds total pages
        if (currentPage > totalPages) {
          newPages[dateStr] = totalPages > 0 ? 1 : undefined;
          hasChanges = true;
        }
      });

      return hasChanges ? newPages : prev;
    });
  }, [scheduleEntries]);

  // Reset all cell pages to 1 when selected worker changes
  // (prevents stale page index showing empty page when worker filter reduces visible entries)
  useEffect(() => {
    setCellPages({});
  }, [selectedWorker?.id]);

  // Helper to check if a cell has the selected item (role/skill/timeslot/shift)
  const cellHasSkill = (dateStr) => {
    if (!selectedItem || !scheduleEntries[dateStr]) return false;
    return scheduleEntries[dateStr].some(entry => {
      if (selectedItem.type === 'role') return entry.role_id === selectedItem.id;
      return entry.source_type === selectedItem.type && entry.source_id === selectedItem.id;
    });
  };

  // Handle cell page cycling (for pagination)
  const handleCellPageCycle = (dateStr, totalPages, cellX, cellY, cellData) => {
    if (totalPages <= 1) return;

    // Update page
    setCellPages(prev => {
      const currentPage = prev[dateStr] || 1;
      const nextPage = currentPage >= totalPages ? 1 : currentPage + 1;
      return { ...prev, [dateStr]: nextPage };
    });

    // Trigger pulse animation (store full cell data for overlay rendering)
    setPulsedCell({ dateStr, x: cellX, y: cellY, cellData });
  };

  // RAF animation for pulse (only overlay re-renders, not main grid!)
  useEffect(() => {
    if (!pulsedCell) return;

    const duration = 80; // Fast
    const startTime = performance.now();

    const easeOutBack = (t) => {
      const c1 = 1.7;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    };

    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      if (progress < 1) {
        const pulseProgress = progress < 0.5 ? progress * 2 : (1 - progress) * 2;
        const easedProgress = easeOutBack(pulseProgress);
        const scale = 1 + (0.05 * easedProgress); // 5% instead of 15%
        setPulseScale(scale);
        requestAnimationFrame(animate);
      } else {
        setPulseScale(1);
        setPulsedCell(null);
      }
    };

    requestAnimationFrame(animate);
  }, [pulsedCell]);

  // Detect if tap hit a skill pill (returns entry info or null)
  const detectPillTap = (tapX, tapY, row, col) => {
    const cell = getCellFromIndices(row, col);
    if (!cell) return null;

    const dateStr = formatDate(cell.date);

    // Use filtered entries in worker mode (matches what's visually rendered)
    const visibleEntries = getVisibleEntries(dateStr);

    // Get current page entries
    const pillsPerPage = 3;
    const currentPage = cellPages[dateStr] || 1;
    const startIndex = (currentPage - 1) * pillsPerPage;
    const endIndex = startIndex + pillsPerPage;
    const entries = visibleEntries.slice(startIndex, endIndex);

    // Calculate cell position
    const cellX = col * (DAY_CELL_WIDTH + CELL_GAP);
    const cellY = 35 + row * (DAY_CELL_HEIGHT + CELL_GAP);

    // Check each pill
    for (let i = 0; i < entries.length; i++) {
      const pillHeight = 16;
      const pillWidth = DAY_CELL_WIDTH - 6;
      const pillX = cellX + 3;
      const pillY = cellY + 35 + (i * (pillHeight + 4));

      // Check if tap is within pill bounds
      if (
        tapX >= pillX &&
        tapX <= pillX + pillWidth &&
        tapY >= pillY &&
        tapY <= pillY + pillHeight
      ) {
        return {
          entry: entries[i],
          pillIndex: i,
          x: pillX,
          y: pillY
        };
      }
    }

    return null;
  };

  // Handle pagination tap from worklet (runs on JS thread)
  const handlePaginationTap = (row, col) => {
    const cell = getCellFromIndices(row, col);
    if (cell) {
      const dateStr = formatDate(cell.date);
      // Use filtered entries in worker mode so page count matches what's visible
      const entries = getVisibleEntries(dateStr);
      const totalPages = Math.ceil(entries.length / 3);

      // Calculate cell position for overlay
      const cellX = col * (DAY_CELL_WIDTH + CELL_GAP);
      const cellY = 35 + row * (DAY_CELL_HEIGHT + CELL_GAP);

      handleCellPageCycle(dateStr, totalPages, cellX, cellY, cell);
    }
  };

  // Helper functions for Set operations (run on JS thread)
  const clearTouchedCells = () => {
    touchedCellsInGesture.current.clear();
    gestureMode.current = null;
  };

  const processCellTouch = (cellKey, row, col) => {
    if (!touchedCellsInGesture.current.has(cellKey)) {
      touchedCellsInGesture.current.add(cellKey);

      // Get cell and format date on JS thread
      const cell = getCellFromIndices(row, col);
      if (!cell) return;

      const dateStr = formatDate(cell.date);

      // Determine mode on first cell touch
      if (gestureMode.current === null) {
        gestureMode.current = cellHasSkill(dateStr) ? 'remove' : 'add';
      }

      // Apply the mode consistently for entire gesture
      if (gestureMode.current === 'add') {
        handleCellTouch(row, col, false); // false = add only
      } else {
        handleCellTouch(row, col, true); // true = toggle (which removes if exists)
      }
    }
  };

  // Hit detection: convert x, y to cell coordinates (returns row, col indices)
  const getCellIndices = (x, y) => {
    'worklet';
    // Adjust for padding
    const localX = x - CALENDAR_PADDING;
    const localY = y - 35; // Header height

    if (localX < 0 || localY < 0) return null;

    // Calculate column (day of week)
    const col = Math.floor(localX / (DAY_CELL_WIDTH + CELL_GAP));
    if (col < 0 || col > 6) return null;

    // Calculate row (week)
    const row = Math.floor(localY / (DAY_CELL_HEIGHT + CELL_GAP));
    if (row < 0 || row >= grid.length) return null;

    // Return indices only (shareable)
    return { row, col };
  };

  // Format date as YYYY-MM-DD (runs on JS thread)
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Get cell data from indices (runs on JS thread)
  const getCellFromIndices = (row, col) => {
    const dayData = grid[row]?.[col];
    if (!dayData || !dayData.day) return null;
    return dayData;
  };

  // Filter entries for worker mode:
  // - Always show (full opacity) pills where THIS worker is already assigned,
  //   even if the worker's skill list has changed since assignment
  // - Show (dim) pills with no worker if skill is currently in worker's list (assignable)
  const getVisibleEntries = (dateStr) => {
    return scheduleEntries[dateStr] || [];
  };

  // Assign or toggle selected worker on a calendar pill (worker-selection mode)
  const handleWorkerPillAssignment = async (entryId, currentWorkerId) => {
    try {
      if (currentWorkerId === selectedWorker.id) {
        await ScheduleDB.removeWorkerFromEntry(entryId);
      } else {
        await ScheduleDB.assignWorkerToEntry(entryId, selectedWorker.id);
      }
      if (onWorkerChange) onWorkerChange();
    } catch (error) {
      console.error('Error assigning worker from calendar pill tap:', error);
    }
  };

  // Handle cell touch (runs on JS thread)
  const handleCellTouch = (row, col, shouldRemove = false) => {
    if (!selectedItem) return;

    const cell = getCellFromIndices(row, col);
    if (!cell) return;

    const dateStr = formatDate(cell.date);
    lastTouchedCell.current = dateStr;

    if (onCellTouch) {
      onCellTouch(dateStr, shouldRemove);
    }
  };

  // Handle all tap logic (pill, painting, pagination)
  const handleTapLogic = (tapX, tapY, row, col) => {
    // Worker selection mode: tap visible pill → assign/toggle worker; empty tap → paginate
    if (selectedWorker) {
      const pillHit = detectPillTap(tapX, tapY, row, col);
      if (pillHit) {
        handleWorkerPillAssignment(pillHit.entry.id, pillHit.entry.worker_id);
      } else {
        handlePaginationTap(row, col);
      }
      return;
    }

    const pillHit = detectPillTap(tapX, tapY, row, col);

    if (pillHit) {
      // Pill was tapped
      const { entry, pillIndex, x, y } = pillHit;

      if (selectedItem) {
        // BottomCard item selected → painting mode ONLY (no highlight)
        const cell = getCellFromIndices(row, col);
        if (cell) {
          const dateStr = formatDate(cell.date);
          // For role type: tapping the same role pill removes it
          const isSameItem = selectedItem.type === 'role'
            ? entry.role_id === selectedItem.id
            : (entry.source_type === selectedItem.type && entry.source_id === selectedItem.id);

          if (isSameItem && selectedItem.type === 'role') {
            if (onCellTouch) {
              onCellTouch(entry.date, true); // shouldRemove = true
            }
          } else {
            const shouldRemove = cellHasSkill(dateStr);
            handleCellTouch(row, col, shouldRemove);
          }
        }
      } else {
        // No skill selected (app in default state) → highlight for worker assignment
        // Toggle highlight
        if (highlightedPill?.entryId === entry.id) {
          onHighlightPill(null);
        } else {
          onHighlightPill({
            entryId: entry.id,
            roleId: entry.role_id,
            roleName: entry.role_name,
            roleColorSlot: entry.color_slot,
            roleIconSlot: entry.icon_slot,
            workerId: entry.worker_id || null,
            workerName: entry.worker_name || null,
            workerColorSlot: entry.worker_color_slot || null,
            workerIconSlot: entry.worker_icon_slot || null,
            x,
            y,
            pillIndex
          });
        }
      }
    } else {
      // No pill hit → dehighlight and handle other logic
      onHighlightPill(null);

      if (selectedItem) {
        // Item selected → paint with intelligent toggle
        const cell = getCellFromIndices(row, col);
        if (cell) {
          const dateStr = formatDate(cell.date);
          const shouldRemove = cellHasSkill(dateStr);
          handleCellTouch(row, col, shouldRemove);
        }
      } else {
        // No skill selected → pagination
        handlePaginationTap(row, col);
      }
    }
  };

  // Handle long press on pill (remove worker assignment)
  const handleLongPress = async (tapX, tapY, row, col) => {
    const pillHit = detectPillTap(tapX, tapY, row, col);

    if (pillHit) {
      const { entry } = pillHit;

      // Only remove worker if one is assigned
      if (entry.worker_id) {
        try {
          await ScheduleDB.removeWorkerFromEntry(entry.id);

          // Clear highlight after removing worker
          onHighlightPill(null);

          // Trigger refresh to update the UI immediately
          if (onWorkerChange) {
            onWorkerChange();
          }
        } catch (error) {
          console.error('Error removing worker from pill:', error);
        }
      }
    }
  };

  // Tap gesture - delegates to handleTapLogic
  const tapGesture = Gesture.Tap()
    .onEnd((e) => {
      'worklet';
      const indices = getCellIndices(e.x, e.y);
      if (indices) {
        runOnJS(handleTapLogic)(e.x, e.y, indices.row, indices.col);
      }
    });

  // Long press gesture - removes worker from pill
  const longPressGesture = Gesture.LongPress()
    .minDuration(500) // 500ms hold to trigger
    .onStart((e) => {
      'worklet';
      const indices = getCellIndices(e.x, e.y);
      if (indices) {
        runOnJS(handleLongPress)(e.x, e.y, indices.row, indices.col);
      }
    });

  // Horizontal pan gesture for drag selection
  const panGesture = Gesture.Pan()
    .enabled(!!selectedItem)
    .activeOffsetX([-5, 5])  // Activate after 5px horizontal movement
    .failOffsetY([-20, 20])  // Fail if vertical movement exceeds 20px
    .onBegin(() => {
      'worklet';
      // Clear touched cells set at the start of a new gesture
      runOnJS(clearTouchedCells)();
    })
    .onUpdate((e) => {
      'worklet';
      const indices = getCellIndices(e.x, e.y);
      if (indices) {
        const key = `${indices.row}-${indices.col}`;
        // Pass only primitive values (row, col) to JS thread
        // Date formatting happens on JS thread
        runOnJS(processCellTouch)(key, indices.row, indices.col);
      }
    })
    .onEnd(() => {
      'worklet';
      lastTouchedCell.current = null;
      runOnJS(clearTouchedCells)();
    });

  // Combine all gestures (long press takes priority, then tap, then pan)
  const gesture = Gesture.Race(longPressGesture, tapGesture, panGesture);

  // Font configuration for Skia text
  const dayFont = matchFont({
    fontFamily: 'System',
    fontSize: 13, // 16 * 0.9 * 0.9 = 12.96 (-19% összesen)
    fontWeight: '600',
  });

  const headerFont = matchFont({
    fontFamily: 'System',
    fontSize: 13,
    fontWeight: '600',
  });

  const pillFont = matchFont({
    fontFamily: 'System',
    fontSize: 9,
    fontWeight: '500',
  });

  const pageIndicatorFont = matchFont({
    fontFamily: 'System',
    fontSize: 8, // 10% smaller than pillFont (9 * 0.9 = 8.1)
    fontWeight: '500',
  });

  const dayHeaders = ['H', 'K', 'Sze', 'Cs', 'P', 'Szo', 'V'];

  // Helper to truncate text to fit in pill
  const truncateText = (text, maxWidth) => {
    if (!text) return '';

    // Measure full text
    const fullWidth = pillFont.measureText(text).width;
    if (fullWidth <= maxWidth) return text;

    // Progressively remove characters until it fits
    let truncated = text;
    const ellipsis = '...';
    const ellipsisWidth = pillFont.measureText(ellipsis).width;

    while (truncated.length > 0) {
      truncated = truncated.slice(0, -1);
      const testWidth = pillFont.measureText(truncated + ellipsis).width;
      if (testWidth <= maxWidth) {
        return truncated + ellipsis;
      }
    }

    return ellipsis;
  };

  // Static key: Canvas NEVER remounts (re-renders in place when props change).
  // Remounting caused 1-2 second blank flash after DB queries completed.
  // React Native Skia correctly re-renders on prop changes without a key change.
  const canvasKey = 'calendar-canvas'; // truly static: never remounts on month/entry changes

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.container}>
        <Canvas ref={canvasRef} key={canvasKey} style={{ width: CALENDAR_WIDTH, height: canvasHeight, alignSelf: 'center' }}>
        {/* Day headers */}
        {dayHeaders.map((day, index) => {
          const cellX = index * (DAY_CELL_WIDTH + CELL_GAP);
          const y = 20;

          // Center text horizontally in cell (same as day numbers)
          const textWidth = day.length <= 2 ? 12 : 20; // Approximate width
          const x = cellX + (DAY_CELL_WIDTH / 2) - (textWidth / 2);

          // Vasárnap (index 6) piros színnel
          const isSunday = index === 6;

          return (
            <SkiaText
              key={`header-${index}`}
              x={x}
              y={y}
              text={day}
              font={headerFont}
              color={isSunday ? COLORS.error : COLORS.textSecondary}
            />
          );
        })}

        {/* Calendar grid */}
        {grid.map((week, weekIndex) => (
          <Group key={`week-${weekIndex}`}>
            {week.map((dayData, dayIndex) => {
              // Skip empty cells (previous/next month days)
              if (!dayData.day) return null;

              const x = dayIndex * (DAY_CELL_WIDTH + CELL_GAP);
              const y = 35 + weekIndex * (DAY_CELL_HEIGHT + CELL_GAP); // 35 = header height

              // Day number position (horizontally centered)
              const dayStr = dayData.day.toString();
              const textWidth = dayStr.length === 1 ? 8 : 16; // Approximate width
              const textX = x + (DAY_CELL_WIDTH / 2) - (textWidth / 2);
              const textY = y + 22;

              // Today indicator circle (top-right corner)
              const circleSize = 24;
              const circleX = x + DAY_CELL_WIDTH - circleSize - 8;
              const circleY = y + 8 + circleSize / 2;

              // Vasárnap (JavaScript getDay() === 0) vagy magyar munkaszüneti nap
              const isSunday = dayData.date.getDay() === 0;
              const isHoliday = isHungarianHoliday(dayData.date);
              const isRedDay = isSunday || isHoliday;

              // No animation in main grid - overlay handles it!
              const dateStr = formatDate(dayData.date);

              // Precompute entries BEFORE JSX - IIFE inside Canvas causes Skia reconciliation issues
              // where the Canvas doesn't visually update even when React re-renders with new props.
              // In worker mode, filter to only show unassigned pills matching worker's skills.
              const visibleEntries = getVisibleEntries(dateStr);
              const pillsPerPage = 3;
              const totalPages = Math.ceil(visibleEntries.length / pillsPerPage);
              const currentPage = cellPages[dateStr] || 1;
              const startIndex = (currentPage - 1) * pillsPerPage;
              const endIndex = startIndex + pillsPerPage;
              const entries = visibleEntries.slice(startIndex, endIndex);

              return (
                <Group key={`day-${weekIndex}-${dayIndex}`}>
                  {/* Card border (0.2px) */}
                  <RoundedRect
                    x={x}
                    y={y}
                    width={DAY_CELL_WIDTH}
                    height={DAY_CELL_HEIGHT}
                    r={8}
                    color={COLORS.textSecondary}
                  />
                  {/* Card background */}
                  <RoundedRect
                    x={x + 0.2}
                    y={y + 0.2}
                    width={DAY_CELL_WIDTH - 0.4}
                    height={DAY_CELL_HEIGHT - 0.4}
                    r={7.8}
                    color="#FFFFFF"
                  />

                  {/* Day number */}
                  <SkiaText
                    x={textX}
                    y={textY}
                    text={dayData.day.toString()}
                    font={dayFont}
                    color={isRedDay ? COLORS.error : COLORS.text}
                  />

                  {/* Skill pills */}
                  {entries.map((entry, entryIndex) => {
                    const pillHeight = 16;
                    const pillWidth = DAY_CELL_WIDTH - 6;
                    const pillX = x + 3;
                    const pillY = y + 35 + (entryIndex * (pillHeight + 4));

                    const skillColor = getColorForSlot(entry.color_slot);

                    const maxTextWidth = pillWidth - 6;
                    const roleName = entry.role_name || '';
                    const displayName = truncateText(roleName, maxTextWidth);

                    const pillTextWidth = pillFont.measureText(displayName).width;
                    const pillTextX = pillX + (pillWidth / 2) - (pillTextWidth / 2);
                    const pillTextY = pillY + 11;

                    const hasWorker = entry.worker_id !== null && entry.worker_id !== undefined;
                    // Worker mode: assigned to THIS worker=full, assignable (droppable)=semi-transparent, others hidden by getVisibleEntries
                    // Normal mode: full if any worker assigned, dim if none
                    const pillOpacity = selectedWorker
                      ? (entry.worker_id === selectedWorker.id ? 1.0 : 0.35)
                      : (hasWorker ? 1.0 : 0.5);

                    return (
                      <Group key={`pill-${dateStr}-${entry.role_id}-${entryIndex}`} opacity={pillOpacity}>
                        <RoundedRect
                          x={pillX}
                          y={pillY}
                          width={pillWidth}
                          height={pillHeight}
                          r={8}
                          color={skillColor}
                        />
                        <SkiaText
                          x={pillTextX}
                          y={pillTextY}
                          text={displayName}
                          font={pillFont}
                          color="#FFFFFF"
                        />
                      </Group>
                    );
                  })}

                  {/* Page indicator (only if multiple pages) */}
                  {totalPages > 1 && (
                    <Group key={`page-indicator-${dateStr}`}>
                      <RoundedRect
                        x={x + (DAY_CELL_WIDTH / 2) - (19 / 2)}
                        y={y + DAY_CELL_HEIGHT - 13}
                        width={19}
                        height={11}
                        r={5.5}
                        color="#000000"
                        opacity={0.5}
                      />
                      <SkiaText
                        x={x + (DAY_CELL_WIDTH / 2) - 7}
                        y={y + DAY_CELL_HEIGHT - 5}
                        text={`${currentPage}/${totalPages}`}
                        font={pageIndicatorFont}
                        color="#FFFFFF"
                      />
                    </Group>
                  )}

                  {/* Today indicator - black circle */}
                  {dayData.isToday && (
                    <Circle
                      cx={circleX}
                      cy={circleY}
                      r={circleSize / 2}
                      color="#000000"
                    />
                  )}
                </Group>
              );
            })}
          </Group>
        ))}
      </Canvas>

        {/* Snapshot overlay: freezes next month's content over the old month during carousel snap.
            backgroundColor: opaque so M's content cannot show through transparent cell gaps.
            Image height uses snapshot's natural height to avoid vertical stretching when months have different row counts. */}
        {snapshotOverlay && (
          <Canvas
            style={{
              position: 'absolute',
              width: CALENDAR_WIDTH,
              height: canvasHeight,
              alignSelf: 'center',
              pointerEvents: 'none',
              backgroundColor: '#F5F5F5',
            }}
          >
            <SkiaImage image={snapshotOverlay} x={0} y={0} width={CALENDAR_WIDTH} height={snapshotOverlay.height()} />
          </Canvas>
        )}

        {/* Pulse animation overlay - renders full cell content */}
        {pulsedCell && pulsedCell.cellData && (() => {
          const { x, y, cellData, dateStr } = pulsedCell;
          const dayData = cellData;

          // Day number position
          const dayStr = dayData.day.toString();
          const textWidth = dayStr.length === 1 ? 8 : 16;
          const textX = x + (DAY_CELL_WIDTH / 2) - (textWidth / 2);
          const textY = y + 22;

          // Check if today and holiday
          const isSunday = dayData.date.getDay() === 0;
          const isHoliday = isHungarianHoliday(dayData.date);
          const isRedDay = isSunday || isHoliday;

          // Get entries for this cell (apply same worker filter as main canvas)
          const visibleEntries = getVisibleEntries(dateStr);
          const pillsPerPage = 3;
          const totalPages = Math.ceil(visibleEntries.length / pillsPerPage);
          const currentPage = cellPages[dateStr] || 1;
          const startIndex = (currentPage - 1) * pillsPerPage;
          const endIndex = startIndex + pillsPerPage;
          const entries = visibleEntries.slice(startIndex, endIndex);

          return (
            <Canvas
              style={{
                position: 'absolute',
                width: CALENDAR_WIDTH,
                height: canvasHeight,
                alignSelf: 'center',
                pointerEvents: 'none',
              }}
            >
              <Group
                transform={[
                  { translateX: x + DAY_CELL_WIDTH / 2 },
                  { translateY: y + DAY_CELL_HEIGHT / 2 },
                  { scale: pulseScale },
                  { translateX: -(x + DAY_CELL_WIDTH / 2) },
                  { translateY: -(y + DAY_CELL_HEIGHT / 2) },
                ]}
              >
                {/* Card border */}
                <RoundedRect
                  x={x}
                  y={y}
                  width={DAY_CELL_WIDTH}
                  height={DAY_CELL_HEIGHT}
                  r={8}
                  color={COLORS.textSecondary}
                />
                {/* Card background */}
                <RoundedRect
                  x={x + 0.2}
                  y={y + 0.2}
                  width={DAY_CELL_WIDTH - 0.4}
                  height={DAY_CELL_HEIGHT - 0.4}
                  r={7.8}
                  color="#FFFFFF"
                />

                {/* Day number */}
                <SkiaText
                  x={textX}
                  y={textY}
                  text={dayData.day.toString()}
                  font={dayFont}
                  color={isRedDay ? COLORS.error : COLORS.text}
                />

                {/* Skill pills */}
                {entries.map((entry, entryIndex) => {
                  const pillHeight = 16;
                  const pillWidth = DAY_CELL_WIDTH - 6;
                  const pillX = x + 3;
                  const pillY = y + 35 + (entryIndex * (pillHeight + 4));

                  const skillColor = getColorForSlot(entry.color_slot);
                  const maxTextWidth = pillWidth - 6;
                  const roleName = entry.role_name || '';
                  const displayName = truncateText(roleName, maxTextWidth);

                  const textWidth = pillFont.measureText(displayName).width;
                  const textX = pillX + (pillWidth / 2) - (textWidth / 2);
                  const textY = pillY + 11;

                  // Pill opacity: worker mode → assigned to THIS worker=full, assignable=semi-transparent, others hidden by getVisibleEntries
                  // Normal mode: full if any worker assigned, dim if none
                  const hasWorker = entry.worker_id !== null && entry.worker_id !== undefined;
                  const pillOpacity = selectedWorker
                    ? (entry.worker_id === selectedWorker.id ? 1.0 : 0.35)
                    : (hasWorker ? 1.0 : 0.5);

                  return (
                    <Group key={`overlay-pill-${entry.role_id}-${entryIndex}`} opacity={pillOpacity}>
                      <RoundedRect
                        x={pillX}
                        y={pillY}
                        width={pillWidth}
                        height={pillHeight}
                        r={8}
                        color={skillColor}
                      />
                      <SkiaText
                        x={textX}
                        y={textY}
                        text={displayName}
                        font={pillFont}
                        color="#FFFFFF"
                      />
                    </Group>
                  );
                })}

                {/* Page indicator - 20% smaller, centered */}
                {totalPages > 1 && (
                  <Group>
                    <RoundedRect
                      x={x + (DAY_CELL_WIDTH / 2) - (19 / 2)}
                      y={y + DAY_CELL_HEIGHT - 13}
                      width={19}
                      height={11}
                      r={5.5}
                      color="#000000"
                      opacity={0.5}
                    />
                    <SkiaText
                      x={x + (DAY_CELL_WIDTH / 2) - 7}
                      y={y + DAY_CELL_HEIGHT - 5}
                      text={`${currentPage}/${totalPages}`}
                      font={pageIndicatorFont}
                      color="#FFFFFF"
                    />
                  </Group>
                )}

                {/* Today indicator */}
                {dayData.isToday && (
                  <Circle
                    cx={x + DAY_CELL_WIDTH - 32}
                    cy={y + 8 + 12}
                    r={12}
                    color="#000000"
                  />
                )}
              </Group>
            </Canvas>
          );
        })()}

        {/* Highlighted pill overlay - 1.3x scale (no animation, instant) */}
        {highlightedPill && (() => {
          const { x, y, roleName, roleColorSlot, workerId } = highlightedPill;
          const pillHeight = 16;
          const pillWidth = DAY_CELL_WIDTH - 6;
          const centerX = x + pillWidth / 2;
          const centerY = y + pillHeight / 2;

          const skillColor = getColorForSlot(roleColorSlot);
          const maxTextWidth = pillWidth - 6;
          const displayName = truncateText(roleName || '', maxTextWidth);
          const textWidth = pillFont.measureText(displayName).width;
          const textX = x + (pillWidth / 2) - (textWidth / 2);
          const textY = y + 11;

          // Opacity based on worker assignment
          const pillOpacity = workerId ? 1.0 : 0.5;

          return (
            <Canvas
              style={{
                position: 'absolute',
                width: CALENDAR_WIDTH,
                height: canvasHeight,
                alignSelf: 'center',
                pointerEvents: 'none',
              }}
            >
              <Group
                transform={[
                  { translateX: centerX },
                  { translateY: centerY },
                  { scale: 1.3 }, // Static scale (no animation, instant 1.3x)
                  { translateX: -centerX },
                  { translateY: -centerY },
                ]}
              >
                {/* White background to cover the main Canvas pill (prevents double pill effect) */}
                <RoundedRect
                  x={x}
                  y={y}
                  width={pillWidth}
                  height={pillHeight}
                  r={8}
                  color="#FFFFFF"
                />
                {/* Pill background */}
                <RoundedRect
                  x={x}
                  y={y}
                  width={pillWidth}
                  height={pillHeight}
                  r={8}
                  color={skillColor}
                  opacity={pillOpacity}
                />
                {/* Pill text */}
                <SkiaText
                  x={textX}
                  y={textY}
                  text={displayName}
                  font={pillFont}
                  color="#FFFFFF"
                  opacity={pillOpacity}
                />
              </Group>
            </Canvas>
          );
        })()}

      </View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 0,
    backgroundColor: 'transparent',
    alignItems: 'center',
  },
});

export default SkiaCalendarGrid;
