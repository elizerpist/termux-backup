import React, { useState } from 'react';
import { View, Text, StyleSheet, PanResponder, Animated } from 'react-native';

// Simple month swipe component for navigation
export const MonthSwipe = ({ style, onMonthChange }) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [swipeAnimation] = useState(new Animated.Value(0));

  // Format current month and year
  const formatMonth = (date) => {
    return date.toLocaleDateString('hu-HU', { 
      year: 'numeric', 
      month: 'long' 
    });
  };

  // Handle month navigation
  const navigateMonth = (direction) => {
    const newDate = new Date(currentDate);
    newDate.setMonth(currentDate.getMonth() + direction);
    setCurrentDate(newDate);
    
    if (onMonthChange) {
      onMonthChange({
        year: newDate.getFullYear(),
        month: newDate.getMonth()
      });
    }
  };

  // PanResponder for swipe gestures
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      return Math.abs(gestureState.dx) > 20 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
    },
    onPanResponderGrant: () => {
      swipeAnimation.setValue(0);
    },
    onPanResponderMove: (evt, gestureState) => {
      swipeAnimation.setValue(gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (Math.abs(gestureState.dx) > 50) {
        // Determine direction and navigate
        const direction = gestureState.dx > 0 ? -1 : 1; // Swipe right = previous month, left = next month
        navigateMonth(direction);
      }
      
      // Reset animation
      Animated.spring(swipeAnimation, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    },
  });

  return (
    <View style={[styles.container, style]} {...panResponder.panHandlers}>
      <Animated.View 
        style={[
          styles.monthContainer,
          {
            transform: [{ translateX: swipeAnimation }]
          }
        ]}
      >
        <Text style={styles.monthText}>{formatMonth(currentDate)}</Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 50,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  monthContainer: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  monthText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    textAlign: 'center',
    textTransform: 'capitalize',
  },
});

export default MonthSwipe;