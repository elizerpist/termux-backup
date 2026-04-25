import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import {
  View, StyleSheet, Text, TouchableOpacity, ScrollView, TextInput, Alert, Dimensions, Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle, runOnJS, useAnimatedReaction,
  interpolate, Extrapolation,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '../constants/colors';
import { getAllTeamColorSlots, getTeamColorForSlot, getTeamGradientForSlot, getIconForSlot } from '../utils/slotManager';
import { workerGradient, workerColorA, roleGradient, roleColorA } from '../utils/colorDistributor';
import { useWorkers } from '../hooks/useWorkers';
import { TeamDB } from '../database/TeamDB';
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
  const haloW = GHOST_CONTAINER_W * 0.95 + 7;
  return (
    <View pointerEvents="none" style={{
      position: 'absolute', alignSelf: 'center', top: -3,
      width: haloW, height: 141, borderRadius: 13, overflow: 'hidden',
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
      {/* Inner cover matches scroll bg — card content renders on top via z-order */}
      <View style={[StyleSheet.absoluteFill, { margin: 2.5, borderRadius: 10, backgroundColor: '#F5F5F5' }]} />
    </View>
  );
};

// ─── Team folder card (like FolderCard in RolesMenu) ──────────────
// onIconPress: tap center icon → expand to bigbox
// advance (internal): tap anywhere else → page flip through member avatars
// Long press drag handled externally by GestureDetector(makeTeamGesture)
const TeamFolderCard = ({ team, members, onIconPress, style, noShadow }) => {
  const [gradA, gradB] = getTeamGradientForSlot(team.color_slot);
  const memberPages = Math.ceil(members.length / 2); // 2 avatars per page
  const totalPages = members.length > 0 ? 1 + memberPages : 1;
  const [page, setPage] = useState(0);

  const advance = () => setPage(p => (p + 1) % totalPages);

  const renderTop = () => {
    if (page === 0) {
      return (
        <LinearGradient colors={[gradA, gradB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.teamCardSquare}>
          <Ionicons name="people" size={26} color="rgba(255,255,255,0.92)" />
        </LinearGradient>
      );
    }
    const pageMembers = members.slice((page - 1) * 2, page * 2);
    return (
      <View style={styles.teamCardAvatarRow}>
        {pageMembers.map(w => {
          const wIcon = getIconForSlot(w.icon_slot);
          return w.photo_uri
            ? <Image key={w.id} source={{ uri: w.photo_uri }} style={styles.memberAvatar} />
            : <View key={w.id} style={[styles.memberAvatar, { overflow: 'hidden' }]}>
                <LinearGradient colors={workerGradient(w.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                <Ionicons name={wIcon.iconName} size={18} color="#FFF" />
              </View>;
        })}
      </View>
    );
  };

  return (
    <TouchableOpacity
      style={[styles.teamCardWrapper, style]}
      onPress={advance}
      activeOpacity={1}
    >
      <View style={[styles.teamCard, noShadow && { elevation: 0, shadowOpacity: 0 }]}>
        {/* Folder button — top-left corner, tap to expand to bigbox */}
        <TouchableOpacity
          style={styles.teamCardFolderBtn}
          onPress={onIconPress}
          hitSlop={8}
          activeOpacity={0.7}
        >
          <Ionicons name="folder-outline" size={16} color="#BBBBBB" />
        </TouchableOpacity>
        {/* Drag handle indicator — top-right corner */}
        <View style={styles.teamCardDragHandle} pointerEvents="none">
          <View style={styles.teamCardDragHandleLine} />
          <View style={styles.teamCardDragHandleLine} />
          <View style={styles.teamCardDragHandleLine} />
        </View>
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

// ─── Animated add-worker button (rotating gradient, outer shadow + inner clip) ──
const AnimatedAddWorkerButton = ({ onPress }) => {
  const grad = useRotatingGradient(true);
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.85} style={styles.animAddBtnShadow}>
      <View style={styles.animAddBtnInner}>
        <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
        <Ionicons name="add" size={30} color="#fff" />
      </View>
    </TouchableOpacity>
  );
};

// ─── Team drag: hides source card on team long-press drag ──────────
const TeamDragWrapper = React.memo(({ teamId, isDragTeamSV, dragTeamIdSV, style, children }) => {
  const aStyle = useAnimatedStyle(() => ({
    opacity: (isDragTeamSV.value && dragTeamIdSV.value === String(teamId)) ? 0 : 1,
  }));
  return <Animated.View style={[style, aStyle]}>{children}</Animated.View>;
});

// ─── Team drag: gradient border on merge target (JS-state, not Reanimated) ──
const TeamMergeGradientBorder = ({ active }) => {
  const grad = useRotatingGradient(active);
  if (!active) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: 13, overflow: 'hidden' }]}>
      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { margin: 4, borderRadius: 10, backgroundColor: '#FFFFFF' }]} />
    </View>
  );
};

