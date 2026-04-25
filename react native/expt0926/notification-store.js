import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';

// Notification types
export const NOTIFICATION_TYPES = {
  BUDGET_ALERT: 'budget_alert',
  RECURRING_TRANSACTION_ALERT: 'recurring_transaction_alert',
  TRANSACTION: 'transaction',
  REMINDER: 'reminder',
  SYSTEM: 'system',
  UPDATE: 'update',
  ACHIEVEMENT: 'achievement',
  SPENDING_LIMIT: 'spending_limit',
};

// Notification priorities
export const NOTIFICATION_PRIORITIES = {
  LOW: 'low',
  NORMAL: 'normal',
  HIGH: 'high',
  URGENT: 'urgent',
};

// Create notification store
export const useNotificationStore = create(
  subscribeWithSelector((set, get) => ({
    // State
    notifications: [],
    unreadCount: 0,
    bellHighlighted: false,
    lastNotificationId: 0,

    // Actions
    
    // Load notifications from backend
    loadNotifications: async () => {
      try {
        // Load budget limit notifications
        const budgetResponse = await fetch('http://localhost:3001/budget-limit-notifications');
        let budgetNotifications = [];
        if (budgetResponse.ok) {
          budgetNotifications = await budgetResponse.json();
        }

        // Load recurring transaction notifications
        const recurringResponse = await fetch('http://localhost:3001/recurring-transaction-notifications');
        let recurringNotifications = [];
        if (recurringResponse.ok) {
          recurringNotifications = await recurringResponse.json();
        }

        // Combine and sort notifications by timestamp (newest first)
        const allNotifications = [...budgetNotifications, ...recurringNotifications]
          .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        const unreadCount = allNotifications.filter(n => !n.isRead).length;
        
        set({
          notifications: allNotifications,
          unreadCount,
          bellHighlighted: unreadCount > 0,
        });
        
        console.log('📊 Loaded notifications from backend:', {
          budget: budgetNotifications.length,
          recurring: recurringNotifications.length,
          total: allNotifications.length,
          unread: unreadCount
        });
      } catch (error) {
        console.error('❌ Failed to load notifications from backend:', error);
      }
    },

    addNotification: (notification) => {
      const state = get();
      const id = state.lastNotificationId + 1;
      
      const newNotification = {
        id: id.toString(),
        timestamp: new Date().toISOString(),
        isRead: false,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        ...notification,
      };

      const updatedNotifications = [newNotification, ...state.notifications];
      const unreadCount = updatedNotifications.filter(n => !n.isRead).length;

      set({
        notifications: updatedNotifications,
        unreadCount,
        bellHighlighted: unreadCount > 0,
        lastNotificationId: id,
      });

      // Trigger bell animation if high priority
      if (notification.priority === NOTIFICATION_PRIORITIES.HIGH || 
          notification.priority === NOTIFICATION_PRIORITIES.URGENT) {
        get().triggerBellAnimation();
      }
    },

    markAsRead: async (notificationId) => {
      try {
        // Update backend first
        const response = await fetch(`http://localhost:3001/budget-limit-notifications/${notificationId}/read`, {
          method: 'PATCH',
        });

        if (response.ok) {
          // Update local state
          const state = get();
          const updatedNotifications = state.notifications.map(notification =>
            notification.id === notificationId 
              ? { ...notification, isRead: true }
              : notification
          );

          const unreadCount = updatedNotifications.filter(n => !n.isRead).length;

          set({
            notifications: updatedNotifications,
            unreadCount,
            bellHighlighted: unreadCount > 0,
          });

          console.log('👁️ Notification marked as read:', notificationId);
        }
      } catch (error) {
        console.error('❌ Failed to mark notification as read:', error);
      }
    },

    markAllAsRead: () => {
      const state = get();
      const updatedNotifications = state.notifications.map(notification => ({
        ...notification,
        isRead: true,
      }));

      set({
        notifications: updatedNotifications,
        unreadCount: 0,
        bellHighlighted: false,
      });
    },

    deleteNotification: async (notificationId) => {
      try {
        // Delete from backend first
        const response = await fetch(`http://localhost:3001/budget-limit-notifications/${notificationId}`, {
          method: 'DELETE',
        });

        if (response.ok) {
          // Update local state
          const state = get();
          const updatedNotifications = state.notifications.filter(
            notification => notification.id !== notificationId
          );

          const unreadCount = updatedNotifications.filter(n => !n.isRead).length;

          set({
            notifications: updatedNotifications,
            unreadCount,
            bellHighlighted: unreadCount > 0,
          });

          console.log('🗑️ Notification deleted:', notificationId);
        }
      } catch (error) {
        console.error('❌ Failed to delete notification:', error);
      }
    },

    clearAllNotifications: () => {
      set({
        notifications: [],
        unreadCount: 0,
        bellHighlighted: false,
      });
    },

    // Helper methods
    getNotificationsByType: (type) => {
      const state = get();
      return state.notifications.filter(n => n.type === type);
    },

    getUnreadNotifications: () => {
      const state = get();
      return state.notifications.filter(n => !n.isRead);
    },

    triggerBellAnimation: () => {
      set({ bellHighlighted: true });
      // Auto-remove highlight after a few seconds
      setTimeout(() => {
        const state = get();
        if (state.unreadCount === 0) {
          set({ bellHighlighted: false });
        }
      }, 3000);
    },


  }))
);

// Subscribe to store changes and trigger side effects
useNotificationStore.subscribe(
  (state) => state.notifications,
  (notifications) => {
    console.log('Notifications updated:', notifications.length);
  }
);

useNotificationStore.subscribe(
  (state) => state.unreadCount,
  (unreadCount) => {
    console.log('Unread count:', unreadCount);
  }
);

export default useNotificationStore;