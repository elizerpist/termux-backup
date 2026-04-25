import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';
import { ScheduleDB } from '../database/ScheduleDB';
import { WorkerDB } from '../database/WorkerDB';
import { AutomationDB } from '../database/AutomationDB';
import { WorkerAvailabilityDB } from '../database/WorkerAvailabilityDB';

// ─── Time utilities ────────────────────────────────────────────────────────────

const timeToMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

const getDurationMinutes = (start, end) => {
  const s = timeToMinutes(start);
  const e = timeToMinutes(end);
  return e > s ? e - s : 1440 - s + e;
};

const timesOverlap = (aStart, aEnd, bStart, bEnd) => {
  let aS = timeToMinutes(aStart), aE = timeToMinutes(aEnd);
  let bS = timeToMinutes(bStart), bE = timeToMinutes(bEnd);
  if (aE <= aS) aE += 1440;
  if (bE <= bS) bE += 1440;
  return (
    (aS < bE && bS < aE) ||
    (aS < bE + 1440 && bS + 1440 < aE) ||
    (aS + 1440 < bE && bS < aE + 1440)
  );
};

// ─── Date helpers ──────────────────────────────────────────────────────────────

const toDateStr = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const MONTH_NAMES_SHORT = ['jan', 'feb', 'már', 'ápr', 'máj', 'jún', 'júl', 'aug', 'szep', 'okt', 'nov', 'dec'];
const MONTH_NAMES_LONG  = ['január', 'február', 'március', 'április', 'május', 'június', 'július', 'augusztus', 'szeptember', 'október', 'november', 'december'];
const MONTH_NAMES_ABBR  = ['Jan', 'Feb', 'Már', 'Ápr', 'Máj', 'Jún', 'Júl', 'Aug', 'Sze', 'Okt', 'Nov', 'Dec'];

const formatDateDisplay = (dateStr) => {
  const parts = dateStr.split('-');
  const month = parseInt(parts[1], 10) - 1;
  const day   = parseInt(parts[2], 10);
  return `${MONTH_NAMES_ABBR[month]} ${day}`;
};

// ─── Reason labels ─────────────────────────────────────────────────────────────

const REASON_LABELS = {
  no_eligible_worker: 'Nincs alkalmas munkás',
  all_busy:           'Mindenki foglalt',
  tbr_violation:      'Pihenőidő-szabály (TBR)',
  wlr_exceeded:       'Óra-limit elérve (WLR)',
  msd_exceeded:       'Napi műszak-limit (MSD)',
};

// ─── Algorithm helpers (pure functions, outside component) ────────────────────

/**
 * Group entries into AssignmentUnits:
 * - skill entries (source_type='skill', source_id set) → grouped by (source_id, date)
 * - everything else → individual unit
 */
function buildAssignmentGroups(entries) {
  const skillGroups = {};
  const soloGroups  = [];

  for (const entry of entries) {
    if (entry.source_type === 'skill' && entry.source_id) {
      const key = `${entry.source_id}::${entry.date}`;
      if (!skillGroups[key]) {
        skillGroups[key] = {
          date: entry.date,
          entries: [],
          roleIds: [],
          minStart: entry.start_time,
          maxEnd:   entry.end_time,
          isSkillGroup: true,
        };
      }
      const g = skillGroups[key];
      g.entries.push(entry);
      if (!g.roleIds.includes(entry.role_id)) g.roleIds.push(entry.role_id);
      // Expand time span (simple minute comparison; handles overnight via +1440)
      const gS = timeToMinutes(g.minStart);
      const gE = timeToMinutes(g.maxEnd) <= gS ? timeToMinutes(g.maxEnd) + 1440 : timeToMinutes(g.maxEnd);
      const eS = timeToMinutes(entry.start_time);
      const eE = timeToMinutes(entry.end_time) <= eS ? timeToMinutes(entry.end_time) + 1440 : timeToMinutes(entry.end_time);
      if (eS < gS) g.minStart = entry.start_time;
      if (eE > gE) g.maxEnd   = entry.end_time;
    } else {
      soloGroups.push({
        date: entry.date,
        entries: [entry],
        roleIds: [entry.role_id],
        minStart: entry.start_time,
        maxEnd:   entry.end_time,
        isSkillGroup: false,
      });
    }
  }

  return [...Object.values(skillGroups), ...soloGroups];
}

