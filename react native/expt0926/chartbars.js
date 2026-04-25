import React, { useState } from 'react';
import { View, Text, Dimensions, PanResponder, Animated } from 'react-native';
import { SummaryBar } from './summarybar';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
    containerPadding: 20,
  },
  borderRadius: {
    sm: 8,
    lg: 20,
    xl: 24,
    chip: 20,
  },
};

export const ChartBars = ({ expandStage, pinkPullTranslateY, floatingContentIndex = 0, onFloatingContentChange, onDownwardSwipe, stage2Mode = false }) => {
  const [localFloatingContentIndex, setLocalFloatingContentIndex] = useState(floatingContentIndex);
  const [swipeAnimation] = useState(new Animated.Value(0)); // For simple swipe animation
  const [downSwipeAnimation] = useState(new Animated.Value(0)); // For downward swipe visual feedback

  // Use external index if callback provided, otherwise use local state
  const currentIndex = onFloatingContentChange ? floatingContentIndex : localFloatingContentIndex;
  const setCurrentIndex = (newIndex) => {
    if (onFloatingContentChange) {
      onFloatingContentChange(newIndex);
    } else {
      setLocalFloatingContentIndex(newIndex);
    }
  };

  // Debug log to see if index changes
  console.log('ChartBars currentIndex:', currentIndex);
  console.log('ChartBars stage2Mode:', stage2Mode, 'expandStage:', expandStage);

  // Test content for floating container
  const getFloatingContent = (index = currentIndex) => {
    const contents = [
      { text: "Teszt Doboz #1", color: "#22c55e", description: "Első teszt tartalom" },
      { text: "Teszt Doboz #2", color: "#3b82f6", description: "Második teszt tartalom" }, 
      { text: "Teszt Doboz #3", color: "#ef4444", description: "Harmadik teszt tartalom" }
    ];
    return contents[index];
  };

  // Handle horizontal swipe for floating content
  const handleFloatingSwipe = (gestureState) => {
    const { dx } = gestureState;
    const threshold = 50; // Minimum swipe distance
    
    if (Math.abs(dx) > threshold) {
      if (dx > 0) {
        // Swipe right -> step left (decrease index)
        setFloatingContentIndex((prev) => prev === 0 ? 2 : prev - 1);
      } else {
        // Swipe left -> step right (increase index) 
        setFloatingContentIndex((prev) => prev === 2 ? 0 : prev + 1);
      }
    }
  };

  // Create PanResponder for floating container horizontal swipes (simplified)
  const floatingPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only respond to horizontal swipes on floating container
      return Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.5;
    },
    onPanResponderGrant: () => {
      console.log('Floating container touched');
    },
    onPanResponderMove: (evt, gestureState) => {
      const isDownwardSwipe = gestureState.dy > 10;
      const isHorizontalSwipe = Math.abs(gestureState.dx) > 10;
      
      // Downward animation: ALWAYS works if swiping down (resilient to accidental horizontal movement)
      if (isDownwardSwipe) {
        const downProgress = Math.max(0, Math.min(10, gestureState.dy * 0.5)); // Cap at 10px
        downSwipeAnimation.setValue(downProgress);
        console.log('Downward swipe (resilient), dy:', gestureState.dy, 'progress:', downProgress);
      } else {
        // Reset downward animation if not swiping down
        downSwipeAnimation.setValue(0);
      }
      
      // Horizontal animation: ONLY works if pure horizontal (blocked during downward)
      if (isHorizontalSwipe && !isDownwardSwipe) {
        const screenWidth = Dimensions.get('window').width;
        const maxSwipe = screenWidth * 0.7;
        const progress = Math.max(-1, Math.min(1, gestureState.dx / maxSwipe));
        
        swipeAnimation.setValue(progress);
        console.log('Pure horizontal swipe, dx:', gestureState.dx, 'progress:', progress);
      } else if (isDownwardSwipe) {
        // Reset horizontal animation during downward swipe
        swipeAnimation.setValue(0);
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      const threshold = 50;
      
      // OR logic: pure downward OR pure horizontal swipe, not diagonal
      const isDownwardSwipe = gestureState.dy > 25;
      const isHorizontalSwipe = Math.abs(gestureState.dx) > threshold;
      const isDiagonal = isDownwardSwipe && isHorizontalSwipe;
      
      console.log('ChartBars swipe - dy:', gestureState.dy, 'dx:', gestureState.dx, 'isDownward:', isDownwardSwipe, 'isHorizontal:', isHorizontalSwipe, 'isDiagonal:', isDiagonal);
      
      if (isDownwardSwipe && !isHorizontalSwipe && onDownwardSwipe) {
        console.log('DOWNWARD SWIPE DETECTED ON CHART BARS!');
        onDownwardSwipe(); // Trigger testbox functionality
      } else if (isHorizontalSwipe && !isDownwardSwipe) {
        if (gestureState.dx > 0) {
          // Swipe right -> step previous (decrease index)
          setCurrentIndex((prev) => prev === 0 ? 2 : prev - 1);
        } else {
          // Swipe left -> step next (increase index) 
          setCurrentIndex((prev) => prev === 2 ? 0 : prev + 1);
        }
      }
      
      // Always snap back to center position (both animations)
      Animated.parallel([
        Animated.spring(swipeAnimation, {
          toValue: 0,
          useNativeDriver: false,
          tension: 100,
          friction: 8,
        }),
        Animated.timing(downSwipeAnimation, {
          toValue: 0,
          duration: 200,
          useNativeDriver: false,
        })
      ]).start();
      
      console.log('Floating swipe released, dx:', gestureState.dx);
    },
  });

  // Only render if in stage 1, 2, or 3, or in stage2Mode
  if (!stage2Mode && !(expandStage === 1 || expandStage === 2 || expandStage === 3)) {
    return null;
  }

  return (
    <Animated.View style={{
      position: 'absolute',
      top: stage2Mode ? 0 : 79, // Stage2: relative positioning, others: 79px
      left: 0,
      right: 0,
      paddingHorizontal: 20, // Same as app margins
      zIndex: stage2Mode ? 35 : 15, // Stage2: higher z-index, others: 15
      overflow: 'visible', // Allow shadow to be visible
      transform: [{ 
        translateY: expandStage === 1 
          ? Animated.add(pinkPullTranslateY, downSwipeAnimation) // Stage 1: pink pull + downswipe
          : downSwipeAnimation // Other stages: only downswipe
      }], // Combined animations for all stages
    }}
    {...floatingPanResponder.panHandlers}
    >
      {/* Floating Container - swipeable content */}
      <Animated.View style={{
        transform: [{
          translateX: swipeAnimation.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-screenWidth * 0.7, 0, screenWidth * 0.7], // Move box left/right during swipe
          })
        }],
      }}>
        {currentIndex === 0 ? (
          <SummaryBar 
            monthlyIncome={485340}
            monthlyExpense={320220}
          />
        ) : (
          <Animated.View style={{
            paddingHorizontal: 16,
            paddingVertical: 12,
            minHeight: 90, // SummaryPill height + 20px
            backgroundColor: getFloatingContent().color, // All stages: colored
            borderRadius: 25, // Same as SummaryPill pill shape
            borderWidth: 1,
            borderColor: theme.colors.gray200,
            elevation: 4,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            justifyContent: 'center',
            alignItems: 'center',
          }}>
            <Text style={{
              fontSize: 16,
              fontWeight: '700',
              color: 'white',
              marginBottom: 4,
            }}>
              {getFloatingContent().text}
            </Text>
            <Text style={{
              fontSize: 12,
              color: 'rgba(255, 255, 255, 0.9)',
              textAlign: 'center',
            }}>
              {getFloatingContent().description}
            </Text>
            <Text style={{
              fontSize: 10,
              color: 'rgba(255, 255, 255, 0.7)',
              marginTop: 4,
            }}>
              Swipe left/right to switch • {currentIndex + 1}/3
            </Text>
          </Animated.View>
        )}
      </Animated.View>
    </Animated.View>
  );
};

export default ChartBars;