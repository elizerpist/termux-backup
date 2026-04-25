import { useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

/**
 * Create animated shadow style for modern native shadows
 * @param {Object} config - Shadow configuration
 * @returns {Object} Animated shadow style object
 */
export function useAnimatedShadow(config = {}) {
  const {
    shadowColor = '#000',
    shadowOffset = { width: 0, height: 4 },
    shadowOpacity = 0.15,
    shadowRadius = 8,
    elevation = 8
  } = config;

  return {
    shadowColor,
    shadowOffset,
    shadowOpacity,
    shadowRadius,
    elevation
  };
}

/**
 * Create spring animation config for smooth interactions
 */
export const springConfig = {
  damping: 15,
  stiffness: 150,
  mass: 1
};

/**
 * Create timing animation config
 */
export const timingConfig = {
  duration: 300
};

/**
 * Animate value with spring
 * @param {SharedValue} value - Reanimated shared value
 * @param {number} toValue - Target value
 */
export function animateWithSpring(value, toValue) {
  'worklet';
  value.value = withSpring(toValue, springConfig);
}

/**
 * Animate value with timing
 * @param {SharedValue} value - Reanimated shared value
 * @param {number} toValue - Target value
 */
export function animateWithTiming(value, toValue) {
  'worklet';
  value.value = withTiming(toValue, timingConfig);
}
