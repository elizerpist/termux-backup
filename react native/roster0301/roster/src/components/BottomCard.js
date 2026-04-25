import React, { useEffect, useState, useRef } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, Image, Dimensions, ScrollView as RNScrollView } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, runOnJS, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import WorkersMenu from '../screens/WorkersMenu';
import RolesMenu from '../screens/RolesMenu';
import PatternsMenu from '../screens/PatternsMenu';
import AutomationRulesScreen from '../screens/AutomationRulesScreen';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
// New RNGH API everywhere — mixing old PanGestureHandler with inner new GestureDetectors
// causes the outer handler to never activate on Android Old Architecture.
// Gesture.Native() integrates RN's ScrollView into RNGH's gesture system (same as what
// RNGH's own ScrollView does internally) while exposing a ref for simultaneousWithExternalGesture.
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRoles } from '../hooks/useRoles';
import { useSkills } from '../hooks/useSkills';
import { useShifts } from '../hooks/useShifts';
import { useWorkers } from '../hooks/useWorkers';
import { usePatterns } from '../hooks/usePatterns';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { COLORS } from '../constants/colors';
import { ScheduleDB } from '../database/ScheduleDB';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from './AddButton';

const SWIPE_THRESHOLD = 50;

const GRAD_PERIOD = 16000;
const GRAD_A = 0.42;

// Rotating gradient background — same animation as the active HeaderCard mode pill.
// Defined outside so re-renders stay isolated to this component only.
const RotatingGradientBg = React.memo(({ style, children }) => {
  const [angle, setAngle] = useState(Math.PI / 4);
  const frameRef = useRef(null);
  const startRef = useRef(null);
  useEffect(() => {
    startRef.current = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startRef.current) % GRAD_PERIOD;
      const p = (elapsed / GRAD_PERIOD) * 2 * Math.PI;
      const distorted = p - GRAD_A * Math.sin(2 * (p + Math.PI / 4));
      setAngle(Math.PI / 4 + distorted);
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => { if (frameRef.current) cancelAnimationFrame(frameRef.current); };
  }, []);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const start = { x: 0.5 - cosA * 0.5, y: 0.5 - sinA * 0.5 };
  const end   = { x: 0.5 + cosA * 0.5, y: 0.5 + sinA * 0.5 };
  return (
    <LinearGradient colors={['#2ECDC4', '#29ABE2']} start={start} end={end} style={style}>
      {children}
    </LinearGradient>
  );
});

const SCROLL_MODES = ['worker', 'pattern', 'catalogue'];
const MODE_CONFIG = {
  worker:    { icon: 'people-outline',  label: 'Dolgozók' },
  pattern:   { icon: 'grid-outline',   label: 'Minták' },
  catalogue: { icon: 'albums-outline', label: 'Elemek' },
};

// Nav mode config for the bottom navigation bar
const NAV_MODES = [
  { mode: 'calendar',   icon: 'calendar-outline',        activeIcon: 'calendar' },
  { mode: 'list',       icon: 'list-outline',            activeIcon: 'list' },
  { mode: 'event',      icon: 'document-text-outline',   activeIcon: 'document-text' },
  { mode: 'attendance', icon: 'checkmark-circle-outline', activeIcon: 'checkmark-circle' },
];

// Single bottom nav button (inactive: gray outline icon, active: white icon on brand gradient pill)
const NavButton = ({ navMode, icon, activeIcon, active, onPress }) => (
  <TouchableOpacity onPress={onPress} style={styles.navButton} activeOpacity={1}>
    {active ? (
      <RotatingGradientBg style={styles.navButtonActivePill}>
        <Ionicons name={activeIcon} size={24} color="#FFFFFF" />
      </RotatingGradientBg>
    ) : (
      <View style={styles.navButtonInactive}>
        <Ionicons name={icon} size={26} color="#AAAAAA" />
      </View>
    )}
  </TouchableOpacity>
);

// FAB button (round gradient button in the center of the nav bar)
const FABButton = ({ onPress }) => (
  <TouchableOpacity onPress={onPress} style={styles.fabButton} activeOpacity={1}>
    <LinearGradient
      colors={BRAND_GRADIENT_COLORS}
      start={BRAND_GRADIENT_START}
      end={BRAND_GRADIENT_END}
      style={styles.fabGradient}
    >
      <Ionicons name="color-wand-outline" size={29} color="#FFFFFF" />
    </LinearGradient>
  </TouchableOpacity>
);

// Highlighted Skill Item with pulse animation and drag support (Gesture Handler + Worklet)
const HighlightableSkillItem = ({ skill, isSelected, isMultiAddMode, onPress, onLongPress, onDragStart, onDragEnd, draggedX, draggedY, isDraggingShared }) => {
  const scale = useSharedValue(1);
  const dragStartFired = useSharedValue(false); // Prevent duplicate onDragStart calls

  // Extract primitive skill.id for safe use in worklet (objects can't cross worklet/JS thread boundary reliably)
  const skillId = skill.id;

  useEffect(() => {
    if (isSelected) {
      // First grow from 1 to 1.2 with smooth spring animation
      scale.value = withSpring(1.2, { damping: 15, stiffness: 150 }, (finished) => {
        if (finished) {
          // Then start pulse animation: 1.2 <-> 1.3
          scale.value = withRepeat(
            withSequence(
              withTiming(1.3, { duration: 800 }),
              withTiming(1.2, { duration: 800 })
            ),
            -1, // infinite
            false
          );
        }
      });
    } else {
      // Reset to normal
      scale.value = withSpring(1);
    }
  }, [isSelected]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  // Pan gesture for drag (worklet - runs on UI thread)
  // activeOffsetY([-15, 999]): ONLY activates on 15px+ UPWARD movement — horizontal scroll never triggers it
  // failOffsetX([-20, 20]): extra safety — fail immediately if primarily horizontal
  const panGesture = Gesture.Pan()
    .activeOffsetY([-15, 999])
    .failOffsetX([-20, 20])
    .onStart(() => {
      'worklet';
      dragStartFired.value = false;
    })
    .onUpdate((event) => {
      'worklet';
      // Global drag lock: if another item is already being dragged, ignore this gesture
      if (isDraggingShared.value && !dragStartFired.value) return;
      draggedX.value = event.absoluteX;
      draggedY.value = event.absoluteY;
      if (!dragStartFired.value) {
        dragStartFired.value = true;
        runOnJS(onDragStart)(skillId, event.absoluteX, event.absoluteY);
      }
    })
    .onEnd((event) => {
      'worklet';
      if (dragStartFired.value) {
        runOnJS(onDragEnd)(event.absoluteX, event.absoluteY);
      }
    })
    .onFinalize(() => {
      'worklet';
      isDraggingShared.value = false;
      dragStartFired.value = false;
    });

  const tapGesture = Gesture.Tap()
    .onEnd((e, success) => {
      'worklet';
      if (success) runOnJS(onPress)();
    });

  const longPressGesture = Gesture.LongPress()
    .minDuration(500)
    .onStart(() => {
      'worklet';
      runOnJS(onLongPress)();
    });

  const gesture = Gesture.Simultaneous(panGesture, longPressGesture, tapGesture);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.skillItem, animatedStyle, { marginHorizontal: 4 }]}>
        {isSelected && isMultiAddMode && <View style={styles.multiAddOverlay} />}
        <SkillFolderCard skill={skill} isSelected={isSelected} />
      </Animated.View>
    </GestureDetector>
  );
};