/**
 * Sweep-line: maximum concurrent entries in any single day → minimum workers needed.
 */
function computeMinWorkers(entries) {
  const byDate = {};
  for (const e of entries) {
    if (!byDate[e.date]) byDate[e.date] = [];
    byDate[e.date].push(e);
  }
  let globalMax = 0;
  for (const dayEntries of Object.values(byDate)) {
    const events = [];
    for (const e of dayEntries) {
      let s  = timeToMinutes(e.start_time);
      let en = timeToMinutes(e.end_time);
      if (en <= s) en += 1440;
      events.push({ t: s,  d:  1 });
      events.push({ t: en, d: -1 });
    }
    // Sort: same time → ends (-1) before starts (+1) to avoid overcounting
    events.sort((a, b) => a.t !== b.t ? a.t - b.t : a.d - b.d);
    let active = 0, max = 0;
    for (const ev of events) {
      active += ev.d;
      if (active > max) max = active;
    }
    if (max > globalMax) globalMax = max;
  }
  return globalMax;
}

/**
 * TBR (Time Between Rule): reject workers who would violate minimum rest time.
 * dayAssignments slots must carry a `date` field.
 */
function applyTBRFilter(workers, group, tbrRules, dayAssignments) {
  if (!tbrRules.length) return workers;
  return workers.filter(w => {
    const applicable = tbrRules.filter(r =>
      (r.workerIds.length === 0 || r.workerIds.includes(w.id)) &&
      (r.roleIds.length  === 0 || r.roleIds.some(rid => group.roleIds.includes(rid)))
    );
    if (!applicable.length) return true;

    const minHours = Math.max(...applicable.map(r => r.parameters?.min_hours_between || 0));
    if (minHours <= 0) return true;

    const groupStartMs = new Date(`${group.date}T${group.minStart}:00`).getTime();
    const groupEndMs   = (() => {
      const d = new Date(`${group.date}T${group.maxEnd}:00`);
      if (getDurationMinutes(group.minStart, group.maxEnd) <= 0) d.setDate(d.getDate() + 1);
      return d.getTime();
    })();

    for (const [key, slots] of Object.entries(dayAssignments)) {
      if (!key.startsWith(`${w.id}_`)) continue;
      for (const slot of slots) {
        if (!slot.date) continue;
        const slotEndMs = (() => {
          const d = new Date(`${slot.date}T${slot.end_time}:00`);
          if (timeToMinutes(slot.end_time) <= timeToMinutes(slot.start_time)) d.setDate(d.getDate() + 1);
          return d.getTime();
        })();
        const slotStartMs = new Date(`${slot.date}T${slot.start_time}:00`).getTime();
        // Rest before new shift
        const restBefore = (groupStartMs - slotEndMs) / 3600000;
        if (restBefore >= 0 && restBefore < minHours) return false;
        // Rest after new shift (before next existing shift)
        const restAfter = (slotStartMs - groupEndMs) / 3600000;
        if (restAfter >= 0 && restAfter < minHours) return false;
      }
    }
    return true;
  });
}

/**
 * MSD (Max Shifts per Day): reject workers who already have max_shifts_per_day shifts on this day.
 */
function applyMSDFilter(workers, group, msdRules, workerShiftsPerDay) {
  if (!msdRules.length) return workers;
  return workers.filter(w => {
    const applicable = msdRules.filter(r =>
      r.workerIds.length === 0 || r.workerIds.includes(w.id)
    );
    if (!applicable.length) return true;
    const maxShifts = Math.min(...applicable.map(r => r.parameters?.max_shifts_per_day || 999));
    const currentCount = workerShiftsPerDay[w.id]?.[group.date] || 0;
    return currentCount + 1 <= maxShifts;
  });
}

/**
 * WLR (Worker Load Rule): reject workers who would exceed their monthly hour limit.
 */
