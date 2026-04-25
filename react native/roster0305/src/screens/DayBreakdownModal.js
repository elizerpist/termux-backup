import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Dimensions,
  Image,
  PanResponder,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getIconForSlot, getRoleColorForSlot, getSkillColorForSlot, getRoleGradientForSlot, getSkillGradientForSlot } from '../utils/slotManager';
import { entryGradient, workerColorA, shiftColorA } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';
import { ScheduleDB } from '../database/ScheduleDB';
import { WorkerDB } from '../database/WorkerDB';
import { DayColumnDB } from '../database/DayColumnDB';
import { generateId } from '../utils/idGenerator';

const SNAP_GRADIENT = ['#2ECDC4', '#29ABE2'];
const SNAP_THRESHOLD_PX = 28; // px from a column boundary to be in snap-insert zone

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const PX_PER_HOUR = 60; // 60px per hour = 1px per minute
const TIME_AXIS_WIDTH = 48;
const COLUMN_GAP = 4;
const LABEL_OFFSET = 0; // skill labels now live above the box as sibling elements (no offset needed)
// Equal vertical padding for shift boxes: matches the visible horizontal gap
// (column marginHorizontal:2 + COLUMN_GAP + role inner offset:3 = 9px per side)
const SHIFT_PAD = 9;

// ─── Time utilities ────────────────────────────────────────────────────────────

const timeToMinutes = (t) => {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const minutesToTimeLabel = (totalMin) => {
  const h = Math.floor(totalMin / 60) % 24;
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const getDuration = (start, end) => {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  return e > s ? e - s : 1440 - s + e;
};

const timesOverlap = (aStart, aEnd, bStart, bEnd) => {
  let aS = timeToMinutes(aStart), aE = timeToMinutes(aEnd);
  let bS = timeToMinutes(bStart), bE = timeToMinutes(bEnd);
  if (aE <= aS) aE += 1440;
  if (bE <= bS) bE += 1440;
  return aS < bE && bS < aE;
};

// Split overlapping entries within a skill group into sub-columns
// so that same-start-time roles appear side by side instead of stacked.
function buildSubColumns(entries) {
  const sorted = [...entries].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
  const subCols = [];
  for (const entry of sorted) {
    let placed = false;
    for (const sc of subCols) {
      const fits = sc.every(existing =>
        !timesOverlap(entry.start_time, entry.end_time, existing.start_time, existing.end_time)
      );
      if (fits) {
        sc.push(entry);
        placed = true;
        break;
      }
    }
    if (!placed) subCols.push([entry]);
  }
  return subCols;
}

// ─── Hungarian month abbreviations ───────────────────────────────────────────
const MONTH_ABBR = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];

const formatDateHeader = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return `${y}. ${MONTH_ABBR[m - 1]} ${d}.`;
};

// ─── Column layout algorithm ──────────────────────────────────────────────────

// roleSkillMap: { role_id → { skill_id, skill_name, skill_color_slot } }
// Used to group shift-sourced entries by their underlying skill membership
function buildGroups(entries, roleSkillMap = {}) {
  const skillGroups = {};
  const soloEntries = [];

  for (const entry of entries) {
    // Day-specific local group (created in DayBreakdownModal, no global skill record)
    if (entry.source_type === 'local_group' && entry.source_id) {
      const key = `lg:${entry.source_id}`;
      if (!skillGroups[key]) {
        skillGroups[key] = {
          id: `local_${entry.source_id}`,
          type: 'skill',
          sourceId: entry.source_id,
          colorSlot: entry.color_slot,
          skillName: null,
          entries: [],
          minStart: entry.start_time,
          maxEnd: entry.end_time,
          workerId: entry.worker_id || null,
          workerName: entry.worker_name || null,
          workerColorSlot: entry.worker_color_slot || null,
          workerIconSlot: entry.worker_icon_slot || null,
        };
      }
      const g = skillGroups[key];
      g.entries.push(entry);
      if (timeToMinutes(entry.start_time) < timeToMinutes(g.minStart)) g.minStart = entry.start_time;
      const gEndAbs = timeToMinutes(g.maxEnd) < timeToMinutes(g.minStart) ? timeToMinutes(g.maxEnd) + 1440 : timeToMinutes(g.maxEnd);
      const eEndAbs = timeToMinutes(entry.end_time) < timeToMinutes(entry.start_time) ? timeToMinutes(entry.end_time) + 1440 : timeToMinutes(entry.end_time);
      if (eEndAbs > gEndAbs) g.maxEnd = entry.end_time;
      continue;
    }

    // Determine skill grouping:
    // 1. Direct skill source → use source_id as skill key
    // 2. Shift source BUT role belongs to a known skill → use that skill as key
    const directSkill = entry.source_type === 'skill' && entry.source_id;
    // Only infer skill for entries still inside a shift (parent_shift_id set).
    // Entries dragged out of a shift (parent_shift_id = null) become solo groups — not skill-grouped.
    const inferredSkill = !directSkill && !!entry.parent_shift_id && roleSkillMap[entry.role_id];
    const skillKey = directSkill ? entry.source_id : (inferredSkill ? inferredSkill.skill_id : null);
    const skillName = directSkill ? (entry.skill_name || null) : (inferredSkill ? inferredSkill.skill_name : null);
    const skillColorSlot = directSkill ? (entry.skill_color_slot ?? entry.color_slot) : (inferredSkill ? inferredSkill.skill_color_slot : null);

    if (skillKey) {
      const key = skillKey;
      if (!skillGroups[key]) {
        skillGroups[key] = {
          id: `skill_${key}`,
          type: 'skill',
          sourceId: key,
          colorSlot: skillColorSlot ?? entry.color_slot,
          skillName: skillName,
          entries: [],
          minStart: entry.start_time,
          maxEnd: entry.end_time,
          workerId: entry.worker_id || null,
          workerName: entry.worker_name || null,
          workerColorSlot: entry.worker_color_slot || null,
          workerIconSlot: entry.worker_icon_slot || null,
        };
      }
      const g = skillGroups[key];
      g.entries.push(entry);
      if (timeToMinutes(entry.start_time) < timeToMinutes(g.minStart)) {
        g.minStart = entry.start_time;
      }
      const gEndAbs = timeToMinutes(g.maxEnd) < timeToMinutes(g.minStart)
        ? timeToMinutes(g.maxEnd) + 1440 : timeToMinutes(g.maxEnd);
      const eEndAbs = timeToMinutes(entry.end_time) < timeToMinutes(entry.start_time)
        ? timeToMinutes(entry.end_time) + 1440 : timeToMinutes(entry.end_time);
      if (eEndAbs > gEndAbs) g.maxEnd = entry.end_time;
    } else {
      soloEntries.push({
        id: `solo_${entry.id}`,
        type: 'solo',
        sourceId: null,
        colorSlot: entry.color_slot,
        entries: [entry],
        minStart: entry.start_time,
        maxEnd: entry.end_time,
        workerId: entry.worker_id || null,
        workerName: entry.worker_name || null,
        workerColorSlot: entry.worker_color_slot || null,
        workerIconSlot: entry.worker_icon_slot || null,
      });
    }
  }

  return [...Object.values(skillGroups), ...soloEntries];
}

function computeColumns(entries, roleSkillMap = {}) {
  if (!entries.length) return [];
  const groups = buildGroups(entries, roleSkillMap);
  groups.sort((a, b) => timeToMinutes(a.minStart) - timeToMinutes(b.minStart));

  const columns = [];

  for (const group of groups) {
    let placed = false;
    for (const col of columns) {
      const fits = col.groups.every(existing =>
        !timesOverlap(group.minStart, group.maxEnd, existing.minStart, existing.maxEnd)
      );
      if (fits) {
        col.groups.push(group);
        placed = true;
        break;
      }
    }
    if (!placed) {
      columns.push({ id: columns.length, groups: [group] });
    }
  }

  // Worker per column: if all groups share same worker, assign it
  for (const col of columns) {
    const workerIds = col.groups.map(g => g.workerId).filter(Boolean);
    if (workerIds.length > 0 && workerIds.every(w => w === workerIds[0])) {
      const first = col.groups.find(g => g.workerId === workerIds[0]);
      col.workerId = first.workerId;
      col.workerName = first.workerName;
      col.workerColorSlot = first.workerColorSlot;
      col.workerIconSlot = first.workerIconSlot;
    } else {
      col.workerId = null;
      col.workerName = null;
      col.workerColorSlot = null;
      col.workerIconSlot = null;
    }
  }

  return columns;
}

// Build a map of shift pixel spans for drag-target detection.
// Returns: Map<parent_shift_id, { min, max, pixelLeft, pixelRight }>
function buildShiftSpans(cols, cw) {
  const spans = new Map();
  for (let i = 0; i < cols.length; i++) {
    for (const g of cols[i].groups) {
      const sid = g.entries[0]?.parent_shift_id;
      if (!sid) continue;
      if (!spans.has(sid)) spans.set(sid, { min: i, max: i });
      const s = spans.get(sid);
      if (i < s.min) s.min = i;
      if (i > s.max) s.max = i;
    }
  }
  for (const span of spans.values()) {
    span.pixelLeft = span.min * cw;
    span.pixelRight = (span.max + 1) * cw;
  }
  return spans;
}

function computeTimeRange(entries) {
  if (!entries.length) return { rangeStart: 6 * 60, rangeEnd: 22 * 60 };
  let minStart = Infinity, maxEnd = -Infinity;
  for (const e of entries) {
    const s = timeToMinutes(e.start_time);
    const eMin = timeToMinutes(e.end_time);
    const actualEnd = eMin > s ? eMin : eMin + 1440;
    if (s < minStart) minStart = s;
    if (actualEnd > maxEnd) maxEnd = actualEnd;
  }
  let start = Math.max(0, Math.floor((minStart - 30) / 60) * 60);
  let end = Math.min(1440, Math.ceil((maxEnd + 30) / 60) * 60);
  if (end - start < 4 * 60) {
    const extra = Math.ceil((4 * 60 - (end - start)) / 2 / 60) * 60;
    start = Math.max(0, start - extra);
    end = Math.min(1440, end + extra);
  }
  return { rangeStart: start, rangeEnd: end };
}

// ─── Worker circle ────────────────────────────────────────────────────────────