// ─── Team drag: vertical insert line between team cards ────────────
const TeamInsertLine = ({ side }) => {
  const grad = useRotatingGradient(true);
  return (
    <View pointerEvents="none" style={[styles.teamInsertLine, side === 'left' ? { left: 0 } : { right: 0 }]}>
      <LinearGradient
        colors={BRAND_GRADIENT_COLORS}
        start={{ x: 0.5, y: grad.start.y }}
        end={{ x: 0.5, y: grad.end.y }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
};

// ─── BRAND gradient border frame for team drop targets ────────────
// Card form: absoluteFill on cell container, white inner cover (card renders on top)
// Bigbox form: absoluteFill on bigbox, #F5F5F5 inner cover (content renders on top)
const AnimatedGradientBorder = React.memo(({ zoneKey, outerRadius = 13, innerMargin = 4, innerRadius = 10, innerBg = '#FFFFFF', hoveredTargetSV, validTargetsStrSV, isDraggingSV }) => {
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
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: outerRadius, overflow: 'hidden' }]}>
      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { margin: innerMargin, borderRadius: innerRadius, backgroundColor: innerBg }]} />
    </View>
  );
});

// ─── Main component ────────────────────────────────────────────────
const WorkersMenu = ({ navigation, embedded, refreshKey, translateYSV }) => {
  const { workers, loading, refreshWorkers } = useWorkers();
  const isFirstMount = React.useRef(true);

  // Stable ref so gesture callbacks (empty deps, used in runOnJS) always see latest navigation.
  const navigationRef = React.useRef(navigation);
  React.useEffect(() => { navigationRef.current = navigation; });

  const [teams, setTeams]               = useState([]);
  const [workerTeamMap, setWorkerTeamMap] = useState({});
  const [expandedTeamIds, setExpandedTeamIds] = useState(new Set());
  const [headerH, setHeaderH] = useState(0);
  const [searchPillH, setSearchPillH] = useState(38);
  const [roleFilters, setRoleFilters] = useState([]); // multi-select role filter
  const [searchText, setSearchText]   = useState('');

  // Inline team name editing
  const [editingTeamId,   setEditingTeamId]   = useState(null);
  const [editingTeamName, setEditingTeamName] = useState('');

  const colorSlots = getAllTeamColorSlots();

  const loadTeams = useCallback(async () => {
    const [ts, map] = await Promise.all([TeamDB.getAllTeams(), TeamDB.getWorkerTeamMap()]);
    setTeams(ts);
    setWorkerTeamMap(map);
  }, []);

  useEffect(() => {
    refreshWorkers();
    loadTeams();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Refresh data when parent signals a change (without unmounting)
  useEffect(() => {
    if (isFirstMount.current) { isFirstMount.current = false; return; }
    refreshWorkers();
    loadTeams();
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Worker drag shared values (UI thread) ──
  const dragAbsX           = useSharedValue(0);
  const dragAbsY           = useSharedValue(0);
  const isDraggingSV       = useSharedValue(false);
  const hoveredTargetSV    = useSharedValue('');
  const validTargetsStrSV  = useSharedValue('');
  const draggedWorkerIdSV  = useSharedValue(''); // UI-thread: instant source card hide

  // ── Worker drag state (JS thread) ──
  const [isDragging,         setIsDragging]         = useState(false);
  const [draggedWorker,      setDraggedWorker]      = useState(null);
  const [validTargets,       setValidTargets]       = useState([]);
  const [snapLineY,          setSnapLineY]          = useState(null);
  const [noTeamBorderActive, setNoTeamBorderActive] = useState(false);

  // ── Team drag shared values (UI thread) ──
  const isDragTeamSV  = useSharedValue(false);
  const dragTeamIdSV  = useSharedValue('');
  const dragTeamAbsX  = useSharedValue(0);
  const dragTeamAbsY  = useSharedValue(0);

  // ── Team drag state (JS thread) ──
  const [draggedTeam,   setDraggedTeam]   = useState(null);
  const [isDragTeam,    setIsDragTeam]    = useState(false);
  const [teamDragHover, setTeamDragHover] = useState({ teamId: null, side: null });

  // ── Stable refs ──
  const allZones            = useRef({});
  const zoneRefs            = useRef({});
  const noTeamRef           = useRef(null);
  const noTeamZone          = useRef(null);
  const lastHoverRef        = useRef(undefined);
  const validTargetsRef     = useRef([]);
  const draggedWorkerRef    = useRef(null);
  const dragSourceTeamIdRef = useRef(null);
  const containerRef        = useRef(null); // for snap line coordinate correction
  const containerScreenY    = useRef(0);
  const draggedTeamRef      = useRef(null);
  const teamDragHoverRef    = useRef({ teamId: null, side: null });

  // ── Measure zones ──
  const measureZones = useCallback(() => {
    Object.entries(zoneRefs.current).forEach(([key, ref]) => {
      ref?.measureInWindow((x, y, w, h) => {
        if (h > 0) allZones.current[key] = { x, y, width: w, height: h };
      });
    });
    noTeamRef.current?.measureInWindow((x, y, w, h) => {
      if (h > 0) noTeamZone.current = { x, y, width: w, height: h };
    });
    // Capture container screen Y so snap line (position:absolute) is offset correctly
    containerRef.current?.measureInWindow((x, y) => { containerScreenY.current = y; });
  }, []);

  // Re-measure when layout changes
  useEffect(() => {
    const id = setTimeout(measureZones, 80);
    return () => clearTimeout(id);
  }, [teams, expandedTeamIds, measureZones]);

  // ── Find hovered zone ──
  // Prefer t:/w: (specific) over noTeam
  const findHoveredTarget = useCallback((absX, absY, validKeys) => {
    const hits = [];
    for (const [key, zone] of Object.entries(allZones.current)) {
      if (absY >= zone.y && absY <= zone.y + zone.height &&
          absX >= zone.x && absX <= zone.x + zone.width) hits.push(key);
    }
    // noTeam zone: expand by 20% on each side for easier drop
    const nz = noTeamZone.current;
    if (nz) {
      const ex = nz.width * 0.20, ey = nz.height * 0.20;
      if (absY >= nz.y - ey && absY <= nz.y + nz.height + ey &&
          absX >= nz.x - ex && absX <= nz.x + nz.width + ex) hits.push('noTeam');
    }

    // Detect extraction intent: finger in bottom 70% of first bigbox OR top 30% of second bigbox
    if (dragSourceTeamIdRef.current) {
      const sorted = bigboxTeamsRef.current
        .map(t => allZones.current[`t:${t.id}`])
        .filter(Boolean)
        .sort((a, b) => a.y - b.y);
      for (let i = 0; i < sorted.length - 1; i++) {
        const zA = sorted[i];
        const zB = sorted[i + 1];
        if (zB.y > zA.y + zA.height * 0.5 &&
            absY > zA.y + zA.height * 0.3 && absY < zB.y + zB.height * 0.3) {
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
      // Same expanded zone as findHoveredTarget teamgap detection
      if (zB.y > zA.y + zA.height * 0.5 &&
          absY > zA.y + zA.height * 0.3 && absY < zB.y + zB.height * 0.3) {
        // Position snap line right at top of second bigbox, converted to container-relative coords
        return zB.y - containerScreenY.current;
      }
    }
    return null;
  }, []); // eslint-disable-line

  const updateHover = useCallback((absX, absY) => {
    const found = findHoveredTarget(absX, absY, validTargetsRef.current);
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
    // Capture before any reset
    const target    = findHoveredTarget(absX, absY, validTargetsRef.current);
    const worker    = draggedWorkerRef.current;
    const srcTeamId = dragSourceTeamIdRef.current;

    // Reset visual SharedValues IMMEDIATELY — ghost disappears even if DB ops fail
    isDraggingSV.value      = false;
    draggedWorkerIdSV.value = '';
    hoveredTargetSV.value   = '';
    validTargetsStrSV.value = '';

    // Reset React state synchronously
    draggedWorkerRef.current    = null;
    dragSourceTeamIdRef.current = null;
    validTargetsRef.current     = [];
    lastHoverRef.current        = undefined;
    setDraggedWorker(null);
    setValidTargets([]);
    setIsDragging(false);
    setSnapLineY(null);
    setNoTeamBorderActive(false);

    // Async DB operations in try/catch — UI already unfrozen above
    if (worker && target && !String(target).startsWith('invalid:')) {
      const removeFromSource = async () => {
        if (!srcTeamId) return;
        const remainingCount = Object.values(workerTeamMap).filter(tid => tid === srcTeamId).length - 1;
        if (remainingCount < 2) {
          await TeamDB.deleteTeam(srcTeamId);
        } else {
          await TeamDB.setWorkerTeam(worker.id, null);
        }
      };

      try {
        if (target === 'noTeam' || target === 'teamgap') {
          await removeFromSource();
          await loadTeams();
        } else if (target.startsWith('t:')) {
          const targetTeamId = target.slice(2);
          await removeFromSource();
          await TeamDB.setWorkerTeam(worker.id, targetTeamId);
          await loadTeams();
        } else if (target.startsWith('w:')) {
          const targetWorkerId = target.slice(2);
          const targetWorker = workers.find(w => w.id === targetWorkerId);
          if (targetWorker) {
            await removeFromSource();
            const newTeamId = await TeamDB.createTeam('Csapat', 1);
            await TeamDB.setWorkerTeam(worker.id, newTeamId);
            await TeamDB.setWorkerTeam(targetWorkerId, newTeamId);
            await loadTeams();
            setExpandedTeamIds(prev => new Set([...prev, newTeamId]));
            setEditingTeamId(newTeamId);
            setEditingTeamName('Csapat');
          }
        }
      } catch (err) {
        console.error('endDrag DB error:', err);
        // loadTeams to recover consistent state after partial failure
        try { await loadTeams(); } catch (_) {}
      }
    }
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

  // ── Team drag handlers ──────────────────────────────────────────
  const startTeamDrag = useCallback((teamId) => {
    const team = teams.find(t => t.id === teamId);
    if (!team) return;
    draggedTeamRef.current = team;
    setDraggedTeam(team);
    setIsDragTeam(true);
    measureZones();
  }, [teams, measureZones]);

  const updateTeamDrag = useCallback((absX, absY) => {
    const dragId = draggedTeamRef.current?.id;
    if (!dragId) return;
    let foundTeamId = null;
    let foundSide   = null;
    for (const [key, zone] of Object.entries(allZones.current)) {
      if (!key.startsWith('t:')) continue;
      const tid = key.slice(2);
      if (tid === String(dragId)) continue;
      if (absX >= zone.x && absX <= zone.x + zone.width &&
          absY >= zone.y && absY <= zone.y + zone.height) {
        foundTeamId = tid;
        const relX = (absX - zone.x) / zone.width;
        foundSide = relX < 0.30 ? 'left' : relX > 0.70 ? 'right' : null;
        break;
      }
    }
    const prev = teamDragHoverRef.current;
    if (prev.teamId === foundTeamId && prev.side === foundSide) return;
    teamDragHoverRef.current = { teamId: foundTeamId, side: foundSide };
    setTeamDragHover({ teamId: foundTeamId, side: foundSide });
  }, []); // eslint-disable-line

  const endTeamDrag = useCallback(async (absX, absY) => {
    const { teamId, side } = teamDragHoverRef.current;
    const sourceId = draggedTeamRef.current?.id;
    if (sourceId && teamId) {
      if (side === null) {
        // Merge: move all workers from source to target, delete source
        await TeamDB.mergeTeams(sourceId, teamId);
        setExpandedTeamIds(prev => { const n = new Set(prev); n.delete(sourceId); return n; });
      } else {
        // Reorder: swap sort_order of the two teams
        await TeamDB.swapTeams(sourceId, teamId);
      }
      await loadTeams();
    }
    draggedTeamRef.current   = null;
    teamDragHoverRef.current = { teamId: null, side: null };
    isDragTeamSV.value       = false;
    dragTeamIdSV.value       = '';
    setDraggedTeam(null);
    setIsDragTeam(false);
    setTeamDragHover({ teamId: null, side: null });
  }, [loadTeams]); // eslint-disable-line

  const cancelTeamDrag = useCallback(() => {
    draggedTeamRef.current   = null;
    teamDragHoverRef.current = { teamId: null, side: null };
    isDragTeamSV.value       = false;
    dragTeamIdSV.value       = '';
    setDraggedTeam(null);
    setIsDragTeam(false);
    setTeamDragHover({ teamId: null, side: null });
  }, []); // eslint-disable-line

  const handleEditWorkerById = useCallback((workerId) => {
    navigationRef.current.navigate('EditWorkerModal', { workerId });
  }, []); // eslint-disable-line — uses ref, stable

  // Opens the edit modal. Called via runOnJS from RNGH LongPress gesture.
  const handleAvatarLongPress = useCallback((workerId) => {
    navigationRef.current.navigate('EditWorkerModal', { workerId });
  }, []); // eslint-disable-line — uses ref, stable

  const makeWorkerGesture = useCallback((workerId) => {
    // LongPress (600ms, no movement) → edit worker modal.
    const longPress = Gesture.LongPress()
      .minDuration(600)
      .onStart(() => {
        'worklet';
        runOnJS(handleAvatarLongPress)(workerId);
      });

    // Pan (350ms hold + move) → drag worker. Wins Race before longPress fires at 600ms.
    const pan = Gesture.Pan()
      .activateAfterLongPress(350)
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
        runOnJS(updateHover)(e.absoluteX, e.absoluteY);
      })
      .onEnd((e) => { 'worklet'; runOnJS(endDrag)(e.absoluteX, e.absoluteY); })
      .onFinalize(() => { 'worklet'; if (isDraggingSV.value) runOnJS(cancelDrag)(); });

    // Race: Pan wins at ~350ms+move (drag), LongPress wins at 600ms+still (edit).
    return Gesture.Race(longPress, pan);
  }, [handleAvatarLongPress, startDragById, updateHover, endDrag, cancelDrag]); // eslint-disable-line

  const makeTeamGesture = useCallback((teamId) => {
    return Gesture.Pan()
      .activateAfterLongPress(500)
      .onStart((e) => {
        'worklet';
        isDragTeamSV.value = true;
        dragTeamIdSV.value = String(teamId);
        dragTeamAbsX.value = e.absoluteX;
        dragTeamAbsY.value = e.absoluteY;
        runOnJS(startTeamDrag)(teamId);
      })
      .onUpdate((e) => {
        'worklet';
        dragTeamAbsX.value = e.absoluteX;
        dragTeamAbsY.value = e.absoluteY;
        runOnJS(updateTeamDrag)(e.absoluteX, e.absoluteY);
      })
      .onEnd((e) => {
        'worklet';
        isDragTeamSV.value = false;
        dragTeamIdSV.value = '';
        runOnJS(endTeamDrag)(e.absoluteX, e.absoluteY);
      })
      .onFinalize(() => {
        'worklet';
        if (isDragTeamSV.value) runOnJS(cancelTeamDrag)();
        isDragTeamSV.value = false;
        dragTeamIdSV.value = '';
      });
  }, [startTeamDrag, updateTeamDrag, endTeamDrag, cancelTeamDrag]); // eslint-disable-line

  // Pre-compute team gestures keyed by team ID — prevents gesture object recreation on each
  // teamDragHover state change (only recreates when teams list changes)
  const teamGestures = useMemo(
    () => Object.fromEntries(teams.map(t => [t.id, makeTeamGesture(t.id)])),
    [teams, makeTeamGesture], // eslint-disable-line
  );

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

  // ── Worker ghost animated style ──
  const ghostStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragAbsX.value - GHOST_CONTAINER_W / 2 },
      { translateY: dragAbsY.value - CARD_WIDTH / 2 - 210 },
    ],
    opacity: isDraggingSV.value ? 0.5 : 0,
  }));

  // ── Team ghost animated style ──
  const teamGhostStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragTeamAbsX.value - GHOST_CONTAINER_W / 2 },
      { translateY: dragTeamAbsY.value - CARD_WIDTH / 2 - 210 },
    ],
    opacity: isDragTeamSV.value ? 0.5 : 0,
  }));

  // ── Derived data ──
  const sortedWorkers   = [...workers].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const workersInTeam   = (teamId) => sortedWorkers.filter(w => workerTeamMap[w.id] === teamId);
  const workersNoTeam   = sortedWorkers.filter(w => !workerTeamMap[w.id]);

  // Toggle role in multi-select filter
  const toggleRoleFilter = useCallback((role) => {
    setRoleFilters(prev =>
      prev.some(r => r.id === role.id) ? prev.filter(r => r.id !== role.id) : [...prev, role]
    );
  }, []);

  // Filtered view: workers matching ALL role filters AND search prefix
  const hasFilter = roleFilters.length > 0 || searchText.trim().length > 0;
  const filteredWorkers = hasFilter
    ? sortedWorkers.filter(w => {
        const nameTrim = searchText.trim().toLowerCase();
        const nameMatch = !nameTrim ||
          w.name.toLowerCase().includes(nameTrim) ||
          (w.first_name || '').toLowerCase().includes(nameTrim) ||
          (w.last_name || '').toLowerCase().includes(nameTrim);
        const roleMatch = roleFilters.length === 0 || roleFilters.every(rf => (w.roles || []).some(r => r.id === rf.id));
        return nameMatch && roleMatch;
      })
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
                  <WorkerCircle worker={worker} teamColor={teamColor || null} onRolePress={toggleRoleFilter} onEditPress={() => handleAvatarLongPress(worker.id)} />
                </WorkerDragWrapper>
              </GestureDetector>
            );
          }
          const wKey = `w:${worker.id}`;
          return (
            <View
              key={worker.id}
              ref={r => { zoneRefs.current[wKey] = r; }}
              onLayout={() => { zoneRefs.current[wKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[wKey] = { x, y, width: w, height: h }; }); }}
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
                  <WorkerCircle worker={worker} teamColor={null} onRolePress={toggleRoleFilter} onEditPress={() => handleAvatarLongPress(worker.id)} />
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
    const tc      = getTeamColorForSlot(team.color_slot);
    const members = workersInTeam(team.id);
    const tKey    = `t:${team.id}`;
    return (
      <TouchableOpacity
        key={team.id}
        ref={r => { zoneRefs.current[tKey] = r; }}
        onLayout={() => { zoneRefs.current[tKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[tKey] = { x, y, width: w, height: h }; }); }}
        style={[styles.teamBigBox, { borderColor: tc, backgroundColor: tc + '18' }]}
        onLongPress={() => toggleExpand(team.id)}
        delayLongPress={500}
        activeOpacity={1}
      >
        {/* Gradient border frame on drop hover — FIRST child so content renders on top */}
        <AnimatedGradientBorder
          zoneKey={tKey} outerRadius={14} innerMargin={2.5} innerRadius={12} innerBg='#F5F5F5'
          hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
          isDraggingSV={isDraggingSV}
        />
        {/* Header */}
        <View style={styles.teamBigBoxHeader}>
          <TouchableOpacity onPress={() => toggleExpand(team.id)} hitSlop={10}>
            <View style={[styles.teamColorBadge, { backgroundColor: tc, justifyContent: 'center', alignItems: 'center' }]}>
              <Ionicons name="people" size={9} color="rgba(255,255,255,0.92)" />
            </View>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => toggleExpand(team.id)} hitSlop={8} activeOpacity={0.7}>
            <Ionicons name="folder-open-outline" size={16} color="#AAAAAA" />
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
              style={[styles.teamColorDot, { overflow: 'hidden' }, team.color_slot === slot.slot && styles.teamColorDotSelected]}
              onPress={() => handleTeamColorChange(team.id, slot.slot)}
              hitSlop={4}
            >
              <LinearGradient colors={[slot.colorA, slot.colorB]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            </TouchableOpacity>
          ))}
        </View>

        {/* Worker cards inside team */}
        {members.length > 0
          ? renderWorkerGrid(members, tc, false)
          : <Text style={styles.emptyTeamText}>Húzz ide munkavállalókat</Text>
        }
      </TouchableOpacity>
    );
  };

  // ── Derived split ──
  const cardTeams   = teams.filter(t => !expandedTeamIds.has(t.id));
  const bigboxTeams = teams.filter(t =>  expandedTeamIds.has(t.id));

  // Stable ref for bigboxTeams (used in findHoveredTarget worklet-safe callback)
  const bigboxTeamsRef = useRef([]);
  bigboxTeamsRef.current = bigboxTeams;

  // 3rd parallax layer — inner body lags +25px more than the BottomCard body parallax
  const INNER_EXPAND_TARGET = -Dimensions.get('window').height;
  const innerParallaxStyle = useAnimatedStyle(() => {
    if (!translateYSV) return {};
    return {
      transform: [{
        translateY: interpolate(translateYSV.value, [INNER_EXPAND_TARGET, 0], [0, 25], Extrapolation.CLAMP),
      }],
    };
  });

  const Wrapper = embedded ? View : SafeAreaView;
  // Standalone mode: plain View avoids Reanimated Animated.View ancestor that causes Android
  // elevation shadows to render at layout position instead of visual position (double shadow).
  // Embedded mode: translateYSV is defined → Animated.View needed for Phase 3 parallax.
  const InnerParallaxContainer = translateYSV ? Animated.View : View;
  const innerParallaxContainerStyle = translateYSV ? [{ gap: 12 }, innerParallaxStyle] : { gap: 12 };
  // renderToHardwareTextureAndroid intentionally omitted: nesting it inside BottomCard's two
  // hardware texture layers (selectorCard + bodyParallaxStyle) caused elevation shadows to be
  // baked at multiple levels → double shadow during scroll. Shadow misalignment during the
  // short parallax animation (25px range) is an acceptable trade-off.
  const innerParallaxContainerProps = {};
  return (
    <Wrapper ref={containerRef} style={styles.container} {...(embedded ? {} : { edges: ['top'] })}>

      {/* Header — hidden when embedded (BottomCard provides its own header) */}
      {!embedded && (
        <View style={styles.header} onLayout={e => setHeaderH(e.nativeEvent.layout.height)}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Munkavállalók</Text>
            <TouchableOpacity style={styles.addWorkerBtn} onPress={() => navigation.navigate('AddNewWorkerModal')}>
              <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.headerIconGradient}>
                <Ionicons name="person-add-outline" size={18} color="#fff" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Phase 2: scroll background at body speed (bodyParallaxStyle from BottomCard) */}
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingTop: searchPillH + 24 }]} overScrollMode="never">
        {/* Phase 3: content lags behind scroll background (plain View in standalone to avoid shadow glitch) */}
        <InnerParallaxContainer {...innerParallaxContainerProps} style={innerParallaxContainerStyle}>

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
        {cardTeams.length > 0 && <Text style={styles.sectionLabel}>Csapatok</Text>}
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
                const members = workersInTeam(team.id);
                return (
                  <View
                    key={team.id}
                    ref={r => { zoneRefs.current[tKey] = r; }}
                    onLayout={() => { zoneRefs.current[tKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[tKey] = { x, y, width: w, height: h }; }); }}
                    style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4, position: 'relative' }}
                  >
                    {/* Worker drag: gradient border frame */}
                    <AnimatedGradientBorder
                      zoneKey={tKey} outerRadius={13} innerMargin={4} innerRadius={10} innerBg='#FFFFFF'
                      hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                      isDraggingSV={isDraggingSV}
                    />
                    {/* Team drag: merge border (center of card = merge target) */}
                    <TeamMergeGradientBorder
                      active={isDragTeam && teamDragHover.teamId === team.id && teamDragHover.side === null}
                    />
                    {/* Team drag: insert line (left/right edge = reorder target) */}
                    {isDragTeam && teamDragHover.teamId === team.id && teamDragHover.side !== null && (
                      <TeamInsertLine side={teamDragHover.side} />
                    )}
                    <GestureDetector gesture={teamGestures[team.id]}>
                      <TeamDragWrapper
                        teamId={team.id} isDragTeamSV={isDragTeamSV} dragTeamIdSV={dragTeamIdSV}
                        style={{ width: '100%', alignItems: 'center' }}
                      >
                        <TeamFolderCard
                          team={team} members={members}
                          onIconPress={() => toggleExpand(team.id)}
                          style={{ width: '100%' }}
                        />
                      </TeamDragWrapper>
                    </GestureDetector>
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
          onLayout={() => { noTeamRef.current?.measureInWindow((x, y, w, h) => { if (h > 0) noTeamZone.current = { x, y, width: w, height: h }; }); }}
          style={[styles.noTeamContent, { position: 'relative' }]}
        >
          {/* Gradient border — team extraction drop zone indicator */}
          <NoTeamBorderOverlay active={noTeamBorderActive} />
          {loading ? (
            <Text style={styles.loadingText}>Betöltés...</Text>
          ) : workersNoTeam.length === 0 && workers.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Még nincsenek munkavállalók</Text>
              <View style={{ marginTop: 16 }}>
                <AnimatedAddWorkerButton onPress={() => navigation.navigate('AddNewWorkerModal')} />
              </View>
            </View>
          ) : workersNoTeam.length === 0 ? (
            <Text style={styles.emptyTeamText}>Minden munkavállaló csapatban van</Text>
          ) : (
            renderWorkerGrid(workersNoTeam, null, true)
          )}
        </View>

        {/* Hint text — always at bottom of scroll content, below all workers */}
        <Text style={[styles.addWorkerHint, { marginTop: 20 }]}>húzd le a menüt a bezáráshoz</Text>
        <View style={{ height: 80 }} />
        </>}{/* end !filteredWorkers */}
        </InnerParallaxContainer>{/* end Phase 3 content wrapper */}
      </ScrollView>

      {/* Top fade — smoothly fades scroll content from the top */}
      <LinearGradient
        colors={[
          '#F5F5F5',
          'rgba(245,245,245,0.92)',
          'rgba(245,245,245,0.75)',
          'rgba(245,245,245,0.48)',
          'rgba(245,245,245,0.22)',
          'rgba(245,245,245,0.08)',
          'rgba(245,245,245,0)',
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[styles.topFadeGradient, { top: headerH }]}
        pointerEvents="none"
      />

      {/* Floating search pill — sits above top fade, outside ScrollView */}
      <View
        style={[styles.searchPillFloat, { top: headerH + 12 }]}
        onLayout={e => setSearchPillH(e.nativeEvent.layout.height)}
      >
        <View style={[styles.searchPill, roleFilters.length > 1 && { paddingRight: 36 }]}>
          <Ionicons name="search" size={15} color={COLORS.textSecondary} />
          {roleFilters.map(rf => (
            <TouchableOpacity
              key={rf.id}
              onPress={() => toggleRoleFilter(rf)}
              activeOpacity={1}
              style={[styles.searchTagPill, { overflow: 'hidden' }]}
            >
              <LinearGradient colors={roleGradient(rf.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
              <Text style={styles.searchTagText} numberOfLines={1}>{rf.name}</Text>
              <Ionicons name="close" size={10} color="#FFF" />
            </TouchableOpacity>
          ))}
          <TextInput
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
            placeholder={roleFilters.length > 0 ? '' : 'Keresés...'}
            placeholderTextColor={COLORS.textSecondary}
          />
          {roleFilters.length > 1 && (
            <TouchableOpacity
              onPress={() => { setSearchText(''); setRoleFilters([]); }}
              style={styles.searchClearAll}
              hitSlop={6}
            >
              <Ionicons name="close" size={11} color="#FFF" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Bottom fade — smoothly fades scroll content into add-worker button area */}
      <LinearGradient
        colors={[
          'rgba(245,245,245,0)',
          'rgba(245,245,245,0.08)',
          'rgba(245,245,245,0.22)',
          'rgba(245,245,245,0.48)',
          'rgba(245,245,245,0.75)',
          'rgba(245,245,245,0.92)',
          '#F5F5F5',
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.bottomFadeGradient}
        pointerEvents="none"
      />

      {/* Add-worker button — floating, outside parallax Animated.View */}
      <View style={styles.addWorkerBtnContainer}>
        <AnimatedAddWorkerButton onPress={() => navigation.navigate('AddNewWorkerModal')} />
      </View>

      {/* Snap line — team extraction drop indicator */}
      {snapLineY !== null && <AnimatedSnapLine y={snapLineY} />}

      {/* Worker ghost drag overlay */}
      {draggedWorker && (
        <Animated.View pointerEvents="none" style={[styles.ghostOverlay, ghostStyle]}>
          <WorkerCircle worker={draggedWorker} teamColor={null} noShadow />
        </Animated.View>
      )}

      {/* Team ghost drag overlay */}
      {draggedTeam && (
        <Animated.View pointerEvents="none" style={[styles.ghostOverlay, teamGhostStyle, styles.teamGhostOverlay]}>
          <TeamFolderCard
            team={draggedTeam}
            members={workersInTeam(draggedTeam.id)}
            onIconPress={() => {}}
            style={{ width: '100%' }}
            noShadow
          />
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
    paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  dragHandleContainer: { alignItems: 'center', paddingTop: 8, paddingBottom: 6 },
  dragHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border },
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: COLORS.text },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  addWorkerBtn: {},
  headerIconGradient: {
    width: 34, height: 34, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center',
  },

  scroll: { flex: 1, backgroundColor: '#F5F5F5', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' },
  scrollContent: { padding: 12, paddingBottom: 100 },

  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: -4,
  },

  // ── Team folder card ──
  teamCardWrapper: {
    width: '33.33%', alignItems: 'center', paddingHorizontal: 1.5, paddingVertical: 4,
  },
  teamCard: {
    backgroundColor: '#FFFFFF', borderRadius: 10, padding: 8,
    alignItems: 'center', width: '100%', height: 135,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  teamCardFolderBtn: {
    position: 'absolute', top: 5, left: 5,
  },
  teamCardDragHandle: {
    position: 'absolute', top: 6, right: 6, gap: 2.5,
  },
  teamCardDragHandleLine: {
    width: 14, height: 2, borderRadius: 1, backgroundColor: '#D0D0D0',
  },
  teamCardTop: {
    flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center', minHeight: 68, paddingTop: 6,
  },
  teamCardSquare: {
    width: 58, height: 58, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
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

  // ── FastSearch pill (floating) ──
  searchPillFloat: {
    position: 'absolute', left: 12, right: 12,
  },
  searchPill: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap',
    backgroundColor: '#FFF', borderRadius: 22,
    paddingHorizontal: 12, paddingVertical: 8, gap: 6,
    marginHorizontal: 4,
  },
  searchInput: {
    flex: 1, minWidth: 80, fontSize: 14, color: COLORS.text, padding: 0,
  },
  searchTagPill: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 100,
  },
  searchTagText: { fontSize: 11, fontWeight: '600', color: '#FFF', maxWidth: 80 },
  searchClearAll: {
    position: 'absolute', right: 10,
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#444',
    alignItems: 'center', justifyContent: 'center',
  },

  // ── No-team workers ──
  noTeamContent: { gap: 8, minHeight: 60, paddingVertical: 8 },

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
  teamGhostOverlay: {
    elevation: 0,
    shadowOpacity: 0,
  },

  // ── Top + Bottom fade ──
  topFadeGradient: {
    position: 'absolute', left: 0, right: 0,
    height: 56, pointerEvents: 'none',
  },
  bottomFadeGradient: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    height: 96, pointerEvents: 'none',
  },
  addWorkerBtnContainer: {
    position: 'absolute', bottom: 20, left: 0, right: 0,
    alignItems: 'center', pointerEvents: 'box-none',
  },
  addWorkerHint: {
    fontSize: 11, color: '#999', fontWeight: '500', textAlign: 'center',
  },
  // Button is outside ScrollView, inside bodyParallaxStyle hardware texture (renderToHardwareTextureAndroid).
  // Shadow bakes into the texture → moves as a unit with the button during animation → single shadow.
  animAddBtnShadow: {
    width: 56, height: 56, borderRadius: 28,
    elevation: 6,
    shadowColor: '#29ABE2',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  animAddBtnInner: {
    width: 56, height: 56, borderRadius: 28,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },

  // ── Team drag insert line (vertical gradient between team cards) ──
  teamInsertLine: {
    position: 'absolute', top: 4, bottom: 4, width: 4, borderRadius: 2, overflow: 'hidden',
  },

  // ── Team folder card avatars ──
  teamCardAvatarRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  memberAvatar: {
    width: 44, height: 44, borderRadius: 22,
    justifyContent: 'center', alignItems: 'center', overflow: 'hidden',
  },

});

// React.memo: navigation prop stabil (App.js useMemo) → modal nyitáskor/záráskor nem re-renderel
export default React.memo(WorkersMenu);
