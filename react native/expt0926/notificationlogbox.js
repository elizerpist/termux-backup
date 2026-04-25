import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Alert,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BellIcon } from './BellIcon';
import { DeleteConfirm } from './deleteconfirm';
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
  console.log('🎨 NotificationLogBox getBackgroundColor - themeSettings:', themeSettings);
  console.log('🎨 NotificationLogBox getBackgroundColor - cardColor:', themeSettings?.cardColor);
  switch (themeSettings?.cardColor) {
    case 'white':
      console.log('🎨 NotificationLogBox returning white background');
      return '#ffffff';
    case 'lightgray':
      console.log('🎨 NotificationLogBox returning lightgray background');
      return '#f1f5f9';
    case 'darkgray':
      console.log('🎨 NotificationLogBox returning darkgray background');
      return '#e2e8f0';
    default:
      console.log('🎨 NotificationLogBox returning default gray background');
      return '#f1f5f9';
  }
};

// Get logbox background color based on boxColor theme setting
const getLogboxBackgroundColor = (themeSettings) => {
  console.log('🎨 NotificationLogBox getLogboxBackgroundColor:', themeSettings?.boxColor);
  switch (themeSettings?.boxColor) {
    case 'white':
      return '#ffffff'; // Solid white (no transparency)
    case 'gray':
      return '#fdfdfe'; // Even lighter gray - almost white
    default:
      return '#ffffff'; // Default solid white
  }
};