const WorkerCircle = ({ worker, onPress, size = 44 }) => {
  if (!worker) {
    return (
      <TouchableOpacity
        style={[styles.workerCircle, { width: size, height: size, borderRadius: size / 2, backgroundColor: '#E5E5E5' }]}
        onPress={onPress}
      >
        <Ionicons name="add" size={size * 0.45} color="#999" />
      </TouchableOpacity>
    );
  }

  const color = workerColorA(worker.color_slot);
  const iconName = getIconForSlot(worker.icon_slot)?.iconName || 'person';

  if (worker.photo_uri) {
    return (
      <TouchableOpacity onPress={onPress}>
        <Image source={{ uri: worker.photo_uri }}
          style={{ width: size, height: size, borderRadius: size / 2 }} />
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.workerCircle, { width: size, height: size, borderRadius: size / 2, backgroundColor: color }]}
      onPress={onPress}
    >
      <Ionicons name={iconName} size={size * 0.45} color="#FFF" />
    </TouchableOpacity>
  );
};

// ─── Worker picker ────────────────────────────────────────────────────────────

const WorkerPicker = ({ workers, onSelect, onClose }) => (
  <View style={styles.pickerContainer}>
    <View style={styles.pickerHeader}>
      <Text style={styles.pickerTitle}>Munkás kiválasztása</Text>
      <TouchableOpacity onPress={onClose} hitSlop={8}>
        <Ionicons name="close" size={22} color={COLORS.text} />
      </TouchableOpacity>
    </View>
    <FlatList
      data={workers}
      keyExtractor={w => w.id}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.pickerList}
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.pickerItem} onPress={() => onSelect(item)}>
          <WorkerCircle worker={item} size={40} />
          <Text style={styles.pickerName} numberOfLines={1}>{item.name}</Text>
        </TouchableOpacity>
      )}
    />
  </View>
);

// ─── DayBreakdownModal ────────────────────────────────────────────────────────

