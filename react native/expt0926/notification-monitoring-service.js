const EventEmitter = require('events');

class NotificationMonitoringService extends EventEmitter {
  constructor(testNotificationStore, pushNotificationStore) {
    super();
    this.testNotificationStore = testNotificationStore;
    this.pushNotificationStore = pushNotificationStore;
    this.isMonitoring = false;
    this.selectedApp = null;
    this.monitoringInterval = null;
    this.lastCheckedNotificationId = null;
  }

  // Start monitoring for the selected app
  async startMonitoring() {
    if (this.isMonitoring) {
      console.log('🔄 Notification monitoring already running');
      return;
    }

    // Get the selected app from test notification store
    const selectedAppData = this.testNotificationStore.getSelectedApp();
    this.selectedApp = selectedAppData.selectedApp;

    if (!this.selectedApp) {
      console.log('⚠️ No app selected for monitoring');
      return;
    }

    this.isMonitoring = true;
    console.log(`🚀 Starting notification monitoring for: ${this.selectedApp}`);

    // Start monitoring by checking for new notifications every 5 seconds
    this.monitoringInterval = setInterval(() => {
      this.checkForNewNotifications();
    }, 5000);

    this.emit('monitoring-started', { selectedApp: this.selectedApp });
  }

  // Stop monitoring
  stopMonitoring() {
    if (!this.isMonitoring) {
      console.log('⚠️ Notification monitoring not running');
      return;
    }

    this.isMonitoring = false;
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }

    console.log(`🛑 Stopped notification monitoring for: ${this.selectedApp}`);
    this.emit('monitoring-stopped', { selectedApp: this.selectedApp });
    this.selectedApp = null;
  }

  // Check for new notifications
  async checkForNewNotifications() {
    try {
      // Get all unprocessed notifications from the push notification store
      const unprocessedNotifications = this.pushNotificationStore.getUnprocessedNotifications();
      
      if (unprocessedNotifications.length === 0) {
        return;
      }

      // Filter notifications for the selected app
      const relevantNotifications = unprocessedNotifications.filter(notification => 
        notification.source === this.selectedApp ||
        notification.source.toLowerCase().includes(this.selectedApp.toLowerCase()) ||
        this.selectedApp.toLowerCase().includes(notification.source.toLowerCase())
      );

      if (relevantNotifications.length === 0) {
        return;
      }

      console.log(`🔍 Found ${relevantNotifications.length} new notifications from ${this.selectedApp}`);

      // Process each relevant notification
      for (const notification of relevantNotifications) {
        await this.processNotification(notification);
      }

    } catch (error) {
      console.error('❌ Error checking for new notifications:', error);
      this.emit('monitoring-error', { error: error.message, selectedApp: this.selectedApp });
    }
  }

  // Process a single notification
  async processNotification(notification) {
    try {
      // Add to test notification table
      const testNotification = await this.testNotificationStore.addTestNotification({
        rawMessage: notification.rawMessage,
        source: notification.source,
        timestamp: notification.timestamp,
        originalNotificationId: notification.id
      });

      // Mark the original notification as processed
      await this.pushNotificationStore.markAsProcessed(
        notification.id, 
        testNotification.testId, 
        'logged-to-test-table'
      );

      console.log(`✅ Processed notification: ${notification.source} - "${notification.rawMessage.substring(0, 50)}..."`);

      // Emit event for successful processing
      this.emit('notification-processed', {
        originalNotification: notification,
        testNotification: testNotification,
        selectedApp: this.selectedApp
      });

      return testNotification;

    } catch (error) {
      console.error('❌ Error processing notification:', error);
      
      // Mark as failed processing
      await this.pushNotificationStore.markAsProcessed(
        notification.id, 
        null, 
        'failed-test-table-processing'
      );

      this.emit('processing-error', {
        notification: notification,
        error: error.message,
        selectedApp: this.selectedApp
      });

      throw error;
    }
  }

  // Get monitoring status
  getMonitoringStatus() {
    return {
      isMonitoring: this.isMonitoring,
      selectedApp: this.selectedApp,
      lastCheckedNotificationId: this.lastCheckedNotificationId,
      monitoringStartTime: this.isMonitoring ? new Date().toISOString() : null
    };
  }

  // Update selected app (restart monitoring if needed)
  async updateSelectedApp(newAppName) {
    const wasMonitoring = this.isMonitoring;
    
    if (wasMonitoring) {
      this.stopMonitoring();
    }

    // Update in test notification store
    await this.testNotificationStore.setSelectedApp(newAppName);
    this.selectedApp = newAppName;

    if (wasMonitoring) {
      await this.startMonitoring();
    }

    console.log(`🔄 Updated selected app to: ${newAppName}`);
    this.emit('selected-app-updated', { selectedApp: newAppName });
  }

  // Simulate a test notification (for testing purposes)
  async simulateTestNotification(source = null, customMessage = null) {
    const targetSource = source || this.selectedApp || 'Test Notification';
    const testMessage = customMessage || `Test notification from ${targetSource} at ${new Date().toLocaleString()}`;

    try {
      // Add directly to push notification store
      const notification = await this.pushNotificationStore.addNotification({
        rawMessage: testMessage,
        source: targetSource,
        timestamp: new Date().toISOString()
      });

      console.log(`🧪 Simulated test notification: ${targetSource} - "${testMessage}"`);

      // If monitoring is active for this app, it will be picked up in the next check
      this.emit('test-notification-simulated', {
        notification: notification,
        source: targetSource,
        message: testMessage
      });

      return notification;

    } catch (error) {
      console.error('❌ Error simulating test notification:', error);
      throw error;
    }
  }

  // Get monitoring statistics
  getMonitoringStatistics() {
    const testStats = this.testNotificationStore.getTestStatistics();
    const pushStats = this.pushNotificationStore.getProcessingStatistics();

    return {
      monitoring: {
        isActive: this.isMonitoring,
        selectedApp: this.selectedApp,
        lastCheck: new Date().toISOString()
      },
      testTable: {
        totalNotifications: testStats.totalTestNotifications,
        selectedAppNotifications: testStats.selectedAppNotifications,
        lastNotification: testStats.lastNotification
      },
      pushNotifications: {
        totalNotifications: pushStats.totalNotifications,
        unprocessedNotifications: pushStats.pendingNotifications,
        processingRate: pushStats.processingRate
      }
    };
  }
}

module.exports = NotificationMonitoringService;