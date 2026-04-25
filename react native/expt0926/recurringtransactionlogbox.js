import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SvgUri } from 'react-native-svg';
import { HapticFeedback } from './haptics';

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
    warning: '#f59e0b',
    info: '#3b82f6',
  },
};

// Get background color based on theme settings
const getBackgroundColor = (themeSettings) => {
  switch (themeSettings?.cardColor) {
    case 'white':
      return '#ffffff';
    case 'lightgray':
      return '#f1f5f9';
    case 'darkgray':
      return '#e2e8f0';
    default:
      return '#f1f5f9';
  }
};

/**
 * RecurringTransactionLogBox component
 * Displays recurring transaction notifications with enhanced design
 */
export const RecurringTransactionLogBox = ({
  notification,
  onDismiss,
  onPress,
  themeSettings = {},
  style = {},
}) => {
  const [swipeAnimation] = useState(new Animated.Value(0));
  const swipeStartX = useRef(0);
  const backgroundColor = getBackgroundColor(themeSettings);

  // Format currency
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('hu-HU').format(Math.abs(amount)) + ' Ft';
  };

  // Get category icon
  const getCategoryIcon = () => {
    if (notification.categoryIcon?.startsWith('file://')) {
      if (notification.categoryIcon.toLowerCase().endsWith('.svg')) {
        return (
          <SvgUri
            uri={notification.categoryIcon}
            width={48}
            height={48}
            preserveAspectRatio="xMidYMid meet"
            onError={(error) => {
              console.log('SVG failed to load:', notification.categoryIcon, error);
            }}
          />
        );
      } else {
        return (
          <Image 
            source={{ uri: notification.categoryIcon }}
            style={styles.categoryIconImage}
            resizeMode="contain"
          />
        );
      }
    } else {
      return (
        <Ionicons 
          name={notification.categoryIcon || 'repeat-outline'} 
          size={48} 
          color={theme.colors.white} 
        />
      );
    }
  };

  // Get scheduling text
  const getSchedulingText = () => {
    if (notification.frequency) {
      switch (notification.frequency) {
        case 'daily': return 'Naponta';
        case 'weekly': return 'Hetente';
        case 'monthly': return 'Havonta';
        case 'yearly': return 'Évente';
        default: return notification.frequency;
      }
    }
    return 'Ismétlődő';
  };

  // Swipe to dismiss functionality
  const panResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      return Math.abs(gestureState.dx) > 20;
    },
    onPanResponderGrant: (evt) => {
      swipeStartX.current = evt.nativeEvent.pageX;
      HapticFeedback.light();
    },
    onPanResponderMove: (evt, gestureState) => {
      swipeAnimation.setValue(gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (Math.abs(gestureState.dx) > 120) {
        // Dismiss if swiped far enough
        Animated.timing(swipeAnimation, {
          toValue: gestureState.dx > 0 ? 400 : -400,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          if (onDismiss) {
            onDismiss(notification.id);
          }
        });
      } else {
        // Snap back to center
        Animated.spring(swipeAnimation, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      }
    },
  });

  return (
    <Animated.View 
      style={[
        styles.container,
        { backgroundColor },
        { transform: [{ translateX: swipeAnimation }] },
        style
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        style={styles.touchableContent}
        onPress={() => {
          HapticFeedback.light();
          if (onPress) {
            onPress(notification);
          }
        }}
        activeOpacity={0.7}
      >
        {/* Main Content Container */}
        <View style={styles.mainContent}>
          
          {/* Large Icon - Left Side (Half of card height) */}
          <View style={[
            styles.iconContainer,
            { backgroundColor: notification.categoryColor || theme.colors.primary }
          ]}>
            {getCategoryIcon()}
          </View>

          {/* Right Content Area */}
          <View style={styles.rightContent}>
            
            {/* Upper Section - Two Lines */}
            <View style={styles.upperSection}>
              {/* First Line - Status Message */}
              <Text style={styles.statusText} numberOfLines={1}>
                Ismétlődő tranzakció automatikusan jóváírva
              </Text>
              
              {/* Second Line - Transaction Name */}
              <Text style={styles.transactionName} numberOfLines={1}>
                {notification.name || notification.transactionName || 'Névtelen tranzakció'}
              </Text>
            </View>

            {/* Lower Section - Amount and Scheduling */}
            <View style={styles.lowerSection}>
              <View style={styles.amountRow}>
                <Text style={styles.amountText}>
                  -{formatCurrency(notification.amount || 0)}
                </Text>
                <View style={styles.frequencyBadge}>
                  <Text style={styles.frequencyText}>
                    {getSchedulingText()}
                  </Text>
                </View>
              </View>
              
              {/* Additional info row */}
              <View style={styles.infoRow}>
                <Text style={styles.dateText}>
                  {notification.nextDate ? new Date(notification.nextDate).toLocaleDateString('hu-HU') : 'Ma'}
                </Text>
                {notification.merchant && (
                  <Text style={styles.merchantText} numberOfLines={1}>
                    {notification.merchant}
                  </Text>
                )}
              </View>
            </View>
          </View>
        </View>

        {/* Action Indicator */}
        <View style={styles.actionIndicator}>
          <Ionicons name="chevron-forward" size={16} color={theme.colors.gray500} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    marginVertical: 4,
    marginHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    overflow: 'hidden',
  },

  touchableContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    minHeight: 100, // Minimum height for the card
  },

  mainContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
  },

  // Large Icon Container (Half of card height)
  iconContainer: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    alignSelf: 'center',
  },

  categoryIconImage: {
    width: 48,
    height: 48,
  },

  // Right Content Area
  rightContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 4,
  },

  // Upper Section (Two Lines)
  upperSection: {
    marginBottom: 8,
  },

  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.success,
    marginBottom: 2,
  },

  transactionName: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.gray800,
  },

  // Lower Section (Amount and Details)
  lowerSection: {
    marginTop: 'auto',
  },

  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },

  amountText: {
    fontSize: 18,
    fontWeight: '800',
    color: theme.colors.error,
  },

  frequencyBadge: {
    backgroundColor: theme.colors.info,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },

  frequencyText: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.white,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  dateText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.gray500,
  },

  merchantText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.gray500,
    maxWidth: 120,
  },

  // Action Indicator
  actionIndicator: {
    marginLeft: 8,
    justifyContent: 'center',
  },
});

export default RecurringTransactionLogBox;