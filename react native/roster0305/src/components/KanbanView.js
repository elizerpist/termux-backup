import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView, Image,
  StyleSheet, Dimensions, Modal, Animated as RNAnimated,
} from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, runOnJS,
} from 'react-native-reanimated';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ShiftDB } from '../database/ShiftDB';
import { SkillDB } from '../database/SkillDB';
import { RoleDB } from '../database/RoleDB';
import { WorkerDB } from '../database/WorkerDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { LinearGradient } from 'expo-linear-gradient';
import { workerGradient, workerColorA, roleColorA, shiftColorA } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const COLUMN_WIDTH = Math.round(SCREEN_WIDTH / 2.2);
const HEADER_HEIGHT = 74;
const MONTH_NAV_HEIGHT = 48;
const INACTIVE_H = 52;
const ACTIVE_H = 82;
const ROW_GAP = 4;
const AVATAR_SZ = 26;
const AVATAR_STEP = 14;
const SLOT_STACK_MAX_W = COLUMN_WIDTH - ROW_GAP - 16 - 36;

const MONTH_NAMES = [
  'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];
const DAY_SHORT = ['V', 'H', 'K', 'Sz', 'Cs', 'P', 'Sz'];
const DAY_NAMES_LONG = ['Vasárnap', 'Hétfő', 'Kedd', 'Szerda', 'Csütörtök', 'Péntek', 'Szombat'];

function fmtDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
function computeFillStats(entries) {
  const total = entries.length;
  const assigned = entries.filter(e => e.worker_id).length;
  return { total, assigned, ratio: total > 0 ? assigned / total : 0 };
}
function fillColor(ratio) {
  if (ratio <= 0) return '#EF4444';
  if (ratio >= 1) return '#22C55E';
  return '#F97316';
}

// ── Hungarian public holidays ─────────────────────────────────────────────────

function getEasterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31);
  const dy = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, mo - 1, dy);
}
const _holidayCache = {};
function getHolidaySet(year) {
  if (_holidayCache[year]) return _holidayCache[year];
  const easter = getEasterSunday(year);
  const addDays = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  const mk = d => `${d.getMonth() + 1}-${d.getDate()}`;
  const set = new Set([
    '1-1', '3-15', '5-1', '8-20', '10-23', '11-1', '12-25', '12-26',
    mk(addDays(easter, 1)),
    mk(addDays(easter, 49)),
  ]);
  _holidayCache[year] = set;
  return set;
}
function isPublicHoliday(year, month, day) {
  return getHolidaySet(year).has(`${month + 1}-${day}`);
}

// ── Column entry filtering ────────────────────────────────────────────────────

function getColumnEntries(entries, column) {
  if (column.type === 'shift') {
    return entries.filter(e => e.parent_shift_id === column.id);
  }
  if (column.type === 'skill') {
    return entries.filter(e => e.source_type === 'skill' && e.source_id === column.id && !e.parent_shift_id);
  }
  if (column.type === 'role') {
    return entries.filter(e => e.role_id === column.id && !e.parent_shift_id && e.source_type === 'role');
  }
  return [];
}

// ── SlotStack ─────────────────────────────────────────────────────────────────