function applyWLRFilter(workers, group, wlrRules, workerHoursMap) {
  if (!wlrRules.length) return workers;
  const groupDuration = getDurationMinutes(group.minStart, group.maxEnd);
  return workers.filter(w => {
    const applicable = wlrRules.filter(r =>
      r.workerIds.length === 0 || r.workerIds.includes(w.id)
    );
    if (!applicable.length) return true;
    return applicable.every(r => {
      const maxMin = (r.parameters?.max_hours_per_month || 9999) * 60;
      return (workerHoursMap[w.id] || 0) + groupDuration <= maxMin;
    });
  });
}

/**
 * Cost-function sort: availability score → weighted (hours/count + roleHistory penalty) → FIFO.
 * alpha/beta come from rotationMode; gamma is the role-repetition penalty weight.
 */
const GAMMA = 5; // role repetition penalty per occurrence

function sortByCost(workers, group, availMap, workerHoursMap, workerCountMap, roleHistogramMap, rotationMode) {
  const availScore = (w) => {
    const a = availMap[w.id]?.[group.date];
    return a === 'preferred' ? -1000 : a === 'dayoff' ? 1000 : 0;
  };
  const rolePenalty = (w) => {
    const hist = roleHistogramMap[w.id] || {};
    return group.roleIds.reduce((sum, rid) => sum + (hist[rid] || 0), 0) * GAMMA;
  };
  return [...workers].sort((a, b) => {
    const ad = availScore(a) - availScore(b);
    if (ad !== 0) return ad;
    const aLoad = rotationMode === 'least_hours'
      ? (workerHoursMap[a.id] || 0) + rolePenalty(a)
      : (workerCountMap[a.id] || 0) * 10 + rolePenalty(a);
    const bLoad = rotationMode === 'least_hours'
      ? (workerHoursMap[b.id] || 0) + rolePenalty(b)
      : (workerCountMap[b.id] || 0) * 10 + rolePenalty(b);
    if (aLoad !== bLoad) return aLoad - bLoad;
    return (a.created_at || '').localeCompare(b.created_at || '');
  });
}

// ─── Component ─────────────────────────────────────────────────────────────────

