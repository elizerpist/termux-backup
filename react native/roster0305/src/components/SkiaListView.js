import React, { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import { View, StyleSheet, Dimensions, ScrollView, Text, TouchableOpacity, Image } from 'react-native';
import { Canvas, Circle, Group, RoundedRect, Text as SkiaText, matchFont } from '@shopify/react-native-skia';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, Gesture, NativeViewGestureHandler } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle, withSequence, withTiming, runOnJS,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { getIconForSlot } from '../utils/slotManager';
import { workerGradient, workerColorA, roleColorA } from '../utils/colorDistributor';
import { isHungarianHoliday } from '../utils/hungarianHolidays';
import { COLORS } from '../constants/colors';
import { useWorkers } from '../hooks/useWorkers';
import { ScheduleDB } from '../database/ScheduleDB';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Matches CALENDAR_PADDING (4) so cell widths are identical to calendar view
const LIST_PADDING = 4;

// Bottom card nav height — for paddingBottom so last row clears the nav bar
const NAV_HEIGHT = 72; // Must match CalendarCarousel + BottomCard SELECTOR_HEIGHT

const CANVAS_WIDTH = SCREEN_WIDTH - LIST_PADDING * 2;

// ── Column layout — all 7 columns equal, matching calendar DAY_CELL_WIDTH exactly ──
const COL_GAP          = 3; // matches CELL_GAP in SkiaCalendarGrid
const UNIT_COL_WIDTH   = (CANVAS_WIDTH - COL_GAP * 6) / 7; // identical to DAY_CELL_WIDTH
const DAY_COL_WIDTH    = 30;
const ROLES_COL_WIDTH  = 2 * UNIT_COL_WIDTH - DAY_COL_WIDTH; // keeps total width identical
const WORKER_AREA_WIDTH = CANVAS_WIDTH - DAY_COL_WIDTH - COL_GAP - ROLES_COL_WIDTH - COL_GAP;
const VISIBLE_WORKER_COLS = 5;
const WORKER_COL_WIDTH = UNIT_COL_WIDTH;
const TOTAL_WORKER_COLS  = 8;
const WORKER_STRIP_WIDTH = TOTAL_WORKER_COLS * (WORKER_COL_WIDTH + COL_GAP);
const MAX_H_OFFSET       = Math.max(0, WORKER_STRIP_WIDTH - WORKER_AREA_WIDTH);

// Fixed X positions in OUTER canvas coordinates
const WORKER_AREA_X = DAY_COL_WIDTH + COL_GAP;
const ROLES_COL_X   = CANVAS_WIDTH - ROLES_COL_WIDTH;
const colLocalX = (colIdx) => colIdx * (WORKER_COL_WIDTH + COL_GAP);

// ── Row & pill dimensions ──
const PILL_HEIGHT    = 22;
const PILL_R         = Math.floor(PILL_HEIGHT / 2); // 11 — true pill shape (fully rounded ends)
const PILL_GAP       = 4;
const PILLS_PER_CELL = 3;
const PILL_TOP_PAD   = 6;

// Indicator pill (black, like calendar day-cell page indicators)
const INDICATOR_HEIGHT   = 12;
const INDICATOR_MARGIN   = 3; // gap between last pill bottom and indicator top
const INDICATOR_H_PAD    = 6; // horizontal padding inside the black pill
const ROW_BOTTOM_PAD     = 3;

// Precomputed row geometry
const LAST_PILL_BOTTOM  = PILL_TOP_PAD + PILLS_PER_CELL * (PILL_HEIGHT + PILL_GAP) - PILL_GAP; // 80
const INDICATOR_Y_IN_ROW = LAST_PILL_BOTTOM + INDICATOR_MARGIN; // 83
const ROW_HEIGHT_MIN     = INDICATOR_Y_IN_ROW + INDICATOR_HEIGHT + ROW_BOTTOM_PAD; // 98 — content minimum
const ROW_GAP            = 3; // matches CELL_GAP in SkiaCalendarGrid
const HEADER_HEIGHT      = 52;
const WORKER_CIRCLE_R    = Math.min(20, Math.floor(WORKER_COL_WIDTH / 2) - 2);

// Roles column layout — constant
const rpx = 3;
const rpw = ROLES_COL_WIDTH - 6;

const truncateText = (text, maxWidth, font) => {
  if (!text) return '';
  if (font.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 0) {
    t = t.slice(0, -1);
    if (font.measureText(t + '..').width <= maxWidth) return t + '..';
  }
  return '';
};

// ── Worker column hover overlay — pure SharedValue driven, zero React re-renders ──
// Dims all columns with a dark overlay when drag is active.
// Slides a single bright rect to the hovered eligible column on UI thread (no bridge crossing).
const WorkerHoverOverlay = React.memo(({ hoveredColSV, isListDragging, eligibleColsMask, height }) => {
  const dimStyle = useAnimatedStyle(() => ({
    opacity: isListDragging?.value ? 0.6 : 0,
  }));
  const brightStyle = useAnimatedStyle(() => {
    const col = hoveredColSV.value;
    if (col < 0 || !isListDragging?.value) return { opacity: 0, left: 0 };
    const eligible = eligibleColsMask.value;
    // eligible === 0 means not yet computed → treat as eligible (brief transitional state)
    const isEligible = eligible === 0 || Boolean((eligible >> col) & 1);
    if (!isEligible) return { opacity: 0, left: 0 };
    return {
      opacity: 1,
      left: col * (WORKER_COL_WIDTH + COL_GAP),
    };
  });
  return (
    <>
      {/* Dark overlay dims entire strip when drag active */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.55)' }, dimStyle]}
      />
      {/* Bright highlight slides to hovered eligible column — no bridge, UI thread only */}
      <Animated.View
        pointerEvents="none"
        style={[{
          position: 'absolute',
          top: 0,
          height: height,
          width: WORKER_COL_WIDTH,
          backgroundColor: 'rgba(255,255,255,0.45)',
          borderRadius: 8,
        }, brightStyle]}
      />
    </>
  );
});

