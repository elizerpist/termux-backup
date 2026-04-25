import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import Animated, {
  useSharedValue, useAnimatedStyle, runOnJS,
  withSpring, interpolate, Extrapolation,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getIconForSlot } from '../utils/slotManager';
import { roleColorA, roleGradient, skillColorA, skillGradient, shiftColorA, shiftGradient } from '../utils/colorDistributor';
import { useRoles } from '../hooks/useRoles';
import { useSkills } from '../hooks/useSkills';
import { useShifts } from '../hooks/useShifts';
import { RoleDB } from '../database/RoleDB';
import { SkillDB } from '../database/SkillDB';
import { ShiftDB } from '../database/ShiftDB';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

// ─── Time helpers ──────────────────────────────────────────────
const toMins = (t) => {
  if (!t) return 0;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
const toTimeStr = (mins) =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
const isValidTime = (t) => /^\d{2}:\d{2}$/.test(t?.trim() || '');
const timesOverlap = (aS, aE, bS, bE) =>
  toMins(aS) < toMins(bE) && toMins(aE) > toMins(bS);

const CARD_W = 84;
const SPLIT_BTN = 56;
const SPLIT_GAP = 18;
const SPLIT_FULL_W = SPLIT_BTN * 2 + SPLIT_GAP; // 130

// ─── Rotating gradient hook (identical to WorkersMenu) ─────────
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

// ─── Animated split add button ─────────────────────────────────
// Closed: single rotating-gradient circle with + icon.
// Tapped: springs open into two sub-buttons (Role left, Shift right).
const AnimatedSplitAddButton = ({ onAddRole, onAddShift }) => {
  const [isSplit, setIsSplit] = useState(false);
  const progress = useSharedValue(0);
  const grad = useRotatingGradient(true);
  const OFFSET = (SPLIT_FULL_W - SPLIT_BTN) / 2; // 37

  const containerAnim = useAnimatedStyle(() => ({
    width: interpolate(progress.value, [0, 1], [SPLIT_BTN, SPLIT_FULL_W], Extrapolation.CLAMP),
  }));
  const leftAnim = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [OFFSET, 0], Extrapolation.CLAMP) }],
  }));
  const rightAnim = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(progress.value, [0, 1], [-OFFSET, 0], Extrapolation.CLAMP) }],
  }));
  const plusOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.4], [1, 0], Extrapolation.CLAMP),
  }));
  const subOpacity = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.5, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const openSplit = () => {
    setIsSplit(true);
    progress.value = withSpring(1, { damping: 18, stiffness: 280 });
  };
  const closeSplit = (callback) => {
    progress.value = withSpring(0, { damping: 18, stiffness: 280 }, (fin) => {
      'worklet';
      if (fin) runOnJS(setIsSplit)(false);
    });
    if (callback) callback();
  };

  return (
    // Outer: shadow + animated width. NO overflow:hidden — clips touch areas on Android Old Architecture.
    <Animated.View style={[styles.splitBtn, containerAnim]}>
      {/* Inner clip: gradient clipped to pill shape. overflow:hidden on a non-animated View is safe. */}
      <View style={styles.splitBtnClip}>
        <LinearGradient colors={BRAND_GRADIENT_COLORS} start={grad.start} end={grad.end} style={StyleSheet.absoluteFill} />
      </View>

      {/* Center: + button.
          pointerEvents wrapper: 'none' when split open → truly passes touches through to sub-buttons.
          On Android, disabled={true} on TouchableOpacity still consumes touches (doesn't pass through).
          Using pointerEvents='none' on the wrapper is the reliable fix. */}
      <View pointerEvents={isSplit ? 'none' : 'auto'} style={styles.splitBtnMain}>
        <TouchableOpacity onPress={openSplit} style={StyleSheet.absoluteFill} activeOpacity={0.85}>
          <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, plusOpacity]}>
            <Ionicons name="add" size={30} color="#fff" />
          </Animated.View>
        </TouchableOpacity>
      </View>

      {/* Left: Add Role — pointerEvents='none' when closed so it doesn't block the "+" button */}
      <Animated.View style={[styles.splitBtnSub, { left: 0 }, leftAnim]} pointerEvents={isSplit ? 'box-none' : 'none'}>
        <TouchableOpacity onPress={() => closeSplit(onAddRole)} style={styles.splitBtnSubInner} activeOpacity={0.85}>
          <Animated.View style={subOpacity}>
            <Ionicons name="ribbon-outline" size={22} color="#fff" />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>

      {/* Right: Add Shift */}
      <Animated.View style={[styles.splitBtnSub, { right: 0 }, rightAnim]} pointerEvents={isSplit ? 'box-none' : 'none'}>
        <TouchableOpacity onPress={() => closeSplit(onAddShift)} style={styles.splitBtnSubInner} activeOpacity={0.85}>
          <Animated.View style={subOpacity}>
            <Ionicons name="time-outline" size={22} color="#fff" />
          </Animated.View>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
};

