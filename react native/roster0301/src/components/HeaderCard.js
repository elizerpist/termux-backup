import React, { useState, useRef, useEffect } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, Image } from 'react-native';
import Animated from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSlideDownAnimation } from '../animations/modalAnimations';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { getColorForSlot } from '../utils/slotManager';
import MenuDropdown from './MenuDropdown';

const GRADIENT_PERIOD = 16000;

const RotatingGradientPill = React.memo(({ text }) => {
  const [angle, setAngle] = useState(Math.PI / 4);
  const frameRef = useRef(null);
  const startRef = useRef(null);

  useEffect(() => {
    startRef.current = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startRef.current) % GRADIENT_PERIOD;
      const p = (elapsed / GRADIENT_PERIOD) * 2 * Math.PI;
      // Non-linear mapping: vertical phases (boring, pill looks uniform) run 2× faster,
      // horizontal phases (teal/blue clearly left↔right) run 2× slower.
      // A = 1/6 gives exactly 2× speed ratio: fast=(1+2A), slow=(1-2A), ratio=2.
      const A = 0.42;
      const distorted = p - A * Math.sin(2 * (p + Math.PI / 4));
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
    <LinearGradient colors={['#2ECDC4', '#29ABE2']} start={start} end={end} style={styles.modePillActive}>
      <Text style={styles.modeTextActive}>{text}</Text>
    </LinearGradient>
  );
});

const HeaderCard = ({ navigation, selectedItemName, leftText, centerText, skillColorSlot, skillIconSlot, workerColorSlot, workerIconSlot, workerHoursText, onRemoveWorker, onCloseHighlight, onClearMonth, onAutoAssign, onStatistics, modeStrip }) => {
  const animatedStyle = useSlideDownAnimation();
  const insets = useSafeAreaInsets();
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

  const handleSelectConsole = () => {
    setDropdownVisible(false);
    navigation.navigate('ConsoleViewer');
  };

  const handleClearMonth = () => {
    setDropdownVisible(false);
    if (onClearMonth) onClearMonth();
  };

  const handleAutoAssign = () => {
    setDropdownVisible(false);
    if (onAutoAssign) onAutoAssign();
  };

  const handleStatistics = () => {
    setDropdownVisible(false);
    if (onStatistics) onStatistics();
  };

  return (
    <>
      <Animated.View style={[styles.container, animatedStyle, { paddingTop: insets.top + 6 }]}>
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

          {/* Layout 3: Default — logo on the left */}
          {!showTwoTexts && !showSingleText && (
            <View style={styles.leftSection}>
              <Image
                source={{ uri: 'file:///storage/emulated/0/schedee/schedee3.png' }}
                style={styles.headerLogo}
                resizeMode="contain"
              />
            </View>
          )}

          {/* Right side: Settings gear button */}
          <View style={styles.rightSection}>
            <TouchableOpacity
              ref={buttonRef}
              collapsable={false}
              onPress={handleLogoPress}
              style={styles.gearButton}
              activeOpacity={1}
            >
              <Ionicons name="settings-outline" size={22} color="#999999" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Mode selector strip — shown only when modeStrip prop is provided */}
        {modeStrip && (
          <View style={styles.modeStrip}>
            <View style={styles.modeTrack}>
              {modeStrip.modes.map((mode) => {
                const isActive = modeStrip.activeMode === mode.toLowerCase();
                return (
                  <TouchableOpacity
                    key={mode}
                    onPress={() => modeStrip.onModeChange(mode.toLowerCase())}
                    activeOpacity={1}
                    style={styles.modeItem}
                  >
                    {isActive ? (
                      <RotatingGradientPill text={mode} />
                    ) : (
                      <Text style={styles.modeTextInactive}>{mode}</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}
      </Animated.View>

      <MenuDropdown
        visible={dropdownVisible}
        onClose={() => setDropdownVisible(false)}
        onAutoAssign={handleAutoAssign}
        onStatistics={handleStatistics}
        onSelectConsole={handleSelectConsole}
        onClearMonth={handleClearMonth}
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
    paddingBottom: 4,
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
  gearButton: {
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerLogo: {
    width: 146,
    height: 48,
  },
  modeStrip: {
    paddingTop: 6,
    paddingBottom: 0,
  },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 3,
  },
  modeItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modePillActive: {
    paddingVertical: 4,
    borderRadius: 11,
    width: '100%',
    alignItems: 'center',
  },
  modeTextActive: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  modeTextInactive: {
    fontSize: 12,
    fontWeight: '500',
    color: '#999999',
    paddingVertical: 4,
  },
});

export default HeaderCard;
