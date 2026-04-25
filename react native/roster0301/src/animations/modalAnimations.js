import { useSharedValue, withSpring, withTiming, useAnimatedStyle } from 'react-native-reanimated';
import { useEffect } from 'react';

/**
 * Hook for modal entrance/exit animations
 * @param {boolean} visible - Modal visibility state
 * @returns {Object} Animated styles
 */
export function useModalAnimation(visible) {
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.9);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 200 });
      scale.value = withSpring(1, {
        damping: 15,
        stiffness: 150
      });
    } else {
      opacity.value = withTiming(0, { duration: 150 });
      scale.value = withTiming(0.9, { duration: 150 });
    }
  }, [visible, opacity, scale]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value,
      transform: [{ scale: scale.value }]
    };
  });

  return animatedStyle;
}

/**
 * Hook for slide down animation (header card)
 * @returns {Object} Animated styles
 */
export function useSlideDownAnimation() {
  const translateY = useSharedValue(-100);

  useEffect(() => {
    translateY.value = withSpring(0, {
      damping: 20,
      stiffness: 90
    });
  }, [translateY]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }]
    };
  });

  return animatedStyle;
}

/**
 * Hook for slide up animation (bottom card)
 * @returns {Object} Animated styles
 */
export function useSlideUpAnimation() {
  const translateY = useSharedValue(100);

  useEffect(() => {
    translateY.value = withSpring(0, {
      damping: 20,
      stiffness: 90
    });
  }, [translateY]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      transform: [{ translateY: translateY.value }]
    };
  });

  return animatedStyle;
}

/**
 * Hook for fade in animation
 * @param {number} delay - Delay before animation starts (ms)
 * @returns {Object} Animated styles
 */
export function useFadeInAnimation(delay = 0) {
  const opacity = useSharedValue(0);

  useEffect(() => {
    const timeout = setTimeout(() => {
      opacity.value = withTiming(1, { duration: 300 });
    }, delay);

    return () => clearTimeout(timeout);
  }, [opacity, delay]);

  const animatedStyle = useAnimatedStyle(() => {
    return {
      opacity: opacity.value
    };
  });

  return animatedStyle;
}