// Skill folder card — compact folder-style card for the BottomCard selector row
const SkillFolderCard = ({ skill, isSelected }) => {
  const skillColor = getColorForSlot(skill.color_slot);
  const roles = skill.roles || [];
  const maxDots = 4;
  const visible = roles.slice(0, maxDots);
  const extra = Math.max(0, roles.length - maxDots);

  return (
    <View style={[
      styles.folderCard,
      { borderColor: skillColor },
      isSelected && { borderWidth: 2.5, shadowColor: skillColor, shadowOpacity: 0.5, shadowRadius: 6, elevation: 6 },
    ]}>
      <View style={styles.folderDotsRow}>
        {visible.length > 0 ? (
          visible.map(r => (
            <View
              key={r.id}
              style={[styles.folderDot, { backgroundColor: getColorForSlot(r.color_slot) }]}
            />
          ))
        ) : (
          <View style={[styles.folderDot, { backgroundColor: '#DDDDDD' }]} />
        )}
        {extra > 0 && <Text style={styles.folderDotExtra}>+{extra}</Text>}
      </View>
      <Text style={styles.folderCardName} numberOfLines={1}>{skill.name}</Text>
    </View>
  );
};

// Worker Item — tap to filter calendar view, drag to assign
const HighlightableWorkerItem = ({ worker, opacity = 1.0, onDragStart, onDragEnd, draggedX, draggedY, isDraggingShared, onLongPress }) => {
  const dragStartFired = useSharedValue(false);

  // Extract primitive for safe worklet boundary crossing
  const workerId = worker.id;

  const panGesture = Gesture.Pan()
    .activeOffsetY([-15, 999])
    .failOffsetX([-20, 20])
    .onStart(() => {
      'worklet';
      dragStartFired.value = false;
    })
    .onUpdate((event) => {
      'worklet';
      if (isDraggingShared.value && !dragStartFired.value) return;
      draggedX.value = event.absoluteX;
      draggedY.value = event.absoluteY;
      if (!dragStartFired.value) {
        dragStartFired.value = true;
        runOnJS(onDragStart)(workerId, event.absoluteX, event.absoluteY);
      }
    })
    .onEnd((event) => {
      'worklet';
      if (dragStartFired.value) runOnJS(onDragEnd)(event.absoluteX, event.absoluteY);
    })
    .onFinalize(() => {
      'worklet';
      isDraggingShared.value = false;
      dragStartFired.value = false;
    });

  // Tap selects/deselects the worker for calendar filtering (no painting mode)
  const tapGesture = Gesture.Tap()
    .onEnd(() => {
      'worklet';
      runOnJS(onLongPress)(workerId);
    });

  const gesture = Gesture.Race(panGesture, tapGesture);

  const circleColor = getColorForSlot(worker.color_slot);
  const iconConfig = getIconForSlot(worker.icon_slot);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.workerItem, { opacity }]}>
        {worker.photo_uri ? (
            <View style={styles.workerCircle}>
              <Image source={{ uri: worker.photo_uri }} style={{ width: 48, height: 48, borderRadius: 24 }} />
            </View>
          ) : (
            <View style={[styles.workerCircle, { backgroundColor: circleColor }]}>
              <Ionicons name={iconConfig.iconName} size={24} color={COLORS.background} />
            </View>
          )}
      </Animated.View>
    </GestureDetector>
  );
};

// Availability colors & labels
const AVAIL_COLORS = { vacation: '#FF3B30', dayoff: '#FFCC00', preferred: '#34C759' };
const AVAIL_LABELS = { vacation: '✕', dayoff: '–', preferred: '✓' };

const AvailabilityCircleItem = ({ availabilityType, availDragX, availDragY, isAvailDragging, onDragStart, onDragEnd, size = 40 }) => {
  const availType = availabilityType; // primitive — safe across worklet boundary
  const dragStartFired = useSharedValue(false);

  const panGesture = Gesture.Pan()
    .onStart(() => {
      'worklet';
      dragStartFired.value = false;
    })
    .onUpdate((event) => {
      'worklet';
      availDragX.value = event.absoluteX;
      availDragY.value = event.absoluteY;
      if (!dragStartFired.value) {
        dragStartFired.value = true;
        isAvailDragging.value = true;
        runOnJS(onDragStart)(availType);
      }
    })
    .onEnd((event) => {
      'worklet';
      if (dragStartFired.value) {
        runOnJS(onDragEnd)(event.absoluteX, event.absoluteY, availType);
      }
    })
    .onFinalize(() => {
      'worklet';
      isAvailDragging.value = false;
      dragStartFired.value = false;
    });

  return (
    <GestureDetector gesture={panGesture}>
      <View style={[styles.availCircle, { backgroundColor: AVAIL_COLORS[availType], width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.availCircleLabel, { fontSize: size * 0.38 }]}>{AVAIL_LABELS[availType]}</Text>
      </View>
    </GestureDetector>
  );
};

// Pattern pill item — tap/long-press give visual scale highlight, drag-and-drop applies pattern
const HighlightablePatternItem = ({ pattern, isHighlighted, onPress, onDragStart, onDragEnd, draggedX, draggedY, isDraggingShared }) => {
  const scale = useSharedValue(1);
  const dragStartFired = useSharedValue(false);
  const patternId = pattern.id;

  useEffect(() => {
    scale.value = withSpring(isHighlighted ? 1.15 : 1, { damping: 15, stiffness: 150 });
  }, [isHighlighted]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const panGesture = Gesture.Pan()
    .activeOffsetY([-15, 999])
    .failOffsetX([-20, 20])
    .onStart(() => {
      'worklet';
      dragStartFired.value = false;
    })
    .onUpdate((event) => {
      'worklet';
      if (isDraggingShared.value && !dragStartFired.value) return;
      draggedX.value = event.absoluteX;
      draggedY.value = event.absoluteY;
      if (!dragStartFired.value) {
        dragStartFired.value = true;
        runOnJS(onDragStart)(patternId, event.absoluteX, event.absoluteY);
      }
    })
    .onEnd((event) => {
      'worklet';
      if (dragStartFired.value) {
        runOnJS(onDragEnd)(event.absoluteX, event.absoluteY);
      }
    })
    .onFinalize(() => {
      'worklet';
      isDraggingShared.value = false;
      dragStartFired.value = false;
    });

  const tapGesture = Gesture.Tap()
    .onEnd((e, success) => {
      'worklet';
      if (success) runOnJS(onPress)();
    });

  const gesture = Gesture.Simultaneous(panGesture, tapGesture);

  // Build mini slot-grid preview — same logic as PatternsMenu PatternCard.renderPreview
  const renderPreview = () => {
    const { entries, type } = pattern;
    if (!entries || entries.length === 0) return <View style={{ width: 38, height: 16 }} />;

    const rowMap = new Map();
    entries.forEach(entry => {
      const key = `${entry.entry_type}_${entry.reference_id}_${entry.sort_order}`;
      if (!rowMap.has(key)) {
        rowMap.set(key, {
          color_slot: entry.display_color_slot,
          cells: type === 'weekly' ? new Array(7).fill(false) : [],
        });
      }
      const row = rowMap.get(key);
      if (type === 'weekly') {
        if (entry.position >= 0 && entry.position < 7) row.cells[entry.position] = entry.is_active === 1;
      } else {
        row.cells[entry.position] = entry.is_active;
      }
    });

    const rows = Array.from(rowMap.values()).slice(0, 3);
    return (
      <View style={{ gap: 1 }}>
        {rows.map((row, ri) => {
          const color = getColorForSlot(row.color_slot);
          const cells = type === 'continuous' ? row.cells.slice(0, 8) : row.cells;
          return (
            <View key={ri} style={{ flexDirection: 'row', gap: 1 }}>
              {cells.map((active, ci) => (
                <View key={ci} style={[styles.patternMiniSlot, { backgroundColor: active ? color : '#DDDDDD' }]} />
              ))}
            </View>
          );
        })}
      </View>
    );
  };

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.patternItem, animatedStyle]}>
        <View style={[styles.patternSquare, isHighlighted && styles.patternSquareHighlighted]}>
            {renderPreview()}
            <Text style={styles.patternSquareName} numberOfLines={1}>{pattern.name}</Text>
          </View>
      </Animated.View>
    </GestureDetector>
  );
};