function SlotStack({ entries }) {
  if (entries.length === 0) return null;
  const n = entries.length;
  const step = n > 1 ? Math.min(AVATAR_STEP, (SLOT_STACK_MAX_W - AVATAR_SZ) / (n - 1)) : 0;
  const stackWidth = AVATAR_SZ + (n - 1) * step;

  return (
    <View style={{ width: stackWidth, height: AVATAR_SZ }}>
      {entries.map((e, idx) => {
        const roleColor = roleColorA(e.color_slot || 0);
        const hasWorker = !!e.worker_id;
        if (!hasWorker) {
          return (
            <View key={e.id} style={{
              position: 'absolute', left: idx * step,
              width: AVATAR_SZ, height: AVATAR_SZ, borderRadius: AVATAR_SZ / 2,
              backgroundColor: 'transparent', borderWidth: 1.5,
              borderStyle: 'dashed', borderColor: roleColor, zIndex: idx,
            }} />
          );
        }
        return (
          <View key={e.id} style={{
            position: 'absolute', left: idx * step,
            width: AVATAR_SZ, height: AVATAR_SZ, borderRadius: AVATAR_SZ / 2,
            borderWidth: 2, borderColor: roleColor,
            justifyContent: 'center', alignItems: 'center',
            zIndex: idx, overflow: 'hidden',
          }}>
            <LinearGradient
              colors={workerGradient(e.worker_color_slot || 0)}
              start={{x:0,y:0}} end={{x:1,y:1}}
              style={StyleSheet.absoluteFill}
            />
            {e.worker_photo_uri
              ? <Image source={{ uri: e.worker_photo_uri }} style={{ width: AVATAR_SZ, height: AVATAR_SZ }} />
              : <Text style={{ fontSize: 9, color: '#FFF', fontWeight: '700' }}>
                  {(e.worker_name || '?').split(' ').map(p => p[0]).join('').slice(0, 2)}
                </Text>
            }
          </View>
        );
      })}
    </View>
  );
}

// ── DayCell ───────────────────────────────────────────────────────────────────