// ─── Role card ─────────────────────────────────────────────────
// onRemoveRole(roleId) — stable callback from parent via useCallback
const RoleCard = React.memo(({ role, cardGesture, circleGesture, onRemoveRole, style }) => {
  const iconConfig = getIconForSlot(role.icon_slot);
  return (
    <GestureDetector gesture={cardGesture}>
      <View style={[styles.gridItem, style]}>
        <View style={styles.roleCard}>
          {/* Drag handle — top-right corner */}
          <View style={styles.cardDragHandle} pointerEvents="none">
            <View style={styles.cardDragHandleLine} />
            <View style={styles.cardDragHandleLine} />
            <View style={styles.cardDragHandleLine} />
          </View>
          {/* Close button — top-left, only when role is inside a shift */}
          {onRemoveRole && (
            <TouchableOpacity style={styles.cardRemoveBtn} onPress={() => onRemoveRole(role.id)} hitSlop={8}>
              <Ionicons name="close-circle" size={14} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
          {/* Circle area — flex:1 so name sits at bottom */}
          <View style={styles.roleCardTop}>
            <GestureDetector gesture={circleGesture}>
              <View style={[styles.roleCircle, { overflow: 'hidden' }]}>
                <LinearGradient colors={roleGradient(role.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                <Ionicons name={iconConfig.iconName} size={26} color="#FFFFFF" />
              </View>
            </GestureDetector>
          </View>
          <Text style={styles.roleCardName} numberOfLines={1}>{role.name}</Text>
          <Text style={styles.roleCardTime}>{role.start_time}–{role.end_time}</Text>
        </View>
      </View>
    </GestureDetector>
  );
});

// ─── Folder card (like WorkerCircle, rounded square) ──────────
const FolderCard = ({ skill, onExpand, onRemove, style }) => {
  const roles = skill.roles || [];
  const rolePages = Math.ceil(roles.length / 3);
  const totalPages = roles.length > 0 ? 1 + rolePages : 1;
  const [page, setPage] = useState(0);

  const advance = () => setPage(p => (p + 1) % totalPages);

  const renderTop = () => {
    if (page === 0) {
      return (
        <View style={[styles.folderCardSquare, { overflow: 'hidden' }]}>
          <LinearGradient colors={skillGradient(skill.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
          <Ionicons name="folder" size={26} color="rgba(255,255,255,0.92)" />
        </View>
      );
    }
    const pageRoles = roles.slice((page - 1) * 3, page * 3);
    return (
      <View style={styles.folderCardRoleList}>
        {pageRoles.map(role => {
          const ri = getIconForSlot(role.icon_slot);
          return (
            <View key={role.id} style={[styles.folderCardRolePill, { overflow: 'hidden' }]}>
              <LinearGradient colors={roleGradient(role.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
              <Ionicons name={ri.iconName} size={10} color="#FFF" />
              <Text style={styles.folderCardRolePillText} numberOfLines={1}>{role.name}</Text>
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <TouchableOpacity
      style={[styles.folderCardWrapper, style]}
      onPress={advance}
      onLongPress={onExpand}
      delayLongPress={400}
      activeOpacity={1}
    >
      <View style={styles.folderCard}>
        {/* Drag handle — top-right corner */}
        <View style={styles.cardDragHandle} pointerEvents="none">
          <View style={styles.cardDragHandleLine} />
          <View style={styles.cardDragHandleLine} />
          <View style={styles.cardDragHandleLine} />
        </View>
        {/* Close button — top-left, only when inside a shift */}
        {onRemove && (
          <TouchableOpacity style={styles.cardRemoveBtn} onPress={onRemove} hitSlop={8}>
            <Ionicons name="close-circle" size={14} color={COLORS.textSecondary} />
          </TouchableOpacity>
        )}
        <View style={styles.folderCardTop}>{renderTop()}</View>
        <Text style={styles.folderCardName} numberOfLines={1}>{skill.name}</Text>
        <Text style={styles.folderCardTime}>{skill.start_time}–{skill.end_time}</Text>
        {totalPages > 1 && (
          <View style={styles.folderCardPageDots}>
            {Array.from({ length: totalPages }, (_, i) => (
              <View key={i} style={[styles.folderCardPageDot, i === page && styles.folderCardPageDotActive]} />
            ))}
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
};

// ─── Animated zone highlight (UI-thread hover, zero React re-renders during drag) ──
// All hover coloring runs as useAnimatedStyle worklet on the UI thread.
const AnimatedZoneHighlight = React.memo(({ zoneKey, hoverBgColor, borderRadius = 10, hoveredTargetSV, validTargetsStrSV, isDraggingSV }) => {
  const aStyle = useAnimatedStyle(() => {
    if (!isDraggingSV.value) return { opacity: 0 };
    const isHovered = hoveredTargetSV.value === zoneKey;
    const isValid   = validTargetsStrSV.value.includes(`,${zoneKey},`);
    return { opacity: (isHovered && isValid) ? 1 : 0, backgroundColor: hoverBgColor };
  });
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius }, aStyle]} />;
});

// ─── Animated gap line (UI-thread folder eject indicator) ────────
const AnimatedGapLine = React.memo(({ gapKey, hoveredTargetSV, isDraggingSV, hasSourceShiftSV }) => {
  const aStyle = useAnimatedStyle(() => ({
    opacity: (isDraggingSV.value && hasSourceShiftSV.value && hoveredTargetSV.value === gapKey) ? 1 : 0,
  }));
  return (
    <Animated.View style={[{ height: 3, borderRadius: 2, overflow: 'hidden' }, aStyle]} pointerEvents="none">
      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
});

// ─── Main component ────────────────────────────────────────────
const RolesMenu = ({ navigation, embedded, shiftToggleRef }) => {
  const { roles, loading: rolesLoading, refreshRoles } = useRoles();
  const { skills, refreshSkills } = useSkills();
  const { shifts, refreshShifts } = useShifts();

  const colorSlots = getAllColorSlots();

  // ── Role search ──
  const [roleSearchText, setRoleSearchText] = useState('');
  const [headerH, setHeaderH] = useState(0);
  const [searchPillH, setSearchPillH] = useState(38);

  // ── Create shift inline form ──
  const [isCreatingShift,   setIsCreatingShift]   = useState(false);

  // Expose toggle to BottomCard when embedded
  useEffect(() => {
    if (shiftToggleRef) shiftToggleRef.current = () => setIsCreatingShift(v => !v);
  }, [shiftToggleRef]); // eslint-disable-line
  const [newShiftName,      setNewShiftName]      = useState('');
  const [newShiftStartTime, setNewShiftStartTime] = useState('');
  const [newShiftEndTime,   setNewShiftEndTime]   = useState('');
  const [newShiftColorSlot, setNewShiftColorSlot] = useState(1);

  // ── Inline skill-folder editing ──
  const [editingSkillNameId,    setEditingSkillNameId]    = useState(null);
  const [editingSkillName,      setEditingSkillName]      = useState('');

  // ── Inline shift editing ──
  const [editingShiftNameId,    setEditingShiftNameId]    = useState(null);
  const [editingShiftName,      setEditingShiftName]      = useState('');
  const [editingShiftTimeId,    setEditingShiftTimeId]    = useState(null);
  const [editingShiftStartTime, setEditingShiftStartTime] = useState('');
  const [editingShiftEndTime,   setEditingShiftEndTime]   = useState('');

  const shiftTimeBlurRef = useRef(null);

  // ── Drag shared values (UI thread) ──
  const dragAbsX     = useSharedValue(0);
  const dragAbsY     = useSharedValue(0);
  const isDraggingSV = useSharedValue(false);
  const lastHoverY       = useSharedValue(-999);
  // Hover target key on UI thread — avoids setHoveredTarget React re-renders during drag
  const hoveredTargetSV  = useSharedValue('');
  const validTargetsStrSV = useSharedValue('');
  const hasSourceShiftSV = useSharedValue(false);

  // ── Drag state (JS thread) ──
  const [isDragging,    setIsDragging]    = useState(false);
  const [dragType,      setDragType]      = useState(null);
  const [draggedRole,   setDraggedRole]   = useState(null);
  const [draggedFolder, setDraggedFolder] = useState(null);
  const [validTargets,  setValidTargets]  = useState([]);

  // ── Collapse state ──
  const [collapsedFolders, setCollapsedFolders] = useState(new Set());
  const [collapsedShifts,  setCollapsedShifts]  = useState(new Set());
  const [expandedFolderInShift, setExpandedFolderInShift] = useState(new Set());

  // ── Stable refs ──
  const dragTypeRef          = useRef(null);
  const draggedRoleRef       = useRef(null);
  const draggedFolderRef     = useRef(null);
  const dragSourceShiftIdRef      = useRef(null); // which shift skill-folder was dragged from
  const dragSourceSkillIdRef      = useRef(null); // which skill folder a role was dragged from
  const dragSourceRoleShiftIdRef  = useRef(null); // which shift's direct-role list role came from
  const validTargetsRef      = useRef([]);
  const zoneRefs    = useRef({});
  const allZones    = useRef({});
  const noFolderRef  = useRef(null);
  const noFolderZone = useRef(null);
  const lastHoverRef = useRef(undefined);

  useEffect(() => {
    refreshRoles();
    refreshSkills();
    refreshShifts();
  }, []);

  useEffect(() => {
    const unsub = navigation.addListener?.('focus', () => refreshShifts());
    return unsub;
  }, [navigation, refreshShifts]);

  // Pre-measure drop zones after any layout-affecting state change so drag starts fresh
  useEffect(() => {
    const id = setTimeout(measureZones, 80);
    return () => clearTimeout(id);
  }, [skills, shifts, expandedFolderInShift, collapsedShifts, collapsedFolders, measureZones]);

  // ── Ghost animated style ──
  const ghostStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dragAbsX.value - CARD_W / 2 },
      { translateY: dragAbsY.value - CARD_W / 2 },
    ],
    opacity: isDraggingSV.value ? 0.9 : 0,
  }));

  // ── Measure all zones ──
  const measureZones = useCallback(() => {
    Object.entries(zoneRefs.current).forEach(([key, ref]) => {
      ref?.measureInWindow((x, y, w, h) => {
        if (h > 0) allZones.current[key] = { y, height: h };
      });
    });
    noFolderRef.current?.measureInWindow((x, y, w, h) => {
      if (h > 0) noFolderZone.current = { y, height: h };
    });
  }, []);

  // ── Find hovered target key ──
  // Collects all zones containing absY, then picks the best:
  // valid f: (skill folder) wins over valid s: (shift box) — folders nest inside shifts visually.
  const findHoveredTarget = useCallback((absY, validKeys) => {
    const hits = [];
    for (const [key, zone] of Object.entries(allZones.current)) {
      if (absY >= zone.y && absY <= zone.y + zone.height) hits.push(key);
    }
    const nz = noFolderZone.current;
    if (nz && absY >= nz.y && absY <= nz.y + nz.height) hits.push('noFolder');

    if (hits.length === 0) return undefined;

    // Prefer valid f:/r: (nested elements) first, then any other valid zone
    const validHit =
      hits.find(k => validKeys.includes(k) && (k.startsWith('f:') || k.startsWith('r:'))) ||
      hits.find(k => validKeys.includes(k));
    if (validHit) return validHit;

    // Nothing valid — return invalid for the most specific zone (f:/r: > s: > other)
    const invalidHit =
      hits.find(k => k.startsWith('f:') || k.startsWith('r:')) || hits[0];
    return `invalid:${invalidHit}`;
  }, []);

  const updateHover = useCallback((absY) => {
    const found = findHoveredTarget(absY, validTargetsRef.current);
    if (found !== lastHoverRef.current) {
      lastHoverRef.current  = found;
      hoveredTargetSV.value = found ?? ''; // UI-thread only — no React re-render
    }
  }, [findHoveredTarget]); // eslint-disable-line

  // ── Start role drag (sourceSkillId = skill folder it came from, sourceShiftId = shift direct-role list) ──
  const startDragByRoleId = useCallback((roleId, sourceSkillId = null, sourceShiftId = null) => {
    const role = roles.find(r => r.id === roleId) || null;
    if (!role) return;

    dragSourceSkillIdRef.current     = sourceSkillId;
    dragSourceRoleShiftIdRef.current = sourceShiftId;
    dragSourceShiftIdRef.current     = null; // folder-drag only

    const validFolderKeys = skills
      .filter(s => {
        if (s.id === sourceSkillId) return false;
        if ((s.roles || []).some(r => r.id === roleId)) return false;
        return true;
      })
      .map(s => `f:${s.id}`);

    // Standalone roles as drop targets — dropping one role onto another creates a new skill folder
    const rolesInAnySkillSet = new Set(skills.flatMap(s => (s.roles || []).map(r => r.id)));
    const validRoleKeys = roles
      .filter(r => r.id !== roleId && !rolesInAnySkillSet.has(r.id))
      .map(r => `r:${r.id}`);

    const validShiftKeys = shifts
      .filter(sh => {
        if (sh.id === sourceShiftId) return false; // can't drop back to same shift direct-list
        if ((sh.roles || []).some(r => r.id === roleId)) return false;
        return true;
      })
      .map(sh => `s:${sh.id}`);

    const valid = [...validFolderKeys, ...validShiftKeys, 'noFolder', ...validRoleKeys];
    dragTypeRef.current      = 'role';
    draggedRoleRef.current   = role;
    validTargetsRef.current  = valid;
    validTargetsStrSV.value  = ',' + valid.join(',') + ',';
    hasSourceShiftSV.value   = false;
    setDragType('role');
    setDraggedRole(role);
    setValidTargets(valid);
    setIsDragging(true);
    measureZones();
  }, [roles, skills, shifts, measureZones]); // eslint-disable-line

  // ── Start folder drag (optional sourceShiftId = which shift it came from) ──
  const startDragByFolderId = useCallback((skillId, sourceShiftId = null) => {
    const skill = skills.find(s => s.id === skillId) || null;
    if (!skill) return;

    dragSourceShiftIdRef.current = sourceShiftId;

    // Valid shift targets: shifts that don't already have this folder (and aren't the source shift)
    const validShiftKeys = shifts
      .filter(sh => sh.id !== sourceShiftId && !(sh.skills || []).some(s => s.id === skillId))
      .map(sh => `s:${sh.id}`);

    // If coming from a shift, gap zones and noFolder are valid (= eject from shift)
    const gapKeys = sourceShiftId
      ? [...shifts.map(sh => `gap:${sh.id}`), 'gap:end']
      : [];

    const valid = [...validShiftKeys, ...gapKeys];
    if (sourceShiftId) valid.push('noFolder');

    dragTypeRef.current      = 'folder';
    draggedFolderRef.current = skill;
    validTargetsRef.current  = valid;
    validTargetsStrSV.value  = ',' + valid.join(',') + ',';
    hasSourceShiftSV.value   = !!sourceShiftId;
    setDragType('folder');
    setDraggedFolder(skill);
    setValidTargets(valid);
    setIsDragging(true);
    measureZones();
  }, [skills, shifts, measureZones]); // eslint-disable-line

  // ── End drag ──
  const endDrag = useCallback(async (absX, absY) => {
    // Release visual lock immediately — prevents ghost staying on screen if DB ops fail
    isDraggingSV.value = false;

    const target         = findHoveredTarget(absY, validTargetsRef.current);
    const dType          = dragTypeRef.current;
    const sourceShiftId  = dragSourceShiftIdRef.current;

    if (dType === 'role') {
      const role      = draggedRoleRef.current;
      const srcSkillId = dragSourceSkillIdRef.current;
      const srcShiftId = dragSourceRoleShiftIdRef.current;

      if (role && target && !String(target).startsWith('invalid:')) {
        // Helper: remove role from its source location
        const removeFromSource = async () => {
          if (srcSkillId) {
            const srcSkill = skills.find(s => s.id === srcSkillId);
            if (srcSkill) {
              const newIds = (srcSkill.roles || []).map(r => r.id).filter(id => id !== role.id);
              if (newIds.length < 2) {
                // Dissolve folder — minimum 2 roles required
                await RoleDB.saveSkillRoles(srcSkillId, []);
                await SkillDB.deleteSkill(srcSkillId);
              } else {
                await RoleDB.saveSkillRoles(srcSkillId, newIds);
                // Auto-update time range from remaining roles
                const remaining = (srcSkill.roles || []).filter(r => r.id !== role.id);
                const minS = Math.min(...remaining.map(r => toMins(r.start_time)));
                const maxE = Math.max(...remaining.map(r => toMins(r.end_time)));
                await SkillDB.updateSkill(srcSkillId, {
                  name: srcSkill.name, startTime: toTimeStr(minS), endTime: toTimeStr(maxE),
                  colorSlot: srcSkill.color_slot, iconSlot: srcSkill.icon_slot || 0, isEmpty: 0, timeLocked: 0,
                });
              }
            }
          }
          if (srcShiftId) {
            const srcShift = shifts.find(sh => sh.id === srcShiftId);
            if (srcShift) {
              const newIds = (srcShift.roles || []).map(r => r.id).filter(id => id !== role.id);
              await ShiftDB.saveShiftRoles(srcShiftId, newIds);
            }
          }
        };

        if (target === 'noFolder') {
          await removeFromSource();
          await refreshSkills();
          await refreshShifts();
        } else if (target.startsWith('f:')) {
          const targetSkill = skills.find(s => s.id === target.slice(2));
          if (targetSkill) {
            await removeFromSource();
            const currentIds = (targetSkill.roles || []).map(r => r.id);
            if (!currentIds.includes(role.id)) {
              await RoleDB.saveSkillRoles(targetSkill.id, [...currentIds, role.id]);
              // Auto time range: min(start) to max(end) across all roles
              const allR = [...(targetSkill.roles || []), role];
              const minS = Math.min(...allR.map(r => toMins(r.start_time)));
              const maxE = Math.max(...allR.map(r => toMins(r.end_time)));
              await SkillDB.updateSkill(targetSkill.id, {
                name: targetSkill.name, startTime: toTimeStr(minS), endTime: toTimeStr(maxE),
                colorSlot: targetSkill.color_slot, iconSlot: targetSkill.icon_slot || 0, isEmpty: 0, timeLocked: 0,
              });
            }
            await refreshSkills();
            await refreshShifts();
          }
        } else if (target.startsWith('r:')) {
          // Drop onto a standalone role → create new skill folder containing both roles
          const targetRoleId = target.slice(2);
          const targetRole = roles.find(r => r.id === targetRoleId);
          if (targetRole && role.id !== targetRoleId) {
            await removeFromSource();
            const minS = Math.min(toMins(role.start_time), toMins(targetRole.start_time));
            const maxE = Math.max(toMins(role.end_time), toMins(targetRole.end_time));
            const newSkill = await SkillDB.createSkill({
              name: 'Skill', startTime: toTimeStr(minS), endTime: toTimeStr(maxE),
              colorSlot: 1, iconSlot: 0, isEmpty: 0, timeLocked: 0,
            });
            if (newSkill) {
              await RoleDB.saveSkillRoles(newSkill.id, [role.id, targetRoleId]);
            }
            await refreshSkills();
            await refreshShifts();
          }
        } else if (target.startsWith('s:')) {
          const targetShift = shifts.find(sh => sh.id === target.slice(2));
          if (targetShift) {
            await removeFromSource();
            const currentIds = (targetShift.roles || []).map(r => r.id);
            if (!currentIds.includes(role.id)) {
              await ShiftDB.saveShiftRoles(targetShift.id, [...currentIds, role.id]);
            }
            await refreshSkills();
            await refreshShifts();
          }
        }
      }
    } else if (dType === 'folder') {
      const folder = draggedFolderRef.current;
      if (folder) {
        const isValidDrop = target && !String(target).startsWith('invalid:');
        const isTargetShift = isValidDrop && target.startsWith('s:');
        const targetShiftId = isTargetShift ? target.slice(2) : null;

        if (isTargetShift && targetShiftId !== sourceShiftId) {
          // ── Move to another shift ──
          const targetShift = shifts.find(sh => sh.id === targetShiftId);
          if (targetShift) {
            const currentIds = (targetShift.skills || []).map(s => s.id);
            if (!currentIds.includes(folder.id)) {
              await ShiftDB.saveShiftSkills(targetShiftId, [...currentIds, folder.id]);
            }
          }
          // Remove from source shift
          if (sourceShiftId) {
            const srcShift = shifts.find(sh => sh.id === sourceShiftId);
            if (srcShift) {
              const srcIds = (srcShift.skills || []).map(s => s.id).filter(id => id !== folder.id);
              await ShiftDB.saveShiftSkills(sourceShiftId, srcIds);
            }
          }
          await refreshShifts();
        } else if (sourceShiftId) {
          // ── Eject from shift: gap, noFolder, empty area, or invalid drop ──
          // Only eject if NOT dropped back on the same shift (valid or invalid)
          const droppedOnSameShift = target === `s:${sourceShiftId}` ||
                                     target === `invalid:s:${sourceShiftId}`;
          if (!droppedOnSameShift) {
            const srcShift = shifts.find(sh => sh.id === sourceShiftId);
            if (srcShift) {
              const srcIds = (srcShift.skills || []).map(s => s.id).filter(id => id !== folder.id);
              await ShiftDB.saveShiftSkills(sourceShiftId, srcIds);
              await refreshShifts();
            }
            // Collapse big box state after ejecting
            setExpandedFolderInShift(prev => {
              const next = new Set(prev);
              next.delete(folder.id);
              return next;
            });
          }
        } else if (!sourceShiftId && isTargetShift) {
          // ── Standalone folder → shift ──
          const targetShift = shifts.find(sh => sh.id === targetShiftId);
          if (targetShift) {
            const currentIds = (targetShift.skills || []).map(s => s.id);
            await ShiftDB.saveShiftSkills(targetShiftId, [...currentIds, folder.id]);
            await refreshShifts();
          }
        }
      }
    }

    // Cleanup
    dragTypeRef.current             = null;
    draggedRoleRef.current          = null;
    draggedFolderRef.current        = null;
    dragSourceShiftIdRef.current    = null;
    dragSourceSkillIdRef.current    = null;
    dragSourceRoleShiftIdRef.current = null;
    validTargetsRef.current         = [];
    setDragType(null);
    setIsDragging(false);
    setDraggedRole(null);
    setDraggedFolder(null);
    setValidTargets([]);
    lastHoverRef.current    = undefined;
    lastHoverY.value        = -999;
    hoveredTargetSV.value   = '';
    validTargetsStrSV.value = '';
    hasSourceShiftSV.value  = false;
    isDraggingSV.value      = false;
  }, [skills, shifts, findHoveredTarget, refreshSkills, refreshShifts]); // eslint-disable-line

  const cancelDrag = useCallback(() => {
    dragTypeRef.current              = null;
    draggedRoleRef.current           = null;
    draggedFolderRef.current         = null;
    dragSourceShiftIdRef.current     = null;
    dragSourceSkillIdRef.current     = null;
    dragSourceRoleShiftIdRef.current = null;
    validTargetsRef.current          = [];
    lastHoverY.value        = -999;
    hoveredTargetSV.value   = '';
    validTargetsStrSV.value = '';
    hasSourceShiftSV.value  = false;
    setDragType(null);
    setIsDragging(false);
    setDraggedRole(null);
    setDraggedFolder(null);
    setValidTargets([]);
    lastHoverRef.current = undefined;
    isDraggingSV.value   = false;
  }, []); // eslint-disable-line

  const handleEditRoleById = useCallback((roleId) => {
    const role = roles.find(r => r.id === roleId);
    if (role) navigation.navigate('EditRoleModal', { role });
  }, [roles, navigation]);

  // ── Role gesture factory (sourceSkillId / sourceShiftId = where the role lives) ──
  const makeRoleGestures = useCallback((roleId, sourceSkillId = null, sourceShiftId = null) => {
    const circleLongPress = Gesture.LongPress()
      .minDuration(650)
      .onStart(() => { 'worklet'; runOnJS(handleEditRoleById)(roleId); });

    const cardPan = Gesture.Pan()
      .activateAfterLongPress(200)
      .requireExternalGestureToFail(circleLongPress)
      .onStart((e) => {
        'worklet';
        isDraggingSV.value = true;
        lastHoverY.value   = -999;
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        runOnJS(startDragByRoleId)(roleId, sourceSkillId, sourceShiftId);
      })
      .onUpdate((e) => {
        'worklet';
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        // Throttle bridge calls — only update hover when Y moves more than 4px
        if (Math.abs(e.absoluteY - lastHoverY.value) > 4) {
          lastHoverY.value = e.absoluteY;
          runOnJS(updateHover)(e.absoluteY);
        }
      })
      .onEnd((e) => { 'worklet'; runOnJS(endDrag)(e.absoluteX, e.absoluteY); })
      .onFinalize(() => { 'worklet'; if (isDraggingSV.value) runOnJS(cancelDrag)(); });

    return { cardGesture: cardPan, circleGesture: circleLongPress };
  }, [startDragByRoleId, updateHover, endDrag, cancelDrag, handleEditRoleById]); // eslint-disable-line

  // ── Gesture cache for role cards ──
  // Caches gesture objects by (roleId|srcSkillId|srcShiftId).
  // When makeRoleGestures changes (deps refreshed after drop), cache is cleared.
  // During hover, deps don't change → same cached objects → GestureDetector skips native re-registration.
  const roleGestureCache = useRef(new Map());
  useEffect(() => { roleGestureCache.current.clear(); }, [makeRoleGestures]);
  const makeRoleGesturesCached = useCallback((roleId, srcSkillId, srcShiftId) => {
    const key = `${roleId}|${srcSkillId ?? ''}|${srcShiftId ?? ''}`;
    if (!roleGestureCache.current.has(key)) {
      roleGestureCache.current.set(key, makeRoleGestures(roleId, srcSkillId, srcShiftId));
    }
    return roleGestureCache.current.get(key);
  }, [makeRoleGestures]);

  // ── Folder drag gesture factory (sourceShiftId: null = standalone) ──
  const makeFolderDragGesture = useCallback((skillId, sourceShiftId = null) => {
    return Gesture.Pan()
      .activateAfterLongPress(200)
      .onStart((e) => {
        'worklet';
        isDraggingSV.value = true;
        lastHoverY.value   = -999;
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        runOnJS(startDragByFolderId)(skillId, sourceShiftId);
      })
      .onUpdate((e) => {
        'worklet';
        dragAbsX.value = e.absoluteX;
        dragAbsY.value = e.absoluteY;
        if (Math.abs(e.absoluteY - lastHoverY.value) > 4) {
          lastHoverY.value = e.absoluteY;
          runOnJS(updateHover)(e.absoluteY);
        }
      })
      .onEnd((e) => { 'worklet'; runOnJS(endDrag)(e.absoluteX, e.absoluteY); })
      .onFinalize(() => { 'worklet'; if (isDraggingSV.value) runOnJS(cancelDrag)(); });
  }, [startDragByFolderId, updateHover, endDrag, cancelDrag]); // eslint-disable-line

  // ── Gesture cache for folder drag handles ──
  const folderGestureCache = useRef(new Map());
  useEffect(() => { folderGestureCache.current.clear(); }, [makeFolderDragGesture]);
  const makeFolderDragGestureCached = useCallback((skillId, srcShiftId) => {
    const key = `${skillId}|${srcShiftId ?? ''}`;
    if (!folderGestureCache.current.has(key)) {
      folderGestureCache.current.set(key, makeFolderDragGesture(skillId, srcShiftId));
    }
    return folderGestureCache.current.get(key);
  }, [makeFolderDragGesture]);

  // ── Remove folder from shift ──
  const removeFolderFromShift = useCallback(async (skillId, shiftId) => {
    const shift = shifts.find(sh => sh.id === shiftId);
    if (!shift) return;
    const newIds = (shift.skills || []).map(s => s.id).filter(id => id !== skillId);
    await ShiftDB.saveShiftSkills(shiftId, newIds);
    setExpandedFolderInShift(prev => { const n = new Set(prev); n.delete(skillId); return n; });
    await refreshShifts();
  }, [shifts, refreshShifts]);

  const removeRoleFromShift = useCallback(async (roleId, shiftId) => {
    const shift = shifts.find(sh => sh.id === shiftId);
    if (!shift) return;
    const newIds = (shift.roles || []).map(r => r.id).filter(id => id !== roleId);
    await ShiftDB.saveShiftRoles(shiftId, newIds);
    await refreshShifts();
  }, [shifts, refreshShifts]);

  // Stable per-shift remove-role callback (keyed by shiftId) so React.memo on RoleCard can bail out
  const removeRoleCallbackCache = useRef(new Map());
  useEffect(() => { removeRoleCallbackCache.current.clear(); }, [removeRoleFromShift]);
  const getRemoveRoleForShift = useCallback((shiftId) => {
    if (!removeRoleCallbackCache.current.has(shiftId)) {
      removeRoleCallbackCache.current.set(shiftId, (roleId) => removeRoleFromShift(roleId, shiftId));
    }
    return removeRoleCallbackCache.current.get(shiftId);
  }, [removeRoleFromShift]);

  // ── Collapse toggles ──
  const toggleFolder = useCallback((skillId) => {
    setCollapsedFolders(prev => {
      const next = new Set(prev);
      if (next.has(skillId)) next.delete(skillId); else next.add(skillId);
      return next;
    });
  }, []);

  const toggleShift = useCallback((shiftId) => {
    setCollapsedShifts(prev => {
      const next = new Set(prev);
      if (next.has(shiftId)) next.delete(shiftId); else next.add(shiftId);
      return next;
    });
  }, []);

  const toggleFolderBigBox = useCallback((skillId) => {
    setExpandedFolderInShift(prev => {
      const next = new Set(prev);
      if (next.has(skillId)) next.delete(skillId); else next.add(skillId);
      return next;
    });
  }, []);

  // ── Delete folder ──
  const handleDeleteFolder = useCallback((skill) => {
    Alert.alert('Mappa törlése', `Törlöd a(z) „${skill.name}" mappát?`, [
      { text: 'Mégse', style: 'cancel' },
      {
        text: 'Törlés', style: 'destructive',
        onPress: async () => { await SkillDB.deleteSkill(skill.id); refreshSkills(); },
      },
    ]);
  }, [refreshSkills]);

  // ── Delete shift ──
  const handleDeleteShift = useCallback((shift) => {
    Alert.alert('Műszak törlése', `Törlöd a(z) „${shift.name}" műszakot?`, [
      { text: 'Mégse', style: 'cancel' },
      {
        text: 'Törlés', style: 'destructive',
        onPress: async () => { await ShiftDB.deleteShift(shift.id); refreshShifts(); },
      },
    ]);
  }, [refreshShifts]);

  // ── Create shift ──
  const handleCreateShift = async () => {
    if (!newShiftName.trim()) return;
    const hasTime = isValidTime(newShiftStartTime) && isValidTime(newShiftEndTime);
    await ShiftDB.createShift({
      name: newShiftName.trim(),
      startTime: hasTime ? newShiftStartTime.trim() : '00:00',
      endTime:   hasTime ? newShiftEndTime.trim()   : '23:59',
      colorSlot: newShiftColorSlot, iconSlot: 0,
    });
    setNewShiftName(''); setNewShiftStartTime(''); setNewShiftEndTime('');
    setIsCreatingShift(false); setNewShiftColorSlot(1);
    refreshShifts();
  };

  // ── Inline skill name editing ──
  const startEditingSkillName = (skill) => { setEditingSkillNameId(skill.id); setEditingSkillName(skill.name); };
  const submitSkillName = async (skill) => {
    if (!editingSkillName.trim()) { setEditingSkillNameId(null); return; }
    await SkillDB.updateSkill(skill.id, {
      name: editingSkillName.trim(),
      startTime: skill.start_time || '00:00', endTime: skill.end_time || '23:59',
      colorSlot: skill.color_slot, iconSlot: skill.icon_slot || 0,
      isEmpty: (skill.roles || []).length === 0 ? 1 : 0, timeLocked: skill.time_locked || 0,
    });
    setEditingSkillNameId(null); refreshSkills();
  };

  // ── Inline skill color ──
  const handleSkillColorChange = async (skill, colorSlot) => {
    await SkillDB.updateSkill(skill.id, {
      name: skill.name, startTime: skill.start_time || '00:00', endTime: skill.end_time || '23:59',
      colorSlot, iconSlot: skill.icon_slot || 0,
      isEmpty: (skill.roles || []).length === 0 ? 1 : 0, timeLocked: skill.time_locked || 0,
    });
    refreshSkills();
  };

  // ── Inline shift name editing ──
  const startEditingShiftName = (shift) => { setEditingShiftNameId(shift.id); setEditingShiftName(shift.name); };
  const submitShiftName = async (shift) => {
    if (!editingShiftName.trim()) { setEditingShiftNameId(null); return; }
    await ShiftDB.updateShift(shift.id, {
      name: editingShiftName.trim(), startTime: shift.start_time, endTime: shift.end_time,
      colorSlot: shift.color_slot, iconSlot: shift.icon_slot || 0,
    });
    setEditingShiftNameId(null); refreshShifts();
  };

  // ── Inline shift time editing ──
  const startEditingShiftTime = (shift) => {
    setEditingShiftTimeId(shift.id);
    setEditingShiftStartTime(shift.start_time || '');
    setEditingShiftEndTime(shift.end_time || '');
  };
  const submitShiftTime = async (shift) => {
    const st = isValidTime(editingShiftStartTime) ? editingShiftStartTime.trim() : shift.start_time;
    const et = isValidTime(editingShiftEndTime)   ? editingShiftEndTime.trim()   : shift.end_time;
    await ShiftDB.updateShift(shift.id, {
      name: shift.name, startTime: st, endTime: et,
      colorSlot: shift.color_slot, iconSlot: shift.icon_slot || 0,
    });
    setEditingShiftTimeId(null); refreshShifts();
  };
  const onShiftTimeBlur = (shift) => {
    if (shiftTimeBlurRef.current) clearTimeout(shiftTimeBlurRef.current);
    shiftTimeBlurRef.current = setTimeout(() => submitShiftTime(shift), 150);
  };
  const onShiftTimeFocus = () => { if (shiftTimeBlurRef.current) clearTimeout(shiftTimeBlurRef.current); };

  // ── Inline shift color ──
  const handleShiftColorChange = async (shift, colorSlot) => {
    await ShiftDB.updateShift(shift.id, {
      name: shift.name, startTime: shift.start_time, endTime: shift.end_time,
      colorSlot, iconSlot: shift.icon_slot || 0,
    });
    refreshShifts();
  };

  // ── Derived data ──
  const rolesInAnySkill   = new Set(skills.flatMap(s => (s.roles || []).map(r => r.id)));
  const rolesInAnyShift   = new Set(shifts.flatMap(sh => (sh.roles || []).map(r => r.id)));
  const lq                = roleSearchText.trim().toLowerCase();
  const roleSearchLower   = lq;
  const rolesWithNoFolder = roles
    .filter(r => !rolesInAnySkill.has(r.id) && !rolesInAnyShift.has(r.id))
    .filter(r => !lq || r.name.toLowerCase().includes(lq));
  const skillsInAnyShift  = new Set(shifts.flatMap(sh => (sh.skills || []).map(s => s.id)));
  const skillsWithNoShift = skills.filter(s => !skillsInAnyShift.has(s.id));
  const filteredShifts         = lq ? shifts.filter(s => s.name.toLowerCase().includes(lq)) : shifts;
  const filteredSkillsWithNoShift = lq ? skillsWithNoShift.filter(s => s.name.toLowerCase().includes(lq)) : skillsWithNoShift;

  // ── Render 3-column role grid ──
  // sourceSkillId / sourceShiftId = where these roles live (for move-not-copy on drag)
  const renderRoleRow = (roleList, onRemoveRole, sourceSkillId = null, sourceShiftId = null) =>
    roleList.reduce((rows, role, i) => {
      const ri = Math.floor(i / 3);
      if (!rows[ri]) rows[ri] = [];
      rows[ri].push(role);
      return rows;
    }, []).map((row, ri) => (
      <View key={ri} style={styles.gridRow}>
        {row.map(role => {
          const { cardGesture, circleGesture } = makeRoleGesturesCached(role.id, sourceSkillId, sourceShiftId);
          return (
            <RoleCard
              key={role.id} role={role}
              cardGesture={cardGesture} circleGesture={circleGesture}
              onRemoveRole={onRemoveRole || undefined}
            />
          );
        })}
      </View>
    ));

  // ── Render folder card grid (3 per row) ──
  const renderFolderCards = (folderList, shiftId) =>
    folderList.reduce((rows, skill, i) => {
      const ri = Math.floor(i / 3);
      if (!rows[ri]) rows[ri] = [];
      rows[ri].push(skill);
      return rows;
    }, []).map((row, ri) => (
      <View key={ri} style={styles.gridRow}>
        {row.map(skill => {
          const fKey = `f:${skill.id}`;
          const isInvalidTarget = isDragging && !validTargets.includes(fKey);
          return (
            <View
              key={skill.id}
              ref={r => { zoneRefs.current[fKey] = r; }}
              onLayout={() => { zoneRefs.current[fKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[fKey] = { y, height: h }; }); }}
              style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4, opacity: isInvalidTarget ? 0.45 : 1, position: 'relative' }}
            >
              <FolderCard
                skill={skill}
                onExpand={() => toggleFolderBigBox(skill.id)}
                onRemove={shiftId ? () => removeFolderFromShift(skill.id, shiftId) : undefined}
                style={{ width: '100%' }}
              />
              <AnimatedZoneHighlight
                zoneKey={fKey} hoverBgColor={skillColorA(skill.color_slot) + '40'} borderRadius={10}
                hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                isDraggingSV={isDraggingSV}
              />
            </View>
          );
        })}
      </View>
    ));

  // ── Render folder big box (expanded; shiftId = null for standalone, onDelete for delete action) ──
  // Gestures: long press on empty background → back to card mode; tap color badge → open/close content
  const renderFolderBigBox = (skill, shiftId, onDelete = null) => {
    const fc = skillColorA(skill.color_slot);
    const isCollapsed = collapsedFolders.has(skill.id);
    return (
      <TouchableOpacity
        key={`bigbox-${skill.id}`}
        activeOpacity={1}
        onLongPress={() => toggleFolderBigBox(skill.id)}
        delayLongPress={400}
        style={[styles.folderBigBox, { borderWidth: 0, backgroundColor: fc + '99' }]}
      >
        {/* Header row: drag handle + colour badge (tap=open/close) + name + time + chevron + remove */}
        <View style={styles.folderBigBoxHeader}>
          <GestureDetector gesture={makeFolderDragGestureCached(skill.id, shiftId)}>
            <View style={styles.dragHandle}>
              <Ionicons name="reorder-three-outline" size={22} color={COLORS.textSecondary} />
            </View>
          </GestureDetector>

          {/* Colour badge — tap toggles open/closed */}
          <TouchableOpacity onPress={() => toggleFolder(skill.id)} hitSlop={10}>
            <View style={[styles.folderColorBadge, { backgroundColor: fc }]} />
          </TouchableOpacity>

          {editingSkillNameId === skill.id ? (
            <TextInput
              style={[styles.inlineNameInput, { color: fc, flex: 1 }]}
              value={editingSkillName} onChangeText={setEditingSkillName}
              onBlur={() => submitSkillName(skill)} onSubmitEditing={() => submitSkillName(skill)}
              autoFocus selectTextOnFocus
            />
          ) : (
            <TouchableOpacity style={{ flex: 1 }} onPress={() => startEditingSkillName(skill)} activeOpacity={1}>
              <Text style={[styles.folderBigBoxName, { color: fc }]}>{skill.name}</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.folderTimeLabel}>{skill.start_time}–{skill.end_time}</Text>

          <Ionicons
            name={isCollapsed ? 'chevron-forward' : 'chevron-down'}
            size={13} color={COLORS.textSecondary} style={{ marginLeft: 4 }}
          />
          {shiftId ? (
            <TouchableOpacity onPress={() => removeFolderFromShift(skill.id, shiftId)} hitSlop={8}>
              <Ionicons name="close-outline" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : onDelete ? (
            <TouchableOpacity onPress={onDelete} hitSlop={8}>
              <Ionicons name="trash-outline" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Content: hidden when collapsed */}
        {!isCollapsed && (
          <>
            {/* Color palette row */}
            <View style={styles.inlineColorDotsRow}>
              {colorSlots.map(slot => (
                <TouchableOpacity key={slot.slot}
                  style={[styles.inlineColorDot, { overflow: 'hidden' },
                    skill.color_slot === slot.slot && styles.inlineColorDotSelected]}
                  onPress={() => handleSkillColorChange(skill, slot.slot)}>
                  <LinearGradient colors={skillGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                </TouchableOpacity>
              ))}
            </View>

            {/* Role grid — source = this skill folder */}
            {(skill.roles || []).length > 0
              ? renderRoleRow(skill.roles, null, skill.id, null)
              : <Text style={styles.emptyFolderText}>Húzz ide szerepköröket</Text>
            }
          </>
        )}
      </TouchableOpacity>
    );
  };

  // ── Gap zone (shows gradient strip between shifts when dragging folder from shift) ──
  const renderShiftGap = (gapKey) => (
    <View
      key={gapKey}
      ref={r => { zoneRefs.current[gapKey] = r; }}
      onLayout={() => {
        zoneRefs.current[gapKey]?.measureInWindow((x, y, w, h) => {
          if (h > 0) allZones.current[gapKey] = { y, height: h };
        });
      }}
      style={styles.shiftGap}
      pointerEvents="none"
    >
      <AnimatedGapLine
        gapKey={gapKey}
        hoveredTargetSV={hoveredTargetSV}
        isDraggingSV={isDraggingSV}
        hasSourceShiftSV={hasSourceShiftSV}
      />
    </View>
  );

  // ─── Render ────────────────────────────────────────────────
  const Wrapper = embedded ? View : SafeAreaView;
  return (
    <Wrapper style={styles.container} {...(embedded ? {} : { edges: ['top'] })}>

      {/* ── Header — hidden when embedded (BottomCard provides its own header) ── */}
      {!embedded && (
        <View style={styles.header} onLayout={e => setHeaderH(e.nativeEvent.layout.height)}>
          <BackChevron onPress={() => navigation.goBack()} />
          <Text style={styles.title}>Szerepkörök</Text>
        </View>
      )}

      {/* ── New shift form ── */}
      {isCreatingShift && (
        <View style={styles.newFolderForm}>
          <TextInput style={styles.newFolderInput} placeholder="Műszak neve..."
            placeholderTextColor={COLORS.textSecondary}
            value={newShiftName} onChangeText={setNewShiftName} autoFocus returnKeyType="done" />
          <View style={styles.timeRow}>
            <TextInput style={[styles.newFolderInput, styles.timeInput]} placeholder="Kezdés (08:00)"
              placeholderTextColor={COLORS.textSecondary}
              value={newShiftStartTime} onChangeText={setNewShiftStartTime}
              keyboardType="numbers-and-punctuation" maxLength={5} />
            <Text style={styles.timeDash}>–</Text>
            <TextInput style={[styles.newFolderInput, styles.timeInput]} placeholder="Vége (16:00)"
              placeholderTextColor={COLORS.textSecondary}
              value={newShiftEndTime} onChangeText={setNewShiftEndTime}
              keyboardType="numbers-and-punctuation" maxLength={5} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.colorPickerRow}>
            {colorSlots.map(slot => (
              <TouchableOpacity key={slot.slot}
                style={[styles.colorDot, { overflow: 'hidden' }, newShiftColorSlot === slot.slot && styles.colorDotActive]}
                onPress={() => setNewShiftColorSlot(slot.slot)}>
                <LinearGradient colors={shiftGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity style={[styles.createFolderBtn, !newShiftName.trim() && { opacity: 0.4 }]}
            onPress={handleCreateShift} disabled={!newShiftName.trim()}>
            <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={StyleSheet.absoluteFill} />
            <Text style={styles.createFolderBtnText}>Létrehozás</Text>
          </TouchableOpacity>
        </View>
      )}

      <ScrollView style={styles.scroll} contentContainerStyle={[styles.scrollContent, { paddingTop: searchPillH + 24 }]} overScrollMode="never">

        {/* ══ SHIFTS ══ */}
        {filteredShifts.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>Műszakok</Text>
            {filteredShifts.map((shift, shiftIndex) => {
              const shiftColor = shiftColorA(shift.color_slot);
              const hKey = `s:${shift.id}`;
              const gapKey = `gap:${shift.id}`;
              const shiftFolders = (shift.skills || [])
                .map(s => skills.find(sk => sk.id === s.id)).filter(Boolean);
              const directRoles = shift.roles || [];
              const isValidTarget   = isDragging && validTargets.includes(hKey);
              const isInvalidTarget = isDragging && !validTargets.includes(hKey);
              const cardFolders   = shiftFolders.filter(f => !expandedFolderInShift.has(f.id));
              const bigBoxFolders = shiftFolders.filter(f => expandedFolderInShift.has(f.id));

              return (
                <React.Fragment key={shift.id}>
                  {/* Gap zone before each shift (shows gradient strip when dragging folder between shifts) */}
                  {renderShiftGap(gapKey)}

                  <View
                    ref={r => { zoneRefs.current[hKey] = r; }}
                    onLayout={() => {
                      zoneRefs.current[hKey]?.measureInWindow((x, y, w, h) => {
                        if (h > 0) allZones.current[hKey] = { y, height: h };
                      });
                    }}
                    style={[
                      styles.shiftBox,
                      { borderColor: shiftColor, backgroundColor: shiftColor + '15' },
                      isInvalidTarget && { opacity: 0.45 },
                    ]}
                  >
                    {/* Shift header */}
                    <View style={styles.shiftHeader}>
                      <TouchableOpacity onPress={() => toggleShift(shift.id)} hitSlop={10}>
                        <View style={[styles.shiftColorBadge, { backgroundColor: shiftColor }]} />
                      </TouchableOpacity>
                      {editingShiftNameId === shift.id ? (
                        <TextInput style={[styles.inlineNameInput, { color: shiftColor, flex: 1 }]}
                          value={editingShiftName} onChangeText={setEditingShiftName}
                          onBlur={() => submitShiftName(shift)} onSubmitEditing={() => submitShiftName(shift)}
                          autoFocus selectTextOnFocus />
                      ) : (
                        <TouchableOpacity style={{ flex: 1 }} onPress={() => startEditingShiftName(shift)} activeOpacity={1}>
                          <Text style={[styles.shiftName, { color: shiftColor }]}>{shift.name}</Text>
                        </TouchableOpacity>
                      )}
                      {editingShiftTimeId === shift.id ? (
                        <View style={styles.inlineTimeRow}>
                          <TextInput style={styles.inlineTimeInput}
                            value={editingShiftStartTime} onChangeText={setEditingShiftStartTime}
                            onFocus={onShiftTimeFocus} onBlur={() => onShiftTimeBlur(shift)}
                            onSubmitEditing={() => onShiftTimeBlur(shift)}
                            keyboardType="numbers-and-punctuation" maxLength={5} selectTextOnFocus />
                          <Text style={styles.inlineTimeDash}>–</Text>
                          <TextInput style={styles.inlineTimeInput}
                            value={editingShiftEndTime} onChangeText={setEditingShiftEndTime}
                            onFocus={onShiftTimeFocus} onBlur={() => onShiftTimeBlur(shift)}
                            onSubmitEditing={() => onShiftTimeBlur(shift)}
                            keyboardType="numbers-and-punctuation" maxLength={5} selectTextOnFocus />
                        </View>
                      ) : (
                        <TouchableOpacity onPress={() => startEditingShiftTime(shift)} hitSlop={8}>
                          <Text style={styles.shiftTime}>{shift.start_time}–{shift.end_time}</Text>
                        </TouchableOpacity>
                      )}
                      <Ionicons name={collapsedShifts.has(shift.id) ? 'chevron-forward' : 'chevron-down'}
                        size={14} color={COLORS.textSecondary} />
                      <TouchableOpacity onPress={() => handleDeleteShift(shift)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={16} color={COLORS.textSecondary} />
                      </TouchableOpacity>
                    </View>

                    {/* Color dots */}
                    <View style={styles.inlineColorDotsRow}>
                      {colorSlots.map(slot => (
                        <TouchableOpacity key={slot.slot}
                          style={[styles.inlineColorDot, { overflow: 'hidden' },
                            shift.color_slot === slot.slot && styles.inlineColorDotSelected]}
                          onPress={() => handleShiftColorChange(shift, slot.slot)}>
                          <LinearGradient colors={shiftGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                        </TouchableOpacity>
                      ))}
                    </View>

                    {!collapsedShifts.has(shift.id) && (
                      <>
                        {cardFolders.length > 0 && renderFolderCards(cardFolders, shift.id)}
                        {bigBoxFolders.map(skill => {
                          const fKey = `f:${skill.id}`;
                          const isInvalidTarget = isDragging && !validTargets.includes(fKey);
                          return (
                            <View
                              key={skill.id}
                              ref={r => { zoneRefs.current[fKey] = r; }}
                              onLayout={() => { zoneRefs.current[fKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[fKey] = { y, height: h }; }); }}
                              style={[{ opacity: isInvalidTarget ? 0.45 : 1, position: 'relative' }]}
                            >
                              {renderFolderBigBox(skill, shift.id)}
                              <AnimatedZoneHighlight
                                zoneKey={fKey} hoverBgColor={skillColorA(skill.color_slot) + '40'} borderRadius={12}
                                hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                                isDraggingSV={isDraggingSV}
                              />
                            </View>
                          );
                        })}
                        {directRoles.length > 0 && (
                          <>
                            {shiftFolders.length > 0 && <View style={styles.divider} />}
                            {renderRoleRow(directRoles, getRemoveRoleForShift(shift.id), null, shift.id)}
                          </>
                        )}
                        {shiftFolders.length === 0 && directRoles.length === 0 && (
                          <Text style={styles.emptyFolderText}>
                            {isDragging && isValidTarget
                              ? '⬇ Húzz ide szerepkört vagy mappát'
                              : 'Húzz ide szerepköröket vagy mappákat'}
                          </Text>
                        )}
                      </>
                    )}
                    <AnimatedZoneHighlight
                      zoneKey={hKey} hoverBgColor={shiftColor + '35'} borderRadius={14}
                      hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                      isDraggingSV={isDraggingSV}
                    />
                  </View>
                </React.Fragment>
              );
            })}
            {/* Gap zone after last shift */}
            {renderShiftGap('gap:end')}
          </>
        )}

        {/* ══ SKILLEK (standalone skill folders — card or bigbox, like shift folders) ══ */}
        {filteredSkillsWithNoShift.length > 0 && (
          <Text style={styles.sectionLabel}>Skillek</Text>
        )}

        {/* Card-mode standalone folders: 3-per-row grid, tap to paginate, long press to expand */}
        {(() => {
          const cardSkills = filteredSkillsWithNoShift.filter(s => !expandedFolderInShift.has(s.id));
          if (cardSkills.length === 0) return null;
          return cardSkills.reduce((rows, skill, i) => {
            const ri = Math.floor(i / 3);
            if (!rows[ri]) rows[ri] = [];
            rows[ri].push(skill);
            return rows;
          }, []).map((row, ri) => (
            <View key={ri} style={styles.gridRow}>
              {row.map(skill => {
                const fKey = `f:${skill.id}`;
                const isInvalidTarget = isDragging && !validTargets.includes(fKey);
                return (
                  <View
                    key={skill.id}
                    ref={r => { zoneRefs.current[fKey] = r; }}
                    onLayout={() => { zoneRefs.current[fKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[fKey] = { y, height: h }; }); }}
                    style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4, opacity: isInvalidTarget ? 0.45 : 1, position: 'relative' }}
                  >
                    <FolderCard skill={skill} onExpand={() => toggleFolderBigBox(skill.id)} style={{ width: '100%' }} />
                    <AnimatedZoneHighlight
                      zoneKey={fKey} hoverBgColor={skillColorA(skill.color_slot) + '40'} borderRadius={10}
                      hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                      isDraggingSV={isDraggingSV}
                    />
                  </View>
                );
              })}
            </View>
          ));
        })()}

        {/* Bigbox-mode standalone folders: full-width expanded box with header + palette + roles */}
        {filteredSkillsWithNoShift.filter(s => expandedFolderInShift.has(s.id)).map(skill => {
          const fKey = `f:${skill.id}`;
          const isInvalidTarget = isDragging && !validTargets.includes(fKey);
          return (
            <View
              key={skill.id}
              ref={r => { zoneRefs.current[fKey] = r; }}
              onLayout={() => { zoneRefs.current[fKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[fKey] = { y, height: h }; }); }}
              style={[{ opacity: isInvalidTarget ? 0.45 : 1, position: 'relative' }]}
            >
              {renderFolderBigBox(skill, null, () => handleDeleteFolder(skill))}
              <AnimatedZoneHighlight
                zoneKey={fKey} hoverBgColor={skillColorA(skill.color_slot) + '40'} borderRadius={12}
                hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                isDraggingSV={isDraggingSV}
              />
            </View>
          );
        })}

        {/* ══ ROLEOK (roles with no folder) ══ */}
        <Text style={styles.sectionLabel}>Roleok</Text>
        <View
          ref={r => { noFolderRef.current = r; }}
          onLayout={() => {
            noFolderRef.current?.measureInWindow((x, y, w, h) => {
              if (h > 0) noFolderZone.current = { y, height: h };
            });
          }}
          style={[
            styles.noFolderContent,
            isDragging && !validTargets.includes('noFolder') && { opacity: 0.45 },
            { position: 'relative' },
          ]}
        >
          {rolesLoading ? (
            <Text style={styles.loadingText}>Betöltés...</Text>
          ) : rolesWithNoFolder.length === 0 && roles.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>Még nincsenek szerepkörök</Text>
              <View style={{ marginTop: 16 }}>
                <AddButton onPress={() => navigation.navigate('AddNewRoleModal')} size="large" />
              </View>
            </View>
          ) : rolesWithNoFolder.length === 0 ? (
            <Text style={styles.emptyFolderText}>Minden szerepkör mappában van</Text>
          ) : (
            rolesWithNoFolder.reduce((rows, role, i) => {
              const ri = Math.floor(i / 3);
              if (!rows[ri]) rows[ri] = [];
              rows[ri].push(role);
              return rows;
            }, []).map((row, ri) => (
              <View key={ri} style={styles.gridRow}>
                {row.map(role => {
                  const rKey = `r:${role.id}`;
                  const isInvalidRoleTarget = isDragging && !validTargets.includes(rKey);
                  const { cardGesture, circleGesture } = makeRoleGesturesCached(role.id, null, null);
                  return (
                    <View
                      key={role.id}
                      ref={r => { zoneRefs.current[rKey] = r; }}
                      onLayout={() => { zoneRefs.current[rKey]?.measureInWindow((x, y, w, h) => { if (h > 0) allZones.current[rKey] = { y, height: h }; }); }}
                      style={{ width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4, opacity: isInvalidRoleTarget ? 0.45 : 1, position: 'relative' }}
                    >
                      <RoleCard
                        role={role}
                        cardGesture={cardGesture} circleGesture={circleGesture}
                        style={{ width: '100%' }}
                      />
                      <AnimatedZoneHighlight
                        zoneKey={rKey} hoverBgColor="#E8F9FC" borderRadius={10}
                        hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
                        isDraggingSV={isDraggingSV}
                      />
                    </View>
                  );
                })}
              </View>
            ))
          )}
          <AnimatedZoneHighlight
            zoneKey="noFolder" hoverBgColor="#E8F9FC" borderRadius={12}
            hoveredTargetSV={hoveredTargetSV} validTargetsStrSV={validTargetsStrSV}
            isDraggingSV={isDraggingSV}
          />
        </View>

        <View style={{ height: 90 }} />
      </ScrollView>

      {/* ── Top fade gradient — covers content scrolling under header ── */}
      <LinearGradient
        colors={['#F5F5F5','rgba(245,245,245,0.92)','rgba(245,245,245,0.75)','rgba(245,245,245,0.48)','rgba(245,245,245,0.22)','rgba(245,245,245,0.08)','rgba(245,245,245,0)']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={[styles.topFadeGradient, { top: headerH }]}
        pointerEvents="none"
      />

      {/* Floating search pill — sits above top fade */}
      <View
        style={[styles.searchPillFloat, { top: headerH + 12 }]}
        onLayout={e => setSearchPillH(e.nativeEvent.layout.height)}
      >
        <View style={styles.searchPill}>
          <Ionicons name="search" size={15} color={COLORS.textSecondary} />
          <TextInput
            style={styles.searchInput}
            value={roleSearchText}
            onChangeText={setRoleSearchText}
            placeholder="Keresés..."
            placeholderTextColor={COLORS.textSecondary}
          />
          {roleSearchText.length > 0 && (
            <TouchableOpacity onPress={() => setRoleSearchText('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={COLORS.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* ── Bottom fade gradient ── */}
      <LinearGradient
        colors={['rgba(245,245,245,0)','rgba(245,245,245,0.08)','rgba(245,245,245,0.22)','rgba(245,245,245,0.48)','rgba(245,245,245,0.75)','rgba(245,245,245,0.92)','#F5F5F5']}
        start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
        style={styles.bottomFadeGradient}
        pointerEvents="none"
      />

      {/* ── Floating split add button ── */}
      <View style={styles.addBtnContainer}>
        <AnimatedSplitAddButton
          onAddRole={() => navigation.navigate('AddNewRoleModal')}
          onAddShift={() => setIsCreatingShift(v => !v)}
        />
      </View>

      {/* ── Ghost overlay ── */}
      {(draggedRole || draggedFolder) && (
        <Animated.View pointerEvents="none" style={[styles.ghostOverlay, ghostStyle]}>
          <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END}
            style={styles.ghostGradientBorder}>
            <View style={styles.ghostInner}>
              {draggedRole && (() => {
                const iconConfig = getIconForSlot(draggedRole.icon_slot);
                return (
                  <View style={styles.ghostRoleCard}>
                    <View style={[styles.ghostCircle, { overflow: 'hidden' }]}>
                      <LinearGradient colors={roleGradient(draggedRole.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                      <Ionicons name={iconConfig.iconName} size={22} color="#FFFFFF" />
                    </View>
                    <Text style={styles.ghostName} numberOfLines={1}>{draggedRole.name}</Text>
                  </View>
                );
              })()}
              {draggedFolder && (() => (
                  <View style={styles.ghostFolderCard}>
                    <View style={[styles.ghostFolderSquare, { overflow: 'hidden' }]}>
                      <LinearGradient colors={skillGradient(draggedFolder.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                      <Ionicons name="folder" size={20} color="rgba(255,255,255,0.9)" />
                    </View>
                    <Text style={styles.ghostName} numberOfLines={1}>{draggedFolder.name}</Text>
                  </View>
              ))()}
            </View>
          </LinearGradient>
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
  newFolderForm: {
    padding: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface, gap: 8,
  },
  newFolderInput: {
    backgroundColor: COLORS.background, borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10, fontSize: 15,
    borderWidth: 1, borderColor: COLORS.border, color: COLORS.text,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeInput: { flex: 1, textAlign: 'center', fontSize: 14, paddingVertical: 8 },
  timeDash: { fontSize: 16, color: COLORS.textSecondary, fontWeight: '600' },
  colorPickerRow: { flexGrow: 0 },
  colorDot: { width: 28, height: 28, borderRadius: 14, marginRight: 8 },
  colorDotActive: { borderWidth: 3, borderColor: COLORS.text },
  createFolderBtn: { borderRadius: 8, paddingVertical: 9, alignItems: 'center', overflow: 'hidden' },
  createFolderBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  scroll: { flex: 1, backgroundColor: '#F5F5F5', borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' },
  scrollContent: { padding: 12, paddingBottom: 100, gap: 12 },
  sectionLabel: {
    fontSize: 11, fontWeight: '700', color: COLORS.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: -4,
  },
  // ── Inline editing ──
  inlineNameInput: {
    fontSize: 14, fontWeight: '700',
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingVertical: 1, paddingHorizontal: 2,
  },
  inlineTimeRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  inlineTimeInput: {
    fontSize: 11, color: COLORS.textSecondary, fontWeight: '500',
    borderBottomWidth: 1, borderBottomColor: COLORS.border,
    paddingVertical: 1, width: 38, textAlign: 'center',
  },
  inlineTimeDash: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  inlineColorDotsRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 2, paddingBottom: 2,
  },
  inlineColorDot: { width: 18, height: 18, borderRadius: 9 },
  inlineColorDotSelected: { borderWidth: 2.5, borderColor: COLORS.text },
  // ── Shift gap drop indicator ──
  shiftGap: { height: 20, justifyContent: 'center' },
  shiftGapLine: { height: 3, borderRadius: 2 },
  // ── Shift box ──
  shiftBox: { borderRadius: 14, borderWidth: 2, padding: 10, gap: 8 },
  shiftHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  shiftColorBadge: { width: 14, height: 14, borderRadius: 4 },
  shiftName: { flex: 1, fontSize: 15, fontWeight: '700' },
  shiftTime: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '500' },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 2 },
  // ── Shared drag handle + close button (role cards, folder cards) ──
  cardDragHandle: { position: 'absolute', top: 6, right: 6, gap: 2.5, pointerEvents: 'none' },
  cardDragHandleLine: { width: 14, height: 2, borderRadius: 1, backgroundColor: '#D0D0D0' },
  cardRemoveBtn: { position: 'absolute', top: 4, left: 4, zIndex: 1 },

  // ── Folder card (WorkerCircle-style) ──
  folderCardWrapper: { width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4 },
  folderCard: {
    backgroundColor: '#FFFFFF', borderRadius: 10, padding: 8,
    elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 3,
    alignItems: 'center', width: '100%', height: 135,
  },
  folderCardTop: {
    flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center', paddingTop: 6,
  },
  folderCardSquare: {
    width: 58, height: 58, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  folderCardRoleList: { alignItems: 'center', gap: 3, width: '100%' },
  folderCardRolePill: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 5, paddingVertical: 3, borderRadius: 7, gap: 3, width: '100%',
  },
  folderCardRolePillText: { fontSize: 9, fontWeight: '700', color: '#FFF', flex: 1 },
  folderCardName: {
    marginTop: 5, fontSize: 11, fontWeight: '600', color: COLORS.text,
    textAlign: 'center', width: '100%',
  },
  folderCardTime: { fontSize: 9, color: COLORS.textSecondary, marginTop: 1, textAlign: 'center' },
  folderCardPageDots: {
    flexDirection: 'row', gap: 4, marginTop: 6, alignItems: 'center', justifyContent: 'center',
  },
  folderCardPageDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#CCCCCC' },
  folderCardPageDotActive: { backgroundColor: '#2ECDC4' },
  // ── Folder big box (expanded inside shift) ──
  folderBigBox: { borderRadius: 12, borderWidth: 1.5, padding: 10, gap: 8 },
  folderBigBoxHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  folderBigBoxName: { fontSize: 14, fontWeight: '700' },
  // ── Standalone folder section ──
  folderSection: { borderRadius: 14, borderWidth: 1.5, padding: 10, gap: 8 },
  folderHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
  dragHandle: { padding: 6, marginRight: -4 },
  folderColorBadge: { width: 14, height: 14, borderRadius: 4 },
  folderName: { flex: 1, fontSize: 14, fontWeight: '700' },
  folderTimeLabel: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '500' },
  emptyFolderText: {
    fontSize: 12, color: COLORS.textSecondary,
    fontStyle: 'italic', textAlign: 'center', paddingVertical: 10,
  },
  // ── Mappa nélkül ──
  noFolderContent: { gap: 8, minHeight: 60 },
  noFolderSectionHovered: { backgroundColor: '#E8F9FC', borderRadius: 12, padding: 8 },
  // ── Role card ──
  gridRow: { flexDirection: 'row', marginBottom: 4 },
  gridItem: { width: '33.33%', alignItems: 'center', paddingHorizontal: 4, paddingVertical: 4 },
  roleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
    width: '100%',
    height: 135,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  roleCardTop: {
    flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center', paddingTop: 6,
  },
  roleCircle: {
    width: 60, height: 60, borderRadius: 30,
    justifyContent: 'center', alignItems: 'center',
  },
  roleCardName: {
    fontSize: 11, fontWeight: '600', color: COLORS.text, textAlign: 'center', width: '100%',
    marginTop: 4,
  },
  roleCardTime: { fontSize: 9, color: COLORS.textSecondary, marginTop: 1, textAlign: 'center' },
  // ── Ghost ──
  ghostOverlay: { position: 'absolute', width: CARD_W, zIndex: 999 },
  ghostGradientBorder: { borderRadius: 13, padding: 3 },
  ghostInner: {
    borderRadius: 10, overflow: 'hidden',
    backgroundColor: COLORS.background, padding: 8, alignItems: 'center',
  },
  ghostRoleCard: { alignItems: 'center', gap: 4 },
  ghostCircle: {
    width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center',
  },
  ghostName: {
    fontSize: 10, fontWeight: '600', color: COLORS.text, textAlign: 'center', width: '100%',
  },
  ghostFolderCard: { alignItems: 'center', gap: 4 },
  ghostFolderSquare: {
    width: 48, height: 48, borderRadius: 10, justifyContent: 'center', alignItems: 'center',
  },
  // ── Floating add button ──
  addBtnContainer: {
    position: 'absolute', bottom: 20, left: 0, right: 0,
    alignItems: 'center', pointerEvents: 'box-none',
  },
  // Split button — animated width (56 → 130).
  // NO overflow:hidden on this Animated.View: it would clip touch areas on Android Old Architecture.
  // Initial width: SPLIT_BTN so the touch area is correct before Reanimated applies the first frame.
  splitBtn: {
    width: SPLIT_BTN,
    height: SPLIT_BTN,
    borderRadius: SPLIT_BTN / 2,
    elevation: 6,
    shadowColor: '#29ABE2',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
  },
  // Gradient is clipped here (safe: non-animated View, overflow:hidden only clips rendering)
  splitBtnClip: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    borderRadius: SPLIT_BTN / 2,
    overflow: 'hidden',
  },
  splitBtnSub: {
    position: 'absolute', width: SPLIT_BTN, height: SPLIT_BTN,
  },
  splitBtnSubInner: {
    width: SPLIT_BTN, height: SPLIT_BTN, alignItems: 'center', justifyContent: 'center',
  },
  // Main "+" button wrapper: explicit 56×56 at top-left. Inner TouchableOpacity uses absoluteFill.
  // pointerEvents is set inline (not in style) so it can switch dynamically.
  splitBtnMain: {
    position: 'absolute', top: 0, left: 0,
    width: SPLIT_BTN, height: SPLIT_BTN,
  },

  // ── Search pill ──
  searchPill: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFF', borderRadius: 22,
    paddingHorizontal: 12, paddingVertical: 8, gap: 6,
    marginHorizontal: 4,
    elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 3,
  },
  searchPillFloat: {
    position: 'absolute', left: 12, right: 12,
  },
  searchInput: {
    flex: 1, minWidth: 80, fontSize: 14, color: COLORS.text, padding: 0,
  },
  topFadeGradient: {
    position: 'absolute', left: 0, right: 0, height: 56, pointerEvents: 'none',
  },
  bottomFadeGradient: {
    position: 'absolute', bottom: 0, left: 0, right: 0, height: 96, pointerEvents: 'none',
  },

  // ── Misc ──
  loadingText: { fontSize: 14, color: COLORS.textSecondary },
  emptyContainer: { alignItems: 'center', paddingVertical: 16 },
  emptyText: { fontSize: 15, fontWeight: '600', color: COLORS.text, textAlign: 'center' },
});

export default RolesMenu;
