import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity, ScrollView, TextInput, Alert, Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle, runOnJS, useAnimatedReaction,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getColorForSlot } from '../utils/slotManager';
import { useWorkers } from '../hooks/useWorkers';
import { TeamDB } from '../database/TeamDB';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import WorkerCircle from '../components/WorkerCircle';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const CARD_WIDTH = 90;
// Ghost container = exact gridItem inner width → WorkerCircle's 90% matches original card size
// Formula: (screenWidth - scrollContent padding*2) / 3 columns - gridItem paddingHorizontal*2
const GHOST_CONTAINER_W = (Dimensions.get('window').width - 24) / 3 - 8;

// ─── Animated zone highlight (UI-thread hover, zero React re-renders during drag) ──
const AnimatedZoneHighlight = React.memo(({ zoneKey, hoverBgColor, borderRadius = 10, hoveredTargetSV, validTargetsStrSV, isDraggingSV }) => {
  const aStyle = useAnimatedStyle(() => {
    if (!isDraggingSV.value) return { opacity: 0 };
    const isHovered = hoveredTargetSV.value === zoneKey;
    const isValid   = validTargetsStrSV.value.includes(`,${zoneKey},`);
    return { opacity: (isHovered && isValid) ? 1 : 0, backgroundColor: hoverBgColor };
  });
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius }, aStyle]} />;
});

// ─── Rotating gradient animation hook (shared by border + snap line) ─
const useRotatingGradient = (active) => {
  const [angle, setAngle] = useState(0);
  const rafRef = useRef(null);
  useEffect(() => {
    if (!active) { cancelAnimationFrame(rafRef.current); return; }
    const startT = Date.now();
    const loop = () => {
      const t = ((Date.now() - startT) % 1600) / 1600;
      setAngle(t * Math.PI * 2);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, [active]);
  const cx = Math.cos(angle);
  const cy = Math.sin(angle);
  return { start: { x: 0.5 + cx * 0.5, y: 0.5 + cy * 0.5 }, end: { x: 0.5 - cx * 0.5, y: 0.5 - cy * 0.5 } };
};

// ─── Animated gradient border halo behind worker card ─────────────
// Renders BEFORE the card in JSX (= behind). Card's #f8fafc bg covers the center,
// gradient shows as a ~3.5px border around the card edges.
const AnimatedWorkerBorderHighlight = React.memo(({ zoneKey, hoveredTargetSV, validTargetsStrSV, isDraggingSV }) => {
  const [active, setActive] = useState(false);
  useAnimatedReaction(
    () => {
      if (!isDraggingSV.value) return false;
      return hoveredTargetSV.value === zoneKey && validTargetsStrSV.value.includes(`,${zoneKey},`);
    },
    (isActive) => { runOnJS(setActive)(!!isActive); },
  );
  const grad = useRotatingGradient(active);
  if (!active) return null;
  const haloW = GHOST_CONTAINER_W * 0.9 + 7;
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', alignSelf: 'center', top: -3,
      width: haloW, height: 136, borderRadius: 13, overflow: 'hidden',
    }}>
      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
    </View>
  );
});

// ─── Animated snap line between teams (team extraction) ───────────
const AnimatedSnapLine = ({ y }) => {
  const grad = useRotatingGradient(true);
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', top: y - 2, left: 12, right: 12,
      height: 4, borderRadius: 2, overflow: 'hidden', zIndex: 998,
    }}>
      <LinearGradient
        colors={BRAND_GRADIENT_COLORS}
        start={{ x: grad.start.x, y: 0 }}
        end={{ x: grad.end.x, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
};

// ─── UI-thread wrapper: hides source card the instant drag starts ──
const WorkerDragWrapper = React.memo(({ workerId, isDraggingSV, draggedWorkerIdSV, style, children }) => {
  const aStyle = useAnimatedStyle(() => ({
    opacity: (isDraggingSV.value && draggedWorkerIdSV.value === String(workerId)) ? 0 : 1,
  }));
  return <Animated.View style={[style, aStyle]}>{children}</Animated.View>;
});

// ─── Gradient border overlay for the noTeam drop zone ─────────────
const NoTeamBorderOverlay = ({ active }) => {
  const grad = useRotatingGradient(active);
  if (!active) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 12, overflow: 'hidden' }]}>
      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
      {/* Inner cover matches screen bg — card content renders on top via z-order */}
      <View style={[StyleSheet.absoluteFill, { margin: 2.5, borderRadius: 10, backgroundColor: COLORS.background }]} />
    </View>
  );
};

