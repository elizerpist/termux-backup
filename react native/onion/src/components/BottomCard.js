import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Dimensions, TouchableOpacity, Text } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring, runOnJS, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { GestureDetector, Gesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSlideUpAnimation } from '../animations/modalAnimations';
import { useRoles } from '../hooks/useRoles';
import { useSkills } from '../hooks/useSkills';
import { useTimeslots } from '../hooks/useTimeslots';
import { useShifts } from '../hooks/useShifts';
import { useWorkers } from '../hooks/useWorkers';
import { usePatterns } from '../hooks/usePatterns';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import SkillPill from './SkillPill';
import { COLORS } from '../constants/colors';
import { ScheduleDB } from '../database/ScheduleDB';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SWIPE_THRESHOLD = 50;

const SCROLL_MODES = ['worker', 'pattern', 'shift', 'timeslot', 'skill', 'role'];
const MODE_CONFIG = {
  worker:   { icon: 'people-outline',   label: 'Dolgozók' },
  pattern:  { icon: 'grid-outline',     label: 'Minták' },
  shift:    { icon: 'time-outline',     label: 'Műszakok' },
  timeslot: { icon: 'calendar-outline', label: 'Időslotok' },
  skill:    { icon: 'flash-outline',    label: 'Skillek' },
  role:     { icon: 'ribbon-outline',   label: 'Szerepkörök' },
};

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

  // Long press gesture for multi-add mode
  // minDuration(400): activates after 400ms — must be HIGHER than Tap's maxDuration(300)
  const longPressGesture = Gesture.LongPress()
    .minDuration(400)
    .maxDistance(10)
    .onStart(() => {
      'worklet';
      // Don't fire long press if a drag is already in progress
      if (isDraggingShared.value) return;
      runOnJS(onLongPress)();
    });

  // Tap gesture for selection
  // maxDuration(300): finger must be released within 300ms
  // maxDistance(8): fail if total movement > 8px (real scroll moves 10px+ so this prevents false taps)
  const tapGesture = Gesture.Tap()
    .maxDuration(300)
    .maxDistance(8)
    .onEnd(() => {
      'worklet';
      runOnJS(onPress)();
    });

  // Race: first gesture whose criteria are met wins, cancels others immediately.
  // Gap between Tap(300ms) and LongPress(400ms) ensures no timing overlap.
  const gesture = Gesture.Race(
    longPressGesture,
    tapGesture,
    panGesture
  );

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.skillItem, animatedStyle, { marginHorizontal: 4 }]}>
        {/* Yellow tint overlay for multi-add mode */}
        {isSelected && isMultiAddMode && (
          <View style={styles.multiAddOverlay} />
        )}
        <SkillPill skill={skill} size="small" />
      </Animated.View>
    </GestureDetector>
  );
};

