import React from 'react';
import { StatusBar, View, StyleSheet, Text, TouchableOpacity, Alert, Image } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withDelay, runOnJS } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { getColorForSlot, getIconForSlot } from './src/utils/slotManager';
import { Ionicons } from '@expo/vector-icons';
import HeaderCard from './src/components/HeaderCard';
import BottomCard from './src/components/BottomCard';
import MainScreen from './src/screens/MainScreen';
import WorkersMenu from './src/screens/WorkersMenu';
import SkillsMenu from './src/screens/SkillsMenu';
import PatternsMenu from './src/screens/PatternsMenu';
import RolesMenu from './src/screens/RolesMenu';
import ShiftMenu from './src/screens/ShiftMenu';
import ConsoleViewer from './src/screens/ConsoleViewer';
import AutoAssignScreen from './src/screens/AutoAssignScreen';
import AutomationRulesScreen from './src/screens/AutomationRulesScreen';
import StatisticsScreen from './src/screens/StatisticsScreen';
import DayBreakdownModal from './src/screens/DayBreakdownModal';
// Modals
import AddNewWorkerModal from './src/modals/AddNewWorkerModal';
import EditWorkerModal from './src/modals/EditWorkerModal';
import AddNewSkillModal from './src/modals/AddNewSkillModal';
import EditSkillModal from './src/modals/EditSkillModal';
import AddNewPatternModal from './src/modals/AddNewPatternModal';
import EditPatternModal from './src/modals/EditPatternModal';
import AddNewRoleModal from './src/modals/AddNewRoleModal';
import EditRoleModal from './src/modals/EditRoleModal';
import AddNewShiftModal from './src/modals/AddNewShiftModal';
import EditShiftModal from './src/modals/EditShiftModal';
import AddRuleModal from './src/modals/AddRuleModal';
// Database
import { initDatabase } from './src/database/initDB';
import { ScheduleDB } from './src/database/ScheduleDB';
import { ListColumnDB } from './src/database/ListColumnDB';
import { WorkerAvailabilityDB } from './src/database/WorkerAvailabilityDB';
// Initialize console capture
import './src/utils/consoleCapture';

export default function App() {
  const [selectorExpanded, setSelectorExpanded] = React.useState(true);

  const [currentScreen, setCurrentScreen] = React.useState('MainScreen');
  const [currentModal, setCurrentModal] = React.useState(null);
  const [modalParams, setModalParams] = React.useState({});
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [selectedItem, setSelectedItem] = React.useState(null); // { type: 'skill'/'worker', id: '...', name: '...' }
  const [highlightedPill, setHighlightedPill] = React.useState(null); // { entryId, roleId, roleName, roleColorSlot, x, y }
  const [workerHours, setWorkerHours] = React.useState(null); // e.g. "40 h" for selected worker's monthly hours
  const [dbInitialized, setDbInitialized] = React.useState(false);

  // View mode: 'calendar' | 'list' | 'event'
  const [viewMode, setViewMode] = React.useState('calendar');
  // Calendar sub-mode: 'shift' | 'worker' | 'event'
  const [calendarMode, setCalendarMode] = React.useState('shift');
  // List mode: 5 worker column slots (null = empty)
  // List mode: 8 worker column slots (null = empty), 4 visible at a time with horizontal scroll
  const [listWorkerColumns, setListWorkerColumns] = React.useState(Array(8).fill(null));
  // List mode: highlighted cell { type: 'header'|'cell', colIndex, dayNum?, dateStr?, workerId? }
  const [highlightedListCell, setHighlightedListCell] = React.useState(null);

  // Day breakdown modal state
  const [dayBreakdownDate, setDayBreakdownDate] = React.useState(null);
  const [layoutRefreshKey, setLayoutRefreshKey] = React.useState(0);
  const handleDayLongPress = React.useCallback((dateStr) => {
    setDayBreakdownDate(dateStr);
  }, []);

  // Ref to MainScreen's schedule refresh function (to avoid BottomCard remount)
  const scheduleRefreshRef = React.useRef(null);

  // Ref to MainScreen's clearMonth function (used by FAB trash button)
  const clearMonthRef = React.useRef(null);

  // Ref to MainScreen's applyPattern function (set from MainScreen via prop)
  const applyPatternRef = React.useRef(null);

  // Pattern drag state
  const [draggedPattern, setDraggedPattern] = React.useState(null);

  // Shared calendar scroll position — owned here so BottomCard can drive it during drag
  const calendarScrollY = useSharedValue(0);

  // navOffsetSV: drives BottomCard's nav bar slide animation
  const navOffsetSV = useSharedValue(0);
  // microProgressSV: 0=normal, 1=fully micro — drives Skia cell height animation (UI thread)
  const microProgressSV = useSharedValue(0);

  // Drag'n'drop with Reanimated 2 (overkill performance)
  const draggedX = useSharedValue(0);
  const draggedY = useSharedValue(0);
  const isDraggingShared = useSharedValue(false);
  const [draggedSkill, setDraggedSkill] = React.useState(null); // State triggers re-render for visual update
  const [draggedWorker, setDraggedWorker] = React.useState(null); // Worker being dragged

  // List view drag-and-drop
  const listDragX = useSharedValue(0);
  const listDragY = useSharedValue(0);
  const isListDragging = useSharedValue(false);
  const [draggedListEntry, setDraggedListEntry] = React.useState(null);

  // Availability circle drag-and-drop
  const availDragX = useSharedValue(0);
  const availDragY = useSharedValue(0);
  const isAvailDragging = useSharedValue(false);
  const [draggedAvailability, setDraggedAvailability] = React.useState(null); // { type, color }
  const animatedAvailDragStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: availDragX.value - 20 },
      { translateY: availDragY.value - 20 },
    ],
    opacity: isAvailDragging.value ? 0.88 : 0,
  }));

  // Worker availability map for calendar tinting — { [dateStr]: 'vacation'|'dayoff'|'preferred' }
  const [workerAvailabilityMap, setWorkerAvailabilityMap] = React.useState({}); // { roleName, roleColor }

  // Animated style for dragged pill (smooth 60fps)
  const animatedDragStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: draggedX.value - 40 },
      { translateY: draggedY.value - 10 }
    ],
    opacity: isDraggingShared.value ? 0.9 : 0
  }));

  // Animated style for list drag pill
  const listDragAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: listDragX.value - 40 },
      { translateY: listDragY.value - 15 },
    ],
    opacity: isListDragging.value ? 0.92 : 0,
  }));

  // ── Splash screen ──
  const [splashHidden, setSplashHidden] = React.useState(false);
  const [menusReady, setMenusReady] = React.useState(false);
  const splashOpacitySV  = useSharedValue(1);
  const splashProgressSV = useSharedValue(0);
  const splashOverlayStyle = useAnimatedStyle(() => ({ opacity: splashOpacitySV.value }));
  const splashBarStyle     = useAnimatedStyle(() => ({ width: splashProgressSV.value * 220 }));

  // Phase 1: animate to 75% while waiting for DB + UI components
  React.useEffect(() => {
    splashProgressSV.value = withTiming(0.75, { duration: 1200 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Phase 2: advance to 92% when DB is ready
  React.useEffect(() => {
    if (!dbInitialized) return;
    splashProgressSV.value = withTiming(0.92, { duration: 300 });
  }, [dbInitialized]); // eslint-disable-line react-hooks/exhaustive-deps

  // Phase 3: complete + fade out once BOTH DB and UI menus are ready
  React.useEffect(() => {
    if (!dbInitialized || !menusReady) return;
    splashProgressSV.value = withTiming(1.0, { duration: 220 }, () => {
      'worklet';
      splashOpacitySV.value = withDelay(300, withTiming(0, { duration: 450 }, (done) => {
        'worklet';
        if (done) runOnJS(setSplashHidden)(true);
      }));
    });
  }, [dbInitialized, menusReady]); // eslint-disable-line react-hooks/exhaustive-deps

  // Initialize database on app start (once)
  React.useEffect(() => {
    const init = async () => {
      try {
        const dbInstance = await initDatabase();
        console.log('Database initialized:', dbInstance ? 'SUCCESS' : 'FAILED');
        // Restore list column assignments from DB (full worker objects via JOIN)
        try {
          const saved = await ListColumnDB.loadColumns(8);
          setListWorkerColumns(saved);
        } catch (lcErr) {
          console.warn('Could not load list columns:', lcErr);
        }
        setDbInitialized(true);
      } catch (error) {
        console.error('Database initialization error:', error);
        alert('Database init failed: ' + error.message);
      }
    };
    init();
  }, []);

  // currentModal ref: goBack useCallback stale closure nélkül olvashatja
  const currentModalRef = React.useRef(currentModal);
  currentModalRef.current = currentModal;

  // navigate + goBack: useCallback → mindig ugyanaz az objektum → menu screen-ek nem re-renderelnek
  const navigate = React.useCallback((screenName, params = {}) => {
    if (screenName.includes('Modal')) {
      setCurrentModal(screenName);
      setModalParams(params);
    } else {
      setCurrentScreen(screenName);
    }
  }, []); // setters stable

  const goBack = React.useCallback(() => {
    if (currentModalRef.current) {
      setCurrentModal(null);
      setModalParams({});
      setRefreshKey(prev => prev + 1);
    } else {
      setCurrentScreen('MainScreen');
    }
  }, []); // ref-ből olvassa currentModal-t, nincs dep

  // Navigation object: mindig ugyanaz a referencia → React.memo menu screen-ek nem re-renderelnek
  const navigation = React.useMemo(() => ({ navigate, goBack }), [navigate, goBack]);

  // Clear selected worker when data changes (modals close) to avoid stale skills list
  React.useEffect(() => {
    if (refreshKey > 0 && selectedItem?.type === 'worker') {
      setSelectedItem(null);
    }
  }, [refreshKey]);

  // Remove worker from highlighted pill (called from HeaderCard X button)
  const handleRemoveWorker = async () => {
    if (!highlightedPill || !highlightedPill.workerId) return;

    try {
      await ScheduleDB.removeWorkerFromEntry(highlightedPill.entryId);

      // Keep pill highlighted but remove worker info
      setHighlightedPill({
        ...highlightedPill,
        workerId: null,
        workerName: null,
        workerColorSlot: null,
        workerIconSlot: null
      });

      // Trigger schedule refresh
      if (scheduleRefreshRef.current) {
        scheduleRefreshRef.current();
      }
    } catch (error) {
      console.error('Error removing worker from HeaderCard:', error);
    }
  };

  // Close highlighted pill (called from HeaderCard skill pill X button)
  const handleCloseHighlight = () => {
    setHighlightedPill(null);
    // Also clear selectedItem if it's a skill (mutual exclusion)
    if (selectedItem?.type === 'skill') {
      setSelectedItem(null);
    }
  };

  // Switch view mode — clear conflicting highlight states and reset calendar scroll
  const handleViewModeChange = React.useCallback((mode) => {
    setViewMode(mode);
    calendarScrollY.value = 0; // Reset scroll so modes don't carry each other's position
    if (mode === 'list') {
      setHighlightedPill(null);
      setSelectedItem(null);
    } else {
      setHighlightedListCell(null);
    }
  }, [calendarScrollY]);

  // List mode: assign worker to a column
  const handleListColumnWorkerAssign = (colIndex, worker) => {
    setListWorkerColumns(prev => {
      // Worker already assigned to any column → keep existing, don't move
      if (worker && prev.some((w, i) => i !== colIndex && w?.id === worker.id)) return prev;
      const next = [...prev];
      next[colIndex] = worker ? {
        id: worker.id,
        name: worker.name,
        color_slot: worker.color_slot,
        icon_slot: worker.icon_slot ?? null,
        photo_uri: worker.photo_uri || null,
      } : null;
      // Persist to DB (fire-and-forget)
      ListColumnDB.saveColumn(colIndex, worker ? worker.id : null).catch(e =>
        console.warn('listColumn save error:', e)
      );
      return next;
    });
    setHighlightedListCell(null);
    setSelectedItem(null);
  };

  // List view drop ref — SkiaListView exposes its column-assignment handler via this ref
  const listWorkerDropRef = React.useRef(null);

  // List mode: add a skill to a highlighted cell
  const handleListCellSkillAdd = async (dateStr, workerId, skillId) => {
    try {
      await ScheduleDB.addSkillEntries(dateStr, skillId);
      if (scheduleRefreshRef.current) scheduleRefreshRef.current();
    } catch (error) {
      console.error('Error adding skill to list cell:', error);
    }
  };

  // Auto-assign: if worker selected AND list header cell highlighted → assign immediately
  React.useEffect(() => {
    if (
      viewMode === 'list' &&
      highlightedListCell?.type === 'header' &&
      selectedItem?.type === 'worker'
    ) {
      handleListColumnWorkerAssign(highlightedListCell.colIndex, selectedItem);
    }
  }, [viewMode, highlightedListCell, selectedItem]);

  // Load availability when selected worker changes
  React.useEffect(() => {
    if (selectedItem?.type === 'worker') {
      WorkerAvailabilityDB.getWorkerAvailability(selectedItem.id, '2020-01-01', '2030-12-31')
        .then(setWorkerAvailabilityMap)
        .catch(() => setWorkerAvailabilityMap({}));
    } else {
      setWorkerAvailabilityMap({});
    }
  }, [selectedItem?.id, selectedItem?.type]);

  const handleAvailabilityDrop = async (dateStr, availType) => {
    if (!selectedItem || selectedItem.type !== 'worker') return;
    try {
      await WorkerAvailabilityDB.toggleAvailability(selectedItem.id, dateStr, availType);
      const map = await WorkerAvailabilityDB.getWorkerAvailability(selectedItem.id, '2020-01-01', '2030-12-31');
      setWorkerAvailabilityMap(map);
    } catch (e) {
      console.error('Error toggling availability:', e);
    }
  };

  // Ref to store onSkillDrop callback from MainScreen
  const onSkillDropRef = React.useRef(null);

  const handleModeChange = React.useCallback((mode) => {
    if (mode === 'list') {
      handleViewModeChange('list');
    } else {
      if (viewMode === 'list') handleViewModeChange('calendar');
      setCalendarMode(mode);
    }
  }, [handleViewModeChange, viewMode]);

  const modeStrip = React.useMemo(() => ({
    modes: ['Shift', 'List', 'Kanban', 'Worker', 'Event'],
    activeMode: viewMode === 'list' ? 'list' : calendarMode,
    onModeChange: handleModeChange,
  }), [viewMode, calendarMode, handleModeChange]);

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <View style={styles.appContainer}>
          {/* Layer 1 (bottom): Main Screen - always visible */}
          <MainScreen
            navigation={navigation}
            selectedItem={selectedItem}
            refreshKey={refreshKey}
            highlightedPill={highlightedPill}
            onHighlightPill={setHighlightedPill}
            onSelectItem={setSelectedItem}
            scheduleRefreshRef={scheduleRefreshRef}
            clearMonthRef={clearMonthRef}
            onSkillDropRef={onSkillDropRef}
            applyPatternRef={applyPatternRef}
            onWorkerHoursChange={setWorkerHours}
            viewMode={viewMode}
            listWorkerColumns={listWorkerColumns}
            highlightedListCell={highlightedListCell}
            onHighlightListCell={setHighlightedListCell}
            isExpanded={selectorExpanded === true}
            isMicro={selectorExpanded === 'micro'}
            calendarScrollY={calendarScrollY}
            microProgressSV={microProgressSV}
            listDragX={listDragX}
            listDragY={listDragY}
            isListDragging={isListDragging}
            onListDragStart={setDraggedListEntry}
            onListDragEnd={() => setDraggedListEntry(null)}
            onRefreshEntries={() => scheduleRefreshRef.current?.()}
            listWorkerDropRef={listWorkerDropRef}
            onListColumnWorkerAssign={handleListColumnWorkerAssign}
            availabilityMap={workerAvailabilityMap}
            onAvailabilityDrop={handleAvailabilityDrop}
            onDayLongPress={handleDayLongPress}
            calendarMode={calendarMode}
            layoutRefreshKey={layoutRefreshKey}
          />

          {/* Layer 2 (middle): HeaderCard - visible only on MainScreen */}
          {currentScreen === 'MainScreen' && (
            <HeaderCard
              navigation={navigation}
              selectedItemName={null}
              leftText={highlightedPill?.roleName || null}
              centerText={highlightedPill?.workerName || null}
              skillColorSlot={highlightedPill?.roleColorSlot || null}
              skillIconSlot={highlightedPill?.roleIconSlot || null}
              workerColorSlot={highlightedPill?.workerColorSlot}
              workerIconSlot={highlightedPill?.workerIconSlot}
              workerHoursText={null}
              onRemoveWorker={handleRemoveWorker}
              onCloseHighlight={handleCloseHighlight}
              onClearMonth={() => {
                Alert.alert(
                  'Hónap törlése',
                  'Biztosan törlöd az összes bejegyzést ebből a hónapból?',
                  [
                    { text: 'Mégsem', style: 'cancel' },
                    { text: 'Törlés', style: 'destructive', onPress: () => clearMonthRef.current?.() },
                  ]
                );
              }}
              onAutoAssign={() => navigation.navigate('AutoAssignScreen')}
              onAutomation={() => navigation.navigate('AutomationRules')}
              onStatistics={() => navigation.navigate('Statistics')}
              modeStrip={modeStrip}
            />
          )}

          {/* Layer 2.3: Day Breakdown Modal — below BottomCard so BottomCard covers the bottom */}
          {dayBreakdownDate && (
            <DayBreakdownModal
              dateStr={dayBreakdownDate}
              onClose={() => { setDayBreakdownDate(null); setLayoutRefreshKey(k => k + 1); }}
              onWorkerChange={() => scheduleRefreshRef.current?.()}
            />
          )}

          {/* Layer 2.5: BottomCard - always rendered so it persists when navigating to menu screens */}
          <BottomCard
            navigation={navigation}
            refreshKey={refreshKey}
            selectedItem={selectedItem}
            onSelectItem={setSelectedItem}
            highlightedPill={highlightedPill}
            onHighlightPill={setHighlightedPill}
            onWorkerChange={() => scheduleRefreshRef.current?.()}
            draggedX={draggedX}
            draggedY={draggedY}
            isDraggingShared={isDraggingShared}
            onDragSkillChange={setDraggedSkill}
            onDragWorkerChange={setDraggedWorker}
            onDragPatternChange={setDraggedPattern}
            onSkillDrop={(x, y, item) => {
              // Worker drop in list mode → assign to column header
              if (viewMode === 'list' && item.type === 'worker') {
                if (listWorkerDropRef.current) listWorkerDropRef.current(item, x);
                return;
              }
              if (onSkillDropRef.current) onSkillDropRef.current(x, y, item);
            }}
            onPatternDrop={(x, y, pattern) => {
              if (applyPatternRef.current) {
                applyPatternRef.current(pattern);
              }
              setDraggedPattern(null);
            }}
            highlightedListCell={highlightedListCell}
            onListCellSkillAdd={handleListCellSkillAdd}
            onListColumnWorkerAssign={handleListColumnWorkerAssign}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onExpandedChange={setSelectorExpanded}
            calendarScrollY={calendarScrollY}
            navOffsetSV={navOffsetSV}
            microProgressSV={microProgressSV}
            onFABPress={() => navigation.navigate('AutoAssignScreen')}
            availDragX={availDragX}
            availDragY={availDragY}
            isAvailDragging={isAvailDragging}
            onAvailabilityDragStart={(availType) => {
              const color = availType === 'vacation' ? '#FF3B30' : availType === 'dayoff' ? '#FFCC00' : '#34C759';
              setDraggedAvailability({ type: availType, color });
            }}
            onAvailabilityDragEnd={() => setDraggedAvailability(null)}
            onMenusReady={() => setMenusReady(true)}
          />

          {/* Layer 3 (top): Menu Screens - conditionally rendered */}
          {currentScreen === 'WorkersMenu' && (
            <WorkersMenu key={`workers-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'SkillsMenu' && (
            <SkillsMenu key={`skills-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'PatternsMenu' && (
            <PatternsMenu key={`patterns-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'RolesMenu' && (
            <RolesMenu key={`roles-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'ShiftMenu' && (
            <ShiftMenu key={`shifts-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'ConsoleViewer' && (
            <ConsoleViewer navigation={navigation} />
          )}
          {currentScreen === 'AutoAssignScreen' && (
            <AutoAssignScreen navigation={navigation} scheduleRefreshRef={scheduleRefreshRef} />
          )}
          {currentScreen === 'AutomationRules' && (
            <AutomationRulesScreen key={`automation-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'Statistics' && (
            <StatisticsScreen key={`stats-${refreshKey}`} navigation={navigation} />
          )}

          {/* Layer 4 (modals): Modal overlays */}
          {/* AddNewWorkerModal: pre-mounted (always in tree), visible prop váltja opacity+pointerEvents.
              Megnyitás/bezárás = nincs native view create/destroy → nincs bridge lag. */}
          <AddNewWorkerModal
            navigation={navigation}
            route={{ params: {} }}
            visible={currentModal === 'AddNewWorkerModal'}
            onClose={() => {
              setCurrentModal(null);
              setModalParams({});
            }}
            onWorkerCreated={() => {
              setCurrentModal(null);
              setModalParams({});
              setRefreshKey(prev => prev + 1);
            }}
          />
          {currentModal === 'EditWorkerModal' && (
            <EditWorkerModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddNewSkillModal' && (
            <AddNewSkillModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditSkillModal' && (
            <EditSkillModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddNewPatternModal' && (
            <AddNewPatternModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditPatternModal' && (
            <EditPatternModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddNewRoleModal' && (
            <AddNewRoleModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditRoleModal' && (
            <EditRoleModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddNewShiftModal' && (
            <AddNewShiftModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditShiftModal' && (
            <EditShiftModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddRuleModal' && (
            <AddRuleModal navigation={navigation} route={{ params: modalParams }} />
          )}

          {/* Layer 5 (drag overlay): Dragged skill pill, worker circle, or pattern pill (Reanimated 2 - smooth 60fps)
              Always rendered - opacity 0 when not dragging (hides shadow too via elevation: 0) */}
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: 0,
                top: 0,
                zIndex: 10000,
                elevation: 100, // Android: elevation overrides zIndex, must be high
                pointerEvents: 'none',
              },
              animatedDragStyle
            ]}
          >
            {draggedWorker ? (
              // Worker drag: show photo if available, otherwise colored circle with icon
              draggedWorker.photo_uri ? (
                // Wrap in View — Image doesn't support elevation/shadow on Android
                <View style={{
                  width: 48, height: 48, borderRadius: 24,
                  shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3, shadowRadius: 8, elevation: 8,
                }}>
                  <Image source={{ uri: draggedWorker.photo_uri }} style={{ width: 48, height: 48, borderRadius: 24 }} />
                </View>
              ) : (
                <View style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: getColorForSlot(draggedWorker.color_slot),
                  justifyContent: 'center',
                  alignItems: 'center',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 8,
                }}>
                  <Ionicons name={getIconForSlot(draggedWorker.icon_slot).iconName} size={24} color="#FFF" />
                </View>
              )
            ) : draggedPattern ? (
              // Pattern drag: show white pill
              <View style={{
                backgroundColor: '#FFFFFF',
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: '#CCCCCC',
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
                elevation: 8,
              }}>
                <Text style={{ color: '#333', fontSize: 13, fontWeight: '600' }}>
                  {draggedPattern.name}
                </Text>
              </View>
            ) : (
              // Skill drag: show colored pill
              <View style={{
                backgroundColor: draggedSkill ? getColorForSlot(draggedSkill.color_slot) : 'transparent',
                paddingHorizontal: 16,
                paddingVertical: 8,
                borderRadius: 16,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: draggedSkill ? 0.3 : 0,
                shadowRadius: 8,
                elevation: draggedSkill ? 8 : 0,
              }}>
                <Text style={{ color: '#FFF', fontSize: 13, fontWeight: '600' }}>
                  {draggedSkill?.name || ''}
                </Text>
              </View>
            )}
          </Animated.View>
          {/* Availability circle drag ghost */}
          <Animated.View
            style={[
              { position: 'absolute', left: 0, top: 0, zIndex: 10002, elevation: 102, pointerEvents: 'none' },
              animatedAvailDragStyle,
            ]}
            pointerEvents="none"
          >
            <View style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: draggedAvailability?.color || 'transparent',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: draggedAvailability ? 0.3 : 0,
              shadowRadius: 8,
              elevation: draggedAvailability ? 8 : 0,
            }} />
          </Animated.View>

          {/* List drag overlay: always rendered, opacity driven by SharedValue for zero-lag */}
          <Animated.View
            style={[
              { position: 'absolute', left: 0, top: 0, zIndex: 10001, elevation: 101, pointerEvents: 'none' },
              listDragAnimStyle,
            ]}
            pointerEvents="none"
          >
            <View style={{
              backgroundColor: draggedListEntry?.roleColor || 'transparent',
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 14,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: draggedListEntry ? 0.3 : 0,
              shadowRadius: 8,
              elevation: draggedListEntry ? 8 : 0,
            }}>
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '600' }}>
                {draggedListEntry?.roleName || ''}
              </Text>
            </View>
          </Animated.View>
        </View>

        {/* ── SPLASH OVERLAY — sits on top of everything, fades out after DB init ── */}
        {!splashHidden && (
          <Animated.View
            style={[{
              position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: '#FFFFFF',
              justifyContent: 'center', alignItems: 'center',
              zIndex: 99999, elevation: 9999,
            }, splashOverlayStyle]}
            pointerEvents="none"
          >
            <Image
              source={{ uri: 'file:///storage/emulated/0/schedee/schedee3.png' }}
              style={{ width: 340, height: 340, resizeMode: 'contain' }}
            />
            {/* Gradient progress bar */}
            <View style={{
              marginTop: 24, width: 220, height: 5,
              backgroundColor: '#E8E8E8', borderRadius: 3,
            }}>
              <Animated.View style={[{ height: 5, borderRadius: 3, overflow: 'hidden' }, splashBarStyle]}>
                <LinearGradient
                  colors={['#2ECDC4', '#29ABE2']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{ width: 220, height: 5 }}
                />
              </Animated.View>
            </View>
          </Animated.View>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  appContainer: {
    flex: 1,
  },
});