// Generic highlightable/draggable pill for role, timeslot, shift items
const HighlightableDraggablePill = ({ item, isSelected, isMultiAddMode, onPress, onLongPress, onDragStart, onDragEnd, draggedX, draggedY, isDraggingShared }) => {
  const scale = useSharedValue(1);
  const dragStartFired = useSharedValue(false);
  const itemId = item.id;

  useEffect(() => {
    if (isSelected) {
      scale.value = withSpring(1.2, { damping: 15, stiffness: 150 }, (finished) => {
        if (finished) {
          scale.value = withRepeat(
            withSequence(
              withTiming(1.3, { duration: 800 }),
              withTiming(1.2, { duration: 800 })
            ),
            -1,
            false
          );
        }
      });
    } else {
      scale.value = withSpring(1);
    }
  }, [isSelected]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const panGesture = Gesture.Pan()
    .activeOffsetY([-15, 999])
    .failOffsetX([-20, 20])
    .onStart(() => {
      'worklet';
      dragStartFired.value = false;
    })
    .onUpdate((event) => {
      'worklet';
      if (isDraggingShared.value && !dragStartFired.value) return;
      draggedX.value = event.absoluteX;
      draggedY.value = event.absoluteY;
      if (!dragStartFired.value) {
        dragStartFired.value = true;
        runOnJS(onDragStart)(itemId, event.absoluteX, event.absoluteY);
      }
    })
    .onEnd((event) => {
      'worklet';
      if (dragStartFired.value) {
        runOnJS(onDragEnd)(event.absoluteX, event.absoluteY);
      }
    })
    .onFinalize(() => {
      'worklet';
      isDraggingShared.value = false;
      dragStartFired.value = false;
    });

  const tapGesture = Gesture.Tap()
    .onEnd((e, success) => {
      'worklet';
      if (success) runOnJS(onPress)();
    });

  const longPressGesture = Gesture.LongPress()
    .minDuration(500)
    .onStart(() => {
      'worklet';
      runOnJS(onLongPress)();
    });

  const gesture = Gesture.Simultaneous(panGesture, longPressGesture, tapGesture);
  const pillColor = getColorForSlot(item.color_slot);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.skillItem, animatedStyle]}>
        {isSelected && isMultiAddMode && <View style={styles.multiAddOverlay} />}
        <View style={[styles.genericPill, { backgroundColor: pillColor }]}>
          <Text style={styles.genericPillText} numberOfLines={1}>{item.name}</Text>
        </View>
      </Animated.View>
    </GestureDetector>
  );
};

