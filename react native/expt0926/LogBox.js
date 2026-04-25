import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Animated,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray800: '#1e293b',
    success: '#22c55e',
    error: '#ef4444',
  },
};

export const LogBox = ({
  visible = true,
  title = 'System Log',
  logType = 'info', // 'info', 'success', 'error', 'warning'
  message = 'Sample log message',
  timestamp = new Date().toLocaleTimeString(),
  onClose,
  onNext,
  onPrevious,
  position = 0, // Position index for stacking
  totalLogs = 1,
  style,
}) => {
  const slideAnimation = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const [isAnimating, setIsAnimating] = useState(false);

  // Color mapping for different log types
  const getLogColors = (type) => {
    switch (type) {
      case 'success':
        return { bg: '#22c55e', icon: 'checkmark-circle', textColor: '#ffffff' };
      case 'error':
        return { bg: '#ef4444', icon: 'close-circle', textColor: '#ffffff' };
      case 'warning':
        return { bg: '#f59e0b', icon: 'warning', textColor: '#ffffff' };
      default:
        return { bg: theme.colors.primary, icon: 'information-circle', textColor: '#ffffff' };
    }
  };

  const logColors = getLogColors(logType);

  React.useEffect(() => {
    if (visible) {
      setIsAnimating(true);
      Animated.spring(slideAnimation, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start(() => {
        setIsAnimating(false);
      });
    } else {
      setIsAnimating(true);
      Animated.spring(slideAnimation, {
        toValue: 0,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start(() => {
        setIsAnimating(false);
      });
    }
  }, [visible]);

  // PanResponder for vertical navigation between logs
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only respond to vertical swipes
      return Math.abs(gestureState.dy) > 20 && Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
    },
    onPanResponderMove: (evt, gestureState) => {
      // Visual feedback during swipe
      const progress = Math.max(-1, Math.min(1, gestureState.dy / 100));
      slideAnimation.setValue(1 + progress * 0.1);
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Navigate between logs with swipe
      if (Math.abs(gestureState.dy) > 50) {
        if (gestureState.dy > 0) {
          console.log('📊 LogBox: Swipe down - Previous log');
          if (onPrevious) onPrevious();
        } else {
          console.log('📊 LogBox: Swipe up - Next log');
          if (onNext) onNext();
        }
      }
      
      // Reset animation
      Animated.spring(slideAnimation, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();
    },
  });

  // Don't render if not visible and not animating
  if (!visible && !isAnimating) return null;

  const animatedStyle = {
    transform: [
      {
        translateY: slideAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [50, 0],
        }),
      },
      {
        scale: slideAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [0.9, 1],
        }),
      },
    ],
    opacity: slideAnimation,
  };

  return (
    <Animated.View style={[styles.logBox, animatedStyle, style]} {...panResponder.panHandlers}>
      <View style={[styles.logContainer, { backgroundColor: logColors.bg }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name={logColors.icon} size={20} color={logColors.textColor} />
            <Text style={[styles.title, { color: logColors.textColor }]}>{title}</Text>
          </View>
          <View style={styles.headerRight}>
            <Text style={[styles.timestamp, { color: logColors.textColor }]}>{timestamp}</Text>
            {onClose && (
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={18} color={logColors.textColor} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Content */}
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={[styles.message, { color: logColors.textColor }]}>{message}</Text>
        </ScrollView>

        {/* Footer with navigation indicator */}
        {totalLogs > 1 && (
          <View style={styles.footer}>
            <View style={styles.navigationDots}>
              {Array.from({ length: totalLogs }, (_, index) => (
                <View
                  key={index}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: index === position 
                        ? logColors.textColor 
                        : `${logColors.textColor}50`,
                    },
                  ]}
                />
              ))}
            </View>
            <Text style={[styles.positionText, { color: logColors.textColor }]}>
              {position + 1} / {totalLogs}
            </Text>
          </View>
        )}

        {/* Swipe indicator */}
        <View style={styles.swipeIndicator}>
          <Ionicons name="swap-vertical" size={16} color={logColors.textColor} />
          <Text style={[styles.swipeText, { color: logColors.textColor }]}>
            Swipe up/down to navigate
          </Text>
        </View>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  logBox: {
    position: 'absolute',
    left: 20,
    right: 20,
    zIndex: 100, // High z-index to appear above other content
  },
  
  logContainer: {
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    minHeight: 120,
  },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },

  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  title: {
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
    flex: 1,
  },

  timestamp: {
    fontSize: 12,
    fontWeight: '500',
    marginRight: 8,
  },

  closeButton: {
    padding: 4,
  },

  content: {
    maxHeight: 100,
    marginBottom: 8,
  },

  message: {
    fontSize: 14,
    lineHeight: 20,
  },

  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
  },

  navigationDots: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 2,
  },

  positionText: {
    fontSize: 12,
    fontWeight: '500',
  },

  swipeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.3)',
  },

  swipeText: {
    fontSize: 11,
    marginLeft: 4,
    opacity: 0.8,
  },
});

export default LogBox;