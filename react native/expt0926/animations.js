import { Animated, Easing } from 'react-native';

// FAB Animation Values
export const fabRotation = new Animated.Value(0);
export const fabScale = new Animated.Value(1);

// FAB1 Animation - Original rotation (0deg to 720deg) - ends as + (plus)
export const fabRotationInterpolate = fabRotation.interpolate({
  inputRange: [0, 1],
  outputRange: ['0deg', '720deg'],
});

// FAB2 Animation - Extra 45deg rotation (45deg to 765deg) - ends as x (cross)
export const fabRotationInterpolate2 = fabRotation.interpolate({
  inputRange: [0, 1],
  outputRange: ['45deg', '765deg'],
});

// FAB1 Animation - Roll and pulse (ends as + plus symbol)
export const playFabAnimation1 = (onComplete) => {
  Animated.sequence([
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 0.5,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1.16,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 1.0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
  ]).start(() => {
    // Don't reset to 0 - leave it at final position for correct state
    if (onComplete) {
      onComplete();
    }
  });
};

// FAB2 Animation - Roll and pulse with 45deg offset (ends as x cross symbol)
export const playFabAnimation2 = (onComplete) => {
  Animated.sequence([
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 0.5,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1.16,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 1.0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
  ]).start(() => {
    // Don't reset to 0 - leave it at final position for correct state
    if (onComplete) {
      onComplete();
    }
  });
};

// Legacy export for backward compatibility
export const playFabAnimation = playFabAnimation1;

// FAB3 Animation - Roll and pulse to checkmark (for category menus)
export const playFabAnimationToCheckmark = (onComplete) => {
  Animated.sequence([
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 0.5,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1.16,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 0, // Back to 0 for checkmark (no rotation)
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
  ]).start(() => {
    if (onComplete) {
      onComplete();
    }
  });
};

// FAB4 Animation - Roll and pulse back to plus (for category menu closing)
export const playFabAnimationBackToPlus = (onComplete) => {
  Animated.sequence([
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 0.5,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1.16,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
    Animated.parallel([
      Animated.timing(fabRotation, {
        toValue: 1.0, // Full rotation for plus (720deg)
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(fabScale, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]),
  ]).start(() => {
    if (onComplete) {
      onComplete();
    }
  });
};

// ===========================================
// MENU SLIDE ANIMATIONS (CENTRALIZED)
// ===========================================

// Standard menu slide up animation (open)
export const slideUpAnimation = (animationValue, duration = 192) => {
  return Animated.timing(animationValue, {
    toValue: 1,
    duration: duration,
    useNativeDriver: true,
    easing: Easing.out(Easing.quad),
  });
};

// Standard menu slide down animation (close)
export const slideDownAnimation = (animationValue, duration = 192) => {
  return Animated.timing(animationValue, {
    toValue: 0,
    duration: duration,
    useNativeDriver: true,
    easing: Easing.in(Easing.quad),
  });
};

// Fast calendar slide up animation (open) - optimized for speed
export const slideUpAnimationFast = (animationValue, duration = 60) => {
  return Animated.timing(animationValue, {
    toValue: 1,
    duration: duration,
    useNativeDriver: true, // Fixed: Changed to true for transform compatibility
    easing: Easing.out(Easing.ease), // Faster easing function
  });
};

// Fast calendar slide down animation (close) - optimized for speed
export const slideDownAnimationFast = (animationValue, duration = 50) => {
  return Animated.timing(animationValue, {
    toValue: 0,
    duration: duration,
    useNativeDriver: true, // Fixed: Changed to true for transform compatibility
    easing: Easing.in(Easing.ease), // Faster easing function
  });
};

// Standard menu slide interpolation (line5 to line2 position)
export const createSlideInterpolation = (slideAnimation, menuHeight) => {
  return slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [menuHeight, 0], // From bottom (hidden) to top (visible) - CORRECT: slides up from bottom
  });
};