const AutoAssignScreen = ({ navigation, scheduleRefreshRef }) => {
  const today = new Date();

  const [scopeMode,      setScopeMode]      = useState('day');
  const [selectedDate,   setSelectedDate]   = useState(today);
  const [selectedMonth,  setSelectedMonth]  = useState({ year: today.getFullYear(), month: today.getMonth() });
  const [rotationMode,   setRotationMode]   = useState('least_hours');
  const [running,        setRunning]        = useState(false);
  const [results,        setResults]        = useState(null);

  const stepDate = (delta) => {
    setSelectedDate(prev => {
      const d = new Date(prev);
      d.setDate(d.getDate() + delta);
      return d;
    });
  };

  const stepMonth = (delta) => {
    setSelectedMonth(prev => {
      let m = prev.month + delta;
      let y = prev.year;
      if (m > 11) { m = 0; y += 1; }
      if (m < 0)  { m = 11; y -= 1; }
      return { year: y, month: m };
    });
  };

  const formatDayDisplay   = () => `${selectedDate.getFullYear()}. ${MONTH_NAMES_SHORT[selectedDate.getMonth()]} ${selectedDate.getDate()}.`;
  const formatMonthDisplay = () => `${selectedMonth.year}. ${MONTH_NAMES_LONG[selectedMonth.month]}`;

  // ─── Core algorithm ──────────────────────────────────────────────────────────

  const runAutoAssign = useCallback(async () => {
    setRunning(true);
    setResults(null);

    try {
      const smYear  = selectedMonth.year;
      const smMonth = selectedMonth.month;

      // 1. Unassigned entries
      let entries;
      if (scopeMode === 'day') {
        entries = await ScheduleDB.getUnassignedEntriesForDate(toDateStr(selectedDate));
      } else {
        entries = await ScheduleDB.getUnassignedEntriesForMonth(smYear, smMonth);
      }

      if (entries.length === 0) {
        setResults({ assigned: [], failed: [], noEntries: true, minWorkers: 0 });
        setRunning(false);
        return;
      }

      // 2. Sweep-line: minimum workers needed
      const minWorkers = computeMinWorkers(entries);

      // 3. Workers
      const workers = await WorkerDB.getAllWorkers();

      // 4. Tracking maps (seeded from DB for this month)
      const workerHoursMap    = {};
      const workerCountMap    = {};
      const roleHistogramMap  = {};
      for (const w of workers) {
        workerHoursMap[w.id]   = await ScheduleDB.getWorkerMonthMinutes(w.id, smYear, smMonth);
        workerCountMap[w.id]   = 0;
        roleHistogramMap[w.id] = {};
      }

      // 5. Rules
      const allWorkerIds = workers.map(w => w.id);
      let scopeStart, scopeEnd;
      if (scopeMode === 'day') {
        const d = toDateStr(selectedDate);
        scopeStart = d; scopeEnd = d;
      } else {
        const monthStr = String(smMonth + 1).padStart(2, '0');
        scopeStart = `${smYear}-${monthStr}-01`;
        scopeEnd   = `${smYear}-${monthStr}-31`;
      }

      const [acRules, wapRules, tbrRules, wlrRules, msdRules] = await Promise.all([
        AutomationDB.getActiveACRules(),
        AutomationDB.getActiveWAPRules(),
        AutomationDB.getActiveTBRRules(),
        AutomationDB.getActiveWLRRules(),
        AutomationDB.getActiveMSDRules(),
      ]);
      const unavailableMap = await AutomationDB.getUnavailableDates(allWorkerIds, scopeStart, scopeEnd);

      let availMap = {};
      if (wapRules.length > 0) {
        const useVacation  = wapRules.some(r => r.parameters?.use_vacation  !== false);
        const useDayoff    = wapRules.some(r => r.parameters?.use_dayoff    !== false);
        const usePreferred = wapRules.some(r => r.parameters?.use_preferred !== false);
        const rawAvailMap  = await WorkerAvailabilityDB.getAvailabilityForMonth(allWorkerIds, smYear, smMonth);
        for (const [wid, dateMap] of Object.entries(rawAvailMap)) {
          availMap[wid] = {};
          for (const [date, type] of Object.entries(dateMap)) {
            if      (type === 'vacation'  && useVacation)  availMap[wid][date] = type;
            else if (type === 'dayoff'    && useDayoff)    availMap[wid][date] = type;
            else if (type === 'preferred' && usePreferred) availMap[wid][date] = type;
          }
        }
      }

      // 6. dayAssignments from existing assigned entries + seed roleHistogramMap + workerShiftsPerDay
      const workerShiftsPerDay = {};
      for (const w of workers) workerShiftsPerDay[w.id] = {};

      const allMonthEntries = await ScheduleDB.getEntriesByMonth(smYear, smMonth);
      const dayAssignments  = {};
      for (const [date, dayEntries] of Object.entries(allMonthEntries)) {
        // Count unique groups per worker per day for MSD seeding
        const workerGroupsSeen = {};
        for (const entry of dayEntries) {
          if (!entry.worker_id) continue;
          const key = `${entry.worker_id}_${date}`;
          if (!dayAssignments[key]) dayAssignments[key] = [];
          // Store date in each slot so TBR can do cross-date rest checks
          dayAssignments[key].push({ start_time: entry.start_time, end_time: entry.end_time, date });
          if (roleHistogramMap[entry.worker_id]) {
            const hist = roleHistogramMap[entry.worker_id];
            hist[entry.role_id] = (hist[entry.role_id] || 0) + 1;
          }
          // Track unique groups for MSD seeding
          if (!workerGroupsSeen[entry.worker_id]) workerGroupsSeen[entry.worker_id] = new Set();
          const groupKey = (entry.source_type === 'skill' && entry.source_id)
            ? `skill_${entry.source_id}`
            : `solo_${entry.id}`;
          workerGroupsSeen[entry.worker_id].add(groupKey);
        }
        // Seed workerShiftsPerDay from existing groups
        for (const [workerId, groupSet] of Object.entries(workerGroupsSeen)) {
          if (workerShiftsPerDay[workerId] !== undefined) {
            workerShiftsPerDay[workerId][date] = groupSet.size;
          }
        }
      }

      // 7. Build AssignmentGroups: skill entries grouped, rest individual
      const groups = buildAssignmentGroups(entries);
      groups.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return timeToMinutes(a.minStart) - timeToMinutes(b.minStart);
      });

      // 8. Assign each group
      const assigned = [];
      const failed   = [];

      for (const group of groups) {
        // a) Eligible: worker must cover ALL roles in group
        let eligible = workers.filter(w =>
          group.roleIds.every(rid => w.roles?.some(r => r.id === rid))
        );

        // b) AC rules: restrict eligible workers per role
        const matchingAC = acRules.filter(r => r.roleIds.some(rid => group.roleIds.includes(rid)));
        if (matchingAC.length > 0) {
          const allowedIds = new Set(matchingAC.flatMap(r => r.workerIds));
          eligible = eligible.filter(w => allowedIds.has(w.id));
        }

        // c) Availability: no vacation, no time conflict on ANY entry in group
        const available = eligible.filter(w => {
          if (unavailableMap[w.id]?.has(group.date))          return false;
          if (availMap[w.id]?.[group.date] === 'vacation')    return false;
          const key      = `${w.id}_${group.date}`;
          const existing = dayAssignments[key] || [];
          return group.entries.every(entry =>
            !existing.some(e => timesOverlap(entry.start_time, entry.end_time, e.start_time, e.end_time))
          );
        });

        // d) TBR: minimum rest between shifts
        const afterTBR = applyTBRFilter(available, group, tbrRules, dayAssignments);

        // e) WLR: maximum monthly hours
        const afterWLR = applyWLRFilter(afterTBR, group, wlrRules, workerHoursMap);

        // f) MSD: maximum shifts per day
        const afterMSD = applyMSDFilter(afterWLR, group, msdRules, workerShiftsPerDay);

        if (afterMSD.length === 0) {
          const reason = eligible.length  === 0 ? 'no_eligible_worker'
                       : available.length === 0 ? 'all_busy'
                       : afterTBR.length  === 0 ? 'tbr_violation'
                       : afterWLR.length  === 0 ? 'wlr_exceeded'
                       :                          'msd_exceeded';
          group.entries.forEach(e => failed.push({ ...e, reason }));
          continue;
        }

        // g) Sort by cost function (availability → rotation + roleHistory penalty → FIFO)
        const sorted = sortByCost(afterMSD, group, availMap, workerHoursMap, workerCountMap, roleHistogramMap, rotationMode);
        const chosen = sorted[0];

        // h) Assign ALL entries in group to chosen worker
        for (const entry of group.entries) {
          await ScheduleDB.assignWorkerToEntry(entry.id, chosen.id);
          assigned.push({ ...entry, workerName: chosen.name });
        }

        // i) Update tracking
        const groupDuration = getDurationMinutes(group.minStart, group.maxEnd);
        workerHoursMap[chosen.id]  = (workerHoursMap[chosen.id]  || 0) + groupDuration;
        workerCountMap[chosen.id]  = (workerCountMap[chosen.id]  || 0) + 1;

        // Update MSD counter
        if (workerShiftsPerDay[chosen.id]) {
          workerShiftsPerDay[chosen.id][group.date] = (workerShiftsPerDay[chosen.id][group.date] || 0) + 1;
        }

        const key = `${chosen.id}_${group.date}`;
        if (!dayAssignments[key]) dayAssignments[key] = [];
        group.entries.forEach(entry => {
          dayAssignments[key].push({ start_time: entry.start_time, end_time: entry.end_time, date: group.date });
        });

        group.roleIds.forEach(rid => {
          if (!roleHistogramMap[chosen.id]) roleHistogramMap[chosen.id] = {};
          roleHistogramMap[chosen.id][rid] = (roleHistogramMap[chosen.id][rid] || 0) + 1;
        });
      }

      setResults({ assigned, failed, minWorkers });
      if (scheduleRefreshRef?.current) scheduleRefreshRef.current();
    } catch (error) {
      console.error('Auto assign error:', error);
      setResults({ assigned: [], failed: [], error: error.message });
    }

    setRunning(false);
  }, [scopeMode, selectedDate, selectedMonth, rotationMode, scheduleRefreshRef]);

  // ─── Render ──────────────────────────────────────────────────────────────────

  const assignedCount = results?.assigned?.length || 0;
  const failedCount   = results?.failed?.length   || 0;
  const allResults    = results ? [...(results.assigned || []), ...(results.failed || [])] : [];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Auto kiosztás</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {/* Scope toggle */}
        <Text style={styles.sectionLabel}>Dátum-határ</Text>
        <View style={styles.toggleRow}>
          <TouchableOpacity
            style={[styles.toggleButton, scopeMode === 'day' && styles.toggleButtonActive]}
            onPress={() => setScopeMode('day')}
          >
            <Text style={[styles.toggleText, scopeMode === 'day' && styles.toggleTextActive]}>Nap</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, scopeMode === 'month' && styles.toggleButtonActive]}
            onPress={() => setScopeMode('month')}
          >
            <Text style={[styles.toggleText, scopeMode === 'month' && styles.toggleTextActive]}>Hónap</Text>
          </TouchableOpacity>
        </View>

        {scopeMode === 'day' ? (
          <View style={styles.dayPickerRow}>
            <TouchableOpacity style={styles.chevronBtn} onPress={() => stepDate(-1)}>
              <Ionicons name="chevron-back" size={24} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.dayText}>{formatDayDisplay()}</Text>
            <TouchableOpacity style={styles.chevronBtn} onPress={() => stepDate(1)}>
              <Ionicons name="chevron-forward" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.dayPickerRow}>
            <TouchableOpacity style={styles.chevronBtn} onPress={() => stepMonth(-1)}>
              <Ionicons name="chevron-back" size={24} color={COLORS.text} />
            </TouchableOpacity>
            <Text style={styles.dayText}>{formatMonthDisplay()}</Text>
            <TouchableOpacity style={styles.chevronBtn} onPress={() => stepMonth(1)}>
              <Ionicons name="chevron-forward" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        )}

        {/* Rotation mode */}
        <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Forgási elv</Text>
        <TouchableOpacity style={styles.radioRow} onPress={() => setRotationMode('least_hours')}>
          <Ionicons
            name={rotationMode === 'least_hours' ? 'radio-button-on' : 'radio-button-off'}
            size={22}
            color={rotationMode === 'least_hours' ? '#2ECDC4' : COLORS.textSecondary}
          />
          <View>
            <Text style={styles.radioText}>Legkevesebb óra</Text>
            <Text style={styles.radioHint}>Terhelés szerint oszt — α·órák + γ·szerepismétlés</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity style={styles.radioRow} onPress={() => setRotationMode('round_robin')}>
          <Ionicons
            name={rotationMode === 'round_robin' ? 'radio-button-on' : 'radio-button-off'}
            size={22}
            color={rotationMode === 'round_robin' ? '#2ECDC4' : COLORS.textSecondary}
          />
          <View>
            <Text style={styles.radioText}>Round-robin</Text>
            <Text style={styles.radioHint}>Darabszám szerint oszt — β·darab + γ·szerepismétlés</Text>
          </View>
        </TouchableOpacity>

        {/* Run button */}
        <TouchableOpacity
          style={[styles.runButton, running && styles.runButtonDisabled]}
          onPress={runAutoAssign}
          disabled={running}
        >
          <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={StyleSheet.absoluteFill} />
          {running
            ? <ActivityIndicator color="#FFFFFF" size="small" />
            : <Ionicons name="play" size={20} color="#FFFFFF" />
          }
          <Text style={styles.runButtonText}>
            {running ? 'Futás...' : 'KIOSZTÁS INDÍTÁSA'}
          </Text>
        </TouchableOpacity>

        {/* Results */}
        {results && (
          <View style={styles.resultsSection}>
            <View style={styles.resultsDivider}>
              <View style={styles.dividerLine} />
              {results.noEntries ? (
                <Text style={styles.dividerText}>Nincs kiosztandó bejegyzés</Text>
              ) : results.error ? (
                <Text style={[styles.dividerText, { color: COLORS.error }]}>Hiba: {results.error}</Text>
              ) : (
                <Text style={styles.dividerText}>
                  {assignedCount} kiosztva · {failedCount} sikertelen
                </Text>
              )}
              <View style={styles.dividerLine} />
            </View>

            {/* Capacity info row (only shown after a successful run) */}
            {!results.noEntries && !results.error && results.minWorkers > 0 && (
              <View style={styles.capacityRow}>
                <Ionicons name="people-outline" size={15} color={COLORS.textSecondary} />
                <Text style={styles.capacityText}>
                  Minimálisan szükséges: <Text style={styles.capacityBold}>{results.minWorkers} dolgozó</Text>
                  {' '}(sweep-line konkurrencia-számítás)
                </Text>
              </View>
            )}

            {/* Result rows */}
            {allResults.map((item, index) => {
              const isSuccess = item.workerName !== undefined;
              return (
                <View
                  key={item.id || index}
                  style={[styles.resultItem, isSuccess ? styles.resultSuccess : styles.resultFail]}
                >
                  <View style={styles.resultRow}>
                    <Ionicons
                      name={isSuccess ? 'checkmark-circle' : 'close-circle'}
                      size={18}
                      color={isSuccess ? COLORS.success : COLORS.error}
                      style={styles.resultIcon}
                    />
                    <Text style={styles.resultDate}>{formatDateDisplay(item.date)}</Text>
                    <Text style={styles.resultRole} numberOfLines={1}>{item.role_name}</Text>
                    <Text style={styles.resultTime}>{item.start_time}–{item.end_time}</Text>
                  </View>
                  {isSuccess ? (
                    <Text style={styles.resultWorker}>→ {item.workerName}</Text>
                  ) : (
                    <Text style={styles.resultWarning}>
                      ⚠ {REASON_LABELS[item.reason] || item.reason}
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  headerSpacer: { width: 32 },
  scrollView: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 40 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  toggleButton: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  toggleButtonActive: { backgroundColor: '#2ECDC4', borderColor: '#2ECDC4' },
  toggleText: { fontSize: 15, fontWeight: '600', color: COLORS.textSecondary },
  toggleTextActive: { color: '#FFFFFF' },
  dayPickerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  chevronBtn: { padding: 8 },
  dayText: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '600', color: COLORS.text },
  radioRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10, gap: 12 },
  radioText: { fontSize: 16, color: COLORS.text, fontWeight: '500' },
  radioHint: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  runButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 24,
    gap: 8,
  },
  runButtonDisabled: { opacity: 0.6 },
  runButtonText: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  resultsSection: { marginTop: 24 },
  resultsDivider: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  dividerText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  capacityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  capacityText: { fontSize: 12, color: COLORS.textSecondary, flex: 1 },
  capacityBold: { fontWeight: '700', color: COLORS.text },
  resultItem: { borderRadius: 10, padding: 12, marginBottom: 8, borderLeftWidth: 3 },
  resultSuccess: { backgroundColor: '#F0FFF4', borderLeftColor: COLORS.success },
  resultFail:    { backgroundColor: '#FFF5F5', borderLeftColor: COLORS.error },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resultIcon: { flexShrink: 0 },
  resultDate: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary, minWidth: 48 },
  resultRole: { flex: 1, fontSize: 13, fontWeight: '600', color: COLORS.text },
  resultTime: { fontSize: 12, color: COLORS.textSecondary, flexShrink: 0 },
  resultWorker:  { marginTop: 4, marginLeft: 24, fontSize: 13, color: COLORS.success, fontWeight: '500' },
  resultWarning: { marginTop: 4, marginLeft: 24, fontSize: 13, color: COLORS.error,   fontWeight: '500' },
});

export default AutoAssignScreen;