const SkiaListView = ({
  month,
  year,
  scheduleEntries = {},
  listWorkerColumns,
  highlightedListCell,
  onHighlightListCell,
  selectedItem,
  onNextMonth,
  onPrevMonth,
  calendarScrollY,   // SharedValue — same instance used by CalendarCarousel + BottomCard
  isExpanded = true,
  isMicro = false,
  listDragX,
  listDragY,
  isListDragging,
  onListDragStart,
  onListDragEnd,
  onRefreshEntries,
  listWorkerDropRef,
  onListColumnWorkerAssign,
}) => {
  const insets = useSafeAreaInsets();
  const bottomInset = insets.bottom;

  // Match calendar DAY_CELL_HEIGHT formula exactly
  const rowHeight = Math.max(ROW_HEIGHT_MIN, Math.floor((SCREEN_HEIGHT - 252 - bottomInset) / 6));
  const rowHeightRef = useRef(rowHeight);
  useEffect(() => { rowHeightRef.current = rowHeight; }, [rowHeight]);

  const monthNames = [
    'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
    'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
  ];

  // List view has independent scroll — the whole container does NOT translate with calendarScrollY.
  // Month header and worker header row are always fixed; only the day-rows ScrollView scrolls.
  // paddingBottom on the ScrollView ensures the last row is visible above the nav bar.

  // ── Drag-and-drop ──
  const { workers } = useWorkers();
  const [dragState, setDragState] = useState(null);
  // { entryId, roleId, roleName, roleColor, sourceDateStr, sourceWorkerId }
  const hoveredColSV    = useSharedValue(-1); // UI thread: current hovered col during drag
  const eligibleColsMask = useSharedValue(0); // bitmask: bit i = col i is eligible (0 = no drag)
  const dataRowsRef = useRef([]);

  // ── Role pagination ──
  const [rolePages, setRolePages] = useState({});

  // Clamp rolePages whenever scheduleEntries change (e.g. after drag assigns a role pill)
  // Prevents stale page index pointing beyond the now-smaller unassigned list
  useEffect(() => {
    setRolePages(prev => {
      const next = { ...prev };
      let changed = false;
      Object.keys(next).forEach(dateStr => {
        const unassigned = (scheduleEntries[dateStr] || []).filter(e => !e.worker_id);
        const maxPage = Math.max(0, Math.ceil(unassigned.length / PILLS_PER_CELL) - 1);
        if (next[dateStr] > maxPage) {
          next[dateStr] = maxPage;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, [scheduleEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Pulse animation on roles cell tap ──
  const [pulsedRow, setPulsedRow] = useState(null); // { rowY, dateStr }
  const pulseScale = useSharedValue(1);
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
  }));
  const [monthHeaderHeight, setMonthHeaderHeight] = useState(36);
  const scrollOffsetRef = useRef(0);

  const triggerPulse = useCallback((rowY, dateStr) => {
    setPulsedRow({ rowY, dateStr });
    pulseScale.value = 1;
    pulseScale.value = withSequence(
      withTiming(1.08, { duration: 80 }),
      withTiming(1, { duration: 120 }, (finished) => {
        'worklet';
        if (finished) runOnJS(setPulsedRow)(null);
      })
    );
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Horizontal scroll: GPU texture translation via Animated.View ──
  const hOffsetShared = useSharedValue(0);
  const hStartShared  = useSharedValue(0);
  const animatedWorkerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -hOffsetShared.value }],
  }));
  const nativeScrollRef = useRef(null);

  const daysInMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [month, year]);
  const dataHeight  = daysInMonth * (rowHeight + ROW_GAP);

  // ── Fonts (stable — matchFont is memoized by Skia) ──
  const dayFont    = matchFont({ fontFamily: 'System', fontSize: 12, fontWeight: '600' });
  const workerFont = matchFont({ fontFamily: 'System', fontSize: 9,  fontWeight: '600' });
  const pillFont   = matchFont({ fontFamily: 'System', fontSize: 9,  fontWeight: '500' });
  const hdrFont    = matchFont({ fontFamily: 'System', fontSize: 10, fontWeight: '600' });
  const pageFont   = matchFont({ fontFamily: 'System', fontSize: 8,  fontWeight: '500' });

  // ── Header layout (memoized) ──
  const headerLayout = useMemo(() => {
    const napText  = 'Nap';
    const napW     = dayFont.measureText(napText).width;
    const napX     = DAY_COL_WIDTH / 2 - napW / 2;
    const napY     = HEADER_HEIGHT / 2 + 5;

    const rolesHdrText = 'Szerepek';
    const rolesHdrW    = hdrFont.measureText(rolesHdrText).width;
    const rolesHdrX    = ROLES_COL_WIDTH / 2 - rolesHdrW / 2;
    const rolesHdrY    = HEADER_HEIGHT / 2 + 5;

    const headerCols = Array.from({ length: TOTAL_WORKER_COLS }, (_, colIdx) => {
      const cx     = colLocalX(colIdx);
      const worker = listWorkerColumns?.[colIdx];
      const isHl   = highlightedListCell?.type === 'header' && highlightedListCell.colIndex === colIdx;
      if (!worker) {
        const plusW = dayFont.measureText('+').width;
        return { colIdx, cx, worker: null, isHl, plusX: cx + WORKER_COL_WIDTH / 2 - plusW / 2 };
      }
      const color = workerColorA(worker.color_slot);
      const gradient = workerGradient(worker.color_slot);
      const name  = truncateText(worker.name, WORKER_COL_WIDTH - 8, workerFont);
      const nameW = workerFont.measureText(name).width;
      return { colIdx, cx, worker, isHl, color, gradient, name, nameX: cx + WORKER_COL_WIDTH / 2 - nameW / 2, photo_uri: worker.photo_uri || null, icon_slot: worker.icon_slot ?? null };
    });

    return { napText, napX, napY, rolesHdrText, rolesHdrX, rolesHdrY, headerCols };
  }, [listWorkerColumns, highlightedListCell]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Data rows (memoized — hOffset-independent) ──
  const dataRows = useMemo(() => {
    const fmt = (dayNum) => {
      const m = String(month + 1).padStart(2, '0');
      const d = String(dayNum).padStart(2, '0');
      return `${year}-${m}-${d}`;
    };

    return Array.from({ length: daysInMonth }, (_, dayIdx) => {
      const dayNum  = dayIdx + 1;
      const rowY    = dayIdx * (rowHeight + ROW_GAP);
      const dateStr = fmt(dayNum);
      const date    = new Date(year, month, dayNum);
      const isRedDay = date.getDay() === 0 || isHungarianHoliday(date);

      // Day column (canvas-local)
      const dayStr  = String(dayNum);
      const dayStrW = dayFont.measureText(dayStr).width;
      const dayTextX = DAY_COL_WIDTH / 2 - dayStrW / 2;
      const dayTextY = rowY + rowHeight / 2 + 5;

      const allEntries = scheduleEntries[dateStr] || [];

      // Worker cells (canvas-local, all 8 cols)
      const workerCells = Array.from({ length: TOTAL_WORKER_COLS }, (_, colIdx) => {
        const cx     = colLocalX(colIdx);
        const worker = listWorkerColumns?.[colIdx];
        const isHl   =
          highlightedListCell?.type === 'cell' &&
          highlightedListCell.colIndex === colIdx &&
          highlightedListCell.dayNum === dayNum;

        if (!worker) return { colIdx, cx, empty: true };

        const cellEntries = allEntries.filter(e => e.worker_id === worker.id);
        const pw = WORKER_COL_WIDTH - 6;
        const px = cx + 3;
        const pills = cellEntries.slice(0, PILLS_PER_CELL).map((entry, i) => {
          const py    = rowY + PILL_TOP_PAD + i * (PILL_HEIGHT + PILL_GAP);
          const color = roleColorA(entry.color_slot);
          const t     = truncateText(entry.role_name || '', pw - 6, pillFont);
          const tw    = pillFont.measureText(t).width;
          return { py, color, t, tx: px + pw / 2 - tw / 2, px, pw, entryId: entry.id, roleId: entry.role_id };
        });
        const overflow = Math.max(0, cellEntries.length - PILLS_PER_CELL);
        const ovText   = overflow > 0 ? `+${overflow}` : '';
        const ovW      = overflow > 0 ? pillFont.measureText(ovText).width : 0;
        return { colIdx, cx, empty: false, isHl, pills, overflow, ovText, ovW };
      });

      // Roles column (canvas-local) — only shows UNASSIGNED entries
      const unassignedEntries = allEntries.filter(e => !e.worker_id);
      const rolePage       = rolePages[dateStr] || 0;
      const totalRolePages = Math.max(1, Math.ceil(unassignedEntries.length / PILLS_PER_CELL));
      const visibleEntries = unassignedEntries.slice(
        rolePage * PILLS_PER_CELL, (rolePage + 1) * PILLS_PER_CELL,
      );
      const rolePills = visibleEntries.map((entry, i) => {
        const py    = rowY + PILL_TOP_PAD + i * (PILL_HEIGHT + PILL_GAP);
        const color = roleColorA(entry.color_slot);
        const t     = truncateText(entry.role_name || '', rpw - 6, pillFont);
        const tw    = pillFont.measureText(t).width;
        return { py, color, t, tx: rpx + rpw / 2 - tw / 2, entryId: entry.id, roleId: entry.role_id };
      });
      const hasMultiPage = totalRolePages > 1;
      const pageText     = hasMultiPage ? `${rolePage + 1}/${totalRolePages}` : '';
      const pageTextW    = hasMultiPage ? pageFont.measureText(pageText).width : 0;

      // Black pill indicator geometry
      const indW     = hasMultiPage ? pageTextW + INDICATOR_H_PAD * 2 : 0;
      const indX     = hasMultiPage ? (ROLES_COL_WIDTH - indW) / 2 : 0; // centered
      const indTextX = hasMultiPage ? indX + INDICATOR_H_PAD : 0;

      return {
        dayNum, rowY, dateStr, isRedDay, dayStr, dayTextX, dayTextY,
        workerCells, rolePills, hasMultiPage, pageText, indW, indX, indTextX,
      };
    });
  }, [daysInMonth, month, year, scheduleEntries, listWorkerColumns, highlightedListCell, rolePages, rowHeight]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep dataRowsRef in sync for drag hit detection (JS thread, no worklet)
  useEffect(() => { dataRowsRef.current = dataRows; }, [dataRows]);

  // Eligible workers for dragged role (null = no drag active)
  const eligibleWorkerIds = useMemo(() => {
    if (!dragState) return null;
    const ids = new Set();
    (workers || []).forEach(w => {
      if ((w.roles || []).some(r => r.id === dragState.roleId)) {
        ids.add(w.id);
      }
    });
    return ids;
  }, [dragState, workers]);

  // Sync eligible worker columns to a SharedValue bitmask so worklets can check without bridge
  useEffect(() => {
    if (!eligibleWorkerIds) { eligibleColsMask.value = 0; return; }
    let mask = 0;
    (listWorkerColumns || []).forEach((worker, colIdx) => {
      if (worker && eligibleWorkerIds.has(worker.id)) mask |= (1 << colIdx);
    });
    eligibleColsMask.value = mask || -1; // -1 = all bits set when no eligible workers found
  }, [eligibleWorkerIds, listWorkerColumns]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Tap handlers ──
  const handleWorkerHeaderTap = useCallback((tapX) => {
    if (tapX >= ROLES_COL_X || tapX < WORKER_AREA_X) {
      onHighlightListCell?.(null);
      return;
    }
    const stripX  = tapX - WORKER_AREA_X + hOffsetShared.value;
    const colIdx  = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
    if (colIdx < 0 || colIdx >= TOTAL_WORKER_COLS) return;
    if (stripX - colIdx * (WORKER_COL_WIDTH + COL_GAP) > WORKER_COL_WIDTH) return;
    if (highlightedListCell?.type === 'header' && highlightedListCell.colIndex === colIdx) {
      onHighlightListCell?.(null);
    } else {
      onHighlightListCell?.({ type: 'header', colIndex: colIdx });
    }
  }, [highlightedListCell, onHighlightListCell]); // eslint-disable-line react-hooks/exhaustive-deps

  // Long-press on header circle → remove worker from column + unassign their entries for this month
  const handleWorkerHeaderLongPress = useCallback((tapX) => {
    if (tapX >= ROLES_COL_X || tapX < WORKER_AREA_X) return;
    const stripX = tapX - WORKER_AREA_X + hOffsetShared.value;
    const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
    if (colIdx < 0 || colIdx >= TOTAL_WORKER_COLS) return;
    if (stripX - colIdx * (WORKER_COL_WIDTH + COL_GAP) > WORKER_COL_WIDTH) return;
    const worker = listWorkerColumns?.[colIdx];
    if (worker) {
      ScheduleDB.unassignEntriesForWorkerInMonth(worker.id, year, month)
        .then(() => onRefreshEntries?.())
        .catch(e => console.error('unassignForMonth error', e));
      onListColumnWorkerAssign?.(colIdx, null);
    }
  }, [listWorkerColumns, onListColumnWorkerAssign, year, month, onRefreshEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDataTap = useCallback((tapX, tapY) => {
    const dayIdx = Math.floor(tapY / (rowHeightRef.current + ROW_GAP));
    if (dayIdx < 0 || dayIdx >= daysInMonth) return;
    const dayNum  = dayIdx + 1;
    const m       = String(month + 1).padStart(2, '0');
    const d       = String(dayNum).padStart(2, '0');
    const dateStr = `${year}-${m}-${d}`;

    if (tapX >= ROLES_COL_X) {
      const entries = (scheduleEntries[dateStr] || []).filter(e => !e.worker_id);
      const maxPage = Math.ceil(entries.length / PILLS_PER_CELL);
      if (maxPage > 1) {
        const rowY = dayIdx * (rowHeightRef.current + ROW_GAP);
        setRolePages(prev => ({
          ...prev,
          [dateStr]: ((prev[dateStr] || 0) + 1) % maxPage,
        }));
        triggerPulse(rowY, dateStr);
      }
      return;
    }

    if (tapX < WORKER_AREA_X) { onHighlightListCell?.(null); return; }

    const stripX = tapX - WORKER_AREA_X + hOffsetShared.value;
    const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
    if (colIdx < 0 || colIdx >= TOTAL_WORKER_COLS) return;
    if (stripX - colIdx * (WORKER_COL_WIDTH + COL_GAP) > WORKER_COL_WIDTH) return;
    const worker = listWorkerColumns?.[colIdx];
    if (!worker) return;

    if (
      highlightedListCell?.type === 'cell' &&
      highlightedListCell.colIndex === colIdx &&
      highlightedListCell.dayNum === dayNum
    ) {
      onHighlightListCell?.(null);
    } else {
      onHighlightListCell?.({ type: 'cell', colIndex: colIdx, dayNum, dateStr, workerId: worker.id });
    }
  }, [daysInMonth, month, year, scheduleEntries, listWorkerColumns, highlightedListCell, onHighlightListCell, triggerPulse]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Drag callbacks ──
  const clearDrag = useCallback(() => {
    setDragState(null);
    hoveredColSV.value = -1;
    if (isListDragging) isListDragging.value = false;
    onListDragEnd?.();
  }, [isListDragging, onListDragEnd]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDragBegin = useCallback((localX, localY, absX, absY) => {
    const rows = dataRowsRef.current;
    const dayIdx = Math.floor(localY / (rowHeightRef.current + ROW_GAP));
    if (dayIdx < 0 || dayIdx >= rows.length) return;
    const row = rows[dayIdx];

    let found = null;

    if (localX >= ROLES_COL_X) {
      // Roles column — unassigned pills
      const relY = localY - row.rowY - PILL_TOP_PAD;
      const pillIdx = Math.max(0, Math.floor(relY / (PILL_HEIGHT + PILL_GAP)));
      const rp = row.rolePills?.[pillIdx];
      if (rp) {
        found = {
          entryId: rp.entryId, roleId: rp.roleId, roleName: rp.t,
          roleColor: rp.color, sourceDateStr: row.dateStr, sourceWorkerId: null,
        };
      }
    } else if (localX >= WORKER_AREA_X) {
      // Worker columns
      const stripX = localX - WORKER_AREA_X + hOffsetShared.value;
      const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
      if (colIdx >= 0 && colIdx < TOTAL_WORKER_COLS) {
        const worker = listWorkerColumns?.[colIdx];
        const wc = row.workerCells?.[colIdx];
        const relY = localY - row.rowY - PILL_TOP_PAD;
        const pillIdx = Math.max(0, Math.floor(relY / (PILL_HEIGHT + PILL_GAP)));
        const p = wc?.pills?.[pillIdx];
        if (p && worker) {
          found = {
            entryId: p.entryId, roleId: p.roleId, roleName: p.t,
            roleColor: p.color, sourceDateStr: row.dateStr, sourceWorkerId: worker.id,
          };
        }
      }
    }

    if (found) {
      setDragState(found);
      onListDragStart?.({ roleName: found.roleName, roleColor: found.roleColor });
    }
  }, [listWorkerColumns, hOffsetShared, onListDragStart]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleDragEnd = useCallback(async (absX, absY) => {
    if (!dragState) return;
    const { entryId, sourceDateStr } = dragState;
    const canvasX = absX - LIST_PADDING;

    if (absY > SCREEN_HEIGHT * 0.75) {
      // Bottom zone → DELETE entry
      await ScheduleDB.removeEntry(entryId);
    } else if (canvasX >= ROLES_COL_X) {
      // Szerepek column → UNASSIGN
      await ScheduleDB.removeWorkerFromEntry(entryId);
    } else if (canvasX >= WORKER_AREA_X) {
      // Worker column → ASSIGN (only if eligible)
      const stripX = canvasX - WORKER_AREA_X + hOffsetShared.value;
      const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
      if (colIdx >= 0 && colIdx < TOTAL_WORKER_COLS) {
        const worker = listWorkerColumns?.[colIdx];
        if (worker && (!eligibleWorkerIds || eligibleWorkerIds.has(worker.id))) {
          await ScheduleDB.assignWorkerToEntry(entryId, worker.id);
        }
      }
    }

    clearDrag();
    onRefreshEntries?.();
  }, [dragState, listWorkerColumns, hOffsetShared, eligibleWorkerIds, clearDrag, onRefreshEntries]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Worker drop from BottomCard into list view (called from App.js) ──
  useEffect(() => {
    if (!listWorkerDropRef) return;
    listWorkerDropRef.current = (worker, absX) => {
      const canvasX = absX - LIST_PADDING;
      if (canvasX < WORKER_AREA_X || canvasX >= ROLES_COL_X) return;
      const stripX = canvasX - WORKER_AREA_X + hOffsetShared.value;
      const colIdx = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
      if (colIdx >= 0 && colIdx < TOTAL_WORKER_COLS) {
        onListColumnWorkerAssign?.(colIdx, worker);
      }
    };
  }, [listWorkerDropRef, onListColumnWorkerAssign]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Roles column coordinate wrappers (x is local to the roles overlay view) ──
  // Declared after handleDragBegin/handleDataTap to avoid temporal dead zone
  const handleRolesDragBegin = useCallback((localX, localY, absX, absY) => {
    handleDragBegin(localX + ROLES_COL_X, localY, absX, absY);
  }, [handleDragBegin]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRolesTap = useCallback((localX, localY) => {
    handleDataTap(localX + ROLES_COL_X, localY);
  }, [handleDataTap]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Gestures ──
  const makePan = () =>
    Gesture.Pan()
      .simultaneousWithExternalGesture(nativeScrollRef)
      .activeOffsetX([-8, 8])
      .failOffsetY([-20, 20])
      .onBegin(() => { 'worklet'; hStartShared.value = hOffsetShared.value; })
      .onUpdate((e) => {
        'worklet';
        hOffsetShared.value = Math.max(0, Math.min(MAX_H_OFFSET, hStartShared.value - e.translationX));
      });

  const headerTap       = Gesture.Tap().maxDeltaY(8).onEnd((e) => { 'worklet'; runOnJS(handleWorkerHeaderTap)(e.x); });
  const headerLongPress = Gesture.LongPress().minDuration(500).onStart((e) => { 'worklet'; runOnJS(handleWorkerHeaderLongPress)(e.x); });
  const dataTap         = Gesture.Tap().maxDeltaY(8).onEnd((e) => { 'worklet'; runOnJS(handleDataTap)(e.x, e.y); });

  const listDragPan = Gesture.Pan()
    .activateAfterLongPress(400)
    // Fail immediately if user moves vertically before long-press fires → allows normal scroll
    .failOffsetY([-18, 18])
    .onBegin(() => { 'worklet'; })
    .onStart((e) => {
      'worklet';
      // Set immediately on UI thread so onUpdate sees it without bridge delay
      if (isListDragging) isListDragging.value = true;
      if (listDragX) listDragX.value = e.absoluteX;
      if (listDragY) listDragY.value = e.absoluteY;
      runOnJS(handleDragBegin)(e.x, e.y, e.absoluteX, e.absoluteY);
    })
    .onUpdate((e) => {
      'worklet';
      if (!isListDragging || !isListDragging.value) return;
      if (listDragX) listDragX.value = e.absoluteX;
      if (listDragY) listDragY.value = e.absoluteY;
      // Track hovered column purely on UI thread — no bridge crossing
      const canvasX = e.absoluteX - LIST_PADDING;
      let newCol = -1;
      if (canvasX >= WORKER_AREA_X && canvasX < ROLES_COL_X) {
        const stripX = canvasX - WORKER_AREA_X + hOffsetShared.value;
        const col = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
        if (col >= 0 && col < TOTAL_WORKER_COLS) newCol = col;
      }
      if (newCol !== hoveredColSV.value) hoveredColSV.value = newCol;
    })
    .onEnd((e) => {
      'worklet';
      runOnJS(handleDragEnd)(e.absoluteX, e.absoluteY);
    })
    .onFinalize(() => {
      'worklet';
      if (isListDragging && isListDragging.value) {
        isListDragging.value = false;
        runOnJS(clearDrag)();
      }
    });

  // Roles column drag pan — no horizontal pan (roles column never intercepts horizontal swipe)
  const rolesListDragPan = Gesture.Pan()
    .activateAfterLongPress(400)
    .failOffsetY([-18, 18])
    .onBegin(() => { 'worklet'; })
    .onStart((e) => {
      'worklet';
      if (isListDragging) isListDragging.value = true;
      if (listDragX) listDragX.value = e.absoluteX;
      if (listDragY) listDragY.value = e.absoluteY;
      runOnJS(handleRolesDragBegin)(e.x, e.y, e.absoluteX, e.absoluteY);
    })
    .onUpdate((e) => {
      'worklet';
      if (!isListDragging || !isListDragging.value) return;
      if (listDragX) listDragX.value = e.absoluteX;
      if (listDragY) listDragY.value = e.absoluteY;
      // Track hovered column purely on UI thread — no bridge crossing
      const canvasX = e.absoluteX - LIST_PADDING;
      let newCol = -1;
      if (canvasX >= WORKER_AREA_X && canvasX < ROLES_COL_X) {
        const stripX = canvasX - WORKER_AREA_X + hOffsetShared.value;
        const col = Math.floor(stripX / (WORKER_COL_WIDTH + COL_GAP));
        if (col >= 0 && col < TOTAL_WORKER_COLS) newCol = col;
      }
      if (newCol !== hoveredColSV.value) hoveredColSV.value = newCol;
    })
    .onEnd((e) => {
      'worklet';
      runOnJS(handleDragEnd)(e.absoluteX, e.absoluteY);
    })
    .onFinalize(() => {
      'worklet';
      if (isListDragging && isListDragging.value) {
        isListDragging.value = false;
        runOnJS(clearDrag)();
      }
    });

  const rolesDataTap  = Gesture.Tap().maxDeltaY(8).onEnd((e) => { 'worklet'; runOnJS(handleRolesTap)(e.x, e.y); });
  const rolesGesture  = Gesture.Race(rolesListDragPan, rolesDataTap);

  const headerGesture = Gesture.Race(makePan(), headerLongPress, headerTap);
  const dataGesture   = Gesture.Race(listDragPan, makePan(), dataTap);

  // ── Canvas keys ──
  const workerColKey  = (listWorkerColumns || []).map(w => w?.id || '').join(',');
  const hlKey         = highlightedListCell
    ? `${highlightedListCell.type}-${highlightedListCell.colIndex}-${highlightedListCell.dayNum || ''}`
    : 'none';
  const totalEntries  = Object.values(scheduleEntries).reduce((s, a) => s + a.length, 0);

  const dragKey       = dragState ? dragState.roleId : 'nodrag';
  // hoverKey intentionally excluded — hover state is now handled by WorkerHoverOverlay overlay
  // (SharedValue-driven) to avoid destroying/recreating Canvas GPU context on every hover change
  const workerHdrKey  = `whdr-${month}-${year}-${workerColKey}-${hlKey}-${dragKey}`;
  const workerDataKey = `wdata-${month}-${year}-${totalEntries}-${workerColKey}-${hlKey}-${dragKey}`;
  const dayHdrKey     = `dhdr-${month}-${year}`;
  const dayDataKey    = `ddata-${month}-${year}`;
  const rolesHdrKey   = `rhdr-${month}-${year}`;
  const rolesDataKey  = `rdata-${month}-${year}-${totalEntries}-${dragKey}`;

  const { napText, napX, napY, rolesHdrText, rolesHdrX, rolesHdrY, headerCols } = headerLayout;

  // Pulsed row data (for overlay canvas)
  const pulsedRowData = pulsedRow ? dataRows.find(r => r.dateStr === pulsedRow.dateStr) : null;

  return (
    <View style={styles.container}>
      {/* Month header — fixed, no vertical translate */}
      <View
        style={styles.monthHeader}
        onLayout={e => setMonthHeaderHeight(e.nativeEvent.layout.height)}
      >
        <TouchableOpacity onPress={onPrevMonth} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.monthText}>{monthNames[month]} {year}</Text>
        <TouchableOpacity onPress={onNextMonth} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {/* Content area (no padding — inherits from container's paddingHorizontal) */}
      <View style={styles.contentArea}>

        {/* ── HEADER ── */}
        <View style={{ width: CANVAS_WIDTH, height: HEADER_HEIGHT }}>
          {/* Worker col headers: wide canvas, GPU-translated */}
          <View style={[styles.workerClip, { height: HEADER_HEIGHT }]}>
            <Animated.View style={[{ width: WORKER_STRIP_WIDTH, height: HEADER_HEIGHT }, animatedWorkerStyle]}>
              <Canvas key={workerHdrKey} style={{ width: WORKER_STRIP_WIDTH, height: HEADER_HEIGHT }}>
                {headerCols.map(({ colIdx, cx, worker, isHl, plusX, color }) => {
                  const ccx = cx + WORKER_COL_WIDTH / 2;
                  const ccy = HEADER_HEIGHT / 2;
                  return !worker ? (
                    <Group key={`hcol-${colIdx}`}>
                      <Circle cx={ccx} cy={ccy} r={WORKER_CIRCLE_R}
                        color={isHl ? '#C8E6C9' : '#F0F0F0'} />
                      <SkiaText x={plusX} y={ccy + 5} text="+" font={dayFont}
                        color={isHl ? COLORS.success : COLORS.textSecondary} />
                    </Group>
                  ) : (
                    // Only draw highlight ring in canvas — circle/icon rendered as RN overlay
                    // Dim/highlight now handled by WorkerHoverOverlay (no React re-render on hover)
                    <Group key={`hcol-${colIdx}`}>
                      {isHl && <Circle cx={ccx} cy={ccy} r={WORKER_CIRCLE_R + 3} color={color} opacity={0.35} />}
                    </Group>
                  );
                })}
              </Canvas>
              {/* Worker circle/photo/icon overlays — React Native for Ionicons + photo_uri support */}
              {headerCols.map(({ colIdx, cx, worker, gradient, photo_uri, icon_slot }) => {
                if (!worker) return null;
                const centerX = cx + WORKER_COL_WIDTH / 2;
                const r = WORKER_CIRCLE_R;
                const iconConfig = getIconForSlot(icon_slot);
                return (
                  <View
                    key={`hdr-circle-${colIdx}`}
                    style={{
                      position: 'absolute',
                      left: centerX - r,
                      top: HEADER_HEIGHT / 2 - r,
                      width: r * 2,
                      height: r * 2,
                      borderRadius: r,
                      overflow: 'hidden',
                    }}
                  >
                    {photo_uri ? (
                      <Image source={{ uri: photo_uri }} style={{ width: r * 2, height: r * 2 }} />
                    ) : (
                      <LinearGradient colors={gradient} start={{x:0,y:0}} end={{x:1,y:1}} style={{ width: r * 2, height: r * 2, justifyContent: 'center', alignItems: 'center' }}>
                        <Ionicons name={iconConfig.iconName} size={Math.floor(r * 0.85)} color="#FFFFFF" />
                      </LinearGradient>
                    )}
                  </View>
                );
              })}
              {/* Hover overlay — SharedValue driven, no React re-render on column hover */}
              <WorkerHoverOverlay
                hoveredColSV={hoveredColSV}
                isListDragging={isListDragging}
                eligibleColsMask={eligibleColsMask}
                height={HEADER_HEIGHT}
              />
            </Animated.View>
          </View>

          {/* Day col header — static, on top */}
          <View style={styles.dayColAbsolute}>
            <Canvas key={dayHdrKey} style={{ width: DAY_COL_WIDTH, height: HEADER_HEIGHT }}>
              <RoundedRect x={0} y={6} width={DAY_COL_WIDTH} height={HEADER_HEIGHT - 12} r={8} color="#E8E8E8" />
              <SkiaText x={napX} y={napY} text={napText} font={dayFont} color={COLORS.textSecondary} />
            </Canvas>
          </View>

          {/* Roles col header — static, on top */}
          <View style={styles.rolesColAbsolute}>
            <Canvas key={rolesHdrKey} style={{ width: ROLES_COL_WIDTH, height: HEADER_HEIGHT }}>
              <RoundedRect x={0} y={6} width={ROLES_COL_WIDTH} height={HEADER_HEIGHT - 12} r={8} color="#E3EAF2" />
              <SkiaText x={rolesHdrX} y={rolesHdrY} text={rolesHdrText} font={hdrFont} color="#4A6FA5" />
            </Canvas>
          </View>

          {/* Header gesture overlay */}
          <GestureDetector gesture={headerGesture}>
            <View style={StyleSheet.absoluteFill} />
          </GestureDetector>
        </View>

        {/* ── DATA ── */}
        <NativeViewGestureHandler ref={nativeScrollRef}>
          <ScrollView
            style={styles.scrollView}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={e => { scrollOffsetRef.current = e.nativeEvent.contentOffset.y; }}
            contentContainerStyle={{ paddingBottom: NAV_HEIGHT + bottomInset }}
          >
            <View style={{ width: CANVAS_WIDTH, height: dataHeight }}>

              {/* Worker columns — wide canvas, GPU-translated */}
              <View style={[styles.workerClip, { height: dataHeight }]}>
                <Animated.View style={[{ width: WORKER_STRIP_WIDTH, height: dataHeight }, animatedWorkerStyle]}>
                  <Canvas key={workerDataKey} style={{ width: WORKER_STRIP_WIDTH, height: dataHeight }}>
                    {dataRows.map(({ dayNum, rowY, workerCells }) => (
                      <Group key={`wcols-${dayNum}`}>
                        {workerCells.map(({ colIdx, cx, empty, isHl, pills, overflow, ovText, ovW }) =>
                          empty ? (
                            <Group key={`wc-${colIdx}`}>
                              <RoundedRect x={cx} y={rowY} width={WORKER_COL_WIDTH} height={rowHeight} r={8}
                                color="#EBEBEB" />
                            </Group>
                          ) : (
                            // Dim/highlight handled by WorkerHoverOverlay overlay (no React re-render)
                            <Group key={`wc-${colIdx}`}>
                              <RoundedRect x={cx} y={rowY} width={WORKER_COL_WIDTH} height={rowHeight} r={8}
                                color={isHl ? '#E3F2FD' : '#FFFFFF'} />
                              {(pills || []).map((p, i) => (
                                <Group key={`wp-${i}`}>
                                  <RoundedRect x={p.px} y={p.py} width={p.pw} height={PILL_HEIGHT} r={PILL_R} color={p.color} />
                                  <SkiaText x={p.tx} y={p.py + 14} text={p.t} font={pillFont} color="#FFFFFF" />
                                </Group>
                              ))}
                              {overflow > 0 && (
                                <SkiaText x={cx + WORKER_COL_WIDTH - ovW - 3} y={rowY + rowHeight - 5}
                                  text={ovText} font={pillFont} color={COLORS.textSecondary} />
                              )}
                            </Group>
                          )
                        )}
                      </Group>
                    ))}
                  </Canvas>
                  {/* Hover overlay — SharedValue driven, covers full data strip height */}
                  <WorkerHoverOverlay
                    hoveredColSV={hoveredColSV}
                    isListDragging={isListDragging}
                    eligibleColsMask={eligibleColsMask}
                    height={dataHeight}
                  />
                </Animated.View>
              </View>

              {/* Day column — static, absolute, on top */}
              <View style={[styles.dayColAbsolute, { height: dataHeight }]}>
                <Canvas key={dayDataKey} style={{ width: DAY_COL_WIDTH, height: dataHeight }}>
                  {dataRows.map(({ dayNum, rowY, isRedDay, dayStr, dayTextX, dayTextY }) => (
                    <Group key={`day-${dayNum}`}>
                      <RoundedRect x={0} y={rowY} width={DAY_COL_WIDTH} height={rowHeight} r={8}
                        color={isRedDay ? '#FFE8E8' : '#F5F5F5'} />
                      <SkiaText x={dayTextX} y={dayTextY} text={dayStr} font={dayFont}
                        color={isRedDay ? COLORS.error : COLORS.text} />
                    </Group>
                  ))}
                </Canvas>
              </View>

              {/* Roles column — static, absolute, on top */}
              <View style={[styles.rolesColAbsolute, { height: dataHeight }]}>
                <Canvas key={rolesDataKey} style={{ width: ROLES_COL_WIDTH, height: dataHeight }}>
                  {dataRows.map(({ dayNum, rowY, rolePills, hasMultiPage, pageText, indW, indX, indTextX }) => (
                    <Group key={`roles-${dayNum}`}>
                      <RoundedRect x={0} y={rowY} width={ROLES_COL_WIDTH} height={rowHeight} r={8}
                        color="#EEF3FA" />
                      {rolePills.map((p, i) => (
                        <Group key={`rp-${i}`}>
                          <RoundedRect x={rpx} y={p.py} width={rpw} height={PILL_HEIGHT} r={PILL_R} color={p.color} />
                          <SkiaText x={p.tx} y={p.py + 14} text={p.t} font={pillFont} color="#FFFFFF" />
                        </Group>
                      ))}
                      {hasMultiPage && (
                        <Group>
                          {/* Black pill — matching calendar day-cell page indicator style */}
                          <RoundedRect
                            x={indX} y={rowY + INDICATOR_Y_IN_ROW}
                            width={indW} height={INDICATOR_HEIGHT}
                            r={INDICATOR_HEIGHT / 2}
                            color="#000000" opacity={0.5}
                          />
                          <SkiaText
                            x={indTextX} y={rowY + INDICATOR_Y_IN_ROW + INDICATOR_HEIGHT - 3}
                            text={pageText} font={pageFont} color="#FFFFFF"
                          />
                        </Group>
                      )}
                    </Group>
                  ))}
                </Canvas>
              </View>

              {/* Worker+day area gesture overlay — horizontal pan included */}
              <GestureDetector gesture={dataGesture}>
                <View style={{ position: 'absolute', top: 0, left: 0, right: ROLES_COL_WIDTH, bottom: 0 }} />
              </GestureDetector>
              {/* Roles column gesture overlay — no horizontal pan (drag goes leftward to worker cols) */}
              <GestureDetector gesture={rolesGesture}>
                <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: ROLES_COL_WIDTH }} />
              </GestureDetector>

            </View>
          </ScrollView>
        </NativeViewGestureHandler>

        {/* ── PULSE OVERLAY — roles cell tap animation ──
            Positioned within contentArea (no paddingHorizontal here):
              top = HEADER_HEIGHT + rowY - scrollOffset */}
        {pulsedRowData && (() => {
          const overlayTop = HEADER_HEIGHT + pulsedRow.rowY - scrollOffsetRef.current;
          if (overlayTop < -rowHeight || overlayTop > SCREEN_HEIGHT) return null;
          return (
            <Animated.View
              pointerEvents="none"
              style={[{
                position: 'absolute',
                left: ROLES_COL_X,
                top: overlayTop,
                width: ROLES_COL_WIDTH,
                height: rowHeight,
              }, pulseStyle]}
            >
              <Canvas style={{ width: ROLES_COL_WIDTH, height: rowHeight }}>
                <RoundedRect x={0} y={0} width={ROLES_COL_WIDTH} height={rowHeight} r={8} color="#EEF3FA" />
                {pulsedRowData.rolePills.map((p, i) => {
                  const localPy = PILL_TOP_PAD + i * (PILL_HEIGHT + PILL_GAP);
                  return (
                    <Group key={`po-${i}`}>
                      <RoundedRect x={rpx} y={localPy} width={rpw} height={PILL_HEIGHT} r={PILL_R} color={p.color} />
                      <SkiaText x={p.tx} y={localPy + 14} text={p.t} font={pillFont} color="#FFFFFF" />
                    </Group>
                  );
                })}
                {pulsedRowData.hasMultiPage && (
                  <Group>
                    <RoundedRect
                      x={pulsedRowData.indX} y={INDICATOR_Y_IN_ROW}
                      width={pulsedRowData.indW} height={INDICATOR_HEIGHT}
                      r={INDICATOR_HEIGHT / 2}
                      color="#000000" opacity={0.5}
                    />
                    <SkiaText
                      x={pulsedRowData.indTextX} y={INDICATOR_Y_IN_ROW + INDICATOR_HEIGHT - 3}
                      text={pulsedRowData.pageText} font={pageFont} color="#FFFFFF"
                    />
                  </Group>
                )}
              </Canvas>
            </Animated.View>
          );
        })()}

      </View>{/* contentArea */}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 100,          // Push content below HeaderCard (68 base + 32 mode strip height)
    paddingHorizontal: LIST_PADDING, // 16 — matches CalendarCarousel slideContent
    backgroundColor: '#F5F5F5',
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 1, // Match CalendarCarousel header exactly
  },
  chevronBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  monthText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.text,
  },
  contentArea: {
    flex: 1,
    // No additional padding — horizontal padding already on container.
    // position: relative so pulse overlay positions correctly within this area.
  },
  scrollView: { flex: 1 },
  // Worker clip: positioned after day col, only WORKER_AREA_WIDTH wide
  workerClip: {
    position: 'absolute',
    left: WORKER_AREA_X,
    top: 0,
    width: WORKER_AREA_WIDTH,
    overflow: 'hidden',
  },
  // Day column: static, absolute left
  dayColAbsolute: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: DAY_COL_WIDTH,
  },
  // Roles column: static, absolute right
  rolesColAbsolute: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: ROLES_COL_WIDTH,
  },
});

export default SkiaListView;
