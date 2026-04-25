import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { WorkerDB } from '../database/WorkerDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { LinearGradient } from 'expo-linear-gradient';
import { getIconForSlot } from '../utils/slotManager';
import { workerGradient, workerColorA } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const MONTH_NAMES = [
  'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December',
];
const DAY_ABBRS = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

function buildCalendarCells(year, month) {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();
  const firstDayMon = firstDay === 0 ? 6 : firstDay - 1;
  const cells = [];
  for (let i = 0; i < firstDayMon; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function getShiftGroupsForDay(dateStr, entriesByDate) {
  const entries = entriesByDate[dateStr] || [];
  const groups = {};
  entries.forEach(e => {
    if (!e.parent_shift_id) return;
    if (!groups[e.parent_shift_id]) {
      groups[e.parent_shift_id] = {
        shiftId: e.parent_shift_id,
        shiftName: e.parent_shift_name,
        colorSlot: e.parent_shift_color_slot,
        entries: [],
      };
    }
    groups[e.parent_shift_id].entries.push(e);
  });
  return Object.values(groups);
}

function getWorkerShiftState(worker, shiftGroup) {
  const workerRoleIds = new Set((worker.roles || []).map(r => r.id));
  const workerSkillIds = new Set((worker.skills || []).map(s => s.id));

  let isAssigned = false;
  let assignedEntryId = null;
  let assignableEntryId = null;

  for (const entry of shiftGroup.entries) {
    const canDo = workerRoleIds.has(entry.role_id) ||
      (entry.source_type === 'skill' && workerSkillIds.has(entry.source_id));

    if (entry.worker_id === worker.id) {
      isAssigned = true;
      assignedEntryId = entry.id;
    } else if (canDo && !entry.worker_id && !assignableEntryId) {
      assignableEntryId = entry.id;
    }
  }

  return {
    isAssigned,
    hasCompatible: !!assignableEntryId,
    assignedEntryId,
    assignableEntryId,
  };
}

// ── ShiftDot ──────────────────────────────────────────────────────────────────

const ShiftDot = React.memo(function ShiftDot({ worker, shiftGroup, onTap }) {
  const state = getWorkerShiftState(worker, shiftGroup);
  if (!state.isAssigned && !state.hasCompatible) return null;

  const workerColor = workerColorA(worker.color_slot);

  return (
    <TouchableOpacity
      onPress={() => onTap(state)}
      hitSlop={{ top: 5, bottom: 5, left: 4, right: 4 }}
    >
      <View style={[
        styles.dot,
        state.isAssigned
          ? { backgroundColor: workerColor, borderColor: workerColor }
          : { backgroundColor: 'transparent', borderColor: '#BBBBBB' },
      ]} />
    </TouchableOpacity>
  );
});

// ── WorkerCard ────────────────────────────────────────────────────────────────

const WorkerCard = React.memo(function WorkerCard({
  worker,
  isExpanded,
  onToggle,
  calendarCells,
  entriesByDate,
  currentYear,
  currentMonth,
  onRefresh,
  scheduleRefreshRef,
}) {
  const iconConfig = getIconForSlot(worker.icon_slot);

  const handleDotTap = useCallback(async (dateStr, state) => {
    try {
      if (state.isAssigned && state.assignedEntryId) {
        await ScheduleDB.removeWorkerFromEntry(state.assignedEntryId);
      } else if (state.hasCompatible && state.assignableEntryId) {
        await ScheduleDB.assignWorkerToEntry(state.assignableEntryId, worker.id);
      }
      onRefresh();
      if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
    } catch (e) {
      console.error('WorkerCalendarView: dot tap error', e);
    }
  }, [worker.id, onRefresh, scheduleRefreshRef]);

  return (
    <View style={styles.workerCard}>
      {/* Card header */}
      <TouchableOpacity onPress={onToggle} style={styles.cardHeader} activeOpacity={0.7}>
        {worker.photo_uri ? (
          <Image source={{ uri: worker.photo_uri }} style={styles.avatar} />
        ) : (
          <LinearGradient colors={workerGradient(worker.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.avatar}>
            <Ionicons name={iconConfig.iconName} size={22} color="#FFF" />
          </LinearGradient>
        )}
        <Text style={styles.workerName} numberOfLines={1}>{worker.name}</Text>
        <Ionicons
          name={isExpanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color="#BBBBBB"
        />
      </TouchableOpacity>

      {/* Mini calendar */}
      {isExpanded && (
        <View style={styles.miniCalendar}>
          {/* Day header row */}
          <View style={styles.calendarRow}>
            {DAY_ABBRS.map((d, i) => (
              <View key={i} style={styles.calendarCell}>
                <Text style={styles.dayAbbr}>{d}</Text>
              </View>
            ))}
          </View>

          {/* Day grid */}
          {Array.from({ length: calendarCells.length / 7 }).map((_, rowIdx) => (
            <View key={rowIdx} style={styles.calendarRow}>
              {calendarCells.slice(rowIdx * 7, rowIdx * 7 + 7).map((day, colIdx) => {
                if (!day) {
                  return <View key={colIdx} style={styles.calendarCell} />;
                }
                const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                const shiftGroups = getShiftGroupsForDay(dateStr, entriesByDate);

                return (
                  <View key={colIdx} style={styles.calendarCell}>
                    <Text style={styles.dayNum}>{day}</Text>
                    {shiftGroups.length > 0 && (
                      <View style={styles.dotsRow}>
                        {shiftGroups.map(sg => (
                          <ShiftDot
                            key={sg.shiftId}
                            worker={worker}
                            shiftGroup={sg}
                            onTap={(state) => handleDotTap(dateStr, state)}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}, (prev, next) => {
  if (prev.worker !== next.worker) return false;
  if (prev.isExpanded !== next.isExpanded) return false;
  if (prev.calendarCells !== next.calendarCells) return false;
  if (prev.entriesByDate !== next.entriesByDate) return false;
  if (prev.currentYear !== next.currentYear) return false;
  if (prev.currentMonth !== next.currentMonth) return false;
  if (prev.onToggle !== next.onToggle) return false;
  return true;
});

// ── WorkerCalendarView ────────────────────────────────────────────────────────

const WorkerCalendarView = ({ refreshKey, scheduleRefreshRef }) => {
  const insets = useSafeAreaInsets();
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [workers, setWorkers] = useState([]);
  const [expandedWorkerId, setExpandedWorkerId] = useState(null);
  const [entriesByDate, setEntriesByDate] = useState({});

  // Load workers
  useEffect(() => {
    WorkerDB.getAllWorkers().then(setWorkers).catch(e =>
      console.error('WorkerCalendarView: load workers error', e)
    );
  }, [refreshKey]);

  // Load schedule entries
  const loadEntries = useCallback(async () => {
    try {
      const data = await ScheduleDB.getEntriesByMonth(currentYear, currentMonth);
      setEntriesByDate(data);
    } catch (e) {
      console.error('WorkerCalendarView: loadEntries error', e);
    }
  }, [currentYear, currentMonth]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries, refreshKey]);

  const calendarCells = buildCalendarCells(currentYear, currentMonth);

  const goNext = useCallback(() => {
    setCurrentMonth(m => {
      if (m === 11) { setCurrentYear(y => y + 1); return 0; }
      return m + 1;
    });
  }, []);

  const goPrev = useCallback(() => {
    setCurrentMonth(m => {
      if (m === 0) { setCurrentYear(y => y - 1); return 11; }
      return m - 1;
    });
  }, []);

  const toggleWorker = useCallback((workerId) => {
    setExpandedWorkerId(id => id === workerId ? null : workerId);
  }, []);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.contentContainer,
        { paddingBottom: 80 + insets.bottom },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Month navigation */}
      <View style={styles.monthHeader}>
        <TouchableOpacity onPress={goPrev} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <Text style={styles.monthText}>
          {MONTH_NAMES[currentMonth]} {currentYear}
        </Text>
        <TouchableOpacity onPress={goNext} style={styles.chevronBtn} hitSlop={12}>
          <Ionicons name="chevron-forward" size={20} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      {/* Worker cards */}
      {workers.map(worker => (
        <WorkerCard
          key={worker.id}
          worker={worker}
          isExpanded={expandedWorkerId === worker.id}
          onToggle={() => toggleWorker(worker.id)}
          calendarCells={calendarCells}
          entriesByDate={entriesByDate}
          currentYear={currentYear}
          currentMonth={currentMonth}
          onRefresh={loadEntries}
          scheduleRefreshRef={scheduleRefreshRef}
        />
      ))}

      {workers.length === 0 && (
        <View style={styles.emptyState}>
          <Ionicons name="people-outline" size={48} color="#CCCCCC" />
          <Text style={styles.emptyText}>Nincsenek munkavállalók</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingTop: 100,
    paddingHorizontal: 16,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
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
  workerCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  workerName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  miniCalendar: {
    paddingHorizontal: 8,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#EEEEEE',
  },
  calendarRow: {
    flexDirection: 'row',
  },
  calendarCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
    minHeight: 46,
  },
  dayAbbr: {
    fontSize: 10,
    fontWeight: '500',
    color: '#BBBBBB',
    marginBottom: 2,
  },
  dayNum: {
    fontSize: 12,
    fontWeight: '500',
    color: '#444444',
    marginBottom: 3,
  },
  dotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 2,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 60,
    gap: 12,
  },
  emptyText: {
    fontSize: 16,
    color: '#CCCCCC',
  },
});

export default WorkerCalendarView;