const DayBreakdownModal = ({ dateStr, onClose, onWorkerChange }) => {
  const [entries, setEntries] = useState([]);
  const [columns, setColumns] = useState([]);
  const [allWorkers, setAllWorkers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [headerHeight, setHeaderHeight] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0); // used for auto-fit scale computation
  const [hScrollEnabled, setHScrollEnabled] = useState(true); // false when content fits within screen width
  const [pickerColIdx, setPickerColIdx] = useState(null);
  const [dragGroupId, setDragGroupId] = useState(null); // primitive string
  const [dragEntryId, setDragEntryId] = useState(null); // id of single entry being dragged (within a skill group)
  const [dragShiftParentId, setDragShiftParentId] = useState(null); // parent_shift_id being dragged as block
  const [snapLineColIdx, setSnapLineColIdx] = useState(-1); // boundary index, -1 = hidden
  const [snapInsideShift, setSnapInsideShift] = useState(false); // true = snap line is inside a shift box
  const [dropZoneColIdx, setDropZoneColIdx] = useState(-1); // column index for merge highlight, -1 = hidden
  const [dropTargetEntryId, setDropTargetEntryId] = useState(null); // entry highlighted with gradient veil

  // Refs for accessing latest state in callbacks without stale closures
  const columnsRef = useRef([]);
  columnsRef.current = columns;
  // dropTargetEntryId ref so drag-end callbacks can read it before state is cleared
  const dropTargetEntryIdRef = useRef(null);
  dropTargetEntryIdRef.current = dropTargetEntryId;
  // Timeline position tracking for finger-over-rolebox detection
  const containerTopYRef = useRef(0); // absolute Y of columns container + 56px worker area
  const containerHeightRef = useRef(0); // mirrors containerHeight state for PanResponder closures
  const scrollOffsetRef = useRef(0);
  const rangeStartRef = useRef(0);
  // ScrollView refs — for scroll position reset after zoom-out
  const horizontalScrollRef = useRef(null);
  // Drag shared values
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  const isDragging = useSharedValue(false);
  // Throttle: track last Y reported to JS — only call runOnJS for hover detection when Y moves >15px
  const lastDragReportYSV = useSharedValue(-9999);
  // UI-thread snap/drop zone indicators — updated in worklet (no bridge latency)
  const snapLinePosXSV = useSharedValue(-1);   // content-space left of snap line (<0 = hidden)
  const dropZoneLeftSV = useSharedValue(-1);   // content-space left of drop zone box (<0 = hidden)
  const dropZoneWidthSV = useSharedValue(0);   // content-space width of drop zone box
  // Column geometry for worklet computation (updated via useEffect when columns change)
  const colCountSV = useSharedValue(1);
  const availWidthSV = useSharedValue(SCREEN_WIDTH - TIME_AXIS_WIDTH - 16);
  // Per-column drop-allowed flags (1=allowed, 0=not) — precomputed at drag start on JS thread
  const colDropAllowedSV = useSharedValue([]);

  // Scroll offset shared value (for floating time axis overlay)
  const scrollOffsetSV = useSharedValue(0);

  // Zoom shared values — scale only, anchored to top-left (no translation)
  const zoomScale = useSharedValue(1);
  // fitScaleSV: scale that makes content fill the container exactly (auto-fit target)
  const fitScaleSV = useSharedValue(1);
  // Natural content dimensions — updated each render, used by contentZoomStyle on UI thread
  const naturalContentHSV = useSharedValue(600);
  const naturalContentWSV = useSharedValue(SCREEN_WIDTH);

  const dragAnimStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    left: dragX.value - 40,
    top: dragY.value - 20,
    opacity: isDragging.value ? 0.85 : 0,
    pointerEvents: 'none',
    zIndex: 9999,
  }));

  // Content zoom style — applied to inner Animated.View INSIDE the ScrollViews.
  // Scale anchored to top-left corner:
  //   translateX = (W/2) * (S-1)  keeps left edge at x=0
  //   translateY = (H/2) * (S-1)  keeps top edge at y=0
  //   Coordinate mapping: screen_x = content_x * S  →  content_x = screen_x / S
  const contentZoomStyle = useAnimatedStyle(() => {
    const S = zoomScale.value;
    const W = naturalContentWSV.value;
    const H = naturalContentHSV.value;
    return {
      width: W,
      height: H,
      transform: [
        { translateX: (W / 2) * (S - 1) },
        { translateY: (H / 2) * (S - 1) },
        { scale: S },
      ],
    };
  });

  // Wrapper dimensions driven by zoomScale in real-time (UI thread).
  // This fixes two bugs:
  //   1. Zoom-in from zoomed-out: wrapper grows with content, no clipping
  //   2. Scroll position: scrollTo() resets on pinch end when content fits
  const wrapperStyle = useAnimatedStyle(() => ({
    width: naturalContentWSV.value * zoomScale.value,
    height: naturalContentHSV.value * zoomScale.value,
  }));

  const overlayTimeAxisStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -scrollOffsetSV.value }],
  }));

  // UI-thread snap line and drop zone styles — update instantly from worklet, no bridge latency
  const snapLineAnimStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: snapLinePosXSV.value < 0 ? -10 : snapLinePosXSV.value,
    width: 4,
    borderRadius: 2,
    overflow: 'hidden',
    opacity: snapLinePosXSV.value < 0 ? 0 : 1,
    pointerEvents: 'none',
    zIndex: 5,
  }));

  const dropZoneAnimStyle = useAnimatedStyle(() => ({
    position: 'absolute',
    top: 0,
    left: dropZoneLeftSV.value < 0 ? -1000 : dropZoneLeftSV.value,
    width: dropZoneWidthSV.value,
    opacity: dropZoneLeftSV.value < 0 ? 0 : 1,
    pointerEvents: 'none',
    zIndex: 2,
  }));

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [rawEntries, workers] = await Promise.all([
        ScheduleDB.getEntriesForDate(dateStr),
        WorkerDB.getAllWorkers(),
      ]);

      // Build role→skill map for correct grouping in DayBreakdownModal:
      // - Skill-sourced entries: use source_id directly (already in entry data)
      // - Shift-sourced entries: look up skills scoped to that specific shift
      //   (avoids grouping under unrelated skills that share the same role)
      const roleSkillMap = {};

      // 1. Direct skill-sourced entries
      for (const e of rawEntries) {
        if (e.source_type === 'skill' && e.source_id && !roleSkillMap[e.role_id]) {
          roleSkillMap[e.role_id] = {
            skill_id: e.source_id,
            skill_name: e.skill_name,
            skill_color_slot: e.skill_color_slot,
          };
        }
      }

      // 2. Shift-sourced entries: query skills only within that shift's skill set
      const shiftRoleIds = {}; // shiftId → [roleId, ...]
      for (const e of rawEntries) {
        if (e.source_type === 'shift' && e.source_id) {
          if (!shiftRoleIds[e.source_id]) shiftRoleIds[e.source_id] = [];
          if (!shiftRoleIds[e.source_id].includes(e.role_id)) {
            shiftRoleIds[e.source_id].push(e.role_id);
          }
        }
      }
      for (const [shiftId, roleIds] of Object.entries(shiftRoleIds)) {
        const mappings = await ScheduleDB.getRoleSkillMappingsForShift(roleIds, shiftId);
        for (const m of mappings) {
          if (!roleSkillMap[m.role_id]) roleSkillMap[m.role_id] = m;
        }
      }

      setEntries(rawEntries);
      setAllWorkers(workers);

      const computedCols = computeColumns(rawEntries, roleSkillMap);

      // Try to restore saved column layout (preserves user-arranged column order)
      try {
        const savedLayout = await DayColumnDB.loadLayout(dateStr);
        if (savedLayout && savedLayout.length) {
          // Build columns directly from saved entry lists — each column's entries are grouped
          // independently, so skill entries deliberately split across columns are preserved.
          const entryMap = new Map(rawEntries.map(e => [e.id, e]));
          const usedEntryIds = new Set();
          const reorderedCols = [];

          // Count total entries per skill — needed to detect split skill groups below
          const totalEntriesPerSkill = {};
          for (const e of rawEntries) {
            if (e.source_type === 'skill' && e.source_id) {
              totalEntriesPerSkill[e.source_id] = (totalEntriesPerSkill[e.source_id] || 0) + 1;
            }
          }

          for (const savedCol of savedLayout) {
            const colEntries = savedCol.entryIds.map(id => entryMap.get(id)).filter(Boolean);
            if (colEntries.length === 0) continue;
            colEntries.forEach(e => usedEntryIds.add(e.id));
            const rawColGroups = buildGroups(colEntries, roleSkillMap);
            // If a skill group holds fewer entries than the skill's total,
            // the skill was deliberately split — show each entry as a plain solo.
            const colGroups = rawColGroups.flatMap(g => {
              if (g.type !== 'skill') return [g];
              if ((totalEntriesPerSkill[g.sourceId] || 0) > g.entries.length) {
                return g.entries.map(e => ({
                  id: `solo_${e.id}`, type: 'solo', sourceId: null,
                  colorSlot: e.color_slot, skillName: null, entries: [e],
                  minStart: e.start_time, maxEnd: e.end_time,
                  workerId: e.worker_id || null, workerName: e.worker_name || null,
                  workerColorSlot: e.worker_color_slot || null, workerIconSlot: e.worker_icon_slot || null,
                }));
              }
              return [g];
            });
            const workerIds = colGroups.map(g => g.workerId).filter(Boolean);
            const sameWorker = workerIds.length > 0 && workerIds.every(w => w === workerIds[0]);
            const firstWorkerGroup = sameWorker ? colGroups.find(g => g.workerId === workerIds[0]) : null;
            reorderedCols.push({
              id: reorderedCols.length,
              groups: colGroups,
              workerId: sameWorker ? firstWorkerGroup?.workerId ?? null : null,
              workerName: sameWorker ? firstWorkerGroup?.workerName ?? null : null,
              workerColorSlot: sameWorker ? firstWorkerGroup?.workerColorSlot ?? null : null,
              workerIconSlot: sameWorker ? firstWorkerGroup?.workerIconSlot ?? null : null,
            });
          }
          // Append any entries not in saved layout (newly added entries since last save)
          const remainingEntries = rawEntries.filter(e => !usedEntryIds.has(e.id));
          if (remainingEntries.length > 0) {
            const remainingCols = computeColumns(remainingEntries, roleSkillMap);
            for (const col of remainingCols) {
              reorderedCols.push({ ...col, id: reorderedCols.length });
            }
          }
          setColumns(reorderedCols.length ? reorderedCols : computedCols);
        } else {
          setColumns(computedCols);
        }
      } catch (_) {
        setColumns(computedCols);
      }
    } catch (e) {
      console.error('DayBreakdownModal: load error', e);
    } finally {
      setLoading(false);
    }
  }, [dateStr]);

  useEffect(() => { loadData(); }, [loadData]);

  // Keep column geometry SharedValues in sync so worklet can compute snap/drop zones on UI thread
  useEffect(() => {
    colCountSV.value = Math.max(columns.length, 1);
  }, [columns.length, colCountSV]);

  // Auto-fit: zoom to fill the container.
  // fitScaleSV stores the "see everything" scale — used as double-tap reset target.
  useEffect(() => {
    if (!entries.length || containerHeight <= 0) return;
    const { rangeStart, rangeEnd } = computeTimeRange(entries);
    const tHeight = (rangeEnd - rangeStart) * (PX_PER_HOUR / 60);
    const contentH = 56 + tHeight + 24;
    const fit = containerHeight / contentH;
    // Clamp: min=0.3 (allow zoom-out), max=3 (prevent absurd zoom on 1-hour schedules)
    const clamped = Math.min(Math.max(fit, 0.3), 3);
    fitScaleSV.value = clamped;
    zoomScale.value = clamped;
    // Disable horizontal scroll if auto-fit makes content narrower than screen
    const contentW = naturalContentWSV.value * clamped;
    setHScrollEnabled(contentW > SCREEN_WIDTH);
  }, [entries, containerHeight]);

  // Merge dragged entries into a skill group (or create a new ad-hoc skill).
  // draggedEntryIds: array of entry IDs being dragged; targetEntryId: entry hovered on drop.
  const mergeIntoSkillJS = useCallback(async (draggedEntryIds, targetEntryId) => {
    const currentColumns = columnsRef.current;

    // Find target entry and its group
    let targetEntry = null, targetGroup = null;
    outer: for (const col of currentColumns) {
      for (const g of col.groups) {
        const found = g.entries.find(e => e.id === targetEntryId);
        if (found) { targetEntry = found; targetGroup = g; break outer; }
      }
    }
    if (!targetEntry || !targetGroup) return;

    // Collect dragged entry objects
    const draggedEntries = [];
    for (const eid of draggedEntryIds) {
      outer2: for (const col of currentColumns) {
        for (const g of col.groups) {
          const found = g.entries.find(e => e.id === eid);
          if (found) { draggedEntries.push(found); break outer2; }
        }
      }
    }
    if (draggedEntries.length === 0) return;

    try {
      const isTargetLocalGroup = targetGroup.entries[0]?.source_type === 'local_group';
      const isTargetRealSkill = targetGroup.type === 'skill' && targetGroup.sourceId && !isTargetLocalGroup;

      if (isTargetLocalGroup) {
        // Add to existing day-local group
        for (const de of draggedEntries) {
          await ScheduleDB.setEntrySource(de.id, 'local_group', targetGroup.sourceId);
        }
      } else if (isTargetRealSkill) {
        // Add to a real global skill
        for (const de of draggedEntries) {
          await ScheduleDB.addRoleToSkill(targetGroup.sourceId, de.role_id);
          await ScheduleDB.setEntrySource(de.id, 'skill', targetGroup.sourceId);
        }
      } else {
        // Both are solos → create a new day-specific local group (no global skill record)
        const newGroupId = generateId();
        for (const de of draggedEntries) {
          await ScheduleDB.setEntrySource(de.id, 'local_group', newGroupId);
        }
        await ScheduleDB.setEntrySource(targetEntry.id, 'local_group', newGroupId);
      }
      loadData();
    } catch (e) {
      console.error('DayBreakdownModal: mergeIntoSkillJS error', e);
    }
  }, [loadData]);

  const { rangeStart, rangeEnd } = computeTimeRange(entries);
  rangeStartRef.current = rangeStart;
  const totalMinutes = rangeEnd - rangeStart;
  const timelineHeight = totalMinutes * (PX_PER_HOUR / 60);

  const availableWidth = SCREEN_WIDTH - TIME_AXIS_WIDTH - 16;
  const colCount = Math.max(columns.length, 1);
  const colWidth = colCount <= 10
    ? availableWidth / colCount
    : availableWidth / 10;
  const workerCircleSize = Math.max(24, Math.min(44, Math.floor(colWidth) - 8));

  const timeLabels = [];
  for (let m = rangeStart; m <= rangeEnd; m += 60) {
    timeLabels.push(m);
  }

  // Find a group by id across all columns
  const findGroupById = useCallback((groupId) => {
    for (const col of columnsRef.current) {
      for (const g of col.groups) {
        if (g.id === groupId) return g;
      }
    }
    return null;
  }, []);

  // JS-thread drag start handler (called via runOnJS — receives only primitives)
  const onDragStartJS = useCallback((groupId, x, y) => {
    dragX.value = x;
    dragY.value = y;
    isDragging.value = true;
    setDragGroupId(groupId);
    lastDragReportYSV.value = y;
    // Calibrate Y-to-time mapping using the dragged group's known pixel position.
    // containerTopYRef = absolute screen Y where the timeline (post-worker-row) begins.
    // Formula: containerTopYRef = absoluteY_at_start - groupTopPx + scrollOffset
    // (derived from: fingerY = absoluteY - containerTopYRef + scrollOffset = groupTopPx at drag start)
    const group = findGroupById(groupId);
    const currentCols = columnsRef.current;
    if (group) {
      const groupTopPx = (timeToMinutes(group.minStart) - rangeStartRef.current) * (PX_PER_HOUR / 60);
      containerTopYRef.current = y - groupTopPx + scrollOffsetRef.current;
      // Precompute which columns allow a drop (no time overlap) — used by worklet for instant feedback
      const srcIdx = currentCols.findIndex(col => col.groups.some(g => g.id === groupId));
      colDropAllowedSV.value = currentCols.map((col, i) => {
        if (i === srcIdx) return 0;
        const existing = col.groups.filter(g => g.id !== groupId);
        return (existing.every(g => !timesOverlap(group.minStart, group.maxEnd, g.minStart, g.maxEnd))) ? 1 : 0;
      });
    }
  }, [dragX, dragY, isDragging, findGroupById, lastDragReportYSV, colDropAllowedSV]);

  // JS-thread drag end handler (called via runOnJS — receives only primitives)
  const onDragEndJS = useCallback((endX, endY, groupId, sourceColIdx, scale) => {
    const correctedEndX = (scale && scale !== 1) ? endX / scale : endX;
    const targetEntryId = dropTargetEntryIdRef.current; // capture before clearing

    isDragging.value = false;
    setDragGroupId(null);
    setSnapLineColIdx(-1);
    setSnapInsideShift(false);
    setDropZoneColIdx(-1);
    setDropTargetEntryId(null);

    // Skill merge: user released on a specific role box
    if (targetEntryId) {
      const currentColumns = columnsRef.current;
      let draggedGroup = null;
      for (const col of currentColumns) {
        const g = col.groups.find(gr => gr.id === groupId);
        if (g) { draggedGroup = g; break; }
      }
      if (draggedGroup) mergeIntoSkillJS(draggedGroup.entries.map(e => e.id), targetEntryId);
      return;
    }

    const currentColumns = columnsRef.current;
    const colCnt = currentColumns.length;
    const cw = colCnt <= 10 ? availableWidth / colCnt : availableWidth / 10;
    const timelineLeft = TIME_AXIS_WIDTH + 8;
    const relX = correctedEndX - timelineLeft;
    const totalGroups = currentColumns.reduce((sum, col) => sum + col.groups.length, 0);

    // Pixel-based shift detection: which shift box does the drop X land inside?
    const shiftSpanMap = buildShiftSpans(currentColumns, cw);
    let dropInsideShiftId = null;
    for (const [sid, span] of shiftSpanMap) {
      if (relX > span.pixelLeft && relX < span.pixelRight) { dropInsideShiftId = sid; break; }
    }

    // Find the group
    let group = null;
    for (const col of currentColumns) {
      const found = col.groups.find(g => g.id === groupId);
      if (found) { group = found; break; }
    }
    if (!group) return;

    // Same zone logic as updateDragTargetJS: snap boundary vs drop zone
    const nearestBoundary = Math.round(relX / cw);
    const boundaryIdx = Math.max(0, Math.min(nearestBoundary, totalGroups - 1));
    const distToBoundary = Math.abs(relX - nearestBoundary * cw);
    const rawColIdx = Math.floor(relX / cw);
    const colIdx = Math.max(0, Math.min(rawColIdx, colCnt - 1));

    let isInsert;
    let targetColIdx;

    if (distToBoundary <= SNAP_THRESHOLD_PX) {
      // Snap zone → always insert new column at this boundary
      isInsert = true;
      targetColIdx = boundaryIdx;
    } else if (rawColIdx >= colCnt) {
      // Past last column → append new column
      isInsert = true;
      targetColIdx = colCnt;
    } else {
      // Drop zone: merge if item fits, otherwise do nothing (no indicator was shown)
      targetColIdx = colIdx;
      const targetCol = currentColumns[targetColIdx];
      const existingGroups = targetCol.groups.filter(g => g.id !== group.id);
      const fits = existingGroups.every(existing =>
        !timesOverlap(group.minStart, group.maxEnd, existing.minStart, existing.maxEnd)
      );
      if (!fits) {
        if (dropInsideShiftId) {
          // Doesn't fit in existing column but dropped inside a shift box → insert new column within the shift
          isInsert = true;
          targetColIdx = boundaryIdx;
        } else {
          return; // silently ignore outside shift
        }
      } else {
        isInsert = false;
      }
    }

    if (!isInsert && targetColIdx === sourceColIdx) return; // merging into own column

    // Cap inserts at max columns
    if (isInsert && targetColIdx >= totalGroups) return;

    let newCols;

    if (!isInsert) {
      // Merge into existing column
      newCols = currentColumns
        .map((col, idx) => ({
          ...col,
          groups: idx === targetColIdx
            ? [...col.groups.filter(g => g.id !== group.id), group]
            : col.groups.filter(g => g.id !== group.id),
        }))
        .filter(col => col.groups.length > 0);
    } else {
      // Insert new column at targetColIdx
      const sourceBecameEmpty =
        currentColumns[sourceColIdx].groups.filter(g => g.id !== group.id).length === 0;
      let insertAt = targetColIdx;
      if (sourceBecameEmpty && targetColIdx > sourceColIdx) insertAt = targetColIdx - 1;

      const withoutGroup = currentColumns
        .map(col => ({ ...col, groups: col.groups.filter(g => g.id !== group.id) }))
        .filter(col => col.groups.length > 0);

      insertAt = Math.max(0, Math.min(insertAt, withoutGroup.length));

      newCols = [
        ...withoutGroup.slice(0, insertAt),
        { id: withoutGroup.length, groups: [group], workerId: null, workerName: null, workerColorSlot: null, workerIconSlot: null },
        ...withoutGroup.slice(insertAt),
      ];
    }

    // Find where the dragged group landed (reliable even when columns are reindexed after empty removal)
    const insertedIdx = newCols.findIndex(col => col.groups.some(g => g.id === group.id));

    // Detect parent_shift_id change: drag-out clears it, drag-into-shift sets it
    const originalShiftId = group.entries[0]?.parent_shift_id || null;
    let newShiftId = null;
    if (!isInsert) {
      // Merge: all other groups in target column must share a common shift
      const targetNativeGroups = insertedIdx >= 0 ? newCols[insertedIdx].groups.filter(g => g.id !== group.id) : [];
      const firstSid = targetNativeGroups[0]?.entries[0]?.parent_shift_id || null;
      if (firstSid && targetNativeGroups.every(g => (g.entries[0]?.parent_shift_id || null) === firstSid)) {
        newShiftId = firstSid;
      }
    } else if (insertedIdx >= 0) {
      // Insert: use pixel-based detection — if the drop X fell inside a shift box, join that shift.
      // This correctly handles: inserting at the right edge, left edge, or inside a 1-column shift.
      if (dropInsideShiftId) newShiftId = dropInsideShiftId;
    }

    if (newShiftId !== originalShiftId) {
      group.entries.forEach(e => {
        ScheduleDB.setParentShift(e.id, newShiftId).catch(console.error);
      });
      // Update in-memory entries so shift box rendering reflects the change immediately
      const updatedGroup = { ...group, entries: group.entries.map(e => ({ ...e, parent_shift_id: newShiftId })) };
      newCols = newCols.map(col => ({
        ...col,
        groups: col.groups.map(g => g.id === group.id ? updatedGroup : g),
      }));
    }

    setColumns(newCols);
    DayColumnDB.saveLayout(dateStr, newCols).catch(console.error);

    // Assign to target column's worker if it has one (only relevant for merge)
    const targetWorker = isInsert ? null : (insertedIdx >= 0 ? newCols[insertedIdx]?.workerId : null);
    if (targetWorker) {
      group.entries.forEach(e => {
        ScheduleDB.assignWorkerToEntry(e.id, targetWorker).catch(console.error);
      });
    }
    if (targetWorker || newShiftId !== originalShiftId) {
      if (onWorkerChange) onWorkerChange();
    }
  }, [availableWidth, isDragging, onWorkerChange, mergeIntoSkillJS]);

  // Update snap line / drop zone box during drag — called via runOnJS every onUpdate frame
  // overrideStart/overrideEnd: use entry's own time range (single-entry drag).
  // absoluteY: used to detect which specific role box is under the finger (for gradient veil).
  const updateDragTargetJS = useCallback((absoluteX, srcColIdx, draggingGroupId, overrideStart, overrideEnd, absoluteY, scale) => {
    const correctedAbsoluteX = (scale && scale !== 1) ? absoluteX / scale : absoluteX;
    const currentColumns = columnsRef.current;
    const colCnt = Math.max(currentColumns.length, 1);
    const cw = colCnt <= 10 ? availableWidth / colCnt : availableWidth / 10;
    const timelineLeft = TIME_AXIS_WIDTH + 8;
    const relX = correctedAbsoluteX - timelineLeft;
    const totalGroups = currentColumns.reduce((sum, col) => sum + col.groups.length, 0);

    // Find the dragged group's time range for overlap check (use overrides when provided)
    let dragGroup = null;
    for (const col of currentColumns) {
      const g = col.groups.find(gr => gr.id === draggingGroupId);
      if (g) { dragGroup = g; break; }
    }
    const dragMinStart = overrideStart || (dragGroup ? dragGroup.minStart : null);
    const dragMaxEnd = overrideEnd || (dragGroup ? dragGroup.maxEnd : null);

    const nearestBoundary = Math.round(relX / cw);
    const boundaryIdx = Math.max(0, Math.min(nearestBoundary, totalGroups - 1));
    const distToBoundary = Math.abs(relX - nearestBoundary * cw);
    const rawColIdx = Math.floor(relX / cw);
    const colIdx = Math.max(0, Math.min(rawColIdx, colCnt - 1));

    // Pixel-based: which shift box is the pointer inside?
    const shiftSpans = buildShiftSpans(currentColumns, cw);
    let pointerInsideShiftId = null;
    for (const [sid, span] of shiftSpans) {
      if (relX > span.pixelLeft && relX < span.pixelRight) { pointerInsideShiftId = sid; break; }
    }

    if (distToBoundary <= SNAP_THRESHOLD_PX) {
      // Snap zone — show insert line
      const lineIdx = boundaryIdx === srcColIdx ? -1 : boundaryIdx;
      setSnapLineColIdx(lineIdx);
      setSnapInsideShift(lineIdx >= 0 && !!pointerInsideShiftId);
      setDropZoneColIdx(-1);
    } else if (rawColIdx >= colCnt) {
      // Past last column — show append line (always outside any shift)
      setSnapLineColIdx(Math.min(colCnt, totalGroups - 1));
      setSnapInsideShift(false);
      setDropZoneColIdx(-1);
    } else {
      // Drop zone
      const targetCol = currentColumns[colIdx];
      const existingGroups = targetCol ? targetCol.groups.filter(g => g.id !== draggingGroupId) : [];
      const fits = dragMinStart ? existingGroups.every(existing =>
        !timesOverlap(dragMinStart, dragMaxEnd, existing.minStart, existing.maxEnd)
      ) : false;

      if (fits && colIdx !== srcColIdx) {
        // Non-overlapping merge — show teal drop box + detect hovered role box
        setSnapLineColIdx(-1);
        setSnapInsideShift(false);
        setDropZoneColIdx(colIdx);
        // Detect which specific role box the finger is over (for gradient veil)
        {
          let hovered = null;
          if (absoluteY != null && containerTopYRef.current !== 0) {
            const fingerY = absoluteY - containerTopYRef.current + scrollOffsetRef.current;
            const fingerMin = rangeStartRef.current + fingerY / (PX_PER_HOUR / 60);
            for (const g of (targetCol?.groups || [])) {
              for (const e of g.entries) {
                if (fingerMin >= timeToMinutes(e.start_time) && fingerMin <= timeToMinutes(e.end_time)) {
                  hovered = e.id; break;
                }
              }
              if (hovered) break;
            }
          }
          // Fallback: highlight temporally closest entry when Y detection misses
          if (!hovered && dragMinStart) {
            const dragStartMin = timeToMinutes(dragMinStart);
            const dragEndMin = timeToMinutes(dragMaxEnd || dragMinStart);
            let bestEntry = null, bestDist = Infinity;
            for (const g of (targetCol?.groups || [])) {
              for (const e of g.entries) {
                const eStart = timeToMinutes(e.start_time);
                const eEnd = timeToMinutes(e.end_time);
                const dist = Math.min(Math.abs(dragStartMin - eEnd), Math.abs(dragEndMin - eStart));
                if (dist < bestDist) { bestDist = dist; bestEntry = e; }
              }
            }
            if (bestEntry) hovered = bestEntry.id;
          }
          setDropTargetEntryId(hovered);
        }
      } else if (!fits && pointerInsideShiftId && colIdx !== srcColIdx) {
        // Overlapping inside a shift box → show snap line for "insert within shift"
        const lineIdx = boundaryIdx === srcColIdx ? -1 : boundaryIdx;
        setSnapLineColIdx(lineIdx);
        setSnapInsideShift(lineIdx >= 0);
        setDropZoneColIdx(-1);
      } else {
        setSnapLineColIdx(-1);
        setSnapInsideShift(false);
        setDropZoneColIdx(-1);
        setDropTargetEntryId(null);
      }
    }
  }, [availableWidth]);

  const hideDragTarget = useCallback(() => {
    setSnapLineColIdx(-1);
    setSnapInsideShift(false);
    setDropZoneColIdx(-1);
    setDropTargetEntryId(null);
    snapLinePosXSV.value = -1;
    dropZoneLeftSV.value = -1;
    colDropAllowedSV.value = [];
  }, [snapLinePosXSV, dropZoneLeftSV, colDropAllowedSV]);

  // Zoom-corrected shift snap line update (used in shift pan gesture onUpdate)
  // With top-left anchor: screen_x = content_x * S  →  content_x = screen_x / S
  const updateShiftSnapLine = useCallback((absoluteX, scale) => {
    const correctedX = (scale && scale !== 1) ? absoluteX / scale : absoluteX;
    setSnapLineColIdx(Math.round((correctedX - (TIME_AXIS_WIDTH + 8)) / (colWidth + 4)));
  }, [colWidth]);

  // ── Single-entry drag (extract one role from a skill group) ──────────────────

  const onEntryDragStartJS = useCallback((entryId, groupId, x, y) => {
    dragX.value = x;
    dragY.value = y;
    isDragging.value = true;
    setDragEntryId(entryId);
    setDragGroupId(groupId); // reuse group ghost for display
    lastDragReportYSV.value = y;
    // Calibrate containerTopYRef using the dragged entry's known pixel position
    const group = findGroupById(groupId);
    const currentCols = columnsRef.current;
    if (group) {
      const entry = group.entries.find(e => e.id === entryId);
      const startTime = entry?.start_time || group.minStart;
      const entryTopPx = (timeToMinutes(startTime) - rangeStartRef.current) * (PX_PER_HOUR / 60);
      containerTopYRef.current = y - entryTopPx + scrollOffsetRef.current;
      // Precompute drop-allowed: use the single entry's time range (not the whole group)
      const entryStart = entry?.start_time || group.minStart;
      const entryEnd = entry?.end_time || group.maxEnd;
      const srcIdx = currentCols.findIndex(col => col.groups.some(g => g.id === groupId));
      colDropAllowedSV.value = currentCols.map((col, i) => {
        if (i === srcIdx) return 0;
        const existing = col.groups.filter(g => g.id !== groupId);
        return (existing.every(g => !timesOverlap(entryStart, entryEnd, g.minStart, g.maxEnd))) ? 1 : 0;
      });
    }
  }, [dragX, dragY, isDragging, findGroupById, lastDragReportYSV, colDropAllowedSV]);

  const onEntryDragEndJS = useCallback((endX, _endY, entryId, sourceGroupId, sourceColIdx, scale) => {
    const correctedEndX = (scale && scale !== 1) ? endX / scale : endX;
    const targetEntryId = dropTargetEntryIdRef.current; // capture before clearing

    isDragging.value = false;
    setDragGroupId(null);
    setDragEntryId(null);
    setSnapLineColIdx(-1);
    setSnapInsideShift(false);
    setDropZoneColIdx(-1);
    setDropTargetEntryId(null);

    // Skill merge: user released on a specific role box
    if (targetEntryId && targetEntryId !== entryId) {
      mergeIntoSkillJS([entryId], targetEntryId);
      return;
    }

    const currentColumns = columnsRef.current;
    const colCnt = currentColumns.length;
    const cw = colCnt <= 10 ? availableWidth / colCnt : availableWidth / 10;
    const timelineLeft = TIME_AXIS_WIDTH + 8;
    const relX = correctedEndX - timelineLeft;
    const totalGroups = currentColumns.reduce((sum, col) => sum + col.groups.length, 0);

    // Find the entry
    let entry = null;
    let sourceGroup = null;
    for (const col of currentColumns) {
      const g = col.groups.find(gr => gr.id === sourceGroupId);
      if (g) { entry = g.entries.find(e => e.id === entryId); sourceGroup = g; break; }
    }
    if (!entry || !sourceGroup) return;

    const shiftSpanMap = buildShiftSpans(currentColumns, cw);
    let dropInsideShiftId = null;
    for (const [sid, span] of shiftSpanMap) {
      if (relX > span.pixelLeft && relX < span.pixelRight) { dropInsideShiftId = sid; break; }
    }

    const nearestBoundary = Math.round(relX / cw);
    const boundaryIdx = Math.max(0, Math.min(nearestBoundary, totalGroups - 1));
    const distToBoundary = Math.abs(relX - nearestBoundary * cw);
    const rawColIdx = Math.floor(relX / cw);
    const colIdx = Math.max(0, Math.min(rawColIdx, colCnt - 1));

    let isInsert;
    let targetColIdx;

    if (distToBoundary <= SNAP_THRESHOLD_PX) {
      isInsert = true;
      targetColIdx = boundaryIdx;
    } else if (rawColIdx >= colCnt) {
      isInsert = true;
      targetColIdx = colCnt;
    } else {
      targetColIdx = colIdx;
      if (targetColIdx === sourceColIdx) return; // dropped back in own column
      const targetCol = currentColumns[targetColIdx];
      const fits = (targetCol?.groups || []).every(g =>
        !timesOverlap(entry.start_time, entry.end_time, g.minStart, g.maxEnd)
      );
      if (!fits) {
        if (dropInsideShiftId) { isInsert = true; targetColIdx = boundaryIdx; }
        else return;
      } else {
        isInsert = false;
      }
    }

    // Build updated source group without the extracted entry
    const remainingEntries = sourceGroup.entries.filter(e => e.id !== entryId);
    const updatedSourceGroup = remainingEntries.length > 0 ? {
      ...sourceGroup,
      entries: remainingEntries,
      minStart: remainingEntries.reduce((min, e) =>
        timeToMinutes(e.start_time) < timeToMinutes(min) ? e.start_time : min,
        remainingEntries[0].start_time),
      maxEnd: remainingEntries.reduce((max, e) =>
        timeToMinutes(e.end_time) > timeToMinutes(max) ? e.end_time : max,
        remainingEntries[0].end_time),
    } : null;

    // New solo group for the extracted entry
    const newGroup = {
      id: `solo_${entry.id}`,
      type: 'solo',
      sourceId: null,
      colorSlot: entry.color_slot,
      skillName: null,
      entries: [entry],
      minStart: entry.start_time,
      maxEnd: entry.end_time,
      workerId: entry.worker_id || null,
      workerName: entry.worker_name || null,
      workerColorSlot: entry.worker_color_slot || null,
      workerIconSlot: entry.worker_icon_slot || null,
    };

    let newCols;
    if (!isInsert) {
      newCols = currentColumns.map((col, idx) => {
        if (idx === sourceColIdx) {
          const groups = updatedSourceGroup
            ? col.groups.map(g => g.id === sourceGroupId ? updatedSourceGroup : g)
            : col.groups.filter(g => g.id !== sourceGroupId);
          return { ...col, groups };
        }
        if (idx === targetColIdx) return { ...col, groups: [...col.groups, newGroup] };
        return col;
      }).filter(col => col.groups.length > 0);
    } else {
      const colsUpdated = currentColumns.map((col, idx) => {
        if (idx !== sourceColIdx) return col;
        const groups = updatedSourceGroup
          ? col.groups.map(g => g.id === sourceGroupId ? updatedSourceGroup : g)
          : col.groups.filter(g => g.id !== sourceGroupId);
        return { ...col, groups };
      }).filter(col => col.groups.length > 0);

      const sourceBecameEmpty = !updatedSourceGroup && currentColumns[sourceColIdx]?.groups.length === 1;
      let insertAt = targetColIdx;
      if (sourceBecameEmpty && targetColIdx > sourceColIdx) insertAt = targetColIdx - 1;
      insertAt = Math.max(0, Math.min(insertAt, colsUpdated.length));

      newCols = [
        ...colsUpdated.slice(0, insertAt),
        { id: Date.now(), groups: [newGroup], workerId: null, workerName: null, workerColorSlot: null, workerIconSlot: null },
        ...colsUpdated.slice(insertAt),
      ];
    }

    // Detach extracted entry from skill/local_group so reload doesn't re-merge it
    ScheduleDB.setEntrySource(entryId, 'role', null).catch(console.error);

    setColumns(newCols);
    DayColumnDB.saveLayout(dateStr, newCols).catch(console.error);
  }, [availableWidth, isDragging, mergeIntoSkillJS]);

  // ── Shift-block drag (move all columns of a shift together) ──────────────────

  const onShiftDragStartJS = useCallback((shiftParentId, x, y) => {
    dragX.value = x;
    dragY.value = y;
    isDragging.value = true;
    setDragShiftParentId(shiftParentId);
  }, [dragX, dragY, isDragging]);

  const onShiftDragEndJS = useCallback((endX, _endY, shiftParentId, scale) => {
    const correctedEndX = (scale && scale !== 1) ? endX / scale : endX;
    isDragging.value = false;
    setDragShiftParentId(null);
    setSnapLineColIdx(-1);
    setSnapInsideShift(false);
    setDropZoneColIdx(-1);
    setDropTargetEntryId(null);

    const currentColumns = columnsRef.current;
    const colCnt = currentColumns.length;
    const cw = colCnt <= 10 ? availableWidth / colCnt : availableWidth / 10;
    const relX = correctedEndX - (TIME_AXIS_WIDTH + 8);

    // Separate shift columns from the rest
    const shiftCols = currentColumns.filter(col =>
      col.groups.some(g => g.entries.some(e => e.parent_shift_id === shiftParentId))
    );
    if (!shiftCols.length) return;
    const nonShiftCols = currentColumns.filter(col => !shiftCols.includes(col));

    const nearestBoundary = Math.round(relX / cw);
    const insertAt = Math.max(0, Math.min(nearestBoundary, nonShiftCols.length));

    const newCols = [
      ...nonShiftCols.slice(0, insertAt),
      ...shiftCols,
      ...nonShiftCols.slice(insertAt),
    ];
    setColumns(newCols);
    DayColumnDB.saveLayout(dateStr, newCols).catch(console.error);
  }, [availableWidth, isDragging]);

  const handleAssignWorker = async (colIdx, worker) => {
    const col = columns[colIdx];
    if (!col) return;
    try {
      const allEntries = col.groups.flatMap(g => g.entries);
      await Promise.all(allEntries.map(e => ScheduleDB.assignWorkerToEntry(e.id, worker.id)));
      if (onWorkerChange) onWorkerChange();

      // Update columns in-place (preserves user-arranged column order — loadData would reset it)
      const updatedCols = columns.map((c, idx) => {
        if (idx !== colIdx) return c;
        const updatedGroups = c.groups.map(g => ({
          ...g,
          workerId: worker.id,
          workerName: worker.name,
          workerColorSlot: worker.color_slot,
          workerIconSlot: worker.icon_slot,
          entries: g.entries.map(e => ({
            ...e,
            worker_id: worker.id,
            worker_name: worker.name,
            worker_color_slot: worker.color_slot,
            worker_icon_slot: worker.icon_slot,
            worker_photo_uri: worker.photo_uri || null,
          })),
        }));
        return { ...c, groups: updatedGroups, workerId: worker.id, workerName: worker.name, workerColorSlot: worker.color_slot, workerIconSlot: worker.icon_slot };
      });
      setColumns(updatedCols);
      setEntries(prev => prev.map(e =>
        allEntries.some(ae => ae.id === e.id)
          ? { ...e, worker_id: worker.id, worker_name: worker.name, worker_color_slot: worker.color_slot, worker_icon_slot: worker.icon_slot, worker_photo_uri: worker.photo_uri || null }
          : e
      ));
      DayColumnDB.saveLayout(dateStr, updatedCols).catch(console.error);
    } catch (e) {
      console.error('DayBreakdownModal: assign worker error', e);
    }
    setPickerColIdx(null);
  };

  // ── Double-tap reset via raw touch events ─────────────────────────────────────
  // onTouchStart/End fire as raw events regardless of the responder system.
  // They NEVER block ScrollView scrolling — zero blocking, zero jump.
  const lastTapTimeRef = useRef(0);
  const tapStartPosRef = useRef(null);

  const handleTouchStart = useCallback((e) => {
    const ts = e.nativeEvent.touches;
    if (ts.length === 1) {
      tapStartPosRef.current = { x: ts[0].pageX, y: ts[0].pageY };
    } else {
      tapStartPosRef.current = null; // multi-touch — not a tap
    }
  }, []);

  const handleTouchEnd = useCallback((e) => {
    if (!tapStartPosRef.current) return;
    const ct = e.nativeEvent.changedTouches;
    const remaining = e.nativeEvent.touches;
    if (remaining.length !== 0 || ct.length !== 1) return;
    const dx = ct[0].pageX - tapStartPosRef.current.x;
    const dy = ct[0].pageY - tapStartPosRef.current.y;
    tapStartPosRef.current = null;
    if (Math.sqrt(dx * dx + dy * dy) > 12) return; // finger moved too much — it was a scroll
    const now = Date.now();
    if (now - lastTapTimeRef.current < 300) {
      // Double-tap: reset to fit scale
      lastTapTimeRef.current = 0;
      const fitScale = fitScaleSV.value;
      zoomScale.value = fitScale;
      const finalW = naturalContentWSV.value * fitScale;
      setHScrollEnabled(finalW > SCREEN_WIDTH);
      horizontalScrollRef.current?.scrollTo({ x: 0, animated: false });
    } else {
      lastTapTimeRef.current = now;
    }
  }, []);

  // ── Pinch-to-zoom via PanResponder ───────────────────────────────────────────
  // PanResponder only claims the responder when 2+ fingers are detected.
  // Single-finger touches pass through untouched → ScrollView scrolls normally.
  // No RNGH GestureDetector needed, so there is zero tap-blocking / jump.
  const pinchState = useRef({ active: false, startDist: 0, startScale: 1 });

  const pinchResponder = useRef(
    PanResponder.create({
      // Only intercept when 2+ fingers — single taps never blocked
      onStartShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2,
      onMoveShouldSetPanResponderCapture: (e) => e.nativeEvent.touches.length >= 2,
      onPanResponderGrant: (e) => {
        const ts = e.nativeEvent.touches;
        if (ts.length >= 2) {
          const dx = ts[0].pageX - ts[1].pageX;
          const dy = ts[0].pageY - ts[1].pageY;
          pinchState.current = {
            active: true,
            startDist: Math.sqrt(dx * dx + dy * dy),
            startScale: zoomScale.value,
          };
        }
      },
      onPanResponderMove: (e) => {
        const ts = e.nativeEvent.touches;
        if (ts.length >= 2 && pinchState.current.active) {
          const dx = ts[0].pageX - ts[1].pageX;
          const dy = ts[0].pageY - ts[1].pageY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          zoomScale.value = Math.max(
            0.3,
            Math.min(5, pinchState.current.startScale * (dist / pinchState.current.startDist))
          );
        }
      },
      onPanResponderRelease: () => {
        if (pinchState.current.active) {
          const startScale = pinchState.current.startScale;
          pinchState.current.active = false;
          const finalScale = zoomScale.value;
          const finalW = naturalContentWSV.value * finalScale;
          const fitsHorizontally = finalW <= SCREEN_WIDTH;
          // Disable horizontal scroll when content fits — prevents swipe-drift on small content
          setHScrollEnabled(!fitsHorizontally);
          // Reset scroll position on zoom-out or when content now fits
          if (finalScale < startScale || fitsHorizontally) {
            horizontalScrollRef.current?.scrollTo({ x: 0, animated: false });
          }
        }
      },
      onPanResponderTerminate: () => {
        pinchState.current.active = false;
      },
    })
  ).current;

  const renderTimeAxis = () => (
    <View style={[styles.timeAxis, { height: timelineHeight }]}>
      {timeLabels.map((m) => {
        const y = (m - rangeStart) * (PX_PER_HOUR / 60);
        return (
          <View key={m} style={[styles.timeLabel, { top: y - 8 }]}>
            <Text style={styles.timeLabelText}>{minutesToTimeLabel(m)}</Text>
            <View style={styles.timeTickLine} />
          </View>
        );
      })}
    </View>
  );

  const renderGroup = (group, colIdx) => {
    // Extract primitives — NEVER pass objects through runOnJS (Reanimated worklet rule)
    const groupId = group.id;
    const sourceColIdx = colIdx;
    const isSkillGroup = group.type === 'skill';
    const isShiftChild = !!group.entries[0]?.parent_shift_id;
    // Use skill colorA for skill groups, role colorA for standalone groups
    const color = isSkillGroup
      ? getSkillColorForSlot(group.colorSlot ?? 0)
      : getRoleColorForSlot(group.colorSlot ?? 0);

    // Check if a shift starts at the same minute as this group (colocated labels would overlap)
    const groupStartMin = timeToMinutes(group.minStart);
    const hasColocalShift = [...shiftBoxes.values()].some(
      b => timeToMinutes(b.minStart) === groupStartMin &&
           b.minColIdx <= colIdx && b.maxColIdx >= colIdx
    );

    // Compute the exact pixel bounding box for this group (used as the gesture hit area)
    const groupTopPx = (timeToMinutes(group.minStart) - rangeStart) * (PX_PER_HOUR / 60);
    const groupDurMin = getDuration(group.minStart, group.maxEnd);
    const groupHeightPx = Math.max(groupDurMin * (PX_PER_HOUR / 60), 20);
    const innerWidth = colWidth - COLUMN_GAP * 2;

    const panGesture = Gesture.Pan()
      .activateAfterLongPress(400)
      .onStart((e) => {
        'worklet';
        lastDragReportYSV.value = e.absoluteY;
        runOnJS(onDragStartJS)(groupId, e.absoluteX, e.absoluteY);
      })
      .onUpdate((e) => {
        'worklet';
        dragX.value = e.absoluteX;
        dragY.value = e.absoluteY;
        // Compute snap/drop zone on UI thread — instant feedback, no bridge latency
        const scale = zoomScale.value;
        const correctedX = scale !== 1 ? e.absoluteX / scale : e.absoluteX;
        const colCnt = colCountSV.value;
        const aw = availWidthSV.value;
        const cw = colCnt <= 10 ? aw / colCnt : aw / 10;
        const relX = correctedX - (TIME_AXIS_WIDTH + 8);
        const rawColIdx = Math.floor(relX / cw);
        const nearestBoundary = Math.round(relX / cw);
        const distToBoundary = Math.abs(relX - nearestBoundary * cw);
        if (distToBoundary <= SNAP_THRESHOLD_PX || rawColIdx >= colCnt) {
          const lineIdx = distToBoundary <= SNAP_THRESHOLD_PX
            ? (nearestBoundary === sourceColIdx ? -1 : nearestBoundary)
            : colCnt;
          snapLinePosXSV.value = lineIdx >= 0 ? 8 + lineIdx * (cw + 4) - 2 : -1;
          dropZoneLeftSV.value = -1;
        } else {
          const colIdx = rawColIdx < 0 ? 0 : rawColIdx >= colCnt ? colCnt - 1 : rawColIdx;
          const allowed = colDropAllowedSV.value[colIdx] ?? 0;
          if (allowed && colIdx !== sourceColIdx) {
            snapLinePosXSV.value = -1;
            dropZoneLeftSV.value = 8 + colIdx * (cw + 4);
            dropZoneWidthSV.value = cw + 4;
          } else {
            snapLinePosXSV.value = -1;
            dropZoneLeftSV.value = -1;
          }
        }
        // Call JS only for Y-based hover detection (throttled — minor visual, non-blocking)
        const dy = Math.abs(e.absoluteY - lastDragReportYSV.value);
        if (dy > 15) {
          lastDragReportYSV.value = e.absoluteY;
          runOnJS(updateDragTargetJS)(e.absoluteX, sourceColIdx, groupId, null, null, e.absoluteY, zoomScale.value);
        }
      })
      .onEnd((e) => {
        'worklet';
        runOnJS(onDragEndJS)(e.absoluteX, e.absoluteY, groupId, sourceColIdx, zoomScale.value);
      })
      .onFinalize(() => {
        'worklet';
        isDragging.value = false;
        snapLinePosXSV.value = -1;
        dropZoneLeftSV.value = -1;
        runOnJS(hideDragTarget)();
      });

    if (isSkillGroup) {
      // Split overlapping entries into sub-columns (same-start-time roles side by side)
      const subCols = buildSubColumns(group.entries);
      const nSubCols = subCols.length;
      const subGap = 2;
      const subColW = Math.floor((innerWidth - 6 - (nSubCols - 1) * subGap) / nSubCols);

      // Skill group: colored container + per-entry role boxes (each draggable)
      //              + label chip ABOVE the box (sibling element, not clipped by overflow:hidden)
      return (
        <React.Fragment key={group.id}>
          {/* Colored background container — no LABEL_OFFSET, starts exactly at group time */}
          <View style={{
            position: 'absolute',
            top: groupTopPx,
            left: COLUMN_GAP,
            width: innerWidth,
            height: groupHeightPx,
            borderRadius: 8,
            backgroundColor: color + '40',
            overflow: 'hidden',
          }}>
            {/* Individual role boxes — each has its own drag gesture for extraction */}
            {subCols.map((subCol, subColIdx) =>
              subCol.map((entry) => {
                const entryId = entry.id; // primitive for runOnJS
                const relTop = (timeToMinutes(entry.start_time) - timeToMinutes(group.minStart)) * (PX_PER_HOUR / 60);
                const dur = getDuration(entry.start_time, entry.end_time);
                const entryH = Math.max(dur * (PX_PER_HOUR / 60), 18);
                const entryColor = getRoleColorForSlot(entry.color_slot ?? 0);
                const entryLeft = 3 + subColIdx * (subColW + subGap);

                const entryPanGesture = Gesture.Pan()
                  .activateAfterLongPress(400)
                  .onStart((e) => {
                    'worklet';
                    lastDragReportYSV.value = e.absoluteY;
                    runOnJS(onEntryDragStartJS)(entryId, groupId, e.absoluteX, e.absoluteY);
                  })
                  .onUpdate((e) => {
                    'worklet';
                    dragX.value = e.absoluteX;
                    dragY.value = e.absoluteY;
                    // Compute snap/drop zone on UI thread — instant feedback, no bridge latency
                    const scale = zoomScale.value;
                    const correctedX = scale !== 1 ? e.absoluteX / scale : e.absoluteX;
                    const colCnt = colCountSV.value;
                    const aw = availWidthSV.value;
                    const cw = colCnt <= 10 ? aw / colCnt : aw / 10;
                    const relX = correctedX - (TIME_AXIS_WIDTH + 8);
                    const rawColIdx = Math.floor(relX / cw);
                    const nearestBoundary = Math.round(relX / cw);
                    const distToBoundary = Math.abs(relX - nearestBoundary * cw);
                    if (distToBoundary <= SNAP_THRESHOLD_PX || rawColIdx >= colCnt) {
                      const lineIdx = distToBoundary <= SNAP_THRESHOLD_PX
                        ? (nearestBoundary === sourceColIdx ? -1 : nearestBoundary)
                        : colCnt;
                      snapLinePosXSV.value = lineIdx >= 0 ? 8 + lineIdx * (cw + 4) - 2 : -1;
                      dropZoneLeftSV.value = -1;
                    } else {
                      const colIdx = rawColIdx < 0 ? 0 : rawColIdx >= colCnt ? colCnt - 1 : rawColIdx;
                      const allowed = colDropAllowedSV.value[colIdx] ?? 0;
                      if (allowed && colIdx !== sourceColIdx) {
                        snapLinePosXSV.value = -1;
                        dropZoneLeftSV.value = 8 + colIdx * (cw + 4);
                        dropZoneWidthSV.value = cw + 4;
                      } else {
                        snapLinePosXSV.value = -1;
                        dropZoneLeftSV.value = -1;
                      }
                    }
                    // Call JS only for Y-based hover detection (throttled — minor visual)
                    const dy = Math.abs(e.absoluteY - lastDragReportYSV.value);
                    if (dy > 15) {
                      lastDragReportYSV.value = e.absoluteY;
                      runOnJS(updateDragTargetJS)(e.absoluteX, sourceColIdx, groupId, entry.start_time, entry.end_time, e.absoluteY, zoomScale.value);
                    }
                  })
                  .onEnd((e) => {
                    'worklet';
                    runOnJS(onEntryDragEndJS)(e.absoluteX, e.absoluteY, entryId, groupId, sourceColIdx, zoomScale.value);
                  })
                  .onFinalize(() => {
                    'worklet';
                    isDragging.value = false;
                    snapLinePosXSV.value = -1;
                    dropZoneLeftSV.value = -1;
                    runOnJS(hideDragTarget)();
                  });

                const entryGrad = getRoleGradientForSlot(entry.color_slot ?? 0);
                return (
                  <GestureDetector key={entryId} gesture={entryPanGesture}>
                    <View style={{
                      position: 'absolute',
                      top: relTop + 2,
                      left: entryLeft,
                      width: subColW,
                      height: entryH - 2,
                      borderRadius: 5,
                      overflow: 'hidden',
                      paddingHorizontal: 4,
                      paddingVertical: 2,
                    }}>
                      <LinearGradient colors={entryGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 5 }]} />
                      <Text style={styles.roleBoxName} numberOfLines={1}>{entry.role_name}</Text>
                      <Text style={styles.roleBoxTime}>{entry.start_time}–{entry.end_time}</Text>
                      {entryId === dropTargetEntryId && (
                        <LinearGradient colors={SNAP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                          style={[StyleSheet.absoluteFill, { borderRadius: 5, opacity: 0.55 }]} pointerEvents="none" />
                      )}
                    </View>
                  </GestureDetector>
                );
              })
            )}
          </View>

          {/* Label chip — above the box, whole-group drag handle (≡ icon + skill name) */}
          {group.skillName && (
            <GestureDetector gesture={panGesture}>
              <View style={{
                position: 'absolute',
                top: hasColocalShift ? groupTopPx + 2 : groupTopPx - 22,
                left: COLUMN_GAP + 3,
                maxWidth: innerWidth - 3,
                flexDirection: 'row',
                alignItems: 'center',
                backgroundColor: color,
                borderRadius: 5,
                paddingHorizontal: 8,
                paddingVertical: 2,
                zIndex: 1,
                gap: 4,
              }}>
                <Ionicons name="reorder-three-outline" size={18} color="#FFF" />
                <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}
                  numberOfLines={1}>{group.skillName}</Text>
              </View>
            </GestureDetector>
          )}
        </React.Fragment>
      );
    }

    // Solo entry — shift child: inset pill inside shift wrapper, no standalone outer box
    if (isShiftChild) {
      return (
        <GestureDetector key={group.id} gesture={panGesture}>
          <View style={{ position: 'absolute', top: groupTopPx, left: 0, width: colWidth, height: groupHeightPx }}>
            {group.entries.map((entry) => {
              const entryTopPx = (timeToMinutes(entry.start_time) - rangeStart) * (PX_PER_HOUR / 60);
              const dur = getDuration(entry.start_time, entry.end_time);
              const entryHeightPx = Math.max(dur * (PX_PER_HOUR / 60), 20);
              const entryGrad = entryGradient(entry);
              return (
                <View key={entry.id} style={{ position: 'absolute', top: entryTopPx - groupTopPx, left: COLUMN_GAP + 3, width: innerWidth - 6, height: entryHeightPx - 2, borderRadius: 5, overflow: 'hidden', opacity: 1, paddingHorizontal: 4, paddingVertical: 2, justifyContent: 'center' }}>
                  <LinearGradient colors={entryGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 5 }]} />
                  <Text style={styles.roleBoxName} numberOfLines={1}>{entry.role_name}</Text>
                  <Text style={styles.roleBoxTime}>{entry.start_time}–{entry.end_time}</Text>
                  {entry.id === dropTargetEntryId && (
                    <LinearGradient colors={SNAP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                      style={[StyleSheet.absoluteFill, { borderRadius: 5, opacity: 0.55 }]} pointerEvents="none" />
                  )}
                </View>
              );
            })}
          </View>
        </GestureDetector>
      );
    }

    // Solo entry (non-skill)
    return (
      <GestureDetector key={group.id} gesture={panGesture}>
        <View style={{
          position: 'absolute',
          top: groupTopPx,
          left: 0,
          width: colWidth,
          height: groupHeightPx,
        }}>
          {group.entries.map((entry) => {
            const entryTopPx = (timeToMinutes(entry.start_time) - rangeStart) * (PX_PER_HOUR / 60);
            const dur = getDuration(entry.start_time, entry.end_time);
            const entryHeightPx = Math.max(dur * (PX_PER_HOUR / 60), 20);
            const soloGrad = entryGradient(entry);

            return (
              <View
                key={entry.id}
                style={[
                  styles.roleBox,
                  {
                    top: entryTopPx - groupTopPx,
                    height: entryHeightPx,
                    width: innerWidth,
                    left: COLUMN_GAP,
                    overflow: 'hidden',
                  },
                ]}
              >
                <LinearGradient colors={soloGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <Text style={styles.roleBoxName} numberOfLines={1}>{entry.role_name}</Text>
                <Text style={styles.roleBoxTime}>{entry.start_time}–{entry.end_time}</Text>
                {entry.id === dropTargetEntryId && (
                  <LinearGradient colors={SNAP_GRADIENT} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                    style={[StyleSheet.absoluteFill, { opacity: 0.55 }]} pointerEvents="none" />
                )}
              </View>
            );
          })}
        </View>
      </GestureDetector>
    );
  };

  const renderColumn = (col, colIdx) => {
    const colWorker = allWorkers.find(w => w.id === col.workerId) || null;

    return (
      <View key={colIdx} style={[styles.column, { width: colWidth, zIndex: 1 }]}>
        {/* Worker slot circle */}
        <View style={styles.columnWorkerSlot}>
          <WorkerCircle
            worker={colWorker}
            size={workerCircleSize}
            onPress={() => setPickerColIdx(pickerColIdx === colIdx ? null : colIdx)}
          />
        </View>

        {/* Timeline */}
        <View style={[styles.columnTimeline, { height: timelineHeight }]}>
          {col.groups.map(group => renderGroup(group, colIdx))}
        </View>
      </View>
    );
  };

  // Dragged group for ghost overlay
  const draggedGroup = dragGroupId ? findGroupById(dragGroupId) : null;
  const draggedEntry = dragEntryId && draggedGroup
    ? draggedGroup.entries.find(e => e.id === dragEntryId) : null;

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={24} color={COLORS.text} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{formatDateHeader(dateStr)}</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Spanning shift boxes: one box per shift, covering all columns that contain its entries
  const shiftBoxes = new Map();
  columns.forEach((col, colIdx) => {
    for (const group of col.groups) {
      for (const entry of group.entries) {
        // Only parent_shift_id determines shift membership.
        // source_type='shift' without parent_shift_id means dragged out → no shift box.
        const sid = entry.parent_shift_id ? `p:${entry.parent_shift_id}` : null;
        if (!sid) continue;
        if (!shiftBoxes.has(sid)) {
          shiftBoxes.set(sid, {
            colorSlot: entry.parent_shift_color_slot ?? entry.color_slot,
            name: entry.parent_shift_name || entry.shift_name || '',
            minStart: entry.start_time,
            maxEnd: entry.end_time,
            minColIdx: colIdx,
            maxColIdx: colIdx,
          });
        }
        const b = shiftBoxes.get(sid);
        const bS = timeToMinutes(b.minStart), bE = timeToMinutes(b.maxEnd);
        const eS = timeToMinutes(entry.start_time), eE = timeToMinutes(entry.end_time);
        if (eS < bS) b.minStart = entry.start_time;
        if ((eE < eS ? eE + 1440 : eE) > (bE < bS ? bE + 1440 : bE)) b.maxEnd = entry.end_time;
        if (colIdx < b.minColIdx) b.minColIdx = colIdx;
        if (colIdx > b.maxColIdx) b.maxColIdx = colIdx;
      }
    }
  });

  // Natural content dimensions — needed for wrapper sizing and contentZoomStyle transform math.
  // Updating SharedValues here (before render) is safe: they're used by Reanimated on the UI
  // thread only during active gestures, which never overlap with React re-renders.
  const naturalContentH = 56 + timelineHeight + 24;
  const naturalContentW = TIME_AXIS_WIDTH + 16 + Math.max(columns.length, 1) * (colWidth + COLUMN_GAP);
  naturalContentHSV.value = naturalContentH;
  naturalContentWSV.value = naturalContentW;

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header — elevated above content so zoom never bleeds into it */}
      <View
        style={[styles.header, { zIndex: 20 }]}
        onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
      >
        <TouchableOpacity onPress={onClose} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{formatDateHeader(dateStr)}</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Worker picker (shows when a column worker circle is tapped) */}
      {pickerColIdx !== null && (
        <WorkerPicker
          workers={allWorkers}
          onSelect={(worker) => handleAssignWorker(pickerColIdx, worker)}
          onClose={() => setPickerColIdx(null)}
        />
      )}

      {entries.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="calendar-outline" size={48} color={COLORS.textSecondary} />
          <Text style={styles.emptyText}>Nincsenek bejegyzések erre a napra</Text>
        </View>
      ) : (
        <View
          style={{ flex: 1 }}
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            setContainerHeight(h);
            containerHeightRef.current = h;
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          {...pinchResponder.panHandlers}
        >
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={{ paddingBottom: 24 }}
            onScroll={(e) => {
              const y = e.nativeEvent.contentOffset.y;
              scrollOffsetRef.current = y;
              scrollOffsetSV.value = y;
            }}
            scrollEventThrottle={16}
          >
            <ScrollView
              ref={horizontalScrollRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              scrollEnabled={hScrollEnabled}
            >
                {/* Wrapper: Animated.View driven by zoomScale (UI thread, real-time).
                    Size always matches visual content — no clipping on zoom-in, correct scroll bounds. */}
                <Animated.View style={wrapperStyle}>
                    {/* Animated.View: natural size + transform for smooth visual scaling */}
                    <Animated.View style={contentZoomStyle}>
                    <View style={{ flexDirection: 'row' }}>
              {/* Time axis */}
              <View style={{ width: TIME_AXIS_WIDTH, paddingTop: 56 }}>
                {renderTimeAxis()}
              </View>

              {/* Columns */}
              <View
                style={{ flexDirection: 'row', paddingHorizontal: 8 }}
              >
                {columns.map((col, idx) => renderColumn(col, idx))}
                {/* Drop zone box — UI-thread SharedValue driven (instant, no bridge latency) */}
                <Animated.View
                  style={[dropZoneAnimStyle, {
                    height: 56 + timelineHeight,
                    backgroundColor: 'rgba(46, 205, 196, 0.15)',
                    borderWidth: 2,
                    borderColor: 'rgba(46, 205, 196, 0.6)',
                    borderRadius: 8,
                  }]}
                />
                {/* Snap line — UI-thread SharedValue driven (instant, no bridge latency).
                    Color is state-driven (minor delay OK — only shifts get grey line). */}
                <Animated.View style={[snapLineAnimStyle, { height: 56 + timelineHeight }]}>
                  <LinearGradient
                    colors={
                      draggedGroup?.entries[0]?.parent_shift_id && !snapInsideShift
                        ? ['#888888', '#888888']
                        : SNAP_GRADIENT
                    }
                    start={{ x: 0, y: 0 }}
                    end={{ x: 0, y: 1 }}
                    style={{ flex: 1 }}
                  />
                </Animated.View>
                {/* Spanning shift wrapper boxes — zIndex:0 keeps them behind columns (zIndex:1) */}
                {[...shiftBoxes.entries()].map(([sid, b]) => {
                  const topPx = (timeToMinutes(b.minStart) - rangeStart) * (PX_PER_HOUR / 60) - SHIFT_PAD;
                  const heightPx = Math.max(getDuration(b.minStart, b.maxEnd) * (PX_PER_HOUR / 60) + SHIFT_PAD * 2, 24);
                  const color = shiftColorA(b.colorSlot ?? 0);
                  const left = 8 + b.minColIdx * (colWidth + 4);
                  const width = (b.maxColIdx - b.minColIdx + 1) * (colWidth + 4);
                  return (
                    <View
                      key={sid}
                      pointerEvents="none"
                      style={{
                        position: 'absolute',
                        zIndex: 0,
                        top: 56 + topPx,
                        left,
                        width,
                        height: heightPx,
                        borderRadius: 8,
                        backgroundColor: color + '20',
                        borderWidth: 1.5,
                        borderColor: color,
                      }}
                    />
                  );
                })}
                {/* Shift box labels — above the box border, with grab handle for whole-shift drag */}
                {[...shiftBoxes.entries()].map(([sid, b]) => {
                  if (!b.name) return null;
                  const topPx = (timeToMinutes(b.minStart) - rangeStart) * (PX_PER_HOUR / 60) - SHIFT_PAD;
                  const color = shiftColorA(b.colorSlot ?? 0);
                  const left = 8 + b.minColIdx * (colWidth + 4);
                  // Extract the numeric parent_shift_id from the key (format: "p:N")
                  const shiftParentId = Number(sid.replace('p:', ''));
                  const shiftPanGesture = Gesture.Pan()
                    .activateAfterLongPress(400)
                    .onStart((e) => {
                      'worklet';
                      runOnJS(onShiftDragStartJS)(shiftParentId, e.absoluteX, e.absoluteY);
                    })
                    .onUpdate((e) => {
                      'worklet';
                      dragX.value = e.absoluteX;
                      dragY.value = e.absoluteY;
                      // Compute shift snap line on UI thread — instant feedback
                      const scale = zoomScale.value;
                      const correctedX = scale !== 1 ? e.absoluteX / scale : e.absoluteX;
                      const colCnt = colCountSV.value;
                      const aw = availWidthSV.value;
                      const cw = colCnt <= 10 ? aw / colCnt : aw / 10;
                      const boundaryIdx = Math.round((correctedX - (TIME_AXIS_WIDTH + 8)) / cw);
                      const clampedIdx = boundaryIdx < 0 ? 0 : boundaryIdx > colCnt ? colCnt : boundaryIdx;
                      snapLinePosXSV.value = 8 + clampedIdx * (cw + 4) - 2;
                      dropZoneLeftSV.value = -1;
                    })
                    .onEnd((e) => {
                      'worklet';
                      runOnJS(onShiftDragEndJS)(e.absoluteX, e.absoluteY, shiftParentId, zoomScale.value);
                    })
                    .onFinalize(() => {
                      'worklet';
                      isDragging.value = false;
                      snapLinePosXSV.value = -1;
                      dropZoneLeftSV.value = -1;
                      runOnJS(hideDragTarget)();
                    });
                  return (
                    <GestureDetector key={`label-${sid}`} gesture={shiftPanGesture}>
                      <View style={{
                        position: 'absolute',
                        zIndex: 3,
                        top: 56 + topPx - 28,
                        left,
                        flexDirection: 'row',
                        alignItems: 'center',
                        backgroundColor: color,
                        borderRadius: 5,
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        gap: 4,
                      }}>
                        <Ionicons name="reorder-three-outline" size={18} color="#FFF" />
                        <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '700' }} numberOfLines={1}>{b.name}</Text>
                      </View>
                    </GestureDetector>
                  );
                })}
                    </View>
                    </View>
                    </Animated.View>
                  </Animated.View>
            </ScrollView>
          </ScrollView>
        </View>
      )}

      {/* Floating time axis + full-width grid lines — outside zoom transform, always readable */}
      {entries.length > 0 && headerHeight > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: headerHeight,
            left: 0,
            right: 0,
            bottom: 0,
            overflow: 'hidden',
            zIndex: 10,
          }}
        >
          <Animated.View style={[{ paddingTop: 56 }, overlayTimeAxisStyle]}>
            <View style={{ height: timelineHeight, position: 'relative' }}>
              {timeLabels.map((m) => {
                const y = (m - rangeStart) * (PX_PER_HOUR / 60);
                return (
                  <View
                    key={m}
                    style={{
                      position: 'absolute',
                      top: y - 8,
                      left: 0,
                      right: 0,
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    {/* Label with opaque background covers original time axis */}
                    <View style={{
                      width: TIME_AXIS_WIDTH,
                      alignItems: 'flex-end',
                      paddingRight: 4,
                      backgroundColor: COLORS.background,
                    }}>
                      <Text style={styles.timeLabelText}>{minutesToTimeLabel(m)}</Text>
                    </View>
                    {/* Grid line extends to full screen right edge */}
                    <View style={{
                      flex: 1,
                      height: 1,
                      backgroundColor: COLORS.border,
                      opacity: 0.4,
                    }} />
                  </View>
                );
              })}
            </View>
          </Animated.View>
        </View>
      )}

      {/* Drag ghost overlay — matches the specific role (entry drag) or the skill (group drag) */}
      <Animated.View style={dragAnimStyle} pointerEvents="none">
        {(draggedGroup || dragShiftParentId) && (() => {
          const ghostGrad = draggedEntry
            ? getRoleGradientForSlot(draggedEntry.color_slot ?? 0)
            : (draggedGroup?.type === 'skill'
                ? getSkillGradientForSlot(draggedGroup.colorSlot ?? 0)
                : (draggedGroup ? getRoleGradientForSlot(draggedGroup.colorSlot ?? 0) : [COLORS.primary, COLORS.primary]));
          const ghostLabel = draggedEntry
            ? draggedEntry.role_name
            : (draggedGroup?.type === 'skill' && draggedGroup.skillName)
              ? draggedGroup.skillName
              : (dragShiftParentId ? '⣿ Shift' : (draggedGroup?.entries[0]?.role_name || ''));
          return (
            <View style={{
              overflow: 'hidden',
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 8,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.3,
              shadowRadius: 8,
              elevation: 8,
            }}>
              <LinearGradient colors={ghostGrad} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '600' }}>{ghostLabel}</Text>
            </View>
          );
        })()}
      </Animated.View>
    </SafeAreaView>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: '#FFF',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  emptyText: {
    fontSize: 15,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  timeAxis: {
    position: 'relative',
    width: TIME_AXIS_WIDTH,
  },
  timeLabel: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeLabelText: {
    fontSize: 10,
    color: COLORS.textSecondary,
    width: 36,
    textAlign: 'right',
    paddingRight: 4,
  },
  timeTickLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
    opacity: 0.5,
  },
  column: {
    marginHorizontal: 2,
  },
  columnWorkerSlot: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columnTimeline: {
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: COLORS.border,
    opacity: 0.3,
  },
  workerCircle: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerContainer: {
    backgroundColor: '#FFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 8,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  pickerTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  pickerList: {
    paddingHorizontal: 12,
    gap: 12,
  },
  pickerItem: {
    alignItems: 'center',
    gap: 4,
    width: 60,
  },
  pickerName: {
    fontSize: 10,
    color: COLORS.text,
    textAlign: 'center',
    width: 60,
  },
  roleBox: {
    position: 'absolute',
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 2,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  roleBoxName: {
    fontSize: 10,
    fontWeight: '600',
    color: '#FFF',
  },
  roleBoxTime: {
    fontSize: 9,
    color: 'rgba(255,255,255,0.85)',
  },
});

export default DayBreakdownModal;