const BottomCard = ({ navigation, refreshKey, selectedItem, onSelectItem, highlightedPill, onHighlightPill, onWorkerChange, onSkillDrop, onPatternDrop, draggedX, draggedY, isDraggingShared, onDragSkillChange, onDragWorkerChange, onDragPatternChange, highlightedListCell, onListCellSkillAdd, onListColumnWorkerAssign, viewMode, onViewModeChange, onFABPress, onExpandedChange, calendarScrollY, navOffsetSV, microProgressSV, availDragX, availDragY, isAvailDragging, onAvailabilityDragStart, onAvailabilityDragEnd, onMenusReady }) => {
  const insets = useSafeAreaInsets();
  const { roles, refreshRoles } = useRoles();
  const { skills, refreshSkills } = useSkills();
  const { shifts, refreshShifts } = useShifts();
  const { workers, refreshWorkers } = useWorkers();
  const { patterns, refreshPatterns } = usePatterns();

  // 3-state drawer: 'collapsed' (1 line) → 'expanded' (full) → 'micro' (hidden, small button) → loop
  const [drawerState, setDrawerState] = useState('collapsed');
  const isExpanded = drawerState === 'expanded';
  const translateY = useSharedValue(500); // Start hidden (below screen)
  // navOffsetSV: received from App.js (shared with CalendarCarousel for cell height animation)

  // Super-expand: swipe UP on items row drag handle → menu panel slides up (single card, translateY goes negative)
  // FULL_EXPAND_TARGET = -SCREEN_HEIGHT: menu fills screen, items row above screen
  // REST (0): items row visible at screen bottom, menu below screen
  // COLLAPSE_TARGET: items below screen, nav bar visible
  const FULL_EXPAND_TARGET = -SCREEN_HEIGHT;
  const startTranslateYSV = useSharedValue(0);     // captures translateY at gesture start (handle)
  const startBodyTranslateYSV = useSharedValue(0); // captures translateY at gesture start (body)
  const [superMenuTab, setSuperMenuTab] = useState('worker'); // 'worker' | 'role' | 'pattern'

  // Highlighted pattern state (tap = visual only)
  const [highlightedPatternId, setHighlightedPatternId] = useState(null);

  // Scroll area mode switcher (infinite loop: worker → pattern → shift → timeslot → skill → role)
  const [scrollMode, setScrollMode] = useState('worker');
  const scrollViewRef = React.useRef(null);   // RN ScrollView ref (for .scrollTo())
  const scrollNativeRef = React.useRef(null); // Gesture.Native ref — used in simultaneousWithExternalGesture
  const cycleModeForward = () => {
    setScrollMode(prev => {
      const idx = SCROLL_MODES.indexOf(prev);
      return SCROLL_MODES[(idx + 1) % SCROLL_MODES.length];
    });
  };

  // Dynamic scroll: only enable horizontal scroll when content actually overflows the container.
  // scrollEnabled=true with fitting content lets tap jitter produce spurious scroll jumps.
  const [canScroll, setCanScroll] = useState(false);
  const containerWidthRef = React.useRef(0);
  const contentWidthRef = React.useRef(0);
  const recheckScroll = () => {
    setCanScroll(contentWidthRef.current > containerWidthRef.current + 1);
  };

  // On mode change: disable scroll immediately + reset position, then re-measure via callbacks.
  useEffect(() => {
    setCanScroll(false);
    scrollViewRef.current?.scrollTo({ x: 0, animated: false });
  }, [scrollMode]);

  // Refresh data when component mounts
  useEffect(() => {
    refreshRoles();
    refreshSkills();
    refreshShifts();
    refreshWorkers();
    refreshPatterns();
  }, []);

  // Signal to App.js that menus are in the render tree (prerendered during splash screen).
  // A short delay lets child components (WorkersMenu etc.) complete their first render.
  useEffect(() => {
    const t = setTimeout(() => onMenusReady?.(), 150);
    return () => clearTimeout(t);
  }, []);

  // Ref to toggle RolesMenu's shift creation form when embedded
  const rolesShiftToggleRef = useRef(null);

  // Live refresh roles/skills/shifts when in catalogue mode (folder cards update as DB changes)
  useEffect(() => {
    if (scrollMode !== 'catalogue') return;
    refreshRoles(); refreshSkills(); refreshShifts();
    const interval = setInterval(() => { refreshRoles(); refreshSkills(); refreshShifts(); }, 2500);
    return () => clearInterval(interval);
  }, [scrollMode]);

  // Heights
  const DRAG_HANDLE_HEIGHT = 10;        // paddingTop:4 + bar:2 + paddingBottom:4
  const SINGLE_ROW_CONTENT_HEIGHT = 62; // 46px circles + 8px top/bottom padding
  const SELECTOR_HEIGHT = DRAG_HANDLE_HEIGHT + SINGLE_ROW_CONTENT_HEIGHT; // 72px
  const COLLAPSE_TARGET = SELECTOR_HEIGHT + 20; // Extra 20px to hide below screen
  const NAV_HEIGHT = SELECTOR_HEIGHT;           // Nav bar same height as selector card
  const FAB_SIZE = 69;
  const SWITCHER_BUTTON_WIDTH = 56;

  // (selector animation is triggered directly in expandSelector for simultaneous start)

  // Notify parent of expand/collapse state changes
  const notifyCollapsed = () => {
    setDrawerState('collapsed');
    if (onExpandedChange) onExpandedChange(false);
  };
  const notifyExpanded = () => {
    if (onExpandedChange) onExpandedChange(true);
  };
  const notifyMicro = () => {
    setDrawerState('micro');
    if (onExpandedChange) onExpandedChange('micro');
  };

  // Collapse selector (Row 2 → Row 1): selector slides down, nav bar slides up simultaneously
  const collapseSelector = () => {
    translateY.value = withSpring(COLLAPSE_TARGET, {
      damping: 25,
      stiffness: 400,
      overshootClamping: true,
    }, (finished) => {
      if (finished) runOnJS(notifyCollapsed)();
    });
    // Nav bar slides back up simultaneously
    navOffsetSV.value = withSpring(0, { damping: 20, stiffness: 300 });
  };

  // Expand selector (Row 1 → Row 2): both springs start simultaneously
  const expandSelector = () => {
    setDrawerState('expanded');
    notifyExpanded();
    translateY.value = withSpring(0, { damping: 20, stiffness: 300 });
    navOffsetSV.value = withSpring(SELECTOR_HEIGHT + insets.bottom, { damping: 20, stiffness: 300 });
  };

  // Go to micro: notify immediately so Skia clock animation starts in sync with nav slide.
  // Cell heights grow (clock animation in SkiaCalendarGrid) at the same time nav slides away.
  const goMicro = () => {
    const slideTarget = NAV_HEIGHT + insets.bottom + SELECTOR_HEIGHT + 40;
    const springConfig = { damping: 25, stiffness: 400, overshootClamping: true };
    translateY.value = withSpring(COLLAPSE_TARGET, springConfig);
    navOffsetSV.value = withSpring(slideTarget, springConfig);
    if (microProgressSV) microProgressSV.value = withSpring(1.0, springConfig);
    // Fire immediately — isMicro becomes true NOW, triggering Skia clock animation
    notifyMicro();
  };

  // Return from micro: snap isMicro=false IMMEDIATELY (before nav slides up),
  // so cells shrink while nav is still off-screen — the snap is invisible.
  const goFromMicro = () => {
    setDrawerState('collapsed');
    if (onExpandedChange) onExpandedChange(false);
    const springConfig = { damping: 20, stiffness: 300, overshootClamping: true };
    navOffsetSV.value = withSpring(0, springConfig);
    // Animate cell height 1→0 (synced with nav slide-up)
    if (microProgressSV) microProgressSV.value = withSpring(0.0, springConfig);
  };

  // Ratchet SharedValues for canvas-follow-drag logic
  const maxDragYSV = useSharedValue(0);         // max downward drag seen (ratchet high-water mark)
  const scrollYAtDragStartSV = useSharedValue(0); // canvas scroll captured at gesture start
  // Target canvas position for collapsed state (worklet-accessible mirror of JS value)
  // Use SELECTOR_HEIGHT (actual nav bar height) not NAV_HEIGHT (kept for legacy)
  const collapsedMaxScrollSV = useSharedValue(0);
  collapsedMaxScrollSV.value = -(SELECTOR_HEIGHT + insets.bottom);

  // Close super menu — springs card back to REST. Menus stay mounted (off-screen) for instant reopen.
  const closeSuperMenu = () => {
    translateY.value = withSpring(0, { damping: 20, stiffness: 300, overshootClamping: true });
  };

  // Handle gesture on the items-row drag handle.
  // Swipe up → translateY goes negative → menu panel slides into view continuously.
  // Swipe down → translateY goes positive → collapse (items row hides, nav bar returns).
  // Snap logic: velocity-first (flick works even short drag), fallback to position midpoint.
  // failOffsetX is very loose (200px) — natural upward swipes often have horizontal drift,
  // tight failOffsetX was the main cause of "gesture won't trigger".
  const collapseGesture = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-200, 200])
    .onBegin(() => {
      'worklet';
      startTranslateYSV.value = translateY.value;
      scrollYAtDragStartSV.value = calendarScrollY ? calendarScrollY.value : 0;
      maxDragYSV.value = 0;
    })
    .onUpdate((e) => {
      'worklet';
      const newY = startTranslateYSV.value + e.translationY;
      translateY.value = Math.max(FULL_EXPAND_TARGET, Math.min(COLLAPSE_TARGET, newY));
      // Calendar scroll follow — only when dragging downward from REST (no JS calls during upward drag)
      if (startTranslateYSV.value <= 0 && e.translationY > 0 && calendarScrollY) {
        if (e.translationY > maxDragYSV.value) {
          maxDragYSV.value = e.translationY;
          calendarScrollY.value = Math.min(0, scrollYAtDragStartSV.value + e.translationY);
        }
      }
    })
    .onEnd((e) => {
      'worklet';
      maxDragYSV.value = 0;
      const finalY = translateY.value;
      const vel = e.velocityY;
      // Velocity-first snap: a quick flick in either direction resolves immediately.
      // Fallback to position midpoint for slow deliberate drags.
      let target;
      if (vel < -400) {
        target = FULL_EXPAND_TARGET; // upward flick → full expand
      } else if (vel > 400) {
        // downward flick: return to REST if coming from super-expand, else collapse
        target = startTranslateYSV.value < -SCREEN_HEIGHT / 4 ? 0 : COLLAPSE_TARGET;
      } else if (finalY < FULL_EXPAND_TARGET / 2) {
        target = FULL_EXPAND_TARGET;
      } else if (finalY < COLLAPSE_TARGET / 2) {
        target = 0; // REST
      } else {
        target = COLLAPSE_TARGET;
      }
      if (target === FULL_EXPAND_TARGET) {
        translateY.value = withSpring(FULL_EXPAND_TARGET, { damping: 20, stiffness: 280 });
      } else if (target === 0) {
        translateY.value = withSpring(0, { damping: 20, stiffness: 300, overshootClamping: true });
      } else {
        // Collapse — hide selector, show nav bar
        translateY.value = withSpring(COLLAPSE_TARGET, { damping: 20 }, (finished) => {
          'worklet';
          if (finished) runOnJS(notifyCollapsed)();
        });
        navOffsetSV.value = withSpring(0, { damping: 20, stiffness: 300 });
        if (calendarScrollY && calendarScrollY.value < collapsedMaxScrollSV.value) {
          calendarScrollY.value = withSpring(collapsedMaxScrollSV.value, {
            damping: 35, stiffness: 300, overshootClamping: true,
          });
        }
      }
    });

  // Drag'n'drop callbacks (Reanimated 2 - direct shared value updates)
  const draggedSkillCurrent = React.useRef(null);

  const handleDragStart = (skillId, x, y) => {
    const skill = skills.find(s => s.id === skillId);
    if (!skill) return;
    console.log('BottomCard: Drag start', skill.name, x, y);
    draggedSkillCurrent.current = skill;
    if (onDragSkillChange) onDragSkillChange(skill);
    isDraggingShared.value = true;
  };

  const handleDragEnd = (x, y) => {
    const skill = draggedSkillCurrent.current;
    if (skill && onSkillDrop) {
      console.log('BottomCard: Calling onSkillDrop', skill.name, x, y);
      onSkillDrop(x, y, skill);
    }
    isDraggingShared.value = false;
    draggedSkillCurrent.current = null;
  };

  // Generic item (role/timeslot/shift) drag'n'drop callbacks
  const draggedItemCurrent = React.useRef(null);

  const handleItemDragStart = (itemId, x, y, itemType, itemList) => {
    const item = itemList.find(i => i.id === itemId);
    if (!item) return;
    const fullItem = { type: itemType, id: item.id, name: item.name, color_slot: item.color_slot, icon_slot: item.icon_slot };
    draggedItemCurrent.current = fullItem;
    if (onDragSkillChange) onDragSkillChange(fullItem);
    isDraggingShared.value = true;
  };

  const handleItemDragEnd = (x, y) => {
    const item = draggedItemCurrent.current;
    if (item && onSkillDrop) {
      onSkillDrop(x, y, item);
    }
    isDraggingShared.value = false;
    draggedItemCurrent.current = null;
    if (onDragSkillChange) onDragSkillChange(null);
  };

  // Worker drag'n'drop callbacks
  const draggedWorkerCurrent = React.useRef(null);

  const handleWorkerDragStart = (workerId, x, y) => {
    const worker = workers.find(w => w.id === workerId);
    if (!worker) return;
    console.log('BottomCard: Worker drag start', worker.name, x, y);
    draggedWorkerCurrent.current = worker;
    if (onDragWorkerChange) onDragWorkerChange(worker);
    isDraggingShared.value = true;
  };

  const handleWorkerDragEnd = (x, y) => {
    const worker = draggedWorkerCurrent.current;
    if (worker && onSkillDrop) {
      console.log('BottomCard: Worker drop', worker.name, x, y);
      onSkillDrop(x, y, { type: 'worker', id: worker.id, name: worker.name, color_slot: worker.color_slot, icon_slot: worker.icon_slot, photo_uri: worker.photo_uri || null });
    }
    isDraggingShared.value = false;
    draggedWorkerCurrent.current = null;
    if (onDragWorkerChange) onDragWorkerChange(null);
  };

  // Availability circles state — which worker's circles are shown
  const [availabilityWorkerId, setAvailabilityWorkerId] = React.useState(null);

  const handleWorkerLongPress = (workerId) => {
    // Toggle: tap same worker again → deselect (show all); tap new worker → filter to their pills
    if (selectedItem?.type === 'worker' && selectedItem?.id === workerId) {
      onSelectItem(null);
      setAvailabilityWorkerId(null);
      return;
    }
    setAvailabilityWorkerId(prev => prev === workerId ? null : workerId);
    const worker = workers.find(w => w.id === workerId);
    if (worker) {
      onHighlightPill(null);
      onSelectItem({ type: 'worker', id: worker.id, name: worker.name, color_slot: worker.color_slot, icon_slot: worker.icon_slot, photo_uri: worker.photo_uri || null });
    }
  };

  const handleAvailabilityDragStart = (availType) => {
    if (onAvailabilityDragStart) onAvailabilityDragStart(availType);
  };

  const handleAvailabilityDragEnd = (x, y, availType) => {
    if (onAvailabilityDragEnd) onAvailabilityDragEnd();
    if (onSkillDrop) {
      onSkillDrop(x, y, { type: 'availability', availabilityType: availType, id: 'avail', name: '' });
    }
  };

  // Pattern drag'n'drop callbacks
  const draggedPatternCurrent = React.useRef(null);

  const handlePatternDragStart = (patternId, x, y) => {
    const pattern = patterns.find(p => p.id === patternId);
    if (!pattern) return;
    console.log('BottomCard: Pattern drag start', pattern.name, x, y);
    draggedPatternCurrent.current = pattern;
    if (onDragPatternChange) onDragPatternChange(pattern);
    isDraggingShared.value = true;
  };

  const handlePatternDragEnd = (x, y) => {
    const pattern = draggedPatternCurrent.current;
    if (pattern && onPatternDrop) {
      console.log('BottomCard: Pattern drop', pattern.name, x, y);
      onPatternDrop(x, y, pattern);
    }
    isDraggingShared.value = false;
    draggedPatternCurrent.current = null;
    if (onDragPatternChange) onDragPatternChange(null);
  };

  // Handle worker assignment to highlighted pill
  const handleWorkerAssignment = async (worker) => {
    if (!highlightedPill) return;

    try {
      if (highlightedPill.workerId === worker.id) {
        await ScheduleDB.removeWorkerFromEntry(highlightedPill.entryId);
        onHighlightPill({
          ...highlightedPill,
          workerId: null,
          workerName: null,
          workerColorSlot: null,
          workerIconSlot: null
        });
        if (onWorkerChange) onWorkerChange();
        return;
      }

      await ScheduleDB.assignWorkerToEntry(highlightedPill.entryId, worker.id);
      onHighlightPill({
        ...highlightedPill,
        workerId: worker.id,
        workerName: worker.name,
        workerColorSlot: worker.color_slot,
        workerIconSlot: worker.icon_slot
      });
      if (onWorkerChange) onWorkerChange();
    } catch (error) {
      console.error('Error assigning worker:', error);
    }
  };

  // selectorAnimatedStyle: shared by both the items-row card AND the menu panel Animated.View.
  // translateY=0 → items at screen bottom; translateY=-SCREEN_HEIGHT → menu fills screen.
  const selectorAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));
  // navAnimatedStyle: slides entire bottom nav bar (for micro state)
  const navAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: navOffsetSV.value }],
  }));


  // Gesture.Native() integrates RN's ScrollView into RNGH's gesture system.
  // withRef stores a handle that cardGesture uses for simultaneousWithExternalGesture.
  const scrollGesture = Gesture.Native().withRef(scrollNativeRef);

  // Body gesture — mirrors collapseGesture exactly but covers the full card surface.
  // activeOffsetY: upward threshold (-20) is LARGER than item drag threshold (-15),
  // so item pan gestures always activate first when touching an item → cardGesture fails.
  // On empty areas only cardGesture is present → activates at ±20/30px as expected.
  // failOffsetX: loose (200px) — natural upward swipes have horizontal drift;
  // tight failOffsetX was the root cause of "gesture doesn't trigger" on the full card body.
  const cardGesture = Gesture.Pan()
    .simultaneousWithExternalGesture(scrollNativeRef)
    .activeOffsetY([-20, 30])
    .failOffsetX([-200, 200])
    .onBegin(() => {
      'worklet';
      startBodyTranslateYSV.value = translateY.value;
      scrollYAtDragStartSV.value = calendarScrollY ? calendarScrollY.value : 0;
      maxDragYSV.value = 0;
    })
    .onUpdate((e) => {
      'worklet';
      if (isDraggingShared.value) return;
      const newY = startBodyTranslateYSV.value + e.translationY;
      translateY.value = Math.max(FULL_EXPAND_TARGET, Math.min(COLLAPSE_TARGET, newY));
      // Only scroll calendar when dragging DOWN from REST
      if (startBodyTranslateYSV.value <= 0 && e.translationY > 0 && calendarScrollY) {
        if (e.translationY > maxDragYSV.value) {
          maxDragYSV.value = e.translationY;
          calendarScrollY.value = Math.min(0, scrollYAtDragStartSV.value + e.translationY);
        }
      }
    })
    .onEnd((e) => {
      'worklet';
      maxDragYSV.value = 0;
      const finalY = translateY.value;
      const vel = e.velocityY;
      let target;
      if (vel < -400) {
        target = FULL_EXPAND_TARGET; // upward flick → super menu
      } else if (vel > 400) {
        target = startBodyTranslateYSV.value < -SCREEN_HEIGHT / 4 ? 0 : COLLAPSE_TARGET;
      } else if (finalY < FULL_EXPAND_TARGET / 2) {
        target = FULL_EXPAND_TARGET;
      } else if (finalY < COLLAPSE_TARGET / 2) {
        target = 0; // REST
      } else {
        target = COLLAPSE_TARGET;
      }
      if (target === FULL_EXPAND_TARGET) {
        translateY.value = withSpring(FULL_EXPAND_TARGET, { damping: 20, stiffness: 280 });
      } else if (target === 0) {
        translateY.value = withSpring(0, { damping: 20, stiffness: 300, overshootClamping: true });
      } else {
        translateY.value = withSpring(COLLAPSE_TARGET, { damping: 20 }, (finished) => {
          'worklet';
          if (finished) runOnJS(notifyCollapsed)();
        });
        navOffsetSV.value = withSpring(0, { damping: 20, stiffness: 300 });
        if (calendarScrollY && calendarScrollY.value < collapsedMaxScrollSV.value) {
          calendarScrollY.value = withSpring(collapsedMaxScrollSV.value, {
            damping: 35, stiffness: 300, overshootClamping: true,
          });
        }
      }
    });

  // fabAnimatedStyle: same transform as nav bar, but fades out immediately when nav starts moving
  const fabAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: navOffsetSV.value }],
    opacity: navOffsetSV.value > 8 ? 0 : 1,
  }));

  // Dead zone for Android navigation bar
  const deadZone = insets.bottom;

  return (
    <>
      {/* ── SELECTOR CARD (items row — positioned so bottom edge is at screen bottom when translateY=0) ── */}
      <GestureDetector gesture={cardGesture}>
      <Animated.View renderToHardwareTextureAndroid={true} style={[styles.selectorCard, selectorAnimatedStyle, { top: SCREEN_HEIGHT - SELECTOR_HEIGHT }]}>
        <>
            {/* Drag handle at top */}
            <GestureDetector gesture={collapseGesture}>
              <View style={styles.dragHandleArea}>
                <View style={styles.dragHandleBar} />
              </View>
            </GestureDetector>

            {/* Scrollable items + switcher button */}
            <View style={[styles.singleRow, { height: SINGLE_ROW_CONTENT_HEIGHT }]}>
              <GestureDetector gesture={scrollGesture}>
              <RNScrollView
                ref={scrollViewRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                scrollEnabled={canScroll}
                onLayout={e => { containerWidthRef.current = e.nativeEvent.layout.width; recheckScroll(); }}
                onContentSizeChange={w => { contentWidthRef.current = w; recheckScroll(); }}
                contentContainerStyle={styles.scrollContent}
                style={styles.scrollArea}
              >
                {/* WORKER MODE */}
                {scrollMode === 'worker' && workers.map((worker) => {
                  const hasHighlightedRole = highlightedPill
                    ? (worker.roles?.some(r => r.id === highlightedPill.roleId) ?? false)
                    : true;
                  const workerOpacity = highlightedPill ? (hasHighlightedRole ? 1.0 : 0.5) : 1.0;
                  const showCircles = availabilityWorkerId === worker.id && availDragX;
                  return (
                    <React.Fragment key={worker.id}>
                      <HighlightableWorkerItem
                        worker={worker}
                        opacity={workerOpacity}
                        onDragStart={handleWorkerDragStart}
                        onDragEnd={handleWorkerDragEnd}
                        draggedX={draggedX}
                        draggedY={draggedY}
                        isDraggingShared={isDraggingShared}
                        onLongPress={handleWorkerLongPress}
                      />
                      {showCircles && ['preferred', 'dayoff', 'vacation'].map((availType) => (
                        <AvailabilityCircleItem
                          key={availType}
                          availabilityType={availType}
                          size={32}
                          availDragX={availDragX}
                          availDragY={availDragY}
                          isAvailDragging={isAvailDragging}
                          onDragStart={handleAvailabilityDragStart}
                          onDragEnd={handleAvailabilityDragEnd}
                        />
                      ))}
                    </React.Fragment>
                  );
                })}

                {/* PATTERN MODE */}
                {scrollMode === 'pattern' && patterns.map((pattern) => {
                  const isHighlighted = highlightedPatternId === pattern.id;
                  return (
                    <HighlightablePatternItem
                      key={pattern.id}
                      pattern={pattern}
                      isHighlighted={isHighlighted}
                      onPress={() => setHighlightedPatternId(prev => prev === pattern.id ? null : pattern.id)}
                      onDragStart={handlePatternDragStart}
                      onDragEnd={handlePatternDragEnd}
                      draggedX={draggedX}
                      draggedY={draggedY}
                      isDraggingShared={isDraggingShared}
                    />
                  );
                })}

                {/* CATALOGUE MODE — shifts (folders) + skills (folders) + standalone roles (pills) */}
                {scrollMode === 'catalogue' && (() => {
                  // Roles/skills claimed by shift folders are hidden (they're part of the shift)
                  const claimedSkillIds = new Set(shifts.flatMap(s => (s.skills || []).map(sk => sk.id)));
                  const claimedRoleIds = new Set([
                    ...skills.flatMap(s => (s.roles || []).map(r => r.id)),
                    ...shifts.flatMap(s => (s.roles || []).map(r => r.id)),
                  ]);
                  const visibleSkills = skills.filter(sk => !claimedSkillIds.has(sk.id));
                  const standaloneRoles = roles.filter(r => !claimedRoleIds.has(r.id));
                  return (
                    <>
                      {shifts.map((shift) => {
                        const isSelected = selectedItem?.type === 'shift' && selectedItem?.id === shift.id;
                        const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
                        return (
                          <HighlightableDraggablePill
                            key={`shift-${shift.id}`}
                            item={shift}
                            isSelected={isSelected}
                            isMultiAddMode={isMultiAddMode}
                            onPress={() => {
                              onHighlightPill(null);
                              if (isSelected) { onSelectItem(null); } else {
                                onSelectItem({ type: 'shift', id: shift.id, name: shift.name, color_slot: shift.color_slot, icon_slot: shift.icon_slot, multiAddMode: false });
                              }
                            }}
                            onLongPress={() => {
                              onHighlightPill(null);
                              onSelectItem({ type: 'shift', id: shift.id, name: shift.name, color_slot: shift.color_slot, icon_slot: shift.icon_slot, multiAddMode: true });
                            }}
                            onDragStart={(id, x, y) => handleItemDragStart(id, x, y, 'shift', shifts)}
                            onDragEnd={handleItemDragEnd}
                            draggedX={draggedX}
                            draggedY={draggedY}
                            isDraggingShared={isDraggingShared}
                          />
                        );
                      })}
                      {visibleSkills.map((skill) => {
                        const isSelected = selectedItem?.type === 'skill' && selectedItem?.id === skill.id;
                        const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
                        return (
                          <HighlightableSkillItem
                            key={`skill-${skill.id}`}
                            skill={skill}
                            isSelected={isSelected}
                            isMultiAddMode={isMultiAddMode}
                            onPress={() => {
                              if (highlightedListCell?.type === 'cell') {
                                if (onListCellSkillAdd) onListCellSkillAdd(highlightedListCell.dateStr, highlightedListCell.workerId, skill.id);
                                return;
                              }
                              onHighlightPill(null);
                              if (isSelected) { onSelectItem(null); } else {
                                onSelectItem({ type: 'skill', id: skill.id, name: skill.name, colorSlot: skill.color_slot, iconSlot: skill.icon_slot, multiAddMode: false });
                              }
                            }}
                            onLongPress={() => {
                              onHighlightPill(null);
                              onSelectItem({ type: 'skill', id: skill.id, name: skill.name, colorSlot: skill.color_slot, iconSlot: skill.icon_slot, multiAddMode: true });
                            }}
                            onDragStart={handleDragStart}
                            onDragEnd={handleDragEnd}
                            draggedX={draggedX}
                            draggedY={draggedY}
                            isDraggingShared={isDraggingShared}
                          />
                        );
                      })}
                      {standaloneRoles.map((role) => {
                        const isSelected = selectedItem?.type === 'role' && selectedItem?.id === role.id;
                        const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
                        return (
                          <HighlightableDraggablePill
                            key={`role-${role.id}`}
                            item={role}
                            isSelected={isSelected}
                            isMultiAddMode={isMultiAddMode}
                            onPress={() => {
                              onHighlightPill(null);
                              if (isSelected) { onSelectItem(null); } else {
                                onSelectItem({ type: 'role', id: role.id, name: role.name, color_slot: role.color_slot, icon_slot: role.icon_slot, multiAddMode: false });
                              }
                            }}
                            onLongPress={() => {
                              onHighlightPill(null);
                              onSelectItem({ type: 'role', id: role.id, name: role.name, color_slot: role.color_slot, icon_slot: role.icon_slot, multiAddMode: true });
                            }}
                            onDragStart={(id, x, y) => handleItemDragStart(id, x, y, 'role', roles)}
                            onDragEnd={handleItemDragEnd}
                            draggedX={draggedX}
                            draggedY={draggedY}
                            isDraggingShared={isDraggingShared}
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </RNScrollView>
              </GestureDetector>

              {/* Switcher button — permanent, right side (shifted left to make room for chevron) */}
              <TouchableOpacity
                style={[styles.switcherButton, { width: SWITCHER_BUTTON_WIDTH, height: SINGLE_ROW_CONTENT_HEIGHT }]}
                onPress={cycleModeForward}
                activeOpacity={1}
              >
                <Ionicons name={MODE_CONFIG[scrollMode].icon} size={20} color={COLORS.text} />
                <Text style={styles.switcherLabel}>{MODE_CONFIG[scrollMode].label}</Text>
              </TouchableOpacity>
            </View>
            {/* Chevron-down rendered AFTER singleRow → higher z-order, covers switcherButton */}
            <TouchableOpacity onPress={goMicro} style={styles.navChevronBtn} hitSlop={14} activeOpacity={1}>
              <Ionicons name="chevron-down" size={20} color="#BBBBBB" />
            </TouchableOpacity>

            {/* ── SUPER MENU PANEL — plain View child, sits directly below items row.
                 At REST it is below the screen edge; at FULL_EXPAND_TARGET it fills the screen.
                 Part of the same Animated.View → one unified card, no elevation seam. ── */}
            <View style={[styles.superMenuPanel, { height: SCREEN_HEIGHT }]}>
              {/* Header — chevron back + dynamic title + action buttons (matching dropdown menu screen headers) */}
              <View style={styles.superMenuHeader}>
                <TouchableOpacity onPress={closeSuperMenu} style={styles.superMenuBackBtn} hitSlop={12} activeOpacity={1}>
                  <Ionicons name="chevron-back" size={28} color={COLORS.text} />
                </TouchableOpacity>
                <Text style={styles.superMenuTitle}>
                  {superMenuTab === 'worker' ? 'Munkavállalók' : superMenuTab === 'role' ? 'Szerepkörök' : superMenuTab === 'pattern' ? 'Minták' : 'Automatizálás'}
                </Text>
                {superMenuTab === 'worker' && (
                  <TouchableOpacity style={styles.superMenuHeaderBtn} onPress={() => navigation.navigate('AddNewWorkerModal')}>
                    <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.superMenuHeaderIconGrad}>
                      <Ionicons name="person-add-outline" size={18} color="#fff" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}
                {superMenuTab === 'role' && (
                  <>
                    <TouchableOpacity style={styles.superMenuHeaderBtn} onPress={() => rolesShiftToggleRef.current?.()}>
                      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.superMenuHeaderIconGrad}>
                        <Ionicons name="time-outline" size={18} color="#fff" />
                      </LinearGradient>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.superMenuHeaderBtn} onPress={() => navigation.navigate('AddNewRoleModal')}>
                      <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.superMenuHeaderIconGrad}>
                        <Ionicons name="ribbon-outline" size={18} color="#fff" />
                      </LinearGradient>
                    </TouchableOpacity>
                  </>
                )}
                {superMenuTab === 'pattern' && (
                  <TouchableOpacity style={styles.superMenuHeaderBtn} onPress={() => navigation.navigate('AddNewPatternModal')}>
                    <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.superMenuHeaderIconGrad}>
                      <Ionicons name="add" size={22} color="#fff" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}
                {superMenuTab === 'automation' && (
                  <TouchableOpacity style={styles.superMenuHeaderBtn} onPress={() => navigation.navigate('AddRuleModal')}>
                    <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.superMenuHeaderIconGrad}>
                      <Ionicons name="add" size={22} color="#fff" />
                    </LinearGradient>
                  </TouchableOpacity>
                )}
              </View>
              {/* Subheader — tab selector pills matching HeaderCard modeStrip design */}
              <View style={styles.superMenuSubheader}>
                <View style={styles.superMenuModeTrack}>
                  {[
                    { key: 'worker',     label: 'Dolgozók' },
                    { key: 'role',       label: 'Szerepkörök' },
                    { key: 'pattern',    label: 'Minták' },
                    { key: 'automation', label: 'Szabályok' },
                  ].map(({ key, label }) => (
                    <TouchableOpacity key={key} onPress={() => setSuperMenuTab(key)} style={styles.superMenuModeItem} activeOpacity={1}>
                      {superMenuTab === key ? (
                        <LinearGradient colors={['#2ECDC4', '#29ABE2']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.superMenuModeActivePill}>
                          <Text style={styles.superMenuModeTextActive}>{label}</Text>
                        </LinearGradient>
                      ) : (
                        <Text style={styles.superMenuModeTextInactive}>{label}</Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Menu content — always prerendered; display:'none' hides inactive tabs without unmounting. */}
              {(() => {
                const superNav = { ...navigation, goBack: closeSuperMenu };
                return (
                  <View style={{ flex: 1 }}>
                    <View style={[StyleSheet.absoluteFill, superMenuTab !== 'worker'  && { display: 'none' }]}>
                      <WorkersMenu  key={`bc-workers-${refreshKey}`}  navigation={superNav} embedded />
                    </View>
                    <View style={[StyleSheet.absoluteFill, superMenuTab !== 'role'    && { display: 'none' }]}>
                      <RolesMenu    key={`bc-roles-${refreshKey}`}    navigation={superNav} embedded shiftToggleRef={rolesShiftToggleRef} />
                    </View>
                    <View style={[StyleSheet.absoluteFill, superMenuTab !== 'pattern' && { display: 'none' }]}>
                      <PatternsMenu key={`bc-patterns-${refreshKey}`} navigation={superNav} embedded />
                    </View>
                    <View style={[StyleSheet.absoluteFill, superMenuTab !== 'automation' && { display: 'none' }]}>
                      <AutomationRulesScreen key={`bc-automation-${refreshKey}`} navigation={superNav} embedded />
                    </View>
                  </View>
                );
              })()}
            </View>
        </>
      </Animated.View>
      </GestureDetector>

      {/* ── BOTTOM NAVIGATION BAR (animated for micro slide-out) ── */}
      <Animated.View style={[styles.bottomNav, { bottom: 0, height: SELECTOR_HEIGHT + deadZone }, navAnimatedStyle]}>

        {/* Drag handle bar only — chevron moved below navItemsRow for correct z-order */}
        <View style={styles.dragHandleArea}>
          <View style={styles.dragHandleBar} />
        </View>

        {/* Nav buttons row: Calendar | List | [FAB gap] | Event | Attendance */}
        <View style={[styles.navItemsRow, { paddingBottom: deadZone }]}>
          {NAV_MODES.slice(0, 2).map(({ mode, icon, activeIcon }) => (
            <NavButton
              key={mode}
              navMode={mode}
              icon={icon}
              activeIcon={activeIcon}
              active={viewMode === mode}
              onPress={() => onViewModeChange?.(mode)}
            />
          ))}
          <View style={{ width: FAB_SIZE + 8 }} />
          {NAV_MODES.slice(2).map(({ mode, icon, activeIcon }) => (
            <NavButton
              key={mode}
              navMode={mode}
              icon={icon}
              activeIcon={activeIcon}
              active={viewMode === mode}
              onPress={() => onViewModeChange?.(mode)}
            />
          ))}
        </View>
        {/* Chevron-up rendered AFTER navItemsRow → higher z-order, covers attendance button overlap */}
        <TouchableOpacity onPress={expandSelector} style={styles.navChevronBtn} hitSlop={14} activeOpacity={1}>
          <Ionicons name="chevron-up" size={20} color="#BBBBBB" />
        </TouchableOpacity>
      </Animated.View>

      {/* ── FLOATING FAB (above nav bar, moves with nav) ── */}
      <Animated.View pointerEvents="box-none" style={[styles.floatingFabContainer, { bottom: NAV_HEIGHT + deadZone - FAB_SIZE / 2 - 14 }, fabAnimatedStyle]}>
        <TouchableOpacity onPress={onFABPress} style={styles.floatingFab} activeOpacity={1}>
            <Image source={{ uri: 'file:///storage/emulated/0/schedee/logo3.png' }} style={{ width: FAB_SIZE, height: FAB_SIZE }} resizeMode="contain" />
          </TouchableOpacity>
      </Animated.View>

      {/* ── MICRO BUTTON (shown when nav is fully hidden) ── */}
      {drawerState === 'micro' && (
        <TouchableOpacity
            style={[styles.microButton, { bottom: deadZone + 12 }]}
            onPress={goFromMicro}
            activeOpacity={1}
          >
            <RotatingGradientBg style={StyleSheet.absoluteFill} />
            <Ionicons name="chevron-up" size={18} color="#FFFFFF" />
          </TouchableOpacity>
      )}

    </>
  );
};

const styles = StyleSheet.create({
  // Selector card — its own white card, absolutely positioned above nav bar
  selectorCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#DDDDDD',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },

  // ── Selector row ──
  dragHandleArea: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 4,
  },
  dragHandleBar: {
    width: 36,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#DDDDDD',
  },
  singleRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 8,
  },
  switcherButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    marginRight: 38,   // shifted left so chevron-down is visible above it
  },
  switcherLabel: {
    fontSize: 8,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },

  // ── Bottom navigation bar (always visible, separate absolute view) ──
  bottomNav: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#DDDDDD',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  navSeparator: {
    height: 1,
    backgroundColor: '#EEEEEE',
  },
  navChevronBtn: {
    position: 'absolute',
    right: 8,
    top: 4,          // aligns icon with dragHandleBar height in both rows
    zIndex: 2,
    elevation: 2,
    paddingHorizontal: 12,
    paddingTop: 2,
  },
  navItemsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  navButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 3,
  },
  navButtonActivePill: {
    width: 46,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navButtonInactive: {
    width: 46,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabButton: {
    width: 53,
    height: 53,
    borderRadius: 27,
    overflow: 'hidden', // clips gradient to circle on Android
    marginHorizontal: 8,
    shadowColor: '#29ABE2',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 4,
  },
  fabGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconActiveGradient: {
    width: 48,
    height: 33,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Floating FAB (centered above nav bar) ──
  floatingFabContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  floatingFab: {
    width: 69, height: 69, borderRadius: 35, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#29ABE2', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5, shadowRadius: 8, elevation: 8,
  },

  // ── Micro button (floating button when nav is hidden) ──
  microButton: {
    position: 'absolute', right: 16,
    width: 40, height: 40, borderRadius: 20, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
    elevation: 6, shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4,
  },

  // ── Item styles (unchanged) ──
  skillItem: {
    marginHorizontal: 4,
    position: 'relative',
  },
  multiAddOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 200, 0, 0.3)',
    borderRadius: 16,
    zIndex: 1,
  },
  workerItem: {
    marginHorizontal: 6,
  },
  workerCircle: {
    width: 48, height: 48, borderRadius: 24,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2, shadowRadius: 2, elevation: 2,
  },
  patternItem: {
    marginHorizontal: 4,
  },
  patternSquare: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#F0F0F0',
    borderWidth: 1,
    borderColor: '#DDDDDD',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    overflow: 'hidden',
  },
  patternSquareHighlighted: {
    borderColor: COLORS.secondary,
    borderWidth: 2,
    backgroundColor: '#EEF8EE',
  },
  patternSquareName: {
    fontSize: 8,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    paddingHorizontal: 3,
  },
  patternMiniSlot: {
    width: 5,
    height: 5,
    borderRadius: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: COLORS.textSecondary,
    alignSelf: 'center',
    marginHorizontal: 4,
  },
  genericPill: {
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 5,
    minWidth: 48,
  },
  genericPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  // ── Skill folder card (replaces SkillPill in skill mode) ──
  folderCard: {
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: COLORS.surface,
    minWidth: 68,
    maxWidth: 115,
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  folderDotsRow: {
    flexDirection: 'row',
    gap: 3,
    alignItems: 'center',
    flexWrap: 'nowrap',
  },
  folderDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  folderDotExtra: {
    fontSize: 9,
    fontWeight: '700',
    color: '#AAAAAA',
  },
  folderCardName: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.text,
    maxWidth: 100,
  },
  availCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  availCircleLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

  // ── Super menu panel — plain View child of the unified selectorCard Animated.View.
  superMenuPanel: {
    backgroundColor: COLORS.background,
  },
  superMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  superMenuBackBtn: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  superMenuTitle: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  superMenuHeaderBtn: {
    marginLeft: 6,
  },
  superMenuHeaderIconGrad: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  superMenuSubheader: {
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  superMenuModeTrack: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 3,
  },
  superMenuModeItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  superMenuModeActivePill: {
    paddingVertical: 4,
    borderRadius: 11,
    width: '100%',
    alignItems: 'center',
  },
  superMenuModeTextActive: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  superMenuModeTextInactive: {
    fontSize: 12,
    fontWeight: '500',
    color: '#999999',
    paddingVertical: 4,
  },
});

export default BottomCard;
