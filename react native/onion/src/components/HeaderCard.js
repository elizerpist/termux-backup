import React, { useState, useRef } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, ScrollView } from 'react-native';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useSlideDownAnimation } from '../animations/modalAnimations';
import { COLORS } from '../constants/colors';
import { getColorForSlot } from '../utils/slotManager';
import OnionLogoButton from './OnionLogoButton';
import MenuDropdown from './MenuDropdown';

const MODES = ['calendar', 'list', 'event', 'attendance'];
const MODE_LABELS = { calendar: 'Calendar', list: 'List', event: 'Event', attendance: 'Attendance' };

const HeaderCard = ({ navigation, selectedItemName, leftText, centerText, skillColorSlot, skillIconSlot, workerColorSlot, workerIconSlot, workerHoursText, onRemoveWorker, onCloseHighlight, viewMode = 'calendar', onViewModeChange }) => {
  const animatedStyle = useSlideDownAnimation();
  const [dropdownVisible, setDropdownVisible] = useState(false);
  const buttonRef = useRef(null);
  const [buttonPosition, setButtonPosition] = useState({ x: 0, y: 0 });

  // Determine what to display
  const showTwoTexts = leftText && centerText; // Pill highlighted with worker
  const showSingleText = !showTwoTexts && (selectedItemName || leftText || centerText);
  const singleText = selectedItemName || centerText || leftText;

  // Pill background colors
  const skillPillColor = skillColorSlot ? getColorForSlot(skillColorSlot) : COLORS.primary;

  const handleLogoPress = () => {
    buttonRef.current?.measure((x, y, width, height, pageX, pageY) => {
      setButtonPosition({ x: pageX, y: pageY });
      setDropdownVisible(true);
    });
  };

  const handleSelectWorkers = () => {
    setDropdownVisible(false);
    navigation.navigate('WorkersMenu');
  };

  const handleSelectSkills = () => {
    setDropdownVisible(false);
    navigation.navigate('SkillsMenu');
  };

  const handleSelectRoles = () => {
    setDropdownVisible(false);
    navigation.navigate('RolesMenu');
  };

  const handleSelectTimeslots = () => {
    setDropdownVisible(false);
    navigation.navigate('TimeslotMenu');
  };

  const handleSelectShifts = () => {
    setDropdownVisible(false);
    navigation.navigate('ShiftMenu');
  };

  const handleSelectPatterns = () => {
    setDropdownVisible(false);
    navigation.navigate('PatternsMenu');
  };

  const handleSelectConsole = () => {
    setDropdownVisible(false);
    navigation.navigate('ConsoleViewer');
  };

  return (
    <>
      <Animated.View style={[styles.container, animatedStyle]}>
        <View style={styles.content}>
          {/* Layout 1: Two pills (left: skill pill, center: worker pill) */}
          {showTwoTexts && (
            <>
              <View style={styles.leftSection}>
                <View style={[styles.skillPill, { backgroundColor: skillPillColor }]}>
                  <Text style={styles.skillPillText} numberOfLines={1}>
                    {leftText}
                  </Text>
                  <TouchableOpacity onPress={onCloseHighlight} style={styles.removeButton}>
                    <Ionicons name="close" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.centerSection}>
                <View style={styles.workerPill}>
                  <Text style={styles.workerPillText} numberOfLines={1}>
                    {centerText}
                  </Text>
                  <TouchableOpacity onPress={onRemoveWorker} style={styles.removeButtonDark}>
                    <Ionicons name="close" size={16} color="#666666" />
                  </TouchableOpacity>
                </View>
              </View>
            </>
          )}

          {/* Layout 2: Single pill/text (left aligned) + optional hours (center) */}
          {!showTwoTexts && showSingleText && (
            <>
              <View style={styles.leftSection}>
                {leftText ? (
                  // Skill pill (highlighted pill without worker)
                  <View style={[styles.skillPill, { backgroundColor: skillPillColor }]}>
                    <Text style={styles.skillPillText} numberOfLines={1}>
                      {leftText}
                    </Text>
                    <TouchableOpacity onPress={onCloseHighlight} style={styles.removeButton}>
                      <Ionicons name="close" size={16} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                ) : (
                  // Plain text (worker name)
                  <Text style={[styles.titleText, { textAlign: 'left' }]} numberOfLines={1}>
                    {singleText}
                  </Text>
                )}
              </View>
              {!leftText && workerHoursText && (
                <View style={styles.centerSection}>
                  <Text style={styles.hoursText} numberOfLines={1}>
                    {workerHoursText}
                  </Text>
                </View>
              )}
            </>
          )}

          {/* Layout 3: Default centered text (no selection) */}
          {!showTwoTexts && !showSingleText && (
            <>
              <View style={styles.leftSpacer} />
              <View style={styles.centerSection}>
                <Text style={[styles.titleText, { textAlign: 'center' }]} numberOfLines={1}>
                  the onion ecosystem
                </Text>
              </View>
            </>
          )}

          {/* Right side: Onion logo button */}
          <View style={styles.rightSection}>
            <View ref={buttonRef} collapsable={false}>
              <OnionLogoButton onPress={handleLogoPress} />
            </View>
          </View>
        </View>

        {/* Mode tabs — Calendar / List / Event / Attendance */}
        <View style={styles.tabsRow}>
          {MODES.map((mode) => (
            <TouchableOpacity
              key={mode}
              style={[styles.tab, viewMode === mode && styles.tabActive]}
              onPress={() => onViewModeChange && onViewModeChange(mode)}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabText, viewMode === mode && styles.tabTextActive]}>
                {MODE_LABELS[mode]}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Animated.View>

      <MenuDropdown
        visible={dropdownVisible}
        onClose={() => setDropdownVisible(false)}
        onSelectWorkers={handleSelectWorkers}
        onSelectSkills={handleSelectSkills}
        onSelectRoles={handleSelectRoles}
        onSelectTimeslots={handleSelectTimeslots}
        onSelectShifts={handleSelectShifts}
        onSelectPatterns={handleSelectPatterns}
        onSelectConsole={handleSelectConsole}
        buttonPosition={buttonPosition}
      />
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: -5,
    left: 0,
    right: 0,
    backgroundColor: COLORS.background,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
  },
  content: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  leftSpacer: {
    flex: 1,
  },
  leftSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  centerSection: {
    flex: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rightSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  titleText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
  hoursText: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  skillPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    gap: 8,
    maxWidth: '100%',
  },
  skillPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    flex: 1,
  },
  workerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    gap: 8,
    maxWidth: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDDDDD',
  },
  workerPillText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    flex: 1,
  },
  removeButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeButtonDark: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 6,
    marginTop: 2,
  },
  tab: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  tabActive: {
    backgroundColor: COLORS.secondary,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
});

export default HeaderCard;
