import React, { useState, useMemo, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  PanResponder,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import HapticFeedback from './haptics';
import { NotificationLogBox } from './notificationlogbox';
import { BellIcon } from './BellIcon';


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

// Get background color based on theme settings - TRANSPARENT for floating mode
const getBackgroundColor = (themeSettings) => {
  // Always return transparent for floating managers
  return 'transparent';
};

export const NotificationManager = ({
  notifications = [],
  unreadCount = 0,
  onMarkAsRead,
  onDeleteNotification,
  onClearAll,
  onBudgetLimitIncrease, // New callback for increasing budget limits
  refreshTrigger = 0,
  dataLoading = false,
  style,
  onClose, // New prop for closing the floating overlay
  floatingMode = false, // New prop to indicate floating mode
  categories = [], // Add categories for live updates
  categoryRefreshTrigger = 0, // Add category refresh trigger
  themeSettings = { cardColor: 'white' }, // Add theme settings prop
  selectedMonth, // Month synchronization
  onMonthChange, // Month change callback
}) => {
  const [selectedNotificationIndex, setSelectedNotificationIndex] = useState(0);
  const [showLogBox, setShowLogBox] = useState(false);
  
  // Month navigation state - use props if available, fallback to current date
  const currentDate = new Date();
  const localSelectedMonth = selectedMonth || {
    year: currentDate.getFullYear(),
    month: currentDate.getMonth()
  };
  const swipeAnimation = useRef(new Animated.Value(0)).current;
  
  // Get Hungarian month name
  const getHungarianMonthName = (date) => {
    const monthNames = [
      'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
      'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
    ];
    return `${date.year}. ${monthNames[date.month]}`;
  };

  // Sort notifications by timestamp (newest first)
  const sortedNotifications = useMemo(() => {
    return [...notifications].sort((a, b) => 
      new Date(b.timestamp) - new Date(a.timestamp)
    );
  }, [notifications]);

  // Filter notifications by selected month
  const filteredNotifications = useMemo(() => {
    return sortedNotifications.filter(notification => {
      const notificationDate = new Date(notification.timestamp);
      return notificationDate.getFullYear() === localSelectedMonth.year &&
             notificationDate.getMonth() === localSelectedMonth.month;
    });
  }, [sortedNotifications, localSelectedMonth]);
  
  // Group filtered notifications by date
  const groupedNotifications = useMemo(() => {
    const groups = {};
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    filteredNotifications.forEach(notification => {
      const notificationDate = new Date(notification.timestamp);
      const isToday = notificationDate.toDateString() === today.toDateString();
      const isYesterday = notificationDate.toDateString() === yesterday.toDateString();
      
      let groupKey;
      if (isToday) {
        groupKey = 'Ma';
      } else if (isYesterday) {
        groupKey = 'Tegnap';
      } else {
        groupKey = notificationDate.toLocaleDateString('hu-HU', {
          month: '2-digit',
          day: '2-digit',
        }).replace('/', '.');
      }

      if (!groups[groupKey]) {
        groups[groupKey] = [];
      }
      groups[groupKey].push(notification);
    });

    return groups;
  }, [filteredNotifications]);
  
  // Pan responder for month swipe
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        return Math.abs(gestureState.dx) > 5;
      },
      onPanResponderMove: (evt, gestureState) => {
        swipeAnimation.setValue(gestureState.dx);
      },
      onPanResponderRelease: (evt, gestureState) => {
        if (Math.abs(gestureState.dx) > 50) {
          if (gestureState.dx > 0) {
            // Swipe right - previous month
            handlePreviousMonth();
          } else {
            // Swipe left - next month  
            handleNextMonth();
          }
        }
        Animated.spring(swipeAnimation, {
          toValue: 0,
          useNativeDriver: true,
        }).start();
      },
    })
  ).current;
  
  const handlePreviousMonth = () => {
    HapticFeedback.lightImpact();
    const newDate = new Date(localSelectedMonth.year, localSelectedMonth.month - 1);
    const newMonth = {
      year: newDate.getFullYear(),
      month: newDate.getMonth()
    };
    if (onMonthChange) {
      onMonthChange(newMonth);
    }
  };
  
  const handleNextMonth = () => {
    HapticFeedback.lightImpact();
    const newDate = new Date(localSelectedMonth.year, localSelectedMonth.month + 1);
    const newMonth = {
      year: newDate.getFullYear(),
      month: newDate.getMonth()
    };
    if (onMonthChange) {
      onMonthChange(newMonth);
    }
  };


  const getNotificationIcon = (type) => {
    switch (type) {
      case 'budget_alert': return 'warning-outline';
      case 'transaction': return 'card-outline';
      case 'reminder': return 'alarm-outline';
      case 'system': return 'settings-outline';
      case 'update': return 'download-outline';
      case 'achievement': return 'trophy-outline';
      case 'spending_limit': return 'speedometer-outline';
      default: return 'notifications-outline';
    }
  };

  const getNotificationColor = (type, isRead) => {
    const colors = {
      budget_alert: theme.colors.warning,
      transaction: theme.colors.primary,
      reminder: theme.colors.info,
      system: theme.colors.gray500,
      update: theme.colors.success,
      achievement: theme.colors.success,
      spending_limit: theme.colors.error,
    };
    
    const color = colors[type] || theme.colors.gray500;
    return isRead ? `${color}80` : color; // Add opacity if read
  };

  const formatTimestamp = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('hu-HU', {
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const handleNotificationPress = (notification, index) => {
    setSelectedNotificationIndex(sortedNotifications.findIndex(n => n.id === notification.id));
    setShowLogBox(true);
    
    // Mark as read if unread
    if (!notification.isRead && onMarkAsRead) {
      onMarkAsRead(notification.id);
    }
  };

  const handleLogBoxClose = () => {
    setShowLogBox(false);
  };

  const handleLogBoxNext = () => {
    if (selectedNotificationIndex < sortedNotifications.length - 1) {
      setSelectedNotificationIndex(selectedNotificationIndex + 1);
    }
  };

  const handleLogBoxPrevious = () => {
    if (selectedNotificationIndex > 0) {
      setSelectedNotificationIndex(selectedNotificationIndex - 1);
    }
  };

  const handleLogBoxDelete = (notificationId) => {
    onDeleteNotification && onDeleteNotification(notificationId);
    setShowLogBox(false);
  };

  const handleMarkAsRead = (notificationId) => {
    // Mark notification as read logic here
    console.log('📔 Marking notification as read:', notificationId);
    // You can add more logic here to update the notification state
  };

  const handleDeleteNotification = (notificationId) => {
    onDeleteNotification && onDeleteNotification(notificationId);
  };

  const renderNotificationItem = (notification, index) => (
    <NotificationLogBox
      key={notification.id}
      notification={notification}
      visible={true}
      position={index}
      totalLogs={notifications.length}
      onDelete={handleDeleteNotification}
      onMarkAsRead={handleMarkAsRead}
      onBudgetLimitIncrease={onBudgetLimitIncrease} // Pass budget limit increase callback
      categories={categories} // Pass categories for live updates
      categoryRefreshTrigger={categoryRefreshTrigger} // Pass refresh trigger
      themeSettings={themeSettings} // Pass theme settings for dynamic background
    />
  );

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <BellIcon size={48} color={theme.colors.gray300} filled={false} showBadge={false} />
      <Text style={styles.emptyTitle}>Nincsenek értesítések</Text>
      <Text style={styles.emptyMessage}>
        Itt jelennek meg a költségvetés figyelmeztetések, tranzakció értesítések és egyéb fontos információk.
      </Text>
    </View>
  );

  if (dataLoading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.loadingText}>Értesítések betöltése...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: getBackgroundColor(themeSettings) }, style]}>
      {/* Header with month display and delete button only */}
      <View style={[styles.header, { backgroundColor: getBackgroundColor(themeSettings) }]}>
        <View style={styles.monthContainer} {...panResponder.panHandlers}>
          <Text style={styles.monthText}>
            {getHungarianMonthName(localSelectedMonth)}
          </Text>
        </View>
        
        <View style={styles.headerActions}>
          {filteredNotifications.length > 0 && (
            <TouchableOpacity onPress={onClearAll} style={[styles.trashButton, { backgroundColor: getBackgroundColor(themeSettings) }]}>
              <Ionicons name="trash-outline" size={20} color={theme.colors.gray500} />
            </TouchableOpacity>
          )}
          
          {floatingMode && onClose && (
            <TouchableOpacity onPress={onClose} style={[styles.closeButton, { backgroundColor: getBackgroundColor(themeSettings) }]}>
              <Ionicons name="close" size={24} color={theme.colors.gray500} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Notification List */}
      {filteredNotifications.length === 0 ? (
        renderEmptyState()
      ) : (
        <ScrollView 
          style={[styles.scrollView, { backgroundColor: getBackgroundColor(themeSettings) }]} 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { backgroundColor: getBackgroundColor(themeSettings) }]}
        >
          {Object.entries(groupedNotifications).map(([groupTitle, groupNotifications]) => (
            <View key={groupTitle} style={[styles.notificationGroup, { backgroundColor: getBackgroundColor(themeSettings) }]}>
              <View style={[styles.groupHeader, { backgroundColor: getBackgroundColor(themeSettings) }]}>
                <Text style={styles.groupTitle}>
                  {groupTitle}
                </Text>
              </View>
              {groupNotifications.map(renderNotificationItem)}
              {/* Light gray padding below each day's last notification */}
              <View style={[styles.dayGroupSeparator, { backgroundColor: getBackgroundColor(themeSettings) }]} />
            </View>
          ))}
        </ScrollView>
      )}

      {/* Notification LogBox */}
      {showLogBox && sortedNotifications[selectedNotificationIndex] && (
        <View style={styles.logBoxOverlay}>
          <NotificationLogBox
            visible={showLogBox}
            notification={sortedNotifications[selectedNotificationIndex]}
            position={selectedNotificationIndex}
            totalLogs={sortedNotifications.length}
            onClose={handleLogBoxClose}
            onNext={handleLogBoxNext}
            onPrevious={handleLogBoxPrevious}
            onDelete={handleLogBoxDelete}
            onMarkAsRead={onMarkAsRead}
            onBudgetLimitIncrease={onBudgetLimitIncrease} // Pass budget limit increase callback
            categories={categories} // Pass categories for live updates
            categoryRefreshTrigger={categoryRefreshTrigger} // Pass refresh trigger
            themeSettings={themeSettings} // Pass theme settings for dynamic background
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // backgroundColor removed - now dynamic via inline style
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20, // Match TransactionManager padding (20px)
    paddingTop: 18, // Match TransactionManager top padding
    paddingBottom: 10, // Match TransactionManager bottom padding
    // backgroundColor removed - now dynamic via inline style
    borderBottomWidth: 0, // Remove gray line at bottom
    borderBottomColor: 'transparent',
  },
  monthContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray500,
    textTransform: 'capitalize',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'absolute',
    right: 20, // Match TransactionManager padding (20px)
    top: 18, // Match header paddingTop
    bottom: 10, // Match header paddingBottom
  },
  trashButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    // backgroundColor removed - now dynamic via inline style
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  closeButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
    // backgroundColor removed - now dynamic via inline style
    marginLeft: 8,
  },
  scrollView: {
    flex: 1,
    // backgroundColor removed - now dynamic via inline style // Consistent gray background
  },
  scrollContent: {
    paddingHorizontal: 20, // Match TransactionManager padding (20px)
    paddingTop: 8, // Small top padding
    paddingBottom: 100, // Space for bottom navigation
    // backgroundColor removed - now dynamic via inline style
  },
  notificationGroup: {
    marginBottom: 0, // Remove margin to eliminate white gaps between groups
    // backgroundColor removed - now dynamic via inline style // Consistent gray background
  },
  dayGroupSeparator: {
    height: 12,
    // backgroundColor removed - now dynamic via inline style
    marginTop: 8,
  },
  groupHeader: {
    paddingHorizontal: 0, // Remove horizontal padding since scrollContent has 20px
    paddingVertical: 8,
    // backgroundColor removed - now dynamic via inline style
  },
  groupTitle: {
    fontSize: 10.5,
    fontWeight: '700',
    color: theme.colors.gray500,
    marginBottom: 8,
    marginLeft: 4,
    textTransform: 'capitalize',
    letterSpacing: 0.5,
  },
  notificationItem: {
    backgroundColor: theme.colors.white,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: 8,
    marginVertical: 2,
    borderRadius: 12,
    // Enhanced shadow for modern card design
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  unreadNotification: {
    backgroundColor: `${theme.colors.primary}10`,
    borderLeftWidth: 4,
    borderLeftColor: theme.colors.primary,
    transform: [{ scale: 1.02 }],
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  notificationIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    // Enhanced shadow for icon
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
    elevation: 3,
  },
  notificationContent: {
    flex: 1,
  },
  notificationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 4,
  },
  notificationTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.gray800,
    flex: 1,
    marginRight: 8,
    letterSpacing: 0.3,
  },
  unreadTitle: {
    fontWeight: 'bold',
  },
  notificationTime: {
    fontSize: 11,
    color: theme.colors.gray500,
  },
  notificationMessage: {
    fontSize: 13,
    color: theme.colors.gray500,
    lineHeight: 18,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.primary,
    marginLeft: 8,
    marginTop: 6,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingTop: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: theme.colors.gray700,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyMessage: {
    fontSize: 13,
    color: theme.colors.gray500,
    textAlign: 'center',
    lineHeight: 18,
  },
  loadingText: {
    fontSize: 16,
    color: theme.colors.gray500,
  },
  logBoxOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
});

export default NotificationManager;