// Highlighted Worker Item with pulse animation and drag support
const HighlightableWorkerItem = ({ worker, isSelected, onPress, opacity = 1.0, onDragStart, onDragEnd, draggedX, draggedY, isDraggingShared }) => {
  const scale = useSharedValue(1);
  const dragStartFired = useSharedValue(false);

  // Extract primitive for safe worklet boundary crossing (see MEMORY: Reanimated)
  const workerId = worker.id;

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
    opacity,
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
        runOnJS(onDragStart)(workerId, event.absoluteX, event.absoluteY);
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

  // Tap: 300ms max, 8px max movement (real scroll moves 10px+ so this prevents false taps)
  const tapGesture = Gesture.Tap()
    .maxDuration(300)
    .maxDistance(8)
    .onEnd(() => {
      'worklet';
      runOnJS(onPress)();
    });

  // Race: tap activates on quick finger-up; pan activates on 15px+ upward movement
  const gesture = Gesture.Race(tapGesture, panGesture);

  const circleColor = getColorForSlot(worker.color_slot);
  const iconConfig = getIconForSlot(worker.icon_slot);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.workerItem, animatedStyle]}>
        <View style={[styles.workerCircle, { backgroundColor: circleColor }]}>
          <Ionicons name={iconConfig.iconName} size={24} color={COLORS.background} />
        </View>
      </Animated.View>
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
    .maxDuration(300)
    .maxDistance(8)
    .onEnd(() => {
      'worklet';
      runOnJS(onPress)();
    });

  const gesture = Gesture.Race(tapGesture, panGesture);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[styles.patternItem, animatedStyle]}>
        <View style={[styles.patternPill, isHighlighted && styles.patternPillHighlighted]}>
          <Text style={styles.patternPillText} numberOfLines={1}>{pattern.name}</Text>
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

  const longPressGesture = Gesture.LongPress()
    .minDuration(400)
    .maxDistance(10)
    .onStart(() => {
      'worklet';
      if (isDraggingShared.value) return;
      runOnJS(onLongPress)();
    });

  const tapGesture = Gesture.Tap()
    .maxDuration(300)
    .maxDistance(8)
    .onEnd(() => {
      'worklet';
      runOnJS(onPress)();
    });

  const gesture = Gesture.Race(longPressGesture, tapGesture, panGesture);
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

const BottomCard = ({ selectedItem, onSelectItem, highlightedPill, onHighlightPill, onWorkerChange, onSkillDrop, onPatternDrop, draggedX, draggedY, isDraggingShared, onDragSkillChange, onDragWorkerChange, onDragPatternChange, highlightedListCell, onListCellSkillAdd, onListColumnWorkerAssign }) => {
  const insets = useSafeAreaInsets();
  const initialAnimatedStyle = useSlideUpAnimation();
  const { roles, refreshRoles } = useRoles();
  const { skills, refreshSkills } = useSkills();
  const { timeslots, refreshTimeslots } = useTimeslots();
  const { shifts, refreshShifts } = useShifts();
  const { workers, refreshWorkers } = useWorkers();
  const { patterns, refreshPatterns } = usePatterns();

  // Expanded/Collapsed state
  const [isExpanded, setIsExpanded] = useState(true);
  const translateY = useSharedValue(0);

  // Highlighted pattern state (tap = visual only)
  const [highlightedPatternId, setHighlightedPatternId] = useState(null);

  // Scroll area mode switcher (infinite loop: worker → pattern → shift → timeslot → skill → role)
  const [scrollMode, setScrollMode] = useState('worker');
  const cycleModeForward = () => {
    setScrollMode(prev => {
      const idx = SCROLL_MODES.indexOf(prev);
      return SCROLL_MODES[(idx + 1) % SCROLL_MODES.length];
    });
  };

  // Refresh data when component mounts
  useEffect(() => {
    refreshRoles();
    refreshSkills();
    refreshTimeslots();
    refreshShifts();
    refreshWorkers();
    refreshPatterns();
  }, []);

  // Animate collapsed card sliding up when switching to collapsed state
  useEffect(() => {
    if (!isExpanded && translateY.value > 0) {
      // Collapsed card slides up from bottom
      translateY.value = withSpring(0);
    }
  }, [isExpanded]);

  // Collapse gesture — ONLY applied to the drag handle strip at the top of the card.
  // By restricting it to the drag handle, we eliminate ALL conflicts with the ScrollView
  // and item gestures inside the card. The outer GestureDetector is GONE.
  const collapseGesture = Gesture.Pan()
    .activeOffsetY([10, 999]) // Activate on 10px+ DOWNWARD movement only
    .failOffsetX([-20, 20])   // Fail if horizontal (user wants to scroll, not collapse)
    .onUpdate((e) => {
      if (e.translationY > 0) {
        translateY.value = e.translationY;
      }
    })
    .onEnd((e) => {
      if (e.translationY > SWIPE_THRESHOLD) {
        translateY.value = withSpring(300, { damping: 20 }, (finished) => {
          if (finished) {
            runOnJS(setIsExpanded)(false);
          }
        });
      } else {
        translateY.value = withSpring(0);
      }
    });

  // Tap handler for collapsed state
  const handleCollapsedTap = () => {
    // First slide collapsed down
    translateY.value = withSpring(100, { damping: 20 }, (finished) => {
      if (finished) {
        // Switch to expanded state
        runOnJS(setIsExpanded)(true);
        // Expanded will start from translateY=100 and animate up to 0
        translateY.value = withSpring(0);
      }
    });
  };

  // Drag'n'drop callbacks (Reanimated 2 - direct shared value updates)
  // draggedSkillCurrent is a ref for fast access in onEnd (avoids closure issues)
  const draggedSkillCurrent = React.useRef(null);

  const handleDragStart = (skillId, x, y) => {
    // Look up the full skill object on JS thread (skillId is a primitive from worklet)
    const skill = skills.find(s => s.id === skillId);
    if (!skill) return;
    console.log('BottomCard: Drag start', skill.name, x, y);
    draggedSkillCurrent.current = skill;
    if (onDragSkillChange) onDragSkillChange(skill); // Triggers React re-render in App.js
    isDraggingShared.value = true;
  };

  const handleDragEnd = (x, y) => {
    const skill = draggedSkillCurrent.current;
    if (skill && onSkillDrop) {
      console.log('BottomCard: Calling onSkillDrop', skill.name, x, y);
      onSkillDrop(x, y, skill);
    }
    // Don't clear draggedSkill state here - React 18 batching would cancel the render
    // isDraggingShared = false (set in onFinalize) hides the overlay via opacity: 0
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
    // Select worker so calendar filters pills during drag (same as tap)
    onSelectItem({ type: 'worker', id: worker.id, name: worker.name, roles: worker.roles, color_slot: worker.color_slot, icon_slot: worker.icon_slot });
    if (onDragWorkerChange) onDragWorkerChange(worker);
    isDraggingShared.value = true;
  };

  const handleWorkerDragEnd = (x, y) => {
    const worker = draggedWorkerCurrent.current;
    if (worker && onSkillDrop) {
      console.log('BottomCard: Worker drop', worker.name, x, y);
      // Reuse onSkillDrop callback with type field so SkiaCalendarGrid can differentiate
      onSkillDrop(x, y, { type: 'worker', id: worker.id, name: worker.name, color_slot: worker.color_slot, icon_slot: worker.icon_slot });
    }
    isDraggingShared.value = false;
    draggedWorkerCurrent.current = null;
    if (onDragWorkerChange) onDragWorkerChange(null);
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
      // TOGGLE: If same worker is already assigned, remove it
      if (highlightedPill.workerId === worker.id) {
        await ScheduleDB.removeWorkerFromEntry(highlightedPill.entryId);

        // Keep pill highlighted but remove worker info
        onHighlightPill({
          ...highlightedPill,
          workerId: null,
          workerName: null,
          workerColorSlot: null,
          workerIconSlot: null
        });

        // Trigger schedule refresh
        if (onWorkerChange) {
          onWorkerChange();
        }
        return;
      }

      // Assign worker to the schedule entry
      await ScheduleDB.assignWorkerToEntry(highlightedPill.entryId, worker.id);

      // DON'T dehighlight - update highlightedPill with new worker info
      // This keeps pill highlighted and switches worker pulse
      onHighlightPill({
        ...highlightedPill,
        workerId: worker.id,
        workerName: worker.name,
        workerColorSlot: worker.color_slot,
        workerIconSlot: worker.icon_slot
      });

      // Trigger schedule refresh ONLY (no BottomCard remount, instant response)
      if (onWorkerChange) {
        onWorkerChange();
      }
    } catch (error) {
      console.error('Error assigning worker:', error);
    }
  };

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }],
    };
  });

  // Dead zone az Android navigációs csík miatt
  const deadZone = insets.bottom;

  // Drag handle magassága (paddingTop:8 + bar:4 + paddingBottom:4)
  const DRAG_HANDLE_HEIGHT = 16;

  // Single row content height: 48px circles + 10px top/bottom padding = 68px
  const SINGLE_ROW_CONTENT_HEIGHT = 68;

  // Switcher button width (permanent floating button on right)
  const SWITCHER_BUTTON_WIDTH = 56;

  // BottomCard teljes magassága = single row + dead zone + drag handle
  const totalHeight = SINGLE_ROW_CONTENT_HEIGHT + deadZone + DRAG_HANDLE_HEIGHT;

  // Expanded state: full BottomCard (single row + switcher button)
  // Architecture: NO outer GestureDetector wrapping the card.
  // The collapse gesture lives ONLY on the drag handle strip.
  if (isExpanded) {
    return (
      <Animated.View style={[styles.container, { height: totalHeight }, animatedStyle]}>
        {/* Drag handle — ONLY this strip responds to downward swipe for collapse */}
        <GestureDetector gesture={collapseGesture}>
          <View style={styles.dragHandleArea}>
            <View style={styles.dragHandleBar} />
          </View>
        </GestureDetector>

        {/* Single row: ScrollView (flex:1) + Switcher button (fixed right) */}
        <View style={[styles.singleRow, { height: SINGLE_ROW_CONTENT_HEIGHT }]}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEnabled={scrollMode !== 'worker' || workers.length > 6}
            contentContainerStyle={[
              styles.scrollContent,
              scrollMode === 'worker' && workers.length <= 6 && { justifyContent: 'flex-start', flexGrow: 1 }
            ]}
            style={styles.scrollArea}
          >
            {/* WORKER MODE */}
            {scrollMode === 'worker' && workers.map((worker) => {
              const isSelected = (selectedItem?.type === 'worker' && selectedItem?.id === worker.id) ||
                                 (highlightedPill?.workerId === worker.id);
              const hasHighlightedRole = highlightedPill
                ? (worker.roles?.some(r => r.id === highlightedPill.roleId) ?? false)
                : true;
              const workerOpacity = highlightedPill ? (hasHighlightedRole ? 1.0 : 0.5) : 1.0;
              return (
                <HighlightableWorkerItem
                  key={worker.id}
                  worker={worker}
                  isSelected={isSelected}
                  opacity={workerOpacity}
                  onPress={() => {
                    if (highlightedListCell?.type === 'header') {
                      if (onListColumnWorkerAssign) onListColumnWorkerAssign(highlightedListCell.colIndex, worker);
                      return;
                    }
                    if (highlightedPill) {
                      handleWorkerAssignment(worker);
                    } else {
                      if (isSelected) {
                        onSelectItem(null);
                      } else {
                        onHighlightPill(null);
                        onSelectItem({ type: 'worker', id: worker.id, name: worker.name, roles: worker.roles, color_slot: worker.color_slot, icon_slot: worker.icon_slot });
                      }
                    }
                  }}
                  onDragStart={handleWorkerDragStart}
                  onDragEnd={handleWorkerDragEnd}
                  draggedX={draggedX}
                  draggedY={draggedY}
                  isDraggingShared={isDraggingShared}
                />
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

            {/* SHIFT MODE */}
            {scrollMode === 'shift' && shifts.map((shift) => {
              const isSelected = selectedItem?.type === 'shift' && selectedItem?.id === shift.id;
              const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
              return (
                <HighlightableDraggablePill
                  key={shift.id}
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

            {/* TIMESLOT MODE */}
            {scrollMode === 'timeslot' && timeslots.map((ts) => {
              const isSelected = selectedItem?.type === 'timeslot' && selectedItem?.id === ts.id;
              const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
              return (
                <HighlightableDraggablePill
                  key={ts.id}
                  item={ts}
                  isSelected={isSelected}
                  isMultiAddMode={isMultiAddMode}
                  onPress={() => {
                    onHighlightPill(null);
                    if (isSelected) { onSelectItem(null); } else {
                      onSelectItem({ type: 'timeslot', id: ts.id, name: ts.name, color_slot: ts.color_slot, icon_slot: ts.icon_slot, multiAddMode: false });
                    }
                  }}
                  onLongPress={() => {
                    onHighlightPill(null);
                    onSelectItem({ type: 'timeslot', id: ts.id, name: ts.name, color_slot: ts.color_slot, icon_slot: ts.icon_slot, multiAddMode: true });
                  }}
                  onDragStart={(id, x, y) => handleItemDragStart(id, x, y, 'timeslot', timeslots)}
                  onDragEnd={handleItemDragEnd}
                  draggedX={draggedX}
                  draggedY={draggedY}
                  isDraggingShared={isDraggingShared}
                />
              );
            })}

            {/* SKILL MODE */}
            {scrollMode === 'skill' && skills.map((skill) => {
              const isSelected = selectedItem?.type === 'skill' && selectedItem?.id === skill.id;
              const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
              return (
                <HighlightableSkillItem
                  key={skill.id}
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

            {/* ROLE MODE */}
            {scrollMode === 'role' && roles.map((role) => {
              const isSelected = selectedItem?.type === 'role' && selectedItem?.id === role.id;
              const isMultiAddMode = isSelected && selectedItem?.multiAddMode === true;
              return (
                <HighlightableDraggablePill
                  key={role.id}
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
          </ScrollView>

          {/* Switcher button — permanent, right side, moves with card */}
          <TouchableOpacity
            style={[styles.switcherButton, { width: SWITCHER_BUTTON_WIDTH, height: SINGLE_ROW_CONTENT_HEIGHT }]}
            onPress={cycleModeForward}
            activeOpacity={0.7}
          >
            <Ionicons name={MODE_CONFIG[scrollMode].icon} size={20} color={COLORS.text} />
            <Text style={styles.switcherLabel}>{MODE_CONFIG[scrollMode].label}</Text>
          </TouchableOpacity>
        </View>
        {/* Dead zone spacer — keeps content above Android nav bar */}
        {deadZone > 0 && <View style={{ height: deadZone }} />}
      </Animated.View>
    );
  }

  // Collapsed state: small clock widget (tapable)
  return (
    <TouchableOpacity onPress={handleCollapsedTap} activeOpacity={0.7}>
      <Animated.View style={[styles.collapsedContainer, { marginBottom: -deadZone }, animatedStyle]}>
        <View style={styles.clockWidget}>
          <Ionicons name="time-outline" size={40} color={COLORS.text} />
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    // iOS: shadow felfelé
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    // Világosszürke border (tetején, bal és jobb oldalon)
    borderWidth: 1,
    borderBottomWidth: 0, // Alsó border eltávolítása
    borderColor: '#DDDDDD',
    // Lekerekített felső sarkok
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  dragHandleArea: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  dragHandleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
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
  switcherButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  switcherLabel: {
    fontSize: 8,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 3,
    textAlign: 'center',
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 8,
  },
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
    backgroundColor: 'rgba(255, 200, 0, 0.3)', // Yellow tint for multi-add mode
    borderRadius: 16,
    zIndex: 1,
  },
  workerItem: {
    marginHorizontal: 6,
  },
  workerCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  collapsedContainer: {
    position: 'absolute',
    bottom: 0, // Tökéletesen a képernyő alján
    left: '50%',
    marginLeft: -60, // 120px / 2 = 60px (horizontális középre igazítás)
  },
  clockWidget: {
    width: 120, // 60 * 2
    height: 50, // 60 - 10
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  patternItem: {
    marginHorizontal: 4,
  },
  patternPill: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#CCCCCC',
  },
  patternPillHighlighted: {
    borderColor: COLORS.secondary,
    borderWidth: 2,
  },
  patternPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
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
});

export default BottomCard;