// ─── Team folder card (like FolderCard in RolesMenu) ──────────────
const TeamFolderCard = ({ team, members, onExpand, style }) => {
  const color = getColorForSlot(team.color_slot);
  const memberPages = Math.ceil(members.length / 3);
  const totalPages = members.length > 0 ? 1 + memberPages : 1;
  const [page, setPage] = useState(0);

  const advance = () => setPage(p => (p + 1) % totalPages);

  const renderTop = () => {
    if (page === 0) {
      return (
        <View style={[styles.teamCardSquare, { backgroundColor: color }]}>
          <Ionicons name="people" size={26} color="rgba(255,255,255,0.92)" />
        </View>
      );
    }
    const pageMembers = members.slice((page - 1) * 3, page * 3);
    return (
      <View style={styles.teamCardMemberList}>
        {pageMembers.map(w => (
          <View key={w.id} style={[styles.teamCardMemberPill, { backgroundColor: color }]}>
            <Text style={styles.teamCardMemberText} numberOfLines={1}>{w.name}</Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <TouchableOpacity
      style={[styles.teamCardWrapper, style]}
      onPress={advance}
      onLongPress={onExpand}
      delayLongPress={400}
      activeOpacity={1}
    >
      <View style={styles.teamCard}>
        <View style={styles.teamCardTop}>{renderTop()}</View>
        <Text style={styles.teamCardName} numberOfLines={1}>{team.name}</Text>
        <Text style={styles.teamCardCount}>{members.length} fő</Text>
        {totalPages > 1 && (
          <View style={styles.teamCardPageDots}>
            {Array.from({ length: totalPages }, (_, i) => (
              <View key={i} style={[styles.teamCardPageDot, i === page && styles.teamCardPageDotActive]} />
            ))}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

// ─── Main component ────────────────────────────────────────────────
const WorkersMenu = ({ navigation, embedded }) => {
  const { workers, loading, refreshWorkers } = useWorkers();

  const [teams, setTeams]               = useState([]);
  const [workerTeamMap, setWorkerTeamMap] = useState({});
  const [expandedTeamIds, setExpandedTeamIds] = useState(new Set());
  const [roleFilter, setRoleFilter] = useState(null); // null | { id, name, color_slot }

  // Inline team name editing
  const [editingTeamId,   setEditingTeamId]   = useState(null);
  const [editingTeamName, setEditingTeamName] = useState('');

  const colorSlots = getAllColorSlots();

  const loadTeams = useCallback(async () => {
    const [ts, map] = await Promise.all([TeamDB.getAllTeams(), TeamDB.getWorkerTeamMap()]);
    setTeams(ts);
    setWorkerTeamMap(map);
  }, []);

  useEffect(() => {
    refreshWorkers();
    loadTeams();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Drag shared values (UI thread) ──
  const dragAbsX           = useSharedValue(0);
  const dragAbsY           = useSharedValue(0);
  const isDraggingSV       = useSharedValue(false);
  const hoveredTargetSV    = useSharedValue('');
  const validTargetsStrSV  = useSharedValue('');
  const draggedWorkerIdSV  = useSharedValue(''); // UI-thread: instant source card hide

  // ── Drag state (JS thread) ──
  const [isDragging,         setIsDragging]         = useState(false);
  const [draggedWorker,      setDraggedWorker]      = useState(null);
  const [validTargets,       setValidTargets]       = useState([]);
  const [snapLineY,          setSnapLineY]          = useState(null);
  const [noTeamBorderActive, setNoTeamBorderActive] = useState(false);

  // ── Stable refs ──
  const allZones            = useRef({});
  const zoneRefs            = useRef({});
  const noTeamRef           = useRef(null);
  const noTeamZone          = useRef(null);
  const lastHoverRef        = useRef(undefined);
  const validTargetsRef     = useRef([]);
  const draggedWorkerRef    = useRef(null);
  const dragSourceTeamIdRef = useRef(null);

  // ── Measure zones ──
  const measureZones = useCallback(() => {
    Object.entries(zoneRefs.current).forEach(([key, ref]) => {
      ref?.measureInWindow((x, y, w, h) => {
        if (h > 0) allZones.current[key] = { y, height: h };
      });
    });
    noTeamRef.current?.measureInWindow((x, y, w, h) => {
      if (h > 0) noTeamZone.current = { y, height: h };
    });
  }, []);

  // Re-measure when layout changes
  useEffect(() => {
    const id = setTimeout(measureZones, 80);
    return () => clearTimeout(id);
  }, [teams, expandedTeamIds, measureZones]);

  // ── Find hovered zone ──
  // Prefer t:/w: (specific) over noTeam
  const findHoveredTarget = useCallback((absY, validKeys) => {
    const hits = [];
    for (const [key, zone] of Object.entries(allZones.current)) {
      if (absY >= zone.y && absY <= zone.y + zone.height) hits.push(key);
    }
    const nz = noTeamZone.current;
    if (nz && absY >= nz.y && absY <= nz.y + nz.height) hits.push('noTeam');

    // Detect finger between two vertically stacked bigbox teams → 'teamgap'
    if (dragSourceTeamIdRef.current) {
      const sorted = bigboxTeamsRef.current
        .map(t => allZones.current[`t:${t.id}`])
        .filter(Boolean)
        .sort((a, b) => a.y - b.y);
      for (let i = 0; i < sorted.length - 1; i++) {
        const zA = sorted[i];
        const zB = sorted[i + 1];
        if (zB.y > zA.y + zA.height * 0.5 && absY > zA.y + zA.height && absY < zB.y) {
          hits.push('teamgap');
          break;
        }
      }
    }

    if (hits.length === 0) return undefined;

    const validHit =
      hits.find(k => validKeys.includes(k) && (k.startsWith('t:') || k.startsWith('w:') || k === 'teamgap')) ||
      hits.find(k => validKeys.includes(k));
    if (validHit) return validHit;

    const invalidHit = hits.find(k => k.startsWith('t:') || k.startsWith('w:')) || hits[0];
    return `invalid:${invalidHit}`;
  }, []);

  // Y midpoint of the bigbox gap the finger is currently in
  const computeSnapLineY = useCallback((absY) => {
    const sorted = bigboxTeamsRef.current
      .map(t => allZones.current[`t:${t.id}`])
      .filter(Boolean)
      .sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const zA = sorted[i];
      const zB = sorted[i + 1];
      if (zB.y > zA.y + zA.height * 0.5 && absY > zA.y + zA.height && absY < zB.y) {
        return (zA.y + zA.height + zB.y) / 2;
      }
    }
    return null;
  }, []); // eslint-disable-line

  const updateHover = useCallback((absY) => {
    const found = findHoveredTarget(absY, validTargetsRef.current);
    if (found !== lastHoverRef.current) {
      lastHoverRef.current  = found;
      hoveredTargetSV.value = found ?? '';
    }
    if (dragSourceTeamIdRef.current && found === 'teamgap') {
      setSnapLineY(computeSnapLineY(absY));
      setNoTeamBorderActive(false);
    } else if (dragSourceTeamIdRef.current && found === 'noTeam') {
      setSnapLineY(null);
      setNoTeamBorderActive(true);
    } else {
      setSnapLineY(null);
      setNoTeamBorderActive(false);
    }
  }, [findHoveredTarget, computeSnapLineY]); // eslint-disable-line

  // ── Start drag ──
  const startDragById = useCallback((workerId) => {
    const worker = workers.find(w => w.id === workerId) || null;
    if (!worker) return;

    const srcTeamId = workerTeamMap[workerId] || null;
    dragSourceTeamIdRef.current = srcTeamId;
    draggedWorkerRef.current    = worker;

    // Valid team targets: teams this worker isn't already in
    const validTeamKeys = teams
      .filter(t => t.id !== srcTeamId)
      .map(t => `t:${t.id}`);

    // Valid worker targets: all standalone workers (drop creates new team, source removed from old)
    const validWorkerKeys = workers
      .filter(w => !workerTeamMap[w.id] && w.id !== workerId)
      .map(w => `w:${w.id}`);

    const valid = [...validTeamKeys, ...validWorkerKeys];
    if (srcTeamId) { valid.push('noTeam'); valid.push('teamgap'); }

    validTargetsRef.current  = valid;
    validTargetsStrSV.value  = ',' + valid.join(',') + ',';
    setDraggedWorker(worker);
    setValidTargets(valid);
    setIsDragging(true);
    measureZones();
  }, [workers, workerTeamMap, teams, measureZones]); // eslint-disable-line

  // ── End drag ──
  const endDrag = useCallback(async (absX, absY) => {
    const target    = findHoveredTarget(absY, validTargetsRef.current);
    const worker    = draggedWorkerRef.current;
    const srcTeamId = dragSourceTeamIdRef.current;

    if (worker && target && !String(target).startsWith('invalid:')) {
      // Helper: remove worker from source team, dissolve if < 2 members remain
      const removeFromSource = async () => {
        if (!srcTeamId) return;
        const remainingCount = Object.values(workerTeamMap).filter(tid => tid === srcTeamId).length - 1;
        if (remainingCount < 2) {
          await TeamDB.deleteTeam(srcTeamId); // also clears all worker_teams for this team
        } else {
          await TeamDB.setWorkerTeam(worker.id, null);
        }
      };

      if (target === 'noTeam' || target === 'teamgap') {
        await removeFromSource();
        await loadTeams();
      } else if (target.startsWith('t:')) {
        const targetTeamId = target.slice(2);
        await removeFromSource();
        await TeamDB.setWorkerTeam(worker.id, targetTeamId);
        await loadTeams();
      } else if (target.startsWith('w:')) {
        // Drop onto standalone worker → create new team with both
        const targetWorkerId = target.slice(2);
        const targetWorker = workers.find(w => w.id === targetWorkerId);
        if (targetWorker) {
          await removeFromSource();
          const newTeamId = await TeamDB.createTeam('Csapat', 1);
          await TeamDB.setWorkerTeam(worker.id, newTeamId);
          await TeamDB.setWorkerTeam(targetWorkerId, newTeamId);
          await loadTeams();
          // Expand the new team and start name editing
          setExpandedTeamIds(prev => new Set([...prev, newTeamId]));
          setEditingTeamId(newTeamId);
          setEditingTeamName('Csapat');
        }
      }
    }

    // Cleanup
    draggedWorkerRef.current    = null;
    dragSourceTeamIdRef.current = null;
    validTargetsRef.current     = [];
    setDraggedWorker(null);
    setValidTargets([]);
    setIsDragging(false);
    setSnapLineY(null);
    setNoTeamBorderActive(false);
    lastHoverRef.current    = undefined;
    hoveredTargetSV.value   = '';
    validTargetsStrSV.value = '';
    isDraggingSV.value      = false;
    draggedWorkerIdSV.value = '';
  }, [workers, workerTeamMap, findHoveredTarget, loadTeams]); // eslint-disable-line

  const cancelDrag = useCallback(() => {
    draggedWorkerRef.current    = null;
    dragSourceTeamIdRef.current = null;
    validTargetsRef.current     = [];
    setDraggedWorker(null);
    setValidTargets([]);
    setIsDragging(false);
    setSnapLineY(null);
    setNoTeamBorderActive(false);
    lastHoverRef.current    = undefined;
    hoveredTargetSV.value   = '';
    validTargetsStrSV.value = '';
    isDraggingSV.value      = false;
    draggedWorkerIdSV.value = '';
  }, []); // eslint-disable-line

  const handleEditWorkerById = useCallback((workerId) => {
    navigation.navigate('EditWorkerModal', { workerId });
  }, [navigation]);

  const makeWorkerGesture = useCallback((workerId) => {
    const pan = Gesture.Pan()
      .activateAfterLongPress(200)
      .onStart((e) => {
        'worklet';
        isDraggingSV.value = true;
        draggedWorkerIdSV.value = String(workerId);
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        runOnJS(startDragById)(workerId);
      })
      .onUpdate((e) => {
        'worklet';
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        runOnJS(updateHover)(e.absoluteY);
      })
      .onEnd((e) => { 'worklet'; runOnJS(endDrag)(e.absoluteX, e.absoluteY); })
      .onFinalize(() => { 'worklet'; if (isDraggingSV.value) runOnJS(cancelDrag)(); });

    const editPress = Gesture.LongPress()
      .minDuration(650)
      .onStart(() => { 'worklet'; runOnJS(handleEditWorkerById)(workerId); });

    return Gesture.Race(pan, editPress);
  }, [startDragById, updateHover, endDrag, cancelDrag, handleEditWorkerById]); // eslint-disable-line

  // ── Team name editing ──
  const startTeamRename = useCallback((team) => {
    setEditingTeamId(team.id);
    setEditingTeamName(team.name);
  }, []);

  const submitTeamRename = useCallback(async (teamId) => {
    if (editingTeamName.trim()) {
      await TeamDB.updateTeamName(teamId, editingTeamName.trim());
      await loadTeams();
    }
    setEditingTeamId(null);
  }, [editingTeamName, loadTeams]);

  // ── Team color ──
  const handleTeamColorChange = useCallback(async (teamId, colorSlot) => {
    await TeamDB.updateTeamColor(teamId, colorSlot);
    await loadTeams();
  }, [loadTeams]);

  // ── Team delete ──
  const handleDeleteTeam = (team) => {
    Alert.alert('Csapat törlése', `Törlöd a(z) "${team.name}" csapatot?`, [
      { text: 'Mégse', style: 'cancel' },
      {
        text: 'Törlés', style: 'destructive',
        onPress: async () => {
          await TeamDB.deleteTeam(team.id);
          setExpandedTeamIds(prev => { const n = new Set(prev); n.delete(team.id); return n; });
          await loadTeams();
        },
      },
    ]);
  };

  // ── Toggle bigbox / card mode ──
  const toggleExpand = useCallback((teamId) => {
    setExpandedTeamIds(prev => {
      const next = new Set(prev);
      if (next.has(teamId)) next.delete(teamId); else next.add(teamId);
      return next;
    });
  }, []);

  // ── Ghost animated style ──
  const ghostStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragAbsX.value - GHOST_CONTAINER_W / 2 },
      { translateY: dragAbsY.value - CARD_WIDTH / 2 - 230 },
    ],
    opacity: isDraggingSV.value ? 1 : 0,
  }));

  // ── Derived data ──
  const sortedWorkers   = [...workers].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const workersInTeam   = (teamId) => sortedWorkers.filter(w => workerTeamMap[w.id] === teamId);
  const workersNoTeam   = sortedWorkers.filter(w => !workerTeamMap[w.id]);

  // Role-filtered view: flat list of all workers matching the selected role
  const filteredWorkers = roleFilter
    ? sortedWorkers.filter(w => (w.roles || []).some(r => r.id === roleFilter.id))
    : null;

  // ── Render worker grid (withZoneRefs=true → standalone workers with w: zones) ──
  const renderWorkerGrid = (workerList, teamColor, withZoneRefs = false) => {
    const rows = [];
    for (let i = 0; i < workerList.length; i += 3) rows.push(workerList.slice(i, i + 3));
    return rows.map((row, ri) => (
      <View key={ri} style={styles.gridRow}>
        {row.map(worker => {
          const gesture = makeWorkerGesture(worker.id);
          if (!withZoneRefs) {
            return (
              <GestureDetector key={worker.id} gesture={gesture}>
                <WorkerDragWrapper workerId={worker.id} isDraggingSV={isDraggingSV} draggedWorkerIdSV={draggedWorkerIdSV} style={styles.gridItem}>
                  <WorkerCircle worker={worker} teamColor={teamColor || null} onRolePress={setRoleFilter} />
                </WorkerDragWrapper>
              </GestureDetector>
            );
          }
          const wKey = `w:${worker.id}`;
          return (
            <View
              key={worker.id}
              ref={r => { zoneRefs.current[wKey] = r; }}
              onLayout={() => { zoneRefs.current[wKey]?.measureInWindow((x, y, _w, h) => { if (h > 0) allZones.current[wKey] = { y, height: h }; }); }}
              style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, position: 'relative' }}
            >
              {/* Gradient halo behind card — rendered before card = lower z-order */}
              <AnimatedWorkerBorderHighlight
                zoneKey={wKey}
                hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                isDraggingSV={isDraggingSV}
              />
              <GestureDetector gesture={gesture}>
                <WorkerDragWrapper workerId={worker.id} isDraggingSV={isDraggingSV} draggedWorkerIdSV={draggedWorkerIdSV} style={{ width: '100%', alignItems: 'center' }}>
                  <WorkerCircle worker={worker} teamColor={null} onRolePress={setRoleFilter} />
                </WorkerDragWrapper>
              </GestureDetector>
            </View>
          );
        })}
      </View>
    ));
  };

  // ── Render bigbox team ──
  const renderTeamBigBox = (team) => {
    const tc      = getColorForSlot(team.color_slot);
    const members = workersInTeam(team.id);
    const tKey    = `t:${team.id}`;
    return (
      <View
        key={team.id}
        ref={r => { zoneRefs.current[tKey] = r; }}
        onLayout={() => { zoneRefs.current[tKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[tKey] = { y, height: h }; }); }}
        style={[styles.teamBigBox, { borderColor: tc, backgroundColor: tc + '18' }]}
      >
        {/* Header */}
        <View style={styles.teamBigBoxHeader}>
          <TouchableOpacity onPress={() => toggleExpand(team.id)} hitSlop={10}>
            <View style={[styles.teamColorBadge, { backgroundColor: tc }]} />
          </TouchableOpacity>
          {editingTeamId === team.id ? (
            <TextInput
              style={[styles.teamNameInput, { color: tc, flex: 1 }]}
              value={editingTeamName}
              onChangeText={setEditingTeamName}
              onBlur={() => submitTeamRename(team.id)}
              onSubmitEditing={() => submitTeamRename(team.id)}
              autoFocus selectTextOnFocus
            />
          ) : (
            <TouchableOpacity style={{ flex: 1 }} onPress={() => startTeamRename(team)} activeOpacity={1}>
              <Text style={[styles.teamName, { color: tc }]}>{team.name}</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.teamCount}>{members.length} fő</Text>
          <TouchableOpacity onPress={() => handleDeleteTeam(team)} hitSlop={8}>
            <Ionicons name="trash-outline" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Color palette */}
        <View style={styles.teamColorDotsRow}>
          {colorSlots.map(slot => (
            <TouchableOpacity
              key={slot.slot}
              style={[styles.teamColorDot, { backgroundColor: slot.color }, team.color_slot === slot.slot && styles.teamColorDotSelected]}
              onPress={() => handleTeamColorChange(team.id, slot.slot)}
              hitSlop={4}
            />
          ))}
        </View>

        {/* Worker cards inside team */}
        {members.length > 0
          ? renderWorkerGrid(members, tc, false)
          : <Text style={styles.emptyTeamText}>Húzz ide munkavállalókat</Text>
        }

      </View>
    );
  };

  // ── Derived split ──
  const cardTeams   = teams.filter(t => !expandedTeamIds.has(t.id));
  const bigboxTeams = teams.filter(t =>  expandedTeamIds.has(t.id));

  // Stable ref for bigboxTeams (used in findHoveredTarget worklet-safe callback)
  const bigboxTeamsRef = useRef([]);
  bigboxTeamsRef.current = bigboxTeams;

  const Wrapper = embedded ? View : SafeAreaView;
  return (
    <Wrapper style={styles.container} {...(embedded ? {} : { edges: ['top'] })}>

      {/* Header — hidden when embedded (BottomCard provides its own header) */}
      {!embedded && (
        <View style={styles.header}>
          <BackChevron onPress={() => navigation.goBack()} />
          <Text style={styles.title}>Munkavállalók</Text>
          <TouchableOpacity style={styles.addWorkerBtn} onPress={() => navigation.navigate('AddNewWorkerModal')}>
            <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.headerIconGradient}>
              <Ionicons name="person-add-outline" size={18} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>

        {/* ══ Role filter indicator ══ */}
        {roleFilter && (() => {
          const roleColor = getColorForSlot(roleFilter.color_slot);
          return (
            <TouchableOpacity
              onPress={() => setRoleFilter(null)}
              activeOpacity={1}
              style={[styles.roleFilterPill, { backgroundColor: roleColor }]}
            >
              <Text style={styles.roleFilterText} numberOfLines={1}>{roleFilter.name}</Text>
              <Ionicons name="close" size={14} color="#FFF" />
            </TouchableOpacity>
          );
        })()}

        {/* ══ Role-filtered flat view ══ */}
        {filteredWorkers && (
          <>
            {filteredWorkers.length === 0 ? (
              <Text style={styles.emptyTeamText}>Nincs ilyen szerepkörű munkavállaló</Text>
            ) : (
              renderWorkerGrid(filteredWorkers, null, true)
            )}
          </>
        )}

        {/* ══ Normal view (no filter) ══ */}
        {!filteredWorkers && <>

        {/* ══ Card-mode team folders (3 per row) ══ */}
        {cardTeams.length > 0 && (
          cardTeams.reduce((rows, team, i) => {
            const ri = Math.floor(i / 3);
            if (!rows[ri]) rows[ri] = [];
            rows[ri].push(team);
            return rows;
          }, []).map((row, ri) => (
            <View key={ri} style={styles.gridRow}>
              {row.map(team => {
                const tKey = `t:${team.id}`;
                const teamColor = getColorForSlot(team.color_slot);
                const members = workersInTeam(team.id);
                return (
                  <View
                    key={team.id}
                    ref={r => { zoneRefs.current[tKey] = r; }}
                    onLayout={() => { zoneRefs.current[tKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[tKey] = { y, height: h }; }); }}
                    style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4, position: 'relative' }}
                  >
                    <TeamFolderCard
                      team={team} members={members}
                      onExpand={() => toggleExpand(team.id)}
                      style={{ width: '100%' }}
                    />
                  </View>
                );
              })}
            </View>
          ))
        )}

        {/* ══ Bigbox-mode team folders ══ */}
        {bigboxTeams.map(team => renderTeamBigBox(team))}

        {/* ══ Munkavállalók (no-team workers) ══ */}
        <Text style={styles.sectionLabel}>Munkavállalók</Text>
        <View
          ref={r => { noTeamRef.current = r; }}
          onLayout={() => { noTeamRef.current?.measureInWindow((x, y, w, h) => { if (h > 0) noTeamZone.current = { y, height: h }; }); }}
          style={[styles.noTeamContent, { position: 'relative', backgroundColor: COLORS.background }]}
        >
          {/* Gradient border — team extraction drop zone indicator */}
          <NoTeamBorderOverlay active={noTeamBorderActive} />
          {loading ? (
            <Text style={styles.loadingText}>Betöltés...</Text>
          ) : workersNoTeam.length === 0 && workers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Még nincsenek munkavállalók</Text>
              <View style={{ marginTop: 16 }}>
                <AddButton onPress={() => navigation.navigate('AddNewWorkerModal')} size="large" />
              </View>
            </View>
          ) : workersNoTeam.length === 0 ? (
            <Text style={styles.emptyTeamText}>Minden munkavállaló csapatban van</Text>
          ) : (
            renderWorkerGrid(workersNoTeam, null, true)
          )}
        </View>

        <View style={{ height: 60 }} />
        </>}{/* end !filteredWorkers */}
      </ScrollView>

      {/* Snap line — team extraction drop indicator */}
      {snapLineY !== null && <AnimatedSnapLine y={snapLineY} />}

      {/* Ghost drag overlay */}
      {draggedWorker && (
        <Animated.View pointerEvents="none" style={[styles.ghostOverlay, ghostStyle]}>
          <WorkerCircle worker={draggedWorker} teamColor={null} />
        </Animated.View>
      )}
    </Wrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: COLORS.text, marginLeft: 8 },
  addWorkerBtn: {},
  headerIconGradient: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
  },

  scroll: { flex: 1 },
  scrollContent: { padding: 12, paddingBottom: 40, gap: 12 },

  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: -4,
  },

  // ── Team folder card ──
  teamCardWrapper: {
    width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4,
  },
  teamCard: {
    backgroundColor: '#f8fafc', borderRadius: 10, padding: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1, shadowRadius: 4, elevation: 3,
    alignItems: 'center', width: '100%', minHeight: 120,
  },
  teamCardTop: {
    flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center', minHeight: 68,
  },
  teamCardSquare: {
    width: 58, height: 58, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18, shadowRadius: 4, elevation: 4,
  },
  teamCardMemberList: { alignItems: 'center', gap: 3, width: '100%' },
  teamCardMemberPill: {
    paddingHorizontal: 5, paddingVertical: 3, borderRadius: 7, width: '100%',
  },
  teamCardMemberText: { fontSize: 9, fontWeight: '700', color: '#FFF', textAlign: 'center' },
  teamCardName: {
    marginTop: 5, fontSize: 11, fontWeight: '600', color: COLORS.text,
    textAlign: 'center', width: '100%',
  },
  teamCardCount: { fontSize: 9, color: COLORS.textSecondary, marginTop: 1, textAlign: 'center' },
  teamCardPageDots: {
    flexDirection: 'row', gap: 4, marginTop: 6, alignItems: 'center', justifyContent: 'center',
  },
  teamCardPageDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#CCCCCC' },
  teamCardPageDotActive: { backgroundColor: '#2ECDC4' },

  // ── Team bigbox ──
  teamBigBox: {
    borderRadius: 14, borderWidth: 1.5, padding: 10, gap: 8, position: 'relative',
  },
  teamBigBoxHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  teamColorBadge: { width: 14, height: 14, borderRadius: 4 },
  teamName: { flex: 1, fontSize: 14, fontWeight: '700' },
  teamNameInput: {
    fontSize: 14, fontWeight: '700',
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingVertical: 1, paddingHorizontal: 2,
  },
  teamCount: { fontSize: 12, color: COLORS.textSecondary },
  teamColorDotsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 2 },
  teamColorDot: { width: 18, height: 18, borderRadius: 9 },
  teamColorDotSelected: { borderWidth: 2.5, borderColor: COLORS.text },
  emptyTeamText: {
    fontSize: 12, color: COLORS.textSecondary,
    fontStyle: 'italic', textAlign: 'center', paddingVertical: 8,
  },

  // ── Role filter pill ──
  roleFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
    marginBottom: 4,
  },
  roleFilterText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },

  // ── No-team workers ──
  noTeamContent: { gap: 8, minHeight: 60 },

  // ── Worker grid ──
  gridRow: { flexDirection: 'row', marginBottom: 4 },
  gridItem: { width: '33.33%', alignItems: 'center', paddingHorizontal: 4 },

  // ── Misc ──
  loadingText: { fontSize: 14, color: COLORS.textSecondary },
  emptyContainer: { alignItems: 'center', paddingVertical: 16 },
  emptyText: { fontSize: 15, fontWeight: '600', color: COLORS.text, textAlign: 'center' },

  // ── Ghost ──
  ghostOverlay: {
    position: 'absolute', width: GHOST_CONTAINER_W, zIndex: 999,
  },
});

export default WorkersMenu;
