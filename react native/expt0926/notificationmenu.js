import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  PanResponder,
  Animated
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BellIcon } from './BellIcon';
import { NotificationLogBox } from './notificationlogbox';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Theme colors
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray700: '#334155',
    gray800: '#1e293b',
    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444',
    info: '#3b82f6',
  },
};

export const NotificationMenu = ({
  visible = false,
  notifications = [],
  onClose,
  onClearAll,
  onMarkAsRead,
  onNotificationPress,
  onDeleteNotification,
  onBudgetLimitIncrease,
  unreadCount = 0,
  categories = [], // Add categories for live updates
  categoryRefreshTrigger = 0 // Add category refresh trigger
}) => {
  
  // Debug log to verify component is receiving props properly
  console.log('🔔 NotificationMenu rendered:', {
    visible,
    notificationsCount: notifications.length,
    hasOnBudgetLimitIncrease: !!onBudgetLimitIncrease,
    categoryRefreshTrigger,
    categoriesCount: categories.length
  });
  const [selectedNotification, setSelectedNotification] = useState(null);

  // Grouped notifications by type
  const groupedNotifications = useMemo(() => {
    const groups = {
      unread: [],
      today: [],
      yesterday: [],
      older: []
    };

    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    notifications.forEach(notification => {
      const notificationDate = new Date(notification.timestamp);
      const isToday = notificationDate.toDateString() === today.toDateString();
      const isYesterday = notificationDate.toDateString() === yesterday.toDateString();

      if (!notification.isRead) {
        groups.unread.push(notification);
      } else if (isToday) {
        groups.today.push(notification);
      } else if (isYesterday) {
        groups.yesterday.push(notification);
      } else {
        groups.older.push(notification);
      }
    });

    return groups;
  }, [notifications]);

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'budget_alert': return 'warning-outline';
      case 'transaction': return 'card-outline';
      case 'reminder': return 'alarm-outline';
      case 'system': return 'settings-outline';
      case 'update': return 'download-outline';
      default: return 'notifications-outline';
    }
  };

  const getNotificationColor = (type, isRead) => {
    const colors = {
      budget_alert: '#ff4444',      // Red for budget exceeded (same as category limit error)
      spending_limit: '#ff8800',    // Orange for spending limit warning  
      transaction: theme.colors.primary,
      reminder: theme.colors.info,
      system: theme.colors.gray500,
      update: theme.colors.success,
      achievement: '#06b6d4',       // Türkiz for achievements
    };
    
    const color = colors[type] || theme.colors.gray500;
    // No opacity - always full color for better visibility on colored background
    return color;
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffHours = Math.floor((now - date) / (1000 * 60 * 60));
    
    if (diffHours < 1) {
      const diffMinutes = Math.floor((now - date) / (1000 * 60));
      return diffMinutes < 1 ? 'Most' : `${diffMinutes} perce`;
    } else if (diffHours < 24) {
      return `${diffHours} órája`;
    } else {
      return date.toLocaleDateString('hu-HU', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    }
  };

  const renderNotificationItem = (notification, index) => {
    const [swipeState] = useState({
      pan: new Animated.Value(0),
      isDragging: false
    });
    
    const handleSwipeAction = (direction) => {
      if (direction === 'left') {
        // Left swipe: Increase budget limit by 25%
        console.log('🔥🔥🔥 LEFT SWIPE DETECTED: Increasing budget limit for', notification.categoryName);
        console.log('🔥🔥🔥 Notification data:', notification);
        console.log('🔥🔥🔥 Has onBudgetLimitIncrease callback:', !!onBudgetLimitIncrease);
        if (onBudgetLimitIncrease) {
          console.log('🔥🔥🔥 CALLING onBudgetLimitIncrease callback...');
          onBudgetLimitIncrease(notification);
          console.log('🔥🔥🔥 onBudgetLimitIncrease callback CALLED');
        } else {
          console.log('🔥🔥🔥 ERROR: onBudgetLimitIncrease callback is missing!');
        }
      } else if (direction === 'right') {
        // Right swipe: Delete notification
        console.log('➡️ Right swipe: Deleting notification', notification.id);
        onDeleteNotification && onDeleteNotification(notification.id);
      }
      
      // Reset position
      Animated.spring(swipeState.pan, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    };
    
    const panResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        return Math.abs(gestureState.dx) > 10;
      },
      
      onPanResponderGrant: () => {
        swipeState.isDragging = true;
      },
      
      onPanResponderMove: (evt, gestureState) => {
        // Limit swipe distance to screen width / 3
        const maxSwipe = screenWidth / 3;
        const clampedDx = Math.max(-maxSwipe, Math.min(maxSwipe, gestureState.dx));
        swipeState.pan.setValue(clampedDx);
      },
      
      onPanResponderRelease: (evt, gestureState) => {
        swipeState.isDragging = false;
        const swipeThreshold = 80;
        
        if (gestureState.dx > swipeThreshold) {
          // Right swipe - delete
          handleSwipeAction('right');
        } else if (gestureState.dx < -swipeThreshold) {
          // Left swipe - increase limit
          handleSwipeAction('left');
        } else {
          // Not enough swipe, return to center
          Animated.spring(swipeState.pan, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    });
    
    const swipeBackgroundColor = swipeState.pan.interpolate({
      inputRange: [-screenWidth/3, -80, 0, 80, screenWidth/3],
      outputRange: ['#22c55e', '#22c55e', 'transparent', '#ef4444', '#ef4444'],
      extrapolate: 'clamp',
    });
    
    return (
      <View style={styles.notificationWrapper}>
        <Animated.View 
          style={[
            styles.swipeBackground,
            { backgroundColor: swipeBackgroundColor }
          ]}
        >
          <View style={styles.swipeIcons}>
            <Ionicons 
              name="trending-up" 
              size={24} 
              color="white" 
              style={styles.leftSwipeIcon}
            />
            <Ionicons 
              name="trash-outline" 
              size={24} 
              color="white" 
              style={styles.rightSwipeIcon}
            />
          </View>
        </Animated.View>
        
        <Animated.View
          style={[
            styles.notificationItemContainer,
            {
              transform: [{ translateX: swipeState.pan }]
            }
          ]}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity
            style={[
              styles.notificationItem,
              { backgroundColor: getNotificationColor(notification.type, notification.isRead) }
            ]}
            onPress={() => {
              if (!swipeState.isDragging) {
                setSelectedNotification(notification);
                onNotificationPress && onNotificationPress(notification);
                onMarkAsRead && onMarkAsRead(notification.id);
              }
            }}
            activeOpacity={0.7}
          >
            <View style={styles.notificationContent}>
              <Text style={styles.notificationTitle}>
                {notification.title}
              </Text>
              <Text style={styles.notificationMessage} numberOfLines={1}>
                {notification.message}
              </Text>
              <Text style={styles.notificationTime}>
                {formatTimestamp(notification.timestamp)}
              </Text>
            </View>
            
            {!notification.isRead && <View style={styles.unreadDot} />}
          </TouchableOpacity>
        </Animated.View>
      </View>
    );
  };

  const renderNotificationGroup = (title, notifications, icon) => {
    if (notifications.length === 0) return null;

    return (
      <View style={styles.notificationGroup}>
        <View style={styles.groupHeader}>
          <Ionicons name={icon} size={16} color={theme.colors.gray500} />
          <Text style={styles.groupTitle}>{title} ({notifications.length})</Text>
        </View>
        {notifications.map(renderNotificationItem)}
      </View>
    );
  };

  if (!visible) return null;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={onClose} style={styles.closeButton}>
            <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
          </TouchableOpacity>
          <View style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: '#ffffff',
            justifyContent: 'center',
            alignItems: 'center',
            shadowColor: '#000000',
            shadowOffset: { width: 0, height: 3 },
            shadowOpacity: 0.15,
            shadowRadius: 4,
            elevation: 3,
            borderWidth: 1,
            borderColor: '#f1f5f9',
          }}>
            <BellIcon 
              size={20}
              color={unreadCount > 0 ? '#06b6d4' : '#64748b'}
              filled={unreadCount > 0}
              unreadCount={unreadCount}
              showBadge={unreadCount > 0}
            />
          </View>
          <Text style={styles.headerTitle}>Értesítések</Text>
        </View>
        
        {notifications.length > 0 && (
          <TouchableOpacity onPress={onClearAll} style={styles.clearButton}>
            <Text style={styles.clearButtonText}>Összes törlése</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Notification List */}
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {notifications.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="notifications-off-outline" size={48} color={theme.colors.gray300} />
            <Text style={styles.emptyTitle}>Nincsenek értesítések</Text>
            <Text style={styles.emptyMessage}>
              Itt jelennek meg a költségvetés figyelmeztetések, tranzakció értesítések és egyéb fontos információk.
            </Text>
          </View>
        ) : (
          <>
            {renderNotificationGroup('Olvasatlan', groupedNotifications.unread, 'mail-unread-outline')}
            {renderNotificationGroup('Ma', groupedNotifications.today, 'today-outline')}
            {renderNotificationGroup('Tegnap', groupedNotifications.yesterday, 'calendar-outline')}
            {renderNotificationGroup('Régebbi', groupedNotifications.older, 'archive-outline')}
          </>
        )}
      </ScrollView>

      {/* Notification Detail Modal */}
      {selectedNotification && (
        <NotificationLogBox
          visible={!!selectedNotification}
          notification={selectedNotification}
          onClose={() => setSelectedNotification(null)}
          onMarkAsRead={() => onMarkAsRead && onMarkAsRead(selectedNotification.id)}
          onBudgetLimitIncrease={onBudgetLimitIncrease} // Pass budget limit increase callback
          onDelete={(id) => {
            // Handle notification deletion
            setSelectedNotification(null);
          }}
          categories={categories} // Pass categories for live updates
          categoryRefreshTrigger={categoryRefreshTrigger} // Pass refresh trigger
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.white,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
    backgroundColor: theme.colors.white,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  closeButton: {
    marginRight: 16,
    padding: 4,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.colors.gray800,
    marginLeft: 12,
    marginRight: 12,
  },
  unreadBadge: {
    backgroundColor: theme.colors.error,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: 'center',
  },
  unreadBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: theme.colors.white,
  },
  clearButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  clearButtonText: {
    fontSize: 14,
    color: theme.colors.error,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
  },
  notificationGroup: {
    marginBottom: 24,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: theme.colors.gray100,
  },
  groupTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray700,
    marginLeft: 8,
  },
  notificationWrapper: {
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  notificationItem: {
    minHeight: 70,                    // Same as SummaryPill
    borderRadius: 25,                 // Same as SummaryPill  
    paddingHorizontal: 16,            // Same as SummaryPill
    paddingVertical: 12,              // Same as SummaryPill
    borderWidth: 1,                   // Same as SummaryPill
    borderColor: theme.colors.gray200, // Same border color as SummaryPill
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,               // Same shadow as SummaryPill
    shadowRadius: 3,                  // Same shadow radius as SummaryPill
    elevation: 2,                     // Same elevation as SummaryPill
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  notificationContent: {
    flex: 1,
    paddingVertical: 0,
  },
  notificationTitle: {
    fontSize: 16,
    fontWeight: '700',                // Bold weight like NotificationPill
    color: theme.colors.white,        // White text on colored background
    marginBottom: 2,
  },
  notificationMessage: {
    fontSize: 14,
    color: theme.colors.white,        // White text on colored background  
    lineHeight: 18,
    opacity: 0.9,                     // Slightly transparent for hierarchy
  },
  notificationTime: {
    fontSize: 12,
    color: theme.colors.white,        // White text on colored background
    opacity: 0.7,                     // More transparent for less emphasis
    marginTop: 4,
  },
  unreadDot: {
    width: 12,                        // Slightly larger for better visibility
    height: 12,
    borderRadius: 6,
    backgroundColor: theme.colors.white,
    marginLeft: 12,
    opacity: 0.9,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 100,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: theme.colors.gray700,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 14,
    color: theme.colors.gray500,
    textAlign: 'center',
    lineHeight: 20,
  },
  // Swipe gesture styles
  swipeBackground: {
    position: 'absolute',
    top: 8,
    left: 20,
    right: 20,
    bottom: 8,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
  },
  swipeIcons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 30,
  },
  leftSwipeIcon: {
    opacity: 0.8,
  },
  rightSwipeIcon: {
    opacity: 0.8,
  },
  notificationItemContainer: {
    // This will be animated
  },
});

export default NotificationMenu;