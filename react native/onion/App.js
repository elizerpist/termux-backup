import React from 'react';
import { StatusBar, View, StyleSheet, Text, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useSharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { getColorForSlot, getIconForSlot } from './src/utils/slotManager';
import { Ionicons } from '@expo/vector-icons';
import HeaderCard from './src/components/HeaderCard';
import BottomCard from './src/components/BottomCard';
import MainScreen from './src/screens/MainScreen';
import WorkersMenu from './src/screens/WorkersMenu';
import SkillsMenu from './src/screens/SkillsMenu';
import PatternsMenu from './src/screens/PatternsMenu';
import RolesMenu from './src/screens/RolesMenu';
import TimeslotMenu from './src/screens/TimeslotMenu';
import ShiftMenu from './src/screens/ShiftMenu';
import ConsoleViewer from './src/screens/ConsoleViewer';
// Modals
import AddNewWorkerModal from './src/modals/AddNewWorkerModal';
import EditWorkerModal from './src/modals/EditWorkerModal';
import AddNewSkillModal from './src/modals/AddNewSkillModal';
import EditSkillModal from './src/modals/EditSkillModal';
import AddNewPatternModal from './src/modals/AddNewPatternModal';
import EditPatternModal from './src/modals/EditPatternModal';
import AddNewRoleModal from './src/modals/AddNewRoleModal';
import EditRoleModal from './src/modals/EditRoleModal';
import AddNewTimeslotModal from './src/modals/AddNewTimeslotModal';
import EditTimeslotModal from './src/modals/EditTimeslotModal';
import AddNewShiftModal from './src/modals/AddNewShiftModal';
import EditShiftModal from './src/modals/EditShiftModal';
// Database
import { initDatabase } from './src/database/initDB';
import { ScheduleDB } from './src/database/ScheduleDB';
// Initialize console capture
import './src/utils/consoleCapture';

export default function App() {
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
  // List mode: 8 worker column slots (null = empty), 4 visible at a time with horizontal scroll
  const [listWorkerColumns, setListWorkerColumns] = React.useState(Array(8).fill(null));
  // List mode: highlighted cell { type: 'header'|'cell', colIndex, dayNum?, dateStr?, workerId? }
  const [highlightedListCell, setHighlightedListCell] = React.useState(null);

  // Ref to MainScreen's schedule refresh function (to avoid BottomCard remount)
  const scheduleRefreshRef = React.useRef(null);

  // Ref to MainScreen's clearMonth function (used by FAB trash button)
  const clearMonthRef = React.useRef(null);

  // Ref to MainScreen's applyPattern function (set from MainScreen via prop)
  const applyPatternRef = React.useRef(null);

  // Pattern drag state
  const [draggedPattern, setDraggedPattern] = React.useState(null);

  // Drag'n'drop with Reanimated 2 (overkill performance)
  const draggedX = useSharedValue(0);
  const draggedY = useSharedValue(0);
  const isDraggingShared = useSharedValue(false);
  const [draggedSkill, setDraggedSkill] = React.useState(null); // State triggers re-render for visual update
  const [draggedWorker, setDraggedWorker] = React.useState(null); // Worker being dragged

  // Animated style for dragged pill (smooth 60fps)
  const animatedDragStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: draggedX.value - 40 },
      { translateY: draggedY.value - 10 }
    ],
    opacity: isDraggingShared.value ? 0.9 : 0
  }));

  // Initialize database on app start (once)
  React.useEffect(() => {
    const init = async () => {
      try {
        const dbInstance = await initDatabase();
        console.log('Database initialized:', dbInstance ? 'SUCCESS' : 'FAILED');
        setDbInitialized(true);
      } catch (error) {
        console.error('Database initialization error:', error);
        alert('Database init failed: ' + error.message);
      }
    };
    init();
  }, []);

  // Navigation object for manual navigation
  const navigation = {
    navigate: (screenName, params = {}) => {
      // Check if it's a modal
      if (screenName.includes('Modal')) {
        setCurrentModal(screenName);
        setModalParams(params);
      } else {
        setCurrentScreen(screenName);
      }
    },
    goBack: () => {
      if (currentModal) {
        setCurrentModal(null);
        setModalParams({});
        // Force refresh of the current screen by changing key
        setRefreshKey(prev => prev + 1);
      } else {
        setCurrentScreen('MainScreen');
      }
    },
  };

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

  // Switch view mode — clear conflicting highlight states
  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    if (mode === 'list') {
      setHighlightedPill(null);
      setSelectedItem(null);
    } else {
      setHighlightedListCell(null);
    }
  };

  // List mode: assign worker to a column
  const handleListColumnWorkerAssign = (colIndex, worker) => {
    setListWorkerColumns(prev => {
      const next = [...prev];
      next[colIndex] = { id: worker.id, name: worker.name, color_slot: worker.color_slot };
      return next;
    });
    setHighlightedListCell(null);
    setSelectedItem(null);
  };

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

  // Ref to store onSkillDrop callback from MainScreen
  const onSkillDropRef = React.useRef(null);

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
          />

          {/* Layer 2 (middle): HeaderCard - visible only on MainScreen */}
          {currentScreen === 'MainScreen' && (
            <HeaderCard
              navigation={navigation}
              selectedItemName={selectedItem?.type === 'worker' ? selectedItem.name : null}
              leftText={highlightedPill?.roleName || (selectedItem?.type === 'skill' ? selectedItem.name : selectedItem?.name || null)}
              centerText={highlightedPill?.workerName}
              skillColorSlot={highlightedPill?.roleColorSlot || selectedItem?.colorSlot || selectedItem?.color_slot || null}
              skillIconSlot={highlightedPill?.roleIconSlot || selectedItem?.iconSlot || selectedItem?.icon_slot || null}
              workerColorSlot={highlightedPill?.workerColorSlot}
              workerIconSlot={highlightedPill?.workerIconSlot}
              workerHoursText={selectedItem?.type === 'worker' ? workerHours : null}
              onRemoveWorker={handleRemoveWorker}
              onCloseHighlight={handleCloseHighlight}
              viewMode={viewMode}
              onViewModeChange={handleViewModeChange}
            />
          )}

          {/* Layer 2.3: FAB trash button - above canvas, below BottomCard */}
          {currentScreen === 'MainScreen' && (
            <TouchableOpacity
              style={styles.fab}
              onPress={() => {
                Alert.alert(
                  'Hónap törlése',
                  'Biztosan törlöd az összes bejegyzést ebből a hónapból?',
                  [
                    { text: 'Mégsem', style: 'cancel' },
                    { text: 'Törlés', style: 'destructive', onPress: () => clearMonthRef.current?.() },
                  ]
                );
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
            </TouchableOpacity>
          )}

          {/* Layer 2.5: BottomCard - visible only on MainScreen, rendered after HeaderCard */}
          {currentScreen === 'MainScreen' && (
            <BottomCard
              key={`bottom-${refreshKey}`}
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
              onSkillDrop={(x, y, skill) => {
                if (onSkillDropRef.current) {
                  onSkillDropRef.current(x, y, skill);
                }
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
            />
          )}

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
          {currentScreen === 'TimeslotMenu' && (
            <TimeslotMenu key={`timeslots-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'ShiftMenu' && (
            <ShiftMenu key={`shifts-${refreshKey}`} navigation={navigation} />
          )}
          {currentScreen === 'ConsoleViewer' && (
            <ConsoleViewer navigation={navigation} />
          )}

          {/* Layer 4 (modals): Modal overlays */}
          {currentModal === 'AddNewWorkerModal' && (
            <AddNewWorkerModal navigation={navigation} route={{ params: {} }} />
          )}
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
          {currentModal === 'AddNewTimeslotModal' && (
            <AddNewTimeslotModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditTimeslotModal' && (
            <EditTimeslotModal navigation={navigation} route={{ params: modalParams }} />
          )}
          {currentModal === 'AddNewShiftModal' && (
            <AddNewShiftModal navigation={navigation} route={{ params: {} }} />
          )}
          {currentModal === 'EditShiftModal' && (
            <EditShiftModal navigation={navigation} route={{ params: modalParams }} />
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
              // Worker drag: show colored circle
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
        </View>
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
  fab: {
    position: 'absolute',
    bottom: 58,
    right: 50,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E57373',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
  },
});