export const NotificationLogBox = ({
  visible = true,
  notification,
  onClose,
  onNext,
  onPrevious,
  onDelete,
  onMarkAsRead,
  onBudgetLimitIncrease, // Add callback for budget limit increase
  position = 0,
  totalLogs = 1,
  style,
  categories = [], // Add categories prop for live updates
  categoryRefreshTrigger = 0, // Add refresh trigger
  themeSettings = { cardColor: 'lightgray', boxColor: 'white' }, // Add theme settings prop
}) => {
  const slideAnimation = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const swipeRightAnimation = useRef(new Animated.Value(0)).current;
  const swipeLeftAnimation = useRef(new Animated.Value(0)).current;
  const [isAnimating, setIsAnimating] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [limitIncreased, setLimitIncreased] = useState(false);

  // Default notification if none provided
  const defaultNotification = {
    id: '1',
    type: 'system',
    title: 'Rendszer értesítés',
    message: 'Nincs aktív értesítés',
    timestamp: new Date().toISOString(),
    isRead: false,
    priority: 'normal'
  };

  const currentNotification = notification || defaultNotification;
  
  // Debug log to verify callback prop is received
  console.log('🔔 NotificationLogBox rendered with props:', {
    hasOnBudgetLimitIncrease: !!onBudgetLimitIncrease,
    onBudgetLimitIncreaseType: typeof onBudgetLimitIncrease,
    categoryRefreshTrigger,
    categoriesCount: categories.length,
    notificationType: currentNotification.type
  });

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'budget_alert': return 'warning-outline';
      case 'transaction': return 'card-outline';
      case 'reminder': return 'alarm-outline';
      case 'system': return 'settings-outline';
      case 'update': return 'download-outline';
      case 'achievement': return 'trophy-outline';
      case 'spending_limit': return 'speedometer-outline';
      case 'recurring_transaction_alert': return 'repeat-outline';
      default: return 'notifications-outline';
    }
  };

  const getNotificationColor = (type, isRead = false) => {
    const colors = {
      'budget_alert': '#f59e0b',
      'transaction': '#22c55e',
      'reminder': '#3b82f6',
      'system': '#64748b',
      'update': '#8b5cf6',
      'achievement': '#10b981',
      'spending_limit': '#ef4444',
      'recurring_transaction_alert': '#06b6d4',
    };
    
    const color = colors[type] || '#64748b';
    return isRead ? `${color}80` : color; // Add opacity if read
  };

  // Get category color from live categories, notification data or fallback to name mapping
  const getCategoryColor = (notification) => {
    // PRIORITY 1: Use live categories if available and categoryId matches
    if (categories && categories.length > 0 && notification?.categoryId) {
      const liveCategory = categories.find(cat => 
        cat.transactionCategoryID === parseInt(notification.categoryId)
      );
      if (liveCategory) {
        // Extract color from live category (handle both single color and array format)
        let color = liveCategory.backgroundColor || liveCategory.bgColor;
        if (!color && liveCategory.color) {
          // Handle array format: ["#38bdf8","#38bdf8"] -> "#38bdf8"
          color = Array.isArray(liveCategory.color) ? liveCategory.color[0] : liveCategory.color;
        }
        console.log(`🎨 NotificationLogBox: Using LIVE category color: ${color} for ${liveCategory.name} (trigger: ${categoryRefreshTrigger})`);
        if (color) {
          return color;
        }
      }
    }
    
    // PRIORITY 2: Use the categoryColor from notification data
    if (notification && notification.categoryColor) {
      console.log(`🎨 NotificationLogBox: Using notification categoryColor: ${notification.categoryColor}`);
      return notification.categoryColor;
    }
    
    // PRIORITY 3: Fallback to category name mapping if no other data available
    const categoryName = notification?.categoryName;
    if (!categoryName) return theme.colors.primary;
    
    const categoryColors = {
      'Élelmiszer': '#22c55e',
      'Élelmiszer3': '#ec4899',
      'Szórakozás': '#8b5cf6',
      'Szoker': '#14b8a6',
      'Gggg': '#38bdf8',
      'Nnn': '#f97316',
      'Közlekedés': '#f59e0b',
      'Lakhatás': '#ef4444',
      'Egészség': '#06b6d4',
      'Ruházat': '#ec4899',
      'Oktatás': '#3b82f6',
      'Egyéb': '#64748b',
      'Bevétel': '#22c55e',
      'Megtakarítás': '#10b981',
      'Fizetés jjgees': '#84cc16',
      'Bg': '#84cc16',
      'Gghh': '#64748b',
      'Zzuiio': '#e11d48',
      'I': '#ec4899',
      'Exp': '#64748b',
      'Új kategória': '#7c3aed',
    };
    
    console.log(`🎨 NotificationLogBox: Using fallback color for ${categoryName}`);
    return categoryColors[categoryName] || theme.colors.primary;
  };

  // Get category icon from live categories, notification data or fallback to name mapping
  const getCategoryIcon = (notification) => {
    // Convert backend icon names to Ionicons-compatible names
    const iconMap = {
      'heart': 'heart-outline',
      'cart': 'cart-outline', 
      'restaurant': 'restaurant-outline',
      'musical-notes': 'musical-notes-outline',
      'flag': 'flag-outline',
      'game-controller': 'game-controller-outline',
      'bicycle': 'bicycle-outline',
      'laptop': 'laptop-outline',
      'book': 'book-outline',
      'bag': 'bag-outline',
      'home': 'home-outline',
    };
    
    // PRIORITY 1: Use live categories if available and categoryId matches
    if (categories && categories.length > 0 && notification?.categoryId) {
      const liveCategory = categories.find(cat => 
        cat.transactionCategoryID === parseInt(notification.categoryId)
      );
      if (liveCategory && liveCategory.icon) {
        const ionicon = iconMap[liveCategory.icon] || `${liveCategory.icon}-outline`;
        console.log(`🎨 NotificationLogBox: Using LIVE category icon: ${liveCategory.icon} → ${ionicon} for ${liveCategory.name} (trigger: ${categoryRefreshTrigger})`);
        return ionicon;
      }
    }
    
    // PRIORITY 2: Use the categoryIcon from notification data
    if (notification && notification.categoryIcon) {
      const ionicon = iconMap[notification.categoryIcon] || `${notification.categoryIcon}-outline`;
      console.log(`🎨 NotificationLogBox: Using notification categoryIcon: ${notification.categoryIcon} → ${ionicon}`);
      return ionicon;
    }
    
    // PRIORITY 3: Fallback to category name mapping if no other data available
    const categoryName = notification?.categoryName;
    if (!categoryName) return 'help-outline';
    
    const categoryIcons = {
      'Élelmiszer': 'restaurant-outline',
      'Élelmiszer3': 'musical-notes-outline',
      'Szórakozás': 'musical-notes-outline', 
      'Szoker': 'bag-outline',
      'Gggg': 'cart-outline',
      'Nnn': 'heart-outline',
      'Közlekedés': 'car-outline',
      'Lakhatás': 'home-outline',
      'Egészség': 'medical-outline',
      'Ruházat': 'shirt-outline',
      'Oktatás': 'school-outline',
      'Egyéb': 'ellipsis-horizontal-outline',
      'Bevétel': 'trending-up-outline',
      'Megtakarítás': 'wallet-outline',
      'Fizetés jjgees': 'home-outline',
      'Bg': 'cart-outline',
      'Gghh': 'restaurant-outline',
      'Zzuiio': 'book-outline',
      'I': 'flag-outline',
      'Exp': 'bicycle-outline',
      'Új kategória': 'game-controller-outline',
    };
    
    console.log(`🎨 NotificationLogBox: Using fallback icon for ${categoryName}`);
    return categoryIcons[categoryName] || 'help-outline';
  };

  // Extract time from timestamp (format: "14:23")
  const getTimeFromTimestamp = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  };

  // Get notification text content based on type
  const getNotificationText = (notification) => {
    switch (notification.type) {
      case 'recurring_transaction_alert':
        return notification.recurringName || 'Fizetés';
      case 'budget_alert':
        const suffix = limitIncreased ? ' ✓ +25%' : '';
        return `${notification.categoryName || 'Kategória'} limit${suffix}`;
      case 'monthly_budget_alert':
        return `Havi limit ${notification.yearMonth || ''}`;
      default:
        return notification.title || 'Értesítés';
    }
  };

  // Get notification amount text (for budget alerts) - removed as per user request
  const getNotificationAmount = (notification) => {
    // User requested no numbers on budget alert boxes
    return null;
  };

  // Generate formatted notification message for preview
  const getFormattedNotificationMessage = (notification) => {
    const baseText = getNotificationText(notification);
    const prefix = notification.type === 'recurring_transaction_alert' ? 'Ismétlődő: ' : '';
    return `${prefix}${baseText}`;
  };

  const handleMarkAsRead = () => {
    if (!currentNotification.isRead) {
      HapticFeedback.lightImpact();
      onMarkAsRead && onMarkAsRead(currentNotification.id);
    }
  };

  const handleDelete = () => {
    setShowDeleteConfirm(true);
    HapticFeedback.mediumImpact();
  };

  const confirmDelete = () => {
    setShowDeleteConfirm(false);
    HapticFeedback.heavyImpact();
    onDelete && onDelete(currentNotification.id);
    // Reset animation after delete (matching TransactionLogBox)
    swipeRightAnimation.setValue(0);
  };

  const cancelDelete = () => {
    setShowDeleteConfirm(false);
    // Reset swipe animation to original position
    swipeRightAnimation.setValue(0);
  };

  // Handle mark as read function for left swipe (or budget limit increase for budget alerts)
  const handleMarkAsReadSwipe = async () => {
    if (currentNotification.type === 'budget_alert') {
      console.log('🔍 NotificationBox: Left swipe detected on budget alert - increasing limit by 25%');
      console.log('🔍 NotificationBox: Notification data:', currentNotification);
      console.log('🔍 NotificationBox: onBudgetLimitIncrease callback available:', !!onBudgetLimitIncrease);
      console.log('🔍🔍🔍 ABOUT TO CALL handleBudgetLimitIncrease... FORCE RELOAD');
      try {
        await handleBudgetLimitIncrease();
        console.log('🔍🔍🔍 SUCCESSFULLY CALLED handleBudgetLimitIncrease');
      } catch (error) {
        console.error('🔍🔍🔍 ERROR CALLING handleBudgetLimitIncrease:', error);
      }
    } else {
      console.log('🔍 NotificationBox: Left swipe detected - marking as read');
      if (onMarkAsRead && !currentNotification.isRead) {
        onMarkAsRead(currentNotification.id);
        HapticFeedback.lightImpact();
      }
    }
    // Reset swipe animation after action (matching TransactionLogBox)
    swipeLeftAnimation.setValue(0);
  };

  // Handle budget limit increase by 25%
  const handleBudgetLimitIncrease = async () => {
    if (currentNotification.type !== 'budget_alert') return;
    
    try {
      console.log('💥💥💥 NOTIFICATIONLOGBOX: handleBudgetLimitIncrease called!');
      console.log('💥💥💥 NOTIFICATIONLOGBOX: currentNotification:', currentNotification);
      console.log('💥💥💥 NOTIFICATIONLOGBOX: onBudgetLimitIncrease available:', !!onBudgetLimitIncrease);
      console.log('💥💥💥 NOTIFICATIONLOGBOX: onBudgetLimitIncrease type:', typeof onBudgetLimitIncrease);
      console.log('💥💥💥 NOTIFICATIONLOGBOX: onBudgetLimitIncrease value:', onBudgetLimitIncrease);
      
      // Use the callback instead of direct API call to ensure proper app state refresh
      if (onBudgetLimitIncrease && typeof onBudgetLimitIncrease === 'function') {
        console.log('💥💥💥 NOTIFICATIONLOGBOX: CALLING CALLBACK...');
        await onBudgetLimitIncrease(currentNotification);
        HapticFeedback.success();
        setLimitIncreased(true);
        console.log('💥💥💥 NOTIFICATIONLOGBOX: CALLBACK COMPLETED - floating bars should refresh');
      } else {
        console.error('💥💥💥 NOTIFICATIONLOGBOX: CALLBACK NOT AVAILABLE!');
        console.error('💥💥💥 NOTIFICATIONLOGBOX: onBudgetLimitIncrease is:', onBudgetLimitIncrease);
        HapticFeedback.error();
        Alert.alert('Hiba', 'Nem sikerült megnövelni a limitet!');
      }
    } catch (error) {
      console.error('💥💥💥 NOTIFICATIONLOGBOX: Error in handleBudgetLimitIncrease:', error);
      HapticFeedback.error();
      Alert.alert('Hiba', 'Hálózati hiba történt!');
    }
  };

  // Bidirectional swipe PanResponder - right for delete, left for mark as read (matching transactionlogbox pattern)
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // Don't capture if currently animating
      return !isAnimating;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // OPTIMIZED GESTURE DETECTION: Only process meaningful movements (matching transactionlogbox)
      const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1; // Very lenient horizontal
      const hasMinDistance = Math.abs(gestureState.dx) > 15; // Increased threshold to reduce noise
      const isNotificationSwipe = Math.abs(gestureState.dx) < 120; // Wider capture zone
      
      const shouldRespond = isHorizontal && hasMinDistance && isNotificationSwipe && !isAnimating;
      
      // Only log meaningful gesture attempts (reduce console spam)
      if (hasMinDistance && isHorizontal) {
        console.log('🔔 NotificationBox gesture detected:', {
          dx: gestureState.dx,
          dy: gestureState.dy,
          shouldRespond: shouldRespond
        });
      }
      
      return shouldRespond;
    },
    onPanResponderGrant: (evt, gestureState) => {
      // PRIORITY CLAIM: Immediately claim the gesture to prevent background interference (matching transactionlogbox)
      console.log('🎯 NotificationBox: Claimed gesture - blocking background swipe');
      // Reset animations when gesture starts to prevent stale state
      swipeRightAnimation.setValue(0);
      swipeLeftAnimation.setValue(0);
    },
    onPanResponderTerminationRequest: (evt, gestureState) => {
      // NEVER TERMINATE: NotificationBox has absolute priority over its gestures (matching transactionlogbox)
      console.log('🔒 NotificationBox: REFUSING termination - notification has absolute control');
      return false; // Never allow background to take over notification gestures
    },
    onPanResponderMove: (evt, gestureState) => {
      if (gestureState.dx > 0) {
        // Swipe right - delete (positive dx)
        const swipeDistance = Math.max(0, gestureState.dx);
        swipeRightAnimation.setValue(swipeDistance);
        swipeLeftAnimation.setValue(0); // Reset left animation
      } else if (gestureState.dx < 0) {
        // Swipe left - mark as read (negative dx, convert to positive)
        const swipeDistance = Math.max(0, -gestureState.dx);
        swipeLeftAnimation.setValue(swipeDistance);
        swipeRightAnimation.setValue(0); // Reset right animation
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dx > 80) {
        // Swipe right more than 80px - trigger delete confirmation (matching transactionlogbox threshold)
        console.log('🔔 NotificationBox: Swipe right detected - showing delete dialog');
        handleDelete();
      } else if (gestureState.dx < -80) {
        // Swipe left more than 80px - trigger mark as read (matching transactionlogbox threshold)
        console.log('🔔 NotificationBox: Swipe left detected - marking as read');
        handleMarkAsReadSwipe();
      } else {
        // Not swiped far enough - spring back to original position (matching transactionlogbox)
        Animated.parallel([
          Animated.spring(swipeRightAnimation, {
            toValue: 0,
            useNativeDriver: true,
          }),
          Animated.spring(swipeLeftAnimation, {
            toValue: 0,
            useNativeDriver: true,
          })
        ]).start();
      }
    },
    onPanResponderTerminate: (evt, gestureState) => {
      // Gesture was terminated by another responder - reset animations (matching transactionlogbox)
      Animated.parallel([
        Animated.spring(swipeRightAnimation, {
          toValue: 0,
          useNativeDriver: true,
        }),
        Animated.spring(swipeLeftAnimation, {
          toValue: 0,
          useNativeDriver: true,
        })
      ]).start();
    },
  });

  // Slide in/out animation
  React.useEffect(() => {
    Animated.spring(slideAnimation, {
      toValue: visible ? 1 : 0,
      useNativeDriver: true,
      tension: 100,
    }).start();
  }, [visible]);

  if (!visible) return null;

  return (
    <View style={[styles.container, { backgroundColor: 'transparent' }, style]}>
      <Animated.View
        style={[
          styles.logBox,
          {
            transform: [
              { translateY: slideAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [30, 0], // Matching TransactionLogBox (reduced from 50 to 30)
              })},
              { scale: slideAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: [0.95, 1], // Matching TransactionLogBox scale animation
              })},
              { translateX: Animated.add(
                swipeRightAnimation.interpolate({
                  inputRange: [0, 100],
                  outputRange: [0, 20], // Matching TransactionLogBox (reduced movement, stay within margins)
                  extrapolate: 'clamp',
                }),
                swipeLeftAnimation.interpolate({
                  inputRange: [0, 100],
                  outputRange: [0, -20], // Matching TransactionLogBox (reduced movement, stay within margins)
                  extrapolate: 'clamp',
                })
              )},
            ],
            opacity: slideAnimation,
          },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Red border for delete (right swipe) - matching TransactionLogBox */}
        <Animated.View
          style={[
            styles.redBorder,
            {
              opacity: swipeRightAnimation.interpolate({
                inputRange: [0, 20, 40, 80],
                outputRange: [0, 0.3, 0.6, 1],
                extrapolate: 'clamp',
              }),
              borderColor: theme.colors.error,
            },
          ]}
        />
        
        {/* Turquoise border for mark as read (left swipe) - matching TransactionLogBox */}
        <Animated.View
          style={[
            styles.turquoiseBorder,
            {
              opacity: swipeLeftAnimation.interpolate({
                inputRange: [0, 20, 40, 80],
                outputRange: [0, 0.3, 0.6, 1],
                extrapolate: 'clamp',
              }),
              borderColor: theme.colors.primary, // Turquoise color
            },
          ]}
        />

        <View style={[styles.logContainer, { backgroundColor: getLogboxBackgroundColor(themeSettings) }]}>
          {/* Top section with icon and 2 text rows */}
          <View style={[styles.topSection, { backgroundColor: 'transparent' }]}>
            {/* Icon on the left */}
            <View style={[
              styles.iconCircle,
              { backgroundColor: getCategoryColor(currentNotification) }
            ]}>
              {currentNotification.type === 'recurring_transaction_alert' ? (
                <Ionicons 
                  name={getCategoryIcon(currentNotification)} 
                  size={24} 
                  color={theme.colors.white} 
                />
              ) : currentNotification.type === 'budget_alert' ? (
                <BellIcon 
                  size={24} 
                  color={theme.colors.white}
                  filled={true}
                  showBadge={false}
                />
              ) : currentNotification.type === 'monthly_budget_alert' ? (
                <Ionicons 
                  name="calendar-outline" 
                  size={24} 
                  color={theme.colors.white} 
                />
              ) : (
                <BellIcon 
                  size={24} 
                  color={theme.colors.white}
                  filled={true}
                  showBadge={false}
                />
              )}
            </View>
            
            {/* Two rows next to icon */}
            <View style={[styles.textContent, { backgroundColor: 'transparent' }]}>
              {/* Top row: notification type */}
              <Text style={styles.notificationType}>
                {currentNotification.type === 'recurring_transaction_alert' 
                  ? 'Ismétlődő tranzakció' 
                  : currentNotification.type === 'monthly_budget_alert' 
                    ? 'Havi limit alert'
                    : 'Limit alert'
                }
              </Text>
              
              {/* Bottom row: specific name */}
              <Text style={styles.notificationName}>
                {getNotificationText(currentNotification)}
              </Text>
            </View>
          </View>
          
          {/* Bottom section: notification content details */}
          <View style={[styles.contentSection, { backgroundColor: 'transparent' }]}>
            {currentNotification.type === 'recurring_transaction_alert' ? (
              <View style={styles.transactionDetails}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Összeg:</Text>
                  <Text style={styles.detailValue}>
                    {currentNotification.amount ? `${currentNotification.amount} Ft` : 'N/A'}
                  </Text>
                </View>
                <Text style={styles.statusInfo}>Automatikusan levonva</Text>
              </View>
            ) : currentNotification.type === 'budget_alert' ? (
              <View style={styles.budgetDetails}>
                <Text style={styles.detailLabel}>Túllépett összeg:</Text>
                <Text style={styles.detailValue}>
                  {currentNotification.overAmount ? `+${currentNotification.overAmount} Ft` : 'N/A'}
                </Text>
                <Text style={styles.detailSubtext}>
                  Kategória limit: {currentNotification.budgetLimit ? `${currentNotification.budgetLimit} Ft` : 'N/A'}
                </Text>
                <Text style={styles.statusInfo}>Figyelmeztetés aktiválva</Text>
              </View>
            ) : currentNotification.type === 'monthly_budget_alert' ? (
              <View style={styles.monthlyDetails}>
                <Text style={styles.detailLabel}>Havi költés:</Text>
                <Text style={styles.detailValue}>
                  {currentNotification.monthlySpent ? `${currentNotification.monthlySpent} Ft` : 'N/A'}
                </Text>
                <Text style={styles.detailSubtext}>
                  Havi limit: {currentNotification.monthlyLimit ? `${currentNotification.monthlyLimit} Ft` : 'N/A'}
                </Text>
                <Text style={styles.statusInfo}>Havi riport generálva</Text>
              </View>
            ) : (
              <View style={styles.genericDetails}>
                <Text style={styles.detailMessage}>
                  {currentNotification.message || 'Részletek nem állnak rendelkezésre'}
                </Text>
                <Text style={styles.statusInfo}>Értesítés elküldve</Text>
              </View>
            )}
          </View>
        </View>

        {/* Removed unread indicator - no blue dots per user request */}
      </Animated.View>

      {/* Delete confirmation */}
      <DeleteConfirm
        visible={showDeleteConfirm}
        title="Értesítés törlése"
        message="Biztosan törölni szeretnéd ezt az értesítést?"
        confirmText="Törlés"
        cancelText="Mégse"
        onConfirm={confirmDelete}
        onClose={cancelDelete}
        merchantName={getFormattedNotificationMessage(currentNotification)}
        timestamp={new Date(currentNotification.timestamp).toLocaleTimeString('hu-HU', {
          hour: '2-digit',
          minute: '2-digit'
        })}
        categoryIcon={getNotificationIcon(currentNotification.type)}
        categoryColor={getNotificationColor(currentNotification.type, currentNotification.isRead)}
      />

    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    marginVertical: 0, // Remove margin, use padding instead
    marginHorizontal: 0,
    // backgroundColor removed - now dynamic via inline style
    paddingHorizontal: 0, // Remove horizontal padding - NotificationManager already provides it
    paddingVertical: 4, // Light gray padding between notifications
  },
  logBox: {
    marginHorizontal: 0,
    zIndex: 100,
    width: '100%',
    alignSelf: 'center',
  },
  redBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 25,
    borderWidth: 3,
    zIndex: 101,
    pointerEvents: 'none',
  },
  turquoiseBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 25,
    borderWidth: 3,
    zIndex: 101,
    pointerEvents: 'none',
  },
  logContainer: {
    flexDirection: 'column', // Vertical layout for notification logbox
    alignItems: 'stretch',
    // backgroundColor removed - now dynamic via inline style
    borderRadius: 25,
    paddingHorizontal: 16, // Same as TransactionLogBox
    paddingVertical: 12, // Same as TransactionLogBox (was 24)
    minHeight: 140, // Max 2x TransactionLogBox height (70px x 2)
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
    position: 'relative',
    alignSelf: 'stretch',
    flexShrink: 1,
    maxWidth: '100%',
  },
  
  topSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16, // More space below the top section
  },

  textContent: {
    flex: 1,
    justifyContent: 'center',
  },

  notificationType: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },

  notificationName: {
    fontSize: 13,
    color: theme.colors.gray600,
    fontWeight: '500',
  },

  bottomSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  contentSection: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray200,
  },

  transactionDetails: {
    flex: 1,
  },

  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },

  budgetDetails: {
    flex: 1,
  },

  monthlyDetails: {
    flex: 1,
  },

  genericDetails: {
    flex: 1,
  },

  detailLabel: {
    fontSize: 12,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  detailValue: {
    fontSize: 14,
    color: theme.colors.error,
    fontWeight: '600',
  },

  detailSubtext: {
    fontSize: 11,
    color: theme.colors.gray500,
    marginTop: 4,
    fontStyle: 'italic',
  },

  detailMessage: {
    fontSize: 12,
    color: theme.colors.gray600,
    fontStyle: 'italic',
  },

  statusInfo: {
    fontSize: 10,
    color: theme.colors.primary,
    fontWeight: '500',
    textAlign: 'right',
    marginTop: 4,
  },

  notificationTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray800,
    flex: 1,
  },

  categoryName: {
    fontSize: 13,
    color: theme.colors.gray600,
    flex: 1,
  },

  limitAmount: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12, // Same spacing as TransactionLogBox
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: 4,
  },
  notificationText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 2,
    textAlign: 'left',
  },
  positionIndicator: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
  },
  rightContent: {
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    paddingTop: 4,
    minWidth: 80,
    marginRight: 0,
  },
  amount: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
    color: theme.colors.gray800,
  },
  timestamp: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
  },
  unreadIndicator: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
  },
});

export default NotificationLogBox;