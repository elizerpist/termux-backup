import React, { useState, useRef, useEffect } from 'react';
import { View, Text, Image, StyleSheet, Dimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Canvas, Group, RoundedRect, Rect, Text as SkiaText, matchFont, Circle, LinearGradient as SkiaLinearGradient, vec, useCanvasRef, Image as SkiaImage, useClockValue, useComputedValue, useValue } from '@shopify/react-native-skia';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle } from 'react-native-reanimated';
import { getCalendarGrid } from '../utils/carouselBuffer';
import { isHungarianHoliday } from '../utils/hungarianHolidays';
import { getRoleGradientForSlot, getSkillGradientForSlot, getShiftGradientForSlot, getRoleColorForSlot } from '../utils/slotManager';
import { workerColorA } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';
import { ScheduleDB } from '../database/ScheduleDB';
import { DayColumnDB } from '../database/DayColumnDB';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const CALENDAR_PADDING = 4;
const CALENDAR_WIDTH = SCREEN_WIDTH - (CALENDAR_PADDING * 2);
const CELL_GAP = 3; // Gap between cells
const DAY_CELL_WIDTH = (CALENDAR_WIDTH - (CELL_GAP * 6)) / 7; // 6 gaps for 7 cells

// Route pill to the correct gradient based on entry source type.
// Returns [colorA, colorB] for use with SkiaLinearGradient.
const getPillGradient = (entry) => {
  if (entry.parent_shift_id) {
    return getShiftGradientForSlot(entry.groupColorSlot ?? entry.color_slot ?? 0);
  }
  if (entry.source_type === 'skill' && entry.source_id) {
    return getSkillGradientForSlot(
      entry.groupColorSlot ?? entry.skill_color_slot ?? entry.color_slot ?? 0
    );
  }
  return getRoleGradientForSlot(entry.color_slot ?? 0);
};

// DAY_CELL_HEIGHT is computed inside the component (needs useSafeAreaInsets)

const SkiaCalendarGrid = ({ month, year, scheduleEntries = {}, selectedSkill: selectedItem, selectedWorker, onCellTouch, highlightedPill, onHighlightPill, onSelectItem, onWorkerChange, onSkillDrop, calendarDropCallbackRef, slideRef, snapshotOverlay, availabilityMap, onAvailabilityDrop, isMicro, microProgressSV, onDayLongPress, calendarMode = 'shift', layoutRefreshKey = 0 }) => {
  const insets = useSafeAreaInsets();

  // Normal mode: canvas bottom = bottom card top  (SCREEN_HEIGHT - 252 - insets.bottom) / 6
  // Micro mode:  canvas fills to screen bottom     (SCREEN_HEIGHT - 180) / 6
  const normalCellHeight = Math.max(72, Math.floor((SCREEN_HEIGHT - 252 - insets.bottom) / 6));
  const microCellHeight  = Math.max(72, Math.floor((SCREEN_HEIGHT - 180) / 6));

  // Plain JS snap value — used for hit detection (accurate at rest; tiny error during 300ms transition)
  const DAY_CELL_HEIGHT = isMicro ? microCellHeight : normalCellHeight;

  const grid = getCalendarGrid(month, year);

  // Max canvas height (micro = largest) — Canvas is always rendered at this fixed height.
  // An Animated.View wrapper clips it to the current animated height (overflow: hidden).
  const microCanvasHeight = 35 + (grid.length * microCellHeight) + ((grid.length - 1) * CELL_GAP);

  // Cell dimensions snap with isMicro. Animated.View container clips canvas smoothly.
  // rowCount extracted as primitive — avoids Date objects (in grid cells) entering Reanimated worklet closure.
  const rowCount = grid.length;

  // Container clips canvas to animated height (Reanimated SV from App.js drives p 0→1)
  const animatedContainerStyle = useAnimatedStyle(() => {
    'worklet';
    const p = microProgressSV ? microProgressSV.value : 0;
    const h = 35 + rowCount * (normalCellHeight + p * (microCellHeight - normalCellHeight)) + (rowCount - 1) * CELL_GAP;
    return { height: h, overflow: 'hidden' };
  });

  // Hit-detection ref — snaps with isMicro
  const currentCellHeightRef = useRef(DAY_CELL_HEIGHT);
  useEffect(() => { currentCellHeightRef.current = DAY_CELL_HEIGHT; }, [DAY_CELL_HEIGHT]);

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

  // Shift-mode preview card state: shows bar chart when pill is tapped
  const [previewPill, setPreviewPill] = useState(null); // { dateStr, row, shiftName, entries }
  // Saved column layout for preview card (loaded from DB when previewPill opens)
  const [previewColumns, setPreviewColumns] = useState(null);
  const previewColumnsRef = useRef(null); // stable ref for drop callback
  const previewPillRef = useRef(null);    // stable ref for drop callback
  const previewCardViewRef = useRef(null);
  const previewCardScreenPos = useRef(null); // { pageX, pageY, width, nCols }
  const scheduleEntriesRef = useRef(scheduleEntries);
  const [highlightedCircleIdx, setHighlightedCircleIdx] = useState(null);

  // Pills per page: 2 in shift mode (non-micro) to leave room; 3 in micro or other modes
  const pillsPerPage = (calendarMode === 'shift' && !isMicro) ? 2 : 3;

  // Pulse animation state (overlay approach)
  const [pulsedCell, setPulsedCell] = useState(null); // { dateStr, x, y }
  const [pulseScale, setPulseScale] = useState(1);

  // Today circle animated gradient (UI-thread via Skia values — no React re-renders)
  let todayRawX = null;
  for (let wi = 0; wi < grid.length; wi++) {
    for (let di = 0; di < grid[wi].length; di++) {
      if (grid[wi][di]?.isToday) {
        todayRawX = di * (DAY_CELL_WIDTH + CELL_GAP) + DAY_CELL_WIDTH / 2;
        break;
      }
    }
    if (todayRawX !== null) break;
  }
  const todayCircleXSV = useValue(todayRawX ?? 0);
  useEffect(() => { todayCircleXSV.current = todayRawX ?? 0; }, [todayRawX]);
  const todayClock = useClockValue();
  const todayGradStart = useComputedValue(() => {
    const cx = todayCircleXSV.current;
    const t = (todayClock.current % 16000) / 16000;
    const p = t * 2 * Math.PI;
    const d = p - 0.42 * Math.sin(2 * (p + Math.PI / 4));
    const a = Math.PI / 4 + d;
    return vec(cx - Math.cos(a) * 12, 19 - Math.sin(a) * 12);
  }, [todayClock, todayCircleXSV]);
  const todayGradEnd = useComputedValue(() => {
    const cx = todayCircleXSV.current;
    const t = (todayClock.current % 16000) / 16000;
    const p = t * 2 * Math.PI;
    const d = p - 0.42 * Math.sin(2 * (p + Math.PI / 4));
    const a = Math.PI / 4 + d;
    return vec(cx + Math.cos(a) * 12, 19 + Math.sin(a) * 12);
  }, [todayClock, todayCircleXSV]);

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
        const row = Math.floor(localY / (currentCellHeightRef.current + CELL_GAP));

        console.log('SkiaCalendarGrid: Cell indices', row, col);

        if (col < 0 || col > 6 || row < 0 || row >= grid.length) {
          console.log('SkiaCalendarGrid: Cell indices out of bounds');
          return;
        }

        if (item.type === 'availability') {
          // Availability circle drop: set/toggle worker availability for this date
          const cell = getCellFromIndices(row, col);
          if (!cell) return;
          const dateStr = formatDate(cell.date);
          if (onAvailabilityDrop) onAvailabilityDrop(dateStr, item.availabilityType);
          return;
        }

        if (item.type === 'worker') {
          // First check: fast-deploy circle hit in preview card
          const cardPos = previewCardScreenPos.current;
          const pillInfo = previewPillRef.current;
          const colsData = previewColumnsRef.current;
          if (cardPos && pillInfo && colsData && colsData.length) {
            // 1 circle per bar
            const nCols = colsData.length;
            const totalContent = cardPos.width - 20; // paddingHorizontal: 10*2
            const colW = (totalContent - (nCols - 1) * 4) / nCols;
            // circle center Y: paddingTop(8)+BAR_H(108)+marginTop(8)+CIRCLE_R(11) = 135
            const circleCenterY = cardPos.pageY + 135;
            const HIT_R = 22;
            for (let ci = 0; ci < nCols; ci++) {
              const circleCenterX = cardPos.pageX + 10 + ci * (colW + 4) + colW / 2;
              const dx = x - circleCenterX;
              const dy = y - circleCenterY;
              if (dx * dx + dy * dy <= HIT_R * HIT_R) {
                const bar = colsData[ci];
                const colIds = new Set((bar?.subCols || []).flatMap(sc => sc.flatMap(seg => (seg.entries || []).map(e => e.id))));
                const dateEntries = scheduleEntriesRef.current[pillInfo.dateStr] || [];
                const colEntries = dateEntries.filter(e => colIds.has(e.id));
                if (colEntries.length) {
                  Promise.all(colEntries.map(e => ScheduleDB.assignWorkerToEntry(e.id, item.id)))
                    .then(() => {
                      if (onWorkerChange) onWorkerChange();
                      setHighlightedCircleIdx(ci);
                      setTimeout(() => setHighlightedCircleIdx(null), 800);
                    })
                    .catch(err => console.error('SkiaCalendarGrid: Fast-deploy drop error', err));
                }
                return;
              }
            }
          }

          // Fallback: cell-level worker drop
          const cell = getCellFromIndices(row, col);
          if (!cell) {
            console.log('SkiaCalendarGrid: Worker drop → no cell');
            return;
          }
          const dateStr = formatDate(cell.date);
          const cellEntries = scheduleEntriesRef.current[dateStr] || [];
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
  }, [calendarDropCallbackRef, onSkillDrop, onWorkerChange, onAvailabilityDrop, grid]);

  // Auto-reset pages when pills are added/removed or calendarMode changes
  useEffect(() => {
    setCellPages(prev => {
      const newPages = { ...prev };
      let hasChanges = false;

      Object.keys(newPages).forEach(dateStr => {
        const items = getDisplayItems(dateStr);
        const totalPages = Math.ceil(items.length / pillsPerPage);
        const currentPage = newPages[dateStr];

        // Reset to page 1 if current page exceeds total pages
        if (currentPage > totalPages) {
          newPages[dateStr] = totalPages > 0 ? 1 : undefined;
          hasChanges = true;
        }
      });

      return hasChanges ? newPages : prev;
    });
  }, [scheduleEntries, calendarMode]);

  // Reset all cell pages to 1 when selected worker changes
  // (prevents stale page index showing empty page when worker filter reduces visible entries)
  useEffect(() => {
    setCellPages({});
  }, [selectedWorker?.id]);

  // Clear shift-mode preview card when mode changes or item selected
  useEffect(() => { setPreviewPill(null); }, [calendarMode]);
  useEffect(() => { if (selectedItem) setPreviewPill(null); }, [selectedItem]);

  // Keep stable refs in sync for drop callback
  useEffect(() => { previewColumnsRef.current = previewColumns; }, [previewColumns]);
  useEffect(() => { previewPillRef.current = previewPill; }, [previewPill]);
  useEffect(() => { scheduleEntriesRef.current = scheduleEntries; }, [scheduleEntries]);

  // When entries change: refresh preview columns.
  // Structural change (role added/removed from group) → recompute bars from scratch.
  // Worker-only change → update worker fields in existing bars (preserves column order).
  useEffect(() => {
    if (!previewPill || calendarMode !== 'shift') return;
    const freshAll = scheduleEntries[previewPill.dateStr] || [];
    if (!freshAll.length) return;
    const groupKey = previewPill.groupKey;

    // Re-filter using current groupKey so new members are included
    let freshFiltered;
    if (groupKey?.startsWith('shift_parent:')) {
      const sid = parseInt(groupKey.slice('shift_parent:'.length));
      freshFiltered = freshAll.filter(e => e.parent_shift_id === sid);
    } else if (groupKey?.startsWith('role:')) {
      const rid = parseInt(groupKey.slice('role:'.length));
      freshFiltered = freshAll.filter(e => e.id === rid);
    } else if (groupKey) {
      const ci = groupKey.indexOf(':');
      const sType = groupKey.slice(0, ci);
      const sId = parseInt(groupKey.slice(ci + 1));
      freshFiltered = freshAll.filter(e => e.source_type === sType && e.source_id === sId && !e.parent_shift_id);
    } else {
      freshFiltered = freshAll;
    }

    // Detect structural change: different set of entry IDs
    const prevIds = new Set((previewPill.entries || []).map(e => e.id));
    const freshIds = new Set(freshFiltered.map(e => e.id));
    const structural = prevIds.size !== freshIds.size || [...freshIds].some(id => !prevIds.has(id));

    if (structural) {
      // Recompute bars with new member set (DB column order will reload when modal closes)
      const newBars = computePreviewBars(freshFiltered);
      setPreviewColumns(newBars.length ? newBars : null);
    } else {
      // Only worker assignments changed — update entries in-place, preserve column order
      const entryMap = new Map(freshAll.map(e => [e.id, e]));
      setPreviewColumns(prev => {
        if (!prev) return null;
        return prev.map(bar => ({
          ...bar,
          subCols: bar.subCols.map(subCol =>
            subCol.map(seg => ({
              ...seg,
              entries: seg.entries.map(e => entryMap.get(e.id) || e),
            }))
          ),
        }));
      });
    }
  }, [scheduleEntries, previewPill?.dateStr, previewPill?.groupKey]);

  // Load saved column layout when preview card opens or layoutRefreshKey changes.
  // Skill bars: always computed (group by source_id → 1 bar with sub-cols).
  // Standalone bars: use DB-saved column arrangement (respects user's DayBreakdownModal layout),
  //                  falls back to computed overlap packing if no DB data.
  useEffect(() => {
    if (!previewPill || calendarMode !== 'shift') {
      setPreviewColumns(null);
      previewCardScreenPos.current = null;
      return;
    }
    const dateStr = previewPill.dateStr;
    // Use pre-filtered entries stored at tap time — avoids stale-closure risk on scheduleEntries
    const filteredEntries = previewPill.entries || [];
    const computedBars = computePreviewBars(filteredEntries);
    const skillBars = computedBars.filter(b => b.isSkill);

    DayColumnDB.loadLayout(dateStr).then(dbLayout => {
      if (!dbLayout || !dbLayout.length) {
        setPreviewColumns(computedBars.length ? computedBars : null);
        return;
      }
      // entryMap built from filteredEntries only — DB columns for unrelated entries are skipped
      const entryMap = new Map(filteredEntries.map(e => [e.id, e]));
      const toMin = t => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };

      // Walk DB columns in saved order; place each bar at its DB position.
      // Skill columns (source_type==='skill'): insert the pre-computed skill bar on first encounter.
      // Standalone columns: one bar per DB column.
      const processedSkillKeys = new Set();
      const orderedBars = [];
      for (const dbCol of dbLayout) {
        const colEntries = (dbCol.entryIds || []).map(id => entryMap.get(id)).filter(Boolean);
        if (!colEntries.length) continue;
        const skillEntry = colEntries.find(e => e.source_type === 'skill' && e.source_id);
        if (skillEntry) {
          const skillKey = `skill:${skillEntry.source_id}`;
          if (!processedSkillKeys.has(skillKey)) {
            processedSkillKeys.add(skillKey);
            const skillBar = skillBars.find(b => b.key === skillKey);
            if (skillBar) orderedBars.push(skillBar);
          }
          // Subsequent DB cols for same skill are already sub-cols inside the bar → skip
        } else {
          const segs = colEntries
            .sort((a, b) => toMin(a.start_time) - toMin(b.start_time))
            .map(e => ({
              key: String(e.id), entries: [e],
              colorSlot: e.color_slot,
              name: e.role_name || e.shift_name || '',
              minStart: toMin(e.start_time),
              maxEnd: toMin(e.end_time),
            }));
          orderedBars.push({ key: `dbcol:${dbCol.entryIds[0]}`, name: '', isSkill: false, subCols: [segs] });
        }
      }
      // Safety net: any skill bar not present in DB layout (shouldn't happen)
      for (const bar of skillBars) {
        if (!processedSkillKeys.has(bar.key)) orderedBars.push(bar);
      }
      const finalBars = orderedBars.length ? orderedBars : computedBars;
      setPreviewColumns(finalBars.length ? finalBars : null);
    }).catch(() => {
      setPreviewColumns(computedBars.length ? computedBars : null);
    });
  }, [previewPill?.entryId, layoutRefreshKey]);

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
    // Role mode shows count indicator, not tappable pills
    if (calendarMode === 'role') return null;
    const cell = getCellFromIndices(row, col);
    if (!cell) return null;

    const dateStr = formatDate(cell.date);

    // Use display items (matches what's visually rendered, respects calendarMode)
    const displayItems = getDisplayItems(dateStr);

    // Get current page entries (pillsPerPage from outer scope)
    const currentPage = cellPages[dateStr] || 1;
    const startIndex = (currentPage - 1) * pillsPerPage;
    const endIndex = startIndex + pillsPerPage;
    const entries = displayItems.slice(startIndex, endIndex);

    // Calculate cell position
    const cellX = col * (DAY_CELL_WIDTH + CELL_GAP);
    const cellY = 35 + row * (currentCellHeightRef.current + CELL_GAP);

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
      // Use display items so page count matches what's visible
      const entries = getDisplayItems(dateStr);
      const totalPages = Math.ceil(entries.length / pillsPerPage);

      // Calculate cell position for overlay
      const cellX = col * (DAY_CELL_WIDTH + CELL_GAP);
      const cellY = 35 + row * (currentCellHeightRef.current + CELL_GAP);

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

    // Use animated cell height for accurate hit detection during micro transition
    const p = microProgressSV ? microProgressSV.value : (isMicro ? 1 : 0);
    const animCellH = normalCellHeight + p * (microCellHeight - normalCellHeight);

    // Calculate row (week)
    const row = Math.floor(localY / (animCellH + CELL_GAP));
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
  // Returns null for adjacent month cells — they are non-interactive
  const getCellFromIndices = (row, col) => {
    const dayData = grid[row]?.[col];
    if (!dayData || !dayData.day || dayData.isAdjacentMonth) return null;
    return dayData;
  };

  // Filter entries for worker mode:
  // - Always show (full opacity) pills where THIS worker is already assigned,
  //   even if the worker's skill list has changed since assignment
  const getVisibleEntries = (dateStr) => {
    return scheduleEntries[dateStr] || [];
  };

  // Returns display items for a date based on calendarMode:
  // - 'shift': one pill per shift drop (grouped by parent_shift_id), plus standalone skills/roles
  // - 'role'/'worker'/'event': return all entries (role pills)
  const getDisplayItems = (dateStr) => {
    const raw = getVisibleEntries(dateStr);
    if (calendarMode !== 'shift') {
      return raw.map(e => ({ ...e, display_name: e.role_name }));
    }
    const groupMap = new Map();
    for (const e of raw) {
      // Entries tagged with parent_shift_id → one pill for the whole shift
      if (e.parent_shift_id) {
        const key = `shift_parent:${e.parent_shift_id}`;
        if (!groupMap.has(key)) {
          groupMap.set(key, {
            ...e,
            display_name: e.parent_shift_name || e.shift_name || e.role_name,
            groupColorSlot: e.parent_shift_color_slot ?? e.color_slot,
            isGroup: true,
            total: 0, assigned: 0,
          });
        }
        const g = groupMap.get(key);
        g.total++;
        if (e.worker_id) g.assigned++;
      } else {
        // Standalone entry (not part of a shift drop, or dragged out of a shift box).
        // source_type='shift' without parent_shift_id means dragged out → show role_name, not shift_name.
        // Only skill source type gets a group pill (multiple roles share one pill per skill).
        // Timeslot/role standalone drops each become their own pill (keyed by entry id).
        const isGroup = e.source_type === 'skill' && e.source_id;
        const key = isGroup ? `${e.source_type}:${e.source_id}` : `role:${e.id}`;
        if (!groupMap.has(key)) {
          groupMap.set(key, {
            ...e,
            display_name: e.source_type === 'skill' ? (e.skill_name || e.role_name) : e.role_name,
            groupColorSlot: e.source_type === 'skill' ? (e.skill_color_slot ?? e.color_slot) : e.color_slot,
            isGroup: !!isGroup,
            total: 0, assigned: 0,
          });
        }
        const g = groupMap.get(key);
        g.total++;
        if (e.worker_id) g.assigned++;
      }
    }
    return [...groupMap.values()];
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
  // Worker view mode: tapping does NOT assign workers — only drag-drop assigns.
  // Worker filter is purely visual (pill opacity) set by worker tap in BottomCard.
  const handleTapLogic = (tapX, tapY, row, col) => {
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
      } else if (calendarMode === 'shift') {
        // Shift mode: toggle preview card instead of HeaderCard highlight
        const cell = getCellFromIndices(row, col);
        if (!cell) return;
        const dateStr = formatDate(cell.date);
        // Compute group key — must mirror getDisplayItems key logic exactly
        const pillGroupKey = entry.parent_shift_id
          ? `shift_parent:${entry.parent_shift_id}`
          : (entry.source_type === 'skill' && entry.source_id)
            ? `skill:${entry.source_id}`
            : `role:${entry.id}`;
        if (previewPill?.groupKey === pillGroupKey) {
          setPreviewPill(null);
        } else {
          // Filter all date entries to only those belonging to this pill's group (mirrors getDisplayItems key logic)
          const allDateEntries = scheduleEntries[dateStr] || [];
          let filteredEntries;
          if (entry.parent_shift_id) {
            filteredEntries = allDateEntries.filter(e => e.parent_shift_id === entry.parent_shift_id);
          } else if (entry.source_type === 'skill' && entry.source_id) {
            filteredEntries = allDateEntries.filter(e => e.source_type === 'skill' && e.source_id === entry.source_id && !e.parent_shift_id);
          } else {
            filteredEntries = allDateEntries.filter(e => e.id === entry.id);
          }
          const shiftName = entry.parent_shift_id
            ? (entry.parent_shift_name || entry.display_name || entry.role_name || '')
            : (entry.shift_name || entry.skill_name || entry.display_name || entry.role_name || '');
          setPreviewPill({
            entryId: entry.id,
            groupKey: pillGroupKey,
            dateStr,
            row,
            shiftName,
            entries: filteredEntries,
          });
        }
        // Don't call onHighlightPill — HeaderCard stays unchanged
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
      // No pill hit → dehighlight, clear preview, and handle other logic
      onHighlightPill(null);
      setPreviewPill(null);

      if (selectedItem) {
        // Item selected → paint with intelligent toggle
        const cell = getCellFromIndices(row, col);
        if (cell) {
          const dateStr = formatDate(cell.date);
          const shouldRemove = cellHasSkill(dateStr);
          handleCellTouch(row, col, shouldRemove);
        }
      } else if (calendarMode !== 'role') {
        // No skill selected → pagination (not in role mode — role mode shows count, no pages)
        handlePaginationTap(row, col);
      }
    }
  };

  // Handle long press — open day breakdown modal for the tapped cell's date
  const handleLongPress = (tapX, tapY, row, col) => {
    const cell = getCellFromIndices(row, col);
    if (cell && onDayLongPress) {
      onDayLongPress(formatDate(cell.date));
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

  const roleCountFont = matchFont({
    fontFamily: 'System',
    fontSize: 20,
    fontWeight: '800',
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

  // Compute minimum-column layout for bar-chart card (pure, receives pre-filtered entries)
  const computePreviewBars = (entries) => {
    const all = entries;
    if (!all.length) return [];
    const toMin = t => { if (!t) return 0; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const overlap = (a, b) => a.minStart < b.maxEnd && b.minStart < a.maxEnd;

    const skillMap = new Map();
    const standaloneSegs = [];

    for (const e of all) {
      const seg = {
        key: String(e.id), entries: [e],
        colorSlot: e.color_slot, // role's own color
        name: e.role_name || e.shift_name || '',
        minStart: toMin(e.start_time), maxEnd: toMin(e.end_time),
      };
      if (e.source_type === 'skill' && e.source_id) {
        if (!skillMap.has(e.source_id)) skillMap.set(e.source_id, {
          key: `skill:${e.source_id}`, name: e.skill_name || '', isSkill: true, rawSegs: [],
        });
        skillMap.get(e.source_id).rawSegs.push(seg);
      } else {
        standaloneSegs.push(seg);
      }
    }

    const bars = [];

    // 1 bar per skill; parallel entries within same skill → sub-cols
    for (const skill of skillMap.values()) {
      const sorted = [...skill.rawSegs].sort((a, b) => a.minStart - b.minStart);
      const subCols = [];
      for (const seg of sorted) {
        let placed = false;
        for (const col of subCols) {
          if (col.every(x => !overlap(x, seg))) { col.push(seg); placed = true; break; }
        }
        if (!placed) subCols.push([seg]);
      }
      bars.push({ key: skill.key, name: skill.name, isSkill: true, subCols });
    }

    // Standalone: pack non-overlapping into shared columns → 1 bar per column
    const sortedSA = [...standaloneSegs].sort((a, b) => a.minStart - b.minStart);
    const saCols = [];
    for (const seg of sortedSA) {
      let placed = false;
      for (const col of saCols) {
        if (col.every(x => !overlap(x, seg))) { col.push(seg); placed = true; break; }
      }
      if (!placed) saCols.push([seg]);
    }
    for (const col of saCols) {
      bars.push({ key: `col:${col[0].key}`, name: '', isSkill: false, subCols: [col] });
    }

    return bars;
  };

  // Static key: Canvas NEVER remounts (re-renders in place when props change).
  // Remounting caused 1-2 second blank flash after DB queries completed.
  // React Native Skia correctly re-renders on prop changes without a key change.
  const canvasKey = 'calendar-canvas'; // truly static: never remounts on month/entry changes

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.container}>
        <Animated.View style={animatedContainerStyle}>
        <Canvas ref={canvasRef} key={canvasKey} style={{ width: CALENDAR_WIDTH, height: microCanvasHeight, alignSelf: 'center' }}>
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

        {/* Calendar grid — each row is a Group positioned by static translateY.
            All positions within a row are relative to y=0 (row top). */}
        {grid.map((week, weekIndex) => (
          <Group key={`week-${weekIndex}`} transform={[{ translateY: 35 + weekIndex * (DAY_CELL_HEIGHT + CELL_GAP) }]}>
            {week.map((dayData, dayIndex) => {
              // Skip truly empty cells
              if (!dayData.day) return null;

              const x = dayIndex * (DAY_CELL_WIDTH + CELL_GAP);
              // y = 0 within group (translateY handles the row offset)

              // Day number position (horizontally centered, relative to row top)
              const dayStr = dayData.day.toString();
              const textWidth = dayStr.length === 1 ? 8 : 16;
              const textX = x + (DAY_CELL_WIDTH / 2) - (textWidth / 2);
              // textY = 22 (from row top)

              // Adjacent month cells: dimmed, day number only
              if (dayData.isAdjacentMonth) {
                const adjTextX = x + (DAY_CELL_WIDTH / 2) - (textWidth / 2);
                return (
                  <Group key={`day-${weekIndex}-${dayIndex}`}>
                    <RoundedRect x={x} y={0} width={DAY_CELL_WIDTH} height={DAY_CELL_HEIGHT} r={8} color="#FFFFFF" />
                    <SkiaText x={adjTextX} y={22} text={dayStr} font={dayFont} color="#CCCCCC" />
                  </Group>
                );
              }

              // Today indicator circle (y=19 from row top: 7 padding + 12 radius)
              const circleSize = 24;
              const circleX = x + DAY_CELL_WIDTH / 2;

              // Vasárnap / magyar munkaszüneti nap
              const isSunday = dayData.date.getDay() === 0;
              const isHoliday = isHungarianHoliday(dayData.date);
              const isRedDay = isSunday || isHoliday;

              const dateStr = formatDate(dayData.date);

              // Precompute entries BEFORE JSX
              const displayItems = getDisplayItems(dateStr);
              const avail = availabilityMap?.[dateStr];
              const availColor = avail === 'vacation' ? '#FF3B30' : avail === 'dayoff' ? '#FFCC00' : avail === 'preferred' ? '#34C759' : null;
              const totalPages = Math.ceil(displayItems.length / pillsPerPage);
              const currentPage = cellPages[dateStr] || 1;
              const startIndex = (currentPage - 1) * pillsPerPage;
              const entries = displayItems.slice(startIndex, startIndex + pillsPerPage);

              return (
                <Group key={`day-${weekIndex}-${dayIndex}`}>
                  {/* Card background */}
                  <RoundedRect x={x} y={0} width={DAY_CELL_WIDTH} height={DAY_CELL_HEIGHT} r={8} color="#FFFFFF" />

                  {/* Availability tint */}
                  {availColor && (
                    <Group>
                      <Group opacity={0.14}>
                        <RoundedRect x={x + 0.2} y={0.2} width={DAY_CELL_WIDTH - 0.4} height={DAY_CELL_HEIGHT} r={7.8} color={availColor} />
                      </Group>
                      <RoundedRect x={x + 1} y={1} width={DAY_CELL_WIDTH - 2} height={DAY_CELL_HEIGHT} r={7} style="stroke" strokeWidth={1.5} color={availColor} />
                    </Group>
                  )}

                  {/* Today circle at y=19 relative to row top — animated gradient (UI thread) */}
                  {dayData.isToday && (
                    <Circle cx={circleX} cy={19} r={circleSize / 2}>
                      <SkiaLinearGradient
                        start={todayGradStart}
                        end={todayGradEnd}
                        colors={isRedDay ? ['#FF9500', '#FF3B30'] : ['#2ECDC4', '#29ABE2']}
                      />
                    </Circle>
                  )}

                  {/* Day number at y=22 relative to row top */}
                  <SkiaText
                    x={textX}
                    y={22}
                    text={dayData.day.toString()}
                    font={dayFont}
                    color={dayData.isToday ? '#FFFFFF' : (isRedDay ? COLORS.error : COLORS.text)}
                  />

                  {/* Role mode: show "X/Y" count indicator instead of individual pills */}
                  {calendarMode === 'role' ? (() => {
                    const rawEntries = scheduleEntries[dateStr] || [];
                    const totalCount = rawEntries.length;
                    if (totalCount === 0) return null;
                    const assignedCount = rawEntries.filter(e => e.worker_id).length;
                    const countText = `${assignedCount}/${totalCount}`;
                    const indicatorColor = totalCount === 0 ? '#BBB'
                      : assignedCount === totalCount ? '#34C759'
                      : assignedCount === 0 ? '#AAAAAA'
                      : '#FF9500';
                    const tw = roleCountFont.measureText(countText).width;
                    const indicatorX = x + (DAY_CELL_WIDTH / 2) - (tw / 2);
                    const indicatorY = DAY_CELL_HEIGHT * 0.65;
                    return (
                      <SkiaText
                        key={`count-${dateStr}`}
                        x={indicatorX}
                        y={indicatorY}
                        text={countText}
                        font={roleCountFont}
                        color={indicatorColor}
                      />
                    );
                  })() : (
                  /* Shift/worker/event mode: individual role pills */
                  entries.map((entry, entryIndex) => {
                    const pillHeight = 16;
                    const pillWidth = DAY_CELL_WIDTH - 6;
                    const pillX = x + 3;
                    const pillY = 35 + (entryIndex * (pillHeight + 4)); // static: 35, 55, 75

                    const label = entry.display_name || entry.role_name || '';
                    const displayName = truncateText(label, pillWidth - 6);
                    const pillTextWidth = pillFont.measureText(displayName).width;
                    const pillTextX = pillX + (pillWidth / 2) - (pillTextWidth / 2);

                    if (entry.isGroup && entry.total > 0 && !selectedWorker) {
                      // Progress-bar pill: grey background + gradient clip for filled portion
                      const pillGradient = getPillGradient(entry);
                      const filledW = Math.round(pillWidth * (entry.assigned / entry.total));
                      return (
                        <Group key={`pill-${dateStr}-${entry.id || entry.role_id}-${entryIndex}`}>
                          {/* Grey background pill */}
                          <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8} color="#D1D1D6" />
                          {/* Gradient fill: clip full-width pill to left filledW */}
                          {filledW > 0 && (
                            <Group clip={{ x: pillX, y: pillY, width: filledW, height: pillHeight }}>
                              <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8}>
                                <SkiaLinearGradient start={vec(pillX, pillY)} end={vec(pillX + pillWidth, pillY + pillHeight)} colors={pillGradient} />
                              </RoundedRect>
                            </Group>
                          )}
                          <SkiaText x={pillTextX} y={pillY + 11} text={displayName} font={pillFont} color="#FFFFFF" />
                        </Group>
                      );
                    }

                    const pillGradient = getPillGradient(entry);
                    const hasWorker = entry.worker_id !== null && entry.worker_id !== undefined;
                    const pillOpacity = selectedWorker
                      ? (entry.worker_id === selectedWorker.id ? 1.0 : 0.35)
                      : (hasWorker ? 1.0 : 0.5);

                    return (
                      <Group key={`pill-${dateStr}-${entry.id || entry.role_id}-${entryIndex}`} opacity={pillOpacity}>
                        <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8}>
                          <SkiaLinearGradient start={vec(pillX, pillY)} end={vec(pillX + pillWidth, pillY + pillHeight)} colors={pillGradient} />
                        </RoundedRect>
                        <SkiaText x={pillTextX} y={pillY + 11} text={displayName} font={pillFont} color="#FFFFFF" />
                      </Group>
                    );
                  }))}

                  {/* Page indicator — near bottom of cell */}
                  {totalPages > 1 && calendarMode !== 'role' && (
                    <Group key={`page-indicator-${dateStr}`}>
                      <RoundedRect
                        x={x + (DAY_CELL_WIDTH / 2) - (19 / 2)}
                        y={DAY_CELL_HEIGHT - 13}
                        width={19}
                        height={11}
                        r={5.5}
                        color="#000000"
                        opacity={0.5}
                      />
                      <SkiaText
                        x={x + (DAY_CELL_WIDTH / 2) - 7}
                        y={DAY_CELL_HEIGHT - 5}
                        text={`${currentPage}/${totalPages}`}
                        font={pageIndicatorFont}
                        color="#FFFFFF"
                      />
                    </Group>
                  )}

                </Group>
              );
            })}
          </Group>
        ))}
      </Canvas>
        </Animated.View>

        {/* Snapshot overlay: freezes next month's content over the old month during carousel snap. */}
        {snapshotOverlay && (
          <Canvas
            style={{
              position: 'absolute',
              width: CALENDAR_WIDTH,
              height: microCanvasHeight,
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

          // Get display items for this cell (respects calendarMode, same as main canvas)
          const overlayItems = getDisplayItems(dateStr);
          const totalPages = Math.ceil(overlayItems.length / pillsPerPage);
          const currentPage = cellPages[dateStr] || 1;
          const startIndex = (currentPage - 1) * pillsPerPage;
          const endIndex = startIndex + pillsPerPage;
          const entries = overlayItems.slice(startIndex, endIndex);

          return (
            <Canvas
              style={{
                position: 'absolute',
                width: CALENDAR_WIDTH,
                height: microCanvasHeight,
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
                {/* Card background */}
                <RoundedRect
                  x={x}
                  y={y}
                  width={DAY_CELL_WIDTH}
                  height={DAY_CELL_HEIGHT}
                  r={8}
                  color="#FFFFFF"
                />

                {/* Today circle — rendered before day number */}
                {dayData.isToday && (
                  <Circle cx={x + DAY_CELL_WIDTH / 2} cy={y + 19} r={12}>
                    <SkiaLinearGradient
                      start={vec(x + DAY_CELL_WIDTH / 2 - 12, y + 19)}
                      end={vec(x + DAY_CELL_WIDTH / 2 + 12, y + 19)}
                      colors={isRedDay ? ['#FF9500', '#FF3B30'] : ['#2ECDC4', '#29ABE2']}
                    />
                  </Circle>
                )}

                {/* Day number — white on today circle */}
                <SkiaText
                  x={textX}
                  y={textY}
                  text={dayData.day.toString()}
                  font={dayFont}
                  color={dayData.isToday ? '#FFFFFF' : (isRedDay ? COLORS.error : COLORS.text)}
                />

                {/* Pills (matches main canvas rendering) */}
                {calendarMode !== 'role' && entries.map((entry, entryIndex) => {
                  const pillHeight = 16;
                  const pillWidth = DAY_CELL_WIDTH - 6;
                  const pillX = x + 3;
                  const pillY = y + 35 + (entryIndex * (pillHeight + 4));

                  const label = entry.display_name || entry.role_name || '';
                  const displayName = truncateText(label, pillWidth - 6);
                  const pillTextWidth = pillFont.measureText(displayName).width;
                  const pillTextX = pillX + (pillWidth / 2) - (pillTextWidth / 2);

                  if (entry.isGroup && entry.total > 0 && !selectedWorker) {
                    const pillGradient = getPillGradient(entry);
                    const filledW = Math.round(pillWidth * (entry.assigned / entry.total));
                    return (
                      <Group key={`overlay-pill-${entry.id || entry.role_id}-${entryIndex}`}>
                        <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8} color="#D1D1D6" />
                        {filledW > 0 && (
                          <Group clip={{ x: pillX, y: pillY, width: filledW, height: pillHeight }}>
                            <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8}>
                              <SkiaLinearGradient start={vec(pillX, pillY)} end={vec(pillX + pillWidth, pillY + pillHeight)} colors={pillGradient} />
                            </RoundedRect>
                          </Group>
                        )}
                        <SkiaText x={pillTextX} y={pillY + 11} text={displayName} font={pillFont} color="#FFFFFF" />
                      </Group>
                    );
                  }

                  const pillGradient = getPillGradient(entry);
                  const hasWorker = entry.worker_id !== null && entry.worker_id !== undefined;
                  const pillOpacity = selectedWorker
                    ? (entry.worker_id === selectedWorker.id ? 1.0 : 0.35)
                    : (hasWorker ? 1.0 : 0.5);

                  return (
                    <Group key={`overlay-pill-${entry.id || entry.role_id}-${entryIndex}`} opacity={pillOpacity}>
                      <RoundedRect x={pillX} y={pillY} width={pillWidth} height={pillHeight} r={8}>
                        <SkiaLinearGradient start={vec(pillX, pillY)} end={vec(pillX + pillWidth, pillY + pillHeight)} colors={pillGradient} />
                      </RoundedRect>
                      <SkiaText x={pillTextX} y={pillY + 11} text={displayName} font={pillFont} color="#FFFFFF" />
                    </Group>
                  );
                })}

                {/* Page indicator - 20% smaller, centered */}
                {totalPages > 1 && calendarMode !== 'role' && (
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

          const skillGradient = getRoleGradientForSlot(roleColorSlot ?? 0);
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
                height: microCanvasHeight,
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
                  opacity={pillOpacity}
                >
                  <SkiaLinearGradient start={vec(x, y)} end={vec(x + pillWidth, y + pillHeight)} colors={skillGradient} />
                </RoundedRect>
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

        {/* Shift-mode preview card — 1 bar per skill (sub-cols inside), packed columns for standalone roles */}
        {previewPill && calendarMode === 'shift' && (() => {
          const BAR_H = 108;
          const barsData = previewColumns;
          if (!barsData || !barsData.length) return null;
          const allSegs = barsData.flatMap(bar => bar.subCols.flatMap(sc => sc));
          const globalMin = Math.min(...allSegs.map(s => s.minStart));
          const globalMax = Math.max(...allSegs.map(s => s.maxEnd));
          const span = globalMax - globalMin || 1;
          const nBars = barsData.length;

          const isTopHalf = previewPill.row < grid.length / 2;
          const rowTopY = 35 + previewPill.row * (DAY_CELL_HEIGHT + CELL_GAP);
          const rowBottomY = rowTopY + DAY_CELL_HEIGHT;
          const posStyle = isTopHalf
            ? { top: rowBottomY + 6 }
            : { bottom: microCanvasHeight - rowTopY + 6 };

          return (
            <View
              ref={previewCardViewRef}
              pointerEvents="box-none"
              style={[styles.previewCard, posStyle]}
              onLayout={() => {
                previewCardViewRef.current?.measure((fx, fy, w, h, px, py) => {
                  previewCardScreenPos.current = { pageX: px, pageY: py, width: w, nCols: nBars };
                });
              }}
            >
              {/* Shift name title */}
              {!!previewPill.shiftName && (
                <Text style={styles.previewCardShiftName} numberOfLines={1}>{previewPill.shiftName}</Text>
              )}
              {/* Bar chart */}
              <View style={{ flexDirection: 'row', height: BAR_H, gap: 4 }}>
                {barsData.map((bar) => (
                  <View key={bar.key} style={{ flex: 1, position: 'relative' }}>
                    {/* Sub-cols side by side — no gap, outer corners only */}
                    <View style={{ flexDirection: 'row', height: BAR_H, gap: 0 }}>
                      {bar.subCols.map((subCol, sci) => {
                        const isFirst = sci === 0;
                        const isLast = sci === bar.subCols.length - 1;
                        const r = 5;
                        const cornerStyle = bar.subCols.length === 1
                          ? { borderRadius: r }
                          : { borderTopLeftRadius: isFirst ? r : 0, borderBottomLeftRadius: isFirst ? r : 0, borderTopRightRadius: isLast ? r : 0, borderBottomRightRadius: isLast ? r : 0 };
                        return (
                          <View key={sci} style={{ flex: 1, height: BAR_H, ...cornerStyle, overflow: 'hidden', backgroundColor: '#E5E5EA', position: 'relative' }}>
                            {subCol.map(seg => {
                              const segTop = Math.round(BAR_H * (seg.minStart - globalMin) / span);
                              const segH = Math.max(4, Math.round(BAR_H * (seg.maxEnd - seg.minStart) / span));
                              return (
                                <View key={seg.key} style={{ position: 'absolute', top: segTop, left: 0, right: 0, height: segH, backgroundColor: getRoleColorForSlot(seg.colorSlot), justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                                  {/* Standalone: show role name in each segment */}
                                  {!bar.isSkill && segH >= 14 && !!seg.name && (
                                    <Text numberOfLines={1} style={{ fontSize: 7, fontWeight: '700', color: '#FFF', paddingHorizontal: 2 }}>{seg.name}</Text>
                                  )}
                                </View>
                              );
                            })}
                          </View>
                        );
                      })}
                    </View>
                    {/* Skill bar: name shown once as centered overlay */}
                    {bar.isSkill && !!bar.name && (
                      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, justifyContent: 'center', alignItems: 'center' }}>
                        <Text numberOfLines={1} style={{ fontSize: 8, fontWeight: '700', color: '#FFF', textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3, paddingHorizontal: 2 }}>{bar.name}</Text>
                      </View>
                    )}
                  </View>
                ))}
              </View>
              {/* Fast-deploy drop zones — one circle per bar */}
              <View style={{ flexDirection: 'row', marginTop: 8, gap: 4 }}>
                {barsData.map((bar, bi) => {
                  const workerEntry = bar.subCols.flatMap(sc => sc.flatMap(seg => seg.entries || [])).find(e => e.worker_id);
                  const isHighlighted = highlightedCircleIdx === bi;
                  if (workerEntry?.worker_photo_uri) {
                    return (
                      <View key={bar.key} style={{ flex: 1, alignItems: 'center' }}>
                        <Image source={{ uri: workerEntry.worker_photo_uri }} style={{ width: 22, height: 22, borderRadius: 11, opacity: isHighlighted ? 0.5 : 1 }} />
                      </View>
                    );
                  }
                  const circleColor = isHighlighted ? '#34C759' : (workerEntry ? workerColorA(workerEntry.worker_color_slot) : '#C7C7CC');
                  return (
                    <View key={bar.key} style={{ flex: 1, alignItems: 'center' }}>
                      <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: circleColor, justifyContent: 'center', alignItems: 'center' }}>
                        {workerEntry && !isHighlighted && (
                          <Text style={{ fontSize: 9, fontWeight: '700', color: '#FFF' }}>
                            {(workerEntry.worker_name || '?')[0].toUpperCase()}
                          </Text>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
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
  previewCard: {
    position: 'absolute',
    left: CALENDAR_PADDING + 4,
    right: CALENDAR_PADDING + 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 8,
    zIndex: 100,
  },
  previewCardShiftName: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 6,
    textAlign: 'center',
  },
  previewCardTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#666',
    marginTop: 4,
    textAlign: 'center',
  },
  fastDeployCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#CCCCCC',
  },
  fastDeployCircleActive: {
    backgroundColor: '#34C759',
  },
});

export default SkiaCalendarGrid;