const DayCell = React.memo(function DayCell({
  day, month, year, entries, rowHeight, colorSlot,
  onActivate, onDeactivate, onCardTap,
}) {
  const dateObj = new Date(year, month, day);
  const dayShort = DAY_SHORT[dateObj.getDay()];
  const isActive = entries.length > 0;
  const isSunday = dateObj.getDay() === 0;
  // Only Sunday gets red text (not Saturday)
  const isWeekend = isSunday;
  const isHoliday = isPublicHoliday(year, month, day);
  const isRestDay = isSunday || isHoliday;

  if (!isActive) {
    return (
      <TouchableOpacity
        onPress={onActivate}
        activeOpacity={0.6}
        style={[
          styles.cell, styles.cellInactive,
          { height: rowHeight, width: COLUMN_WIDTH - ROW_GAP, backgroundColor: isRestDay ? '#FFF5F5' : '#FFFFFF' },
          isRestDay && styles.cellHoliday,
        ]}
      >
        <View style={styles.cellTopRow}>
          <Text style={[styles.dayNum, isWeekend && styles.weekend]}>{day}</Text>
          <Text style={[styles.dayShort, isWeekend && styles.weekend]}>{dayShort}</Text>
        </View>
        {isRestDay
          ? <Text style={styles.restDay}>Pihenőnap</Text>
          : <View style={styles.addHintRow}><Ionicons name="add-circle-outline" size={16} color="#DDDDDD" /></View>
        }
      </TouchableOpacity>
    );
  }

  const { total, assigned, ratio } = computeFillStats(entries);
  const shiftColor = shiftColorA(colorSlot || 0);

  return (
    <View style={[
      styles.cell, styles.cellActive,
      { height: rowHeight, width: COLUMN_WIDTH - ROW_GAP },
      isRestDay && styles.cellHoliday,
    ]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: shiftColor, opacity: 0.3, borderRadius: 8 }]} />
      <TouchableOpacity onPress={onCardTap} activeOpacity={0.8} style={styles.cardBody}>
        <View style={styles.cellTopRow}>
          <Text style={[styles.dayNum, isWeekend && styles.weekend]}>{day}</Text>
          <Text style={[styles.dayShort, isWeekend && styles.weekend]}>{dayShort}</Text>
        </View>
        <View style={styles.avatarRow}>
          <SlotStack entries={entries} />
          <Text style={[styles.ratioText, { color: shiftColor }]}>{assigned}/{total}</Text>
        </View>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${Math.round(ratio * 100)}%`, backgroundColor: shiftColor }]} />
        </View>
      </TouchableOpacity>
      <TouchableOpacity onPress={onDeactivate} style={styles.closeBtn} hitSlop={10}>
        <View style={styles.closeBtnCircle}>
          <Ionicons name="close" size={10} color="#555" />
        </View>
      </TouchableOpacity>
    </View>
  );
}, (prev, next) =>
  prev.day === next.day &&
  prev.rowHeight === next.rowHeight &&
  prev.entries === next.entries &&
  prev.colorSlot === next.colorSlot
);

// ── ColumnHeader with flip to bar chart ──────────────────────────────────────

const ColumnHeader = React.memo(function ColumnHeader({ column, stats, daysInMonth }) {
  const color = shiftColorA(column.colorSlot);
  const ratio = stats.total > 0 ? stats.assigned / stats.total : 0;

  const flipAnim = useRef(new RNAnimated.Value(0)).current;
  const [showingBack, setShowingBack] = useState(false);

  const frontOpacity = flipAnim.interpolate({ inputRange: [0, 0.45, 0.55, 1], outputRange: [1, 1, 0, 0] });
  const backOpacity  = flipAnim.interpolate({ inputRange: [0, 0.45, 0.55, 1], outputRange: [0, 0, 1, 1] });
  const frontRotate  = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const backRotate   = flipAnim.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] });

  const handleFlip = useCallback(() => {
    const toValue = showingBack ? 0 : 1;
    RNAnimated.timing(flipAnim, { toValue, duration: 260, useNativeDriver: true }).start();
    setShowingBack(v => !v);
  }, [showingBack, flipAnim]);

  return (
    <TouchableOpacity
      onPress={handleFlip}
      activeOpacity={0.95}
      style={{ width: COLUMN_WIDTH, height: HEADER_HEIGHT, paddingHorizontal: 4, paddingTop: 4 }}
    >
      {/* Front: name / time / progress bar */}
      <RNAnimated.View style={[
        StyleSheet.absoluteFill,
        { paddingHorizontal: 4, paddingTop: 4 },
        { opacity: frontOpacity, transform: [{ perspective: 900 }, { rotateY: frontRotate }], backfaceVisibility: 'hidden' },
      ]}>
        <View style={[styles.colHeaderCard, { backgroundColor: color }]}>
          <View style={styles.colHeaderTop}>
            <Text style={styles.colHeaderName} numberOfLines={1}>{column.name.toUpperCase()}</Text>
            {stats.total > 0 && <Text style={styles.colHeaderFill}>{stats.assigned}/{stats.total}</Text>}
          </View>
          <Text style={styles.colHeaderTime}>
            {column.start_time ? column.start_time.slice(0, 5) : ''} – {column.end_time ? column.end_time.slice(0, 5) : ''}
          </Text>
          <View style={styles.headerBarTrack}>
            <View style={[styles.headerBarFill, { width: stats.total > 0 ? `${Math.round(ratio * 100)}%` : '0%' }]} />
          </View>
        </View>
      </RNAnimated.View>

      {/* Back: daily bar chart */}
      <RNAnimated.View style={[
        StyleSheet.absoluteFill,
        { paddingHorizontal: 4, paddingTop: 4 },
        { opacity: backOpacity, transform: [{ perspective: 900 }, { rotateY: backRotate }], backfaceVisibility: 'hidden' },
      ]}>
        <View style={[styles.colHeaderCard, { backgroundColor: color }]}>
          <Text style={[styles.colHeaderName, { marginBottom: 3 }]} numberOfLines={1}>{column.name.toUpperCase()}</Text>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 1 }}>
            {Array.from({ length: daysInMonth }, (_, i) => {
              const d = i + 1;
              const ds = stats.byDay[d] || { total: 0, assigned: 0 };
              const r = ds.total > 0 ? ds.assigned / ds.total : -1;
              const barH = r >= 0 ? Math.max(3, Math.round(r * 28)) : 3;
              const barBg = r < 0 ? 'rgba(255,255,255,0.12)'
                : r >= 1 ? 'rgba(255,255,255,0.88)'
                : r > 0  ? 'rgba(255,255,255,0.55)'
                :           'rgba(255,100,100,0.7)';
              return (
                <View key={d} style={{ flex: 1, height: 28, justifyContent: 'flex-end' }}>
                  <View style={{ height: barH, backgroundColor: barBg, borderRadius: 1 }} />
                </View>
              );
            })}
          </View>
        </View>
      </RNAnimated.View>
    </TouchableOpacity>
  );
});

// ── KanbanView ────────────────────────────────────────────────────────────────

const KanbanView = ({ refreshKey, scheduleRefreshRef, calendarDropCallbackRef }) => {
  const insets = useSafeAreaInsets();
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [shifts, setShifts] = useState([]);
  const [skills, setSkills] = useState([]);
  const [roles, setRoles] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [entriesByDate, setEntriesByDate] = useState({});
  // quickView: { day, column } — entries derived from entriesByDate
  const [quickView, setQuickView] = useState(null);

  const columnsRef = useRef([]);
  const workersRef = useRef([]);
  const entriesRef = useRef({});
  const yearRef = useRef(currentYear);
  const monthRef = useRef(currentMonth);
  const rowHeightsRef = useRef({});
  workersRef.current = workers;
  entriesRef.current = entriesByDate;
  yearRef.current = currentYear;
  monthRef.current = currentMonth;

  const hScrollOffset = useRef(0);
  const vScrollOffset = useRef(0);
  const containerPageY = useRef(0);
  const containerRef = useRef(null);

  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  // ── Columns (shifts + standalone skills + standalone roles) ────────────────

  const columns = useMemo(() => {
    const claimedSkillIds = new Set(shifts.flatMap(s => (s.skills || []).map(sk => sk.id)));
    const claimedRoleIds = new Set([
      ...shifts.flatMap(s => (s.roles || []).map(r => r.id)),
      ...skills.flatMap(sk => (sk.roles || []).map(r => r.id)),
    ]);
    return [
      ...shifts.map(s => ({ type: 'shift',  id: s.id, name: s.name, colorSlot: s.color_slot, start_time: s.start_time, end_time: s.end_time })),
      ...skills.filter(sk => !claimedSkillIds.has(sk.id)).map(sk => ({ type: 'skill', id: sk.id, name: sk.name, colorSlot: sk.color_slot, start_time: sk.start_time, end_time: sk.end_time })),
      ...roles.filter(r => !claimedRoleIds.has(r.id)).map(r => ({ type: 'role',  id: r.id, name: r.name, colorSlot: r.color_slot, start_time: r.start_time, end_time: r.end_time })),
    ];
  }, [shifts, skills, roles]);

  columnsRef.current = columns;

  // ── Horizontal pan ─────────────────────────────────────────────────────────

  const hOffsetSV = useSharedValue(0);
  const hOffsetStartSV = useSharedValue(0);
  const maxOffsetSV = useSharedValue(0);

  useEffect(() => {
    const mo = Math.max(0, columns.length * COLUMN_WIDTH - SCREEN_WIDTH);
    maxOffsetSV.value = mo;
    if (hOffsetSV.value > mo) hOffsetSV.value = mo;
  }, [columns.length]);

  const syncHOffset = useCallback((val) => { hScrollOffset.current = val; }, []);
  const scrollNativeRef = useRef(null);
  const scrollNativeGesture = useMemo(() => Gesture.Native().withRef(scrollNativeRef), []);

  const horizontalPan = useMemo(() => Gesture.Pan()
    .simultaneousWithExternalGesture(scrollNativeRef)
    .activeOffsetX([-8, 8])
    .failOffsetY([-10, 10])
    .onBegin(() => { 'worklet'; hOffsetStartSV.value = hOffsetSV.value; })
    .onUpdate((e) => {
      'worklet';
      const mo = maxOffsetSV.value;
      const next = Math.max(0, Math.min(mo, hOffsetStartSV.value - e.translationX));
      hOffsetSV.value = next;
      runOnJS(syncHOffset)(next);
    })
    .onEnd((e) => {
      'worklet';
      const mo = maxOffsetSV.value;
      const projected = hOffsetSV.value - e.velocityX * 0.08;
      const snapped = Math.round(projected / COLUMN_WIDTH) * COLUMN_WIDTH;
      const target = Math.max(0, Math.min(mo, snapped));
      hOffsetSV.value = withSpring(target, { damping: 22, stiffness: 350, overshootClamping: true });
      runOnJS(syncHOffset)(target);
    }), [syncHOffset]);

  const contentAnimStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -hOffsetSV.value }] }));

  // ── Load data ──────────────────────────────────────────────────────────────

  useEffect(() => {
    Promise.all([
      ShiftDB.getAllShifts(),
      SkillDB.getAllSkills(),
      RoleDB.getAllRoles(),
      WorkerDB.getAllWorkers(),
    ]).then(([s, sk, r, w]) => {
      setShifts(s || []);
      setSkills(sk || []);
      setRoles(r || []);
      setWorkers(w || []);
    }).catch(e => console.error('KanbanView: load data', e));
  }, [refreshKey]);

  const loadEntries = useCallback(async () => {
    try {
      const data = await ScheduleDB.getEntriesByMonth(currentYear, currentMonth);
      setEntriesByDate(data);
    } catch (e) { console.error('KanbanView: loadEntries', e); }
  }, [currentYear, currentMonth]);

  useEffect(() => { loadEntries(); }, [loadEntries, refreshKey]);

  // Close quickView on month change
  useEffect(() => { setQuickView(null); }, [currentYear, currentMonth]);

  // ── Row heights ────────────────────────────────────────────────────────────

  const maxRowHeights = useMemo(() => {
    const result = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const ds = fmtDate(currentYear, currentMonth, d);
      const isAnyActive = columns.some(col => getColumnEntries(entriesByDate[ds] || [], col).length > 0);
      result[d] = isAnyActive ? ACTIVE_H : INACTIVE_H;
    }
    rowHeightsRef.current = result;
    return result;
  }, [columns, entriesByDate, currentYear, currentMonth, daysInMonth]);

  // ── Column stats (total, assigned, byDay) ──────────────────────────────────

  const columnStats = useMemo(() => {
    const result = {};
    for (const col of columns) {
      let total = 0, assigned = 0;
      const byDay = {};
      for (let d = 1; d <= daysInMonth; d++) {
        const ds = fmtDate(currentYear, currentMonth, d);
        const dayEs = getColumnEntries(entriesByDate[ds] || [], col);
        const dt = dayEs.length, da = dayEs.filter(e => e.worker_id).length;
        total += dt; assigned += da;
        byDay[d] = { total: dt, assigned: da };
      }
      result[col.id] = { total, assigned, byDay };
    }
    return result;
  }, [columns, entriesByDate, currentYear, currentMonth, daysInMonth]);

  // ── QuickView derived entries (auto-refreshes when entriesByDate changes) ──

  const quickViewEntries = useMemo(() => {
    if (!quickView) return [];
    const ds = fmtDate(currentYear, currentMonth, quickView.day);
    return getColumnEntries(entriesByDate[ds] || [], quickView.column);
  }, [quickView, entriesByDate, currentYear, currentMonth]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleActivate = useCallback(async (column, day) => {
    const ds = fmtDate(currentYear, currentMonth, day);
    try {
      if (column.type === 'shift') {
        await ScheduleDB.addShiftEntries(ds, column.id);
      } else if (column.type === 'skill') {
        await ScheduleDB.addSkillEntries(ds, column.id);
      } else if (column.type === 'role') {
        await ScheduleDB.addRoleEntry(ds, column.id, 'role', column.id, null);
      }
      await loadEntries();
      if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
    } catch (e) { console.error('KanbanView: activate', e); }
  }, [currentYear, currentMonth, loadEntries, scheduleRefreshRef]);

  const handleDeactivate = useCallback(async (column, day) => {
    const ds = fmtDate(currentYear, currentMonth, day);
    try {
      if (column.type === 'shift') {
        await ScheduleDB.removeShiftFromDate(ds, column.id);
      } else if (column.type === 'skill') {
        await ScheduleDB.removeSkillFromDate(ds, column.id);
      } else if (column.type === 'role') {
        await ScheduleDB.removeStandaloneRoleFromDate(ds, column.id);
      }
      await loadEntries();
      if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
    } catch (e) { console.error('KanbanView: deactivate', e); }
  }, [currentYear, currentMonth, loadEntries, scheduleRefreshRef]);

  const handleSlotTap = useCallback(async (entry) => {
    try {
      const compatible = workersRef.current.filter(w => {
        const roleIds = new Set((w.roles || []).map(r => r.id));
        const skillIds = new Set((w.skills || []).map(s => s.id));
        return roleIds.has(entry.role_id) || (entry.source_type === 'skill' && skillIds.has(entry.source_id));
      });
      if (compatible.length === 0) {
        if (entry.worker_id) await ScheduleDB.removeWorkerFromEntry(entry.id);
      } else {
        const currentIdx = compatible.findIndex(w => w.id === entry.worker_id);
        const nextIdx = (currentIdx + 1) % (compatible.length + 1);
        if (nextIdx === compatible.length) {
          await ScheduleDB.removeWorkerFromEntry(entry.id);
        } else {
          await ScheduleDB.assignWorkerToEntry(entry.id, compatible[nextIdx].id);
        }
      }
      await loadEntries();
      if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
    } catch (e) { console.error('KanbanView: slot tap', e); }
  }, [loadEntries, scheduleRefreshRef]);

  // ── Drop callback ──────────────────────────────────────────────────────────

  useEffect(() => {
    if (!calendarDropCallbackRef) return;
    calendarDropCallbackRef.current = async (screenX, screenY, item) => {
      if (item.type !== 'worker') return;
      const cols = columnsRef.current;
      const wo = workersRef.current;
      const en = entriesRef.current;
      const yr = yearRef.current;
      const mo = monthRef.current;
      const days = new Date(yr, mo + 1, 0).getDate();

      const contentX = screenX + hScrollOffset.current;
      const contentY = screenY - (containerPageY.current + HEADER_HEIGHT) + vScrollOffset.current;
      if (contentY < 0 || contentX < 0) return;

      const colIdx = Math.floor(contentX / COLUMN_WIDTH);
      if (colIdx < 0 || colIdx >= cols.length) return;

      let droppedDay = null, cumY = 0;
      for (let d = 1; d <= days; d++) {
        const rowH = rowHeightsRef.current[d] || INACTIVE_H;
        if (contentY >= cumY && contentY < cumY + rowH + ROW_GAP) { droppedDay = d; break; }
        cumY += rowH + ROW_GAP;
      }
      if (!droppedDay) return;

      const col = cols[colIdx];
      const ds = fmtDate(yr, mo, droppedDay);
      const dayEntries = getColumnEntries(en[ds] || [], col);
      const worker = wo.find(w => w.id === item.id);
      if (!worker) return;

      const workerRoleIds = new Set((worker.roles || []).map(r => r.id));
      const workerSkillIds = new Set((worker.skills || []).map(s => s.id));
      const target = dayEntries.find(e => {
        if (e.worker_id) return false;
        return workerRoleIds.has(e.role_id) || (e.source_type === 'skill' && workerSkillIds.has(e.source_id));
      });
      if (!target) return;

      try {
        await ScheduleDB.assignWorkerToEntry(target.id, item.id);
        const fresh = await ScheduleDB.getEntriesByMonth(yr, mo);
        setEntriesByDate(fresh);
        if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
      } catch (e) { console.error('KanbanView: drop assign', e); }
    };
    return () => { if (calendarDropCallbackRef) calendarDropCallbackRef.current = null; };
  }, [calendarDropCallbackRef, scheduleRefreshRef]);

  // ── Navigation ─────────────────────────────────────────────────────────────

  const goNext = useCallback(() => {
    setCurrentMonth(m => { if (m === 11) { setCurrentYear(y => y + 1); return 0; } return m + 1; });
  }, []);
  const goPrev = useCallback(() => {
    setCurrentMonth(m => { if (m === 0) { setCurrentYear(y => y - 1); return 11; } return m - 1; });
  }, []);

  const totalWidth = columns.length * COLUMN_WIDTH;

  // ── QuickView helpers ──────────────────────────────────────────────────────

  const qvColor = quickView ? shiftColorA(quickView.column.colorSlot) : '#888';
  const qvDate = quickView ? new Date(currentYear, currentMonth, quickView.day) : null;
  const qvTitle = quickView
    ? `${DAY_NAMES_LONG[qvDate.getDay()]} ${quickView.day}. — ${quickView.column.name}`
    : '';

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <View style={styles.monthNav}>
        <TouchableOpacity onPress={goPrev} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.monthText}>{MONTH_NAMES[currentMonth]} {currentYear}</Text>
        <TouchableOpacity onPress={goNext} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {columns.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="layers-outline" size={48} color="#CCCCCC" />
          <Text style={styles.emptyText}>Nincsenek elemek</Text>
        </View>
      ) : (
        <GestureDetector gesture={horizontalPan}>
          <View
            ref={containerRef}
            style={{ flex: 1, overflow: 'hidden' }}
            onLayout={() => {
              containerRef.current?.measure((_x, _y, _w, _h, _px, pageY) => {
                containerPageY.current = pageY;
              });
            }}
          >
            <Animated.View style={[{ width: totalWidth, flex: 1 }, contentAnimStyle]}>
              <View style={{ flexDirection: 'row', height: HEADER_HEIGHT }}>
                {columns.map(col => (
                  <ColumnHeader
                    key={col.id}
                    column={col}
                    stats={columnStats[col.id] || { total: 0, assigned: 0, byDay: {} }}
                    daysInMonth={daysInMonth}
                  />
                ))}
              </View>

              <GestureDetector gesture={scrollNativeGesture}>
                <ScrollView
                  style={{ flex: 1 }}
                  showsVerticalScrollIndicator={false}
                  scrollEventThrottle={16}
                  contentContainerStyle={{ paddingBottom: 80 + insets.bottom }}
                  onScroll={(e) => { vScrollOffset.current = e.nativeEvent.contentOffset.y; }}
                >
                  {Array.from({ length: daysInMonth }).map((_, i) => {
                    const day = i + 1;
                    const ds = fmtDate(currentYear, currentMonth, day);
                    const rowH = maxRowHeights[day] || INACTIVE_H;
                    return (
                      <View key={day} style={{ flexDirection: 'row', height: rowH, marginBottom: ROW_GAP }}>
                        {columns.map(col => {
                          const colEntries = getColumnEntries(entriesByDate[ds] || [], col);
                          return (
                            <DayCell
                              key={col.id}
                              day={day}
                              month={currentMonth}
                              year={currentYear}
                              entries={colEntries}
                              rowHeight={rowH}
                              colorSlot={col.colorSlot}
                              onActivate={() => handleActivate(col, day)}
                              onDeactivate={() => handleDeactivate(col, day)}
                              onCardTap={() => setQuickView({ day, column: col })}
                            />
                          );
                        })}
                      </View>
                    );
                  })}
                </ScrollView>
              </GestureDetector>
            </Animated.View>
          </View>
        </GestureDetector>
      )}

      {/* Quick view modal */}
      <Modal
        visible={!!quickView}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickView(null)}
      >
        <View style={styles.qvModalContainer}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setQuickView(null)} activeOpacity={1} />
          <View style={styles.qvCard}>
            {/* Header */}
            <View style={[styles.qvHeader, { borderBottomColor: qvColor }]}>
              <View style={[styles.qvHeaderDot, { backgroundColor: qvColor }]} />
              <Text style={styles.qvTitle} numberOfLines={1}>{qvTitle}</Text>
              <TouchableOpacity onPress={() => setQuickView(null)} hitSlop={12}>
                <Ionicons name="close" size={20} color="#888" />
              </TouchableOpacity>
            </View>
            {/* Slot rows */}
            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {quickViewEntries.length === 0 ? (
                <Text style={styles.qvEmpty}>Nincs adat erre a napra</Text>
              ) : (
                quickViewEntries.map(entry => {
                  const roleColor = roleColorA(entry.color_slot || 0);
                  return (
                    <TouchableOpacity
                      key={entry.id}
                      onPress={() => handleSlotTap(entry)}
                      style={styles.qvRow}
                      activeOpacity={0.7}
                    >
                      <View style={[styles.qvDot, { backgroundColor: roleColor }]} />
                      <Text style={styles.qvRoleName} numberOfLines={1}>{entry.role_name || '?'}</Text>
                      {entry.worker_id
                        ? <View style={styles.qvWorkerBadge}>
                            <View style={[styles.qvWorkerDot, { backgroundColor: workerColorA(entry.worker_color_slot || 0) }]} />
                            <Text style={styles.qvWorkerName}>{entry.worker_name}</Text>
                          </View>
                        : <Text style={styles.qvUnfilled}>Üres</Text>
                      }
                      <Ionicons name="swap-horizontal-outline" size={14} color="#CCCCCC" />
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 100, backgroundColor: '#F5F5F5' },
  monthNav: { flexDirection: 'row', alignItems: 'center', height: MONTH_NAV_HEIGHT, paddingHorizontal: 16 },
  chevronBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  monthText: { flex: 1, textAlign: 'center', fontSize: 20, fontWeight: '700', color: COLORS.text },
  // ── Column header ──
  colHeaderCard: {
    flex: 1, borderRadius: 10,
    paddingHorizontal: 10, paddingTop: 7, paddingBottom: 6,
    justifyContent: 'space-between',
  },
  colHeaderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  colHeaderName: { fontSize: 11, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.4, flexShrink: 1 },
  colHeaderFill: { fontSize: 12, fontWeight: '700', color: '#FFFFFF', marginLeft: 4 },
  colHeaderTime: { fontSize: 10, color: 'rgba(255,255,255,0.8)', fontWeight: '500' },
  headerBarTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  headerBarFill: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.85)' },
  // ── Day cards ──
  cell: { borderRadius: 8, marginHorizontal: ROW_GAP / 2, overflow: 'hidden' },
  cellInactive: {
    backgroundColor: '#FFFFFF',
    borderWidth: StyleSheet.hairlineWidth, borderColor: '#EBEBEB',
    justifyContent: 'space-between',
    paddingHorizontal: 8, paddingVertical: 6,
  },
  cellActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 3, elevation: 2,
  },
  cellHoliday: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#EF4444' },
  cardBody: { flex: 1, paddingHorizontal: 8, paddingTop: 6, paddingBottom: 8 },
  closeBtn: { position: 'absolute', top: 5, right: 5 },
  closeBtnCircle: {
    width: 16, height: 16, borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.75)',
    justifyContent: 'center', alignItems: 'center',
  },
  cellTopRow: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 18 },
  dayNum: { fontSize: 14, fontWeight: '700', color: '#333333', minWidth: 20 },
  dayShort: { fontSize: 11, fontWeight: '500', color: '#888888' },
  weekend: { color: '#EF4444' },
  addHintRow: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  restDay: { flex: 1, textAlign: 'center', textAlignVertical: 'center', fontSize: 10, color: '#EF4444', fontWeight: '500' },
  avatarRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 5, marginBottom: 6, height: AVATAR_SZ + 2,
  },
  ratioText: { fontSize: 13, fontWeight: '800' },
  barTrack: { height: 5, borderRadius: 2.5, backgroundColor: 'rgba(255,255,255,0.45)', overflow: 'hidden' },
  barFill: { height: 5, borderRadius: 2.5 },
  // ── Empty state ──
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  emptyText: { fontSize: 16, color: '#CCCCCC' },
  // ── Quick view modal ──
  qvModalContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  qvCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 18, borderTopRightRadius: 18,
    paddingHorizontal: 16, paddingTop: 4, paddingBottom: 32,
  },
  qvHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 14,
    borderBottomWidth: 2,
    marginBottom: 4,
  },
  qvHeaderDot: { width: 10, height: 10, borderRadius: 5 },
  qvTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: '#222' },
  qvRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#F0F0F0',
  },
  qvDot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  qvRoleName: { flex: 1, fontSize: 14, color: '#333', fontWeight: '500' },
  qvWorkerBadge: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  qvWorkerDot: { width: 8, height: 8, borderRadius: 4 },
  qvWorkerName: { fontSize: 13, color: '#555' },
  qvUnfilled: { fontSize: 13, color: '#BBBBBB', fontStyle: 'italic' },
  qvEmpty: { textAlign: 'center', color: '#CCCCCC', fontSize: 14, paddingVertical: 24 },
});

export default KanbanView;
