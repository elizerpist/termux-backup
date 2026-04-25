import { Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Centralized haptic feedback system
 * Provides consistent haptic feedback across the app
 * All primary interactions use the same 35ms vibration for consistency
 */

export const HapticFeedback = {
  // Core 30ms vibration - the foundation for all main interactions
  coreVibration: () => {
    Vibration.vibrate(30);
  },

  // Category operations - all use core vibration
  categoryEdit: () => {
    HapticFeedback.coreVibration(); // Category icon long press for editing
  },

  // Icon and color selection swipe - use core vibration
  iconColorSwipe: () => {
    HapticFeedback.coreVibration(); // Icon/color swipe in category menus
  },

  // Month navigation - use core vibration for consistency
  monthNavigation: () => {
    HapticFeedback.coreVibration(); // Month swipe navigation in main menu
  },

  // Heavy haptic for special actions (budget bar right swipe)
  heavyHaptic: () => {
    HapticFeedback.coreVibration(); // Same as category edit for consistency
  },

  // Legacy Expo Haptics for special cases (kept for compatibility)
  selection: () => {
    Haptics.selectionAsync(); // For picker scrolling, option selection
  },

  lightImpact: () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  },

  mediumImpact: () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  },

  heavyImpact: () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  },

  success: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  },

  warning: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  },

  error: () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  },

  // Time picker navigation (different from core for fine granularity)
  timePickerStep: () => {
    Haptics.selectionAsync();
  },

  // Custom vibration patterns
  customVibration: (duration) => {
    Vibration.vibrate(duration);
  },
};

export default HapticFeedback;