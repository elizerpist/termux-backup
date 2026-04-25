const fs = require('fs').promises;
const path = require('path');

class TestNotificationStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.testTableFile = path.join(this.dataDir, 'test-notification-table.json');
    this.testNotifications = [];
    this.nextTestId = 1;
    this.selectedApp = null; // Currently selected app for monitoring
  }

  async ensureDataDirectory() {
    try {
      await fs.access(this.dataDir);
    } catch (error) {
      await fs.mkdir(this.dataDir, { recursive: true });
    }
  }

  async load() {
    await this.ensureDataDirectory();
    
    try {
      const data = await fs.readFile(this.testTableFile, 'utf8');
      const loadedData = JSON.parse(data);
      this.testNotifications = loadedData.testNotifications || [];
      this.nextTestId = loadedData.nextTestId || this.calculateNextId();
      this.selectedApp = loadedData.selectedApp || null;
      
      console.log(`📋 Test Notification Table loaded: ${this.testNotifications.length} test notifications, selected app: ${this.selectedApp || 'None'}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Test Notification Table not found, creating new...');
        await this.createInitialTable();
      } else {
        console.error('❌ Error loading test notification table:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        testNotifications: this.testNotifications,
        nextTestId: this.nextTestId,
        selectedApp: this.selectedApp
      };
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.testTableFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `test-notification-table-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Test Notification Table saved: ${this.testTableFile}`);
    } catch (error) {
      console.error('❌ Error saving test notification table:', error);
      throw error;
    }
  }

  async createInitialTable() {
    this.nextTestId = 1;
    this.testNotifications = [];
    this.selectedApp = null;
    await this.save();
  }

  calculateNextId() {
    if (this.testNotifications.length === 0) return 1;
    const maxId = Math.max(...this.testNotifications.map(notif => notif.testId || 0));
    return maxId + 1;
  }

  // Generate test notification ID
  generateTestNotificationId() {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
    const id = `test_${dateStr}_${String(this.nextTestId).padStart(3, '0')}`;
    this.nextTestId++;
    return id;
  }

  // Set selected app for monitoring
  async setSelectedApp(appName) {
    this.selectedApp = appName;
    await this.save();
    console.log(`📱 Selected app for monitoring: ${appName}`);
    return { selectedApp: this.selectedApp };
  }

  // Get selected app
  getSelectedApp() {
    return { selectedApp: this.selectedApp };
  }

  // Add test notification
  async addTestNotification(notificationData) {
    const { rawMessage, source, timestamp, originalNotificationId } = notificationData;
    
    const testId = this.generateTestNotificationId();
    
    const newTestNotification = {
      testId: this.nextTestId - 1,
      testNotificationId: testId,
      timestamp: timestamp || new Date().toISOString(),
      source: source || 'Unknown',
      rawMessage,
      originalNotificationId,
      testStatus: 'logged',
      processedAt: new Date().toISOString(),
      selectedApp: this.selectedApp,
      metadata: {
        loggedBy: 'test-notification-monitor',
        loggedAt: new Date().toISOString()
      }
    };

    this.testNotifications.unshift(newTestNotification); // Add to beginning
    
    // Keep only last 100 test notifications
    if (this.testNotifications.length > 100) {
      this.testNotifications = this.testNotifications.slice(0, 100);
    }

    await this.save();
    
    console.log(`🧪 Test notification logged: ${source} - "${rawMessage.substring(0, 50)}..."`);
    return newTestNotification;
  }

  // Get all test notifications
  getAllTestNotifications(limit = 50) {
    return this.testNotifications.slice(0, limit);
  }

  // Get test notifications by source
  getTestNotificationsBySource(source) {
    return this.testNotifications.filter(notif => notif.source === source);
  }

  // Get test notification by ID
  getTestNotificationById(testId) {
    return this.testNotifications.find(notif => notif.testId === testId);
  }

  // Get test notifications by selected app
  getTestNotificationsBySelectedApp(appName) {
    return this.testNotifications.filter(notif => notif.selectedApp === appName);
  }

  // Get test notifications by date range
  getTestNotificationsByDateRange(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    return this.testNotifications.filter(notif => {
      const notifDate = new Date(notif.timestamp);
      return notifDate >= start && notifDate <= end;
    });
  }

  // Get test statistics
  getTestStatistics() {
    const total = this.testNotifications.length;
    const sources = [...new Set(this.testNotifications.map(notif => notif.source))];
    const selectedAppNotifications = this.testNotifications.filter(notif => 
      notif.selectedApp === this.selectedApp
    ).length;

    // Group by day
    const byDay = {};
    this.testNotifications.forEach(notif => {
      const day = notif.timestamp.split('T')[0];
      byDay[day] = (byDay[day] || 0) + 1;
    });

    return {
      totalTestNotifications: total,
      selectedApp: this.selectedApp,
      selectedAppNotifications,
      sources,
      sourceCount: sources.length,
      notificationsByDay: byDay,
      lastNotification: this.testNotifications.length > 0 ? this.testNotifications[0] : null
    };
  }

  // Search test notifications
  searchTestNotifications(query, field = 'all') {
    const searchTerm = query.toLowerCase();
    
    return this.testNotifications.filter(notif => {
      if (field === 'source' || field === 'all') {
        if (notif.source.toLowerCase().includes(searchTerm)) return true;
      }
      if (field === 'message' || field === 'all') {
        if (notif.rawMessage.toLowerCase().includes(searchTerm)) return true;
      }
      if (field === 'selectedApp' || field === 'all') {
        if (notif.selectedApp && notif.selectedApp.toLowerCase().includes(searchTerm)) return true;
      }
      return false;
    });
  }

  // Clear test table
  async clearTestTable() {
    const originalCount = this.testNotifications.length;
    this.testNotifications = [];
    this.nextTestId = 1;
    
    await this.save();
    
    console.log(`🧹 Test table cleared: ${originalCount} notifications removed`);
    return { cleared: originalCount };
  }

  // Delete old test notifications (cleanup)
  async deleteOldTestNotifications(daysToKeep = 7) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    
    const originalCount = this.testNotifications.length;
    this.testNotifications = this.testNotifications.filter(notif => 
      new Date(notif.timestamp) > cutoffDate
    );
    
    const deletedCount = originalCount - this.testNotifications.length;
    
    if (deletedCount > 0) {
      await this.save();
      console.log(`🧹 Deleted ${deletedCount} old test notifications (older than ${daysToKeep} days)`);
    }
    
    return deletedCount;
  }
}

module.exports = TestNotificationStore;