const fs = require('fs').promises;
const path = require('path');

class PushNotificationStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.notificationFile = path.join(this.dataDir, 'push-notifications.json');
    this.rawNotifications = [];
    this.nextNotificationId = 1;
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
      const data = await fs.readFile(this.notificationFile, 'utf8');
      const loadedData = JSON.parse(data);
      this.rawNotifications = loadedData.rawNotifications || [];
      this.nextNotificationId = loadedData.nextNotificationId || this.calculateNextId();
      
      console.log(`📂 Push Notifications loaded: ${this.rawNotifications.length} notifications`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Push Notification file not found, creating with samples...');
        await this.createSampleNotifications();
      } else {
        console.error('❌ Error loading push notifications:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        rawNotifications: this.rawNotifications,
        nextNotificationId: this.nextNotificationId
      };
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.notificationFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `push-notifications-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Push Notifications saved: ${this.notificationFile}`);
    } catch (error) {
      console.error('❌ Error saving push notifications:', error);
      throw error;
    }
  }

  async createSampleNotifications() {
    this.nextNotificationId = 1;
    this.rawNotifications = [
      {
        id: "pn_20250801_001",
        timestamp: "2025-08-01T14:35:22.123Z",
        source: "OTP Bank",
        rawMessage: "Bankkártya tranzakció: -12 500 Ft, Tesco Áruház, 2025.08.01 14:35",
        parsed: {
          merchant: "Tesco Áruház",
          amount: -12500,
          date: "2025.08.01",
          time: "14:35",
          confidence: 0.95
        },
        processed: true,
        transactionLogId: 250801,
        processingStatus: "success"
      },
      {
        id: "pn_20250802_001", 
        timestamp: "2025-08-02T09:15:10.456Z",
        source: "OTP Bank",
        rawMessage: "Bankkártya jóváírás: +280 000 Ft, ABC Kft., 2025.08.02 09:15",
        parsed: {
          merchant: "ABC Kft.",
          amount: 280000,
          date: "2025.08.02", 
          time: "09:15",
          confidence: 0.92
        },
        processed: true,
        transactionLogId: 250802,
        processingStatus: "success"
      },
      {
        id: "pn_20250803_001",
        timestamp: "2025-08-03T19:45:33.789Z", 
        source: "OTP Bank",
        rawMessage: "Bankkártya tranzakció: -3 800 Ft, Cinema City, 2025.08.03 19:45",
        parsed: {
          merchant: "Cinema City",
          amount: -3800,
          date: "2025.08.03",
          time: "19:45",
          confidence: 0.98
        },
        processed: true,
        transactionLogId: 250803,
        processingStatus: "success"
      }
    ];
    
    this.nextNotificationId = 4;
    await this.save();
  }

  calculateNextId() {
    if (this.rawNotifications.length === 0) return 1;
    const maxId = Math.max(...this.rawNotifications.map(notif => 
      parseInt(notif.id.split('_').pop()) || 0
    ));
    return maxId + 1;
  }

  // Generate notification ID
  generateNotificationId() {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0].replace(/-/g, '');
    const id = `pn_${dateStr}_${String(this.nextNotificationId).padStart(3, '0')}`;
    this.nextNotificationId++;
    return id;
  }

  // Parse notification message using patterns
  parseNotificationMessage(rawMessage, source = 'Unknown') {
    const patterns = [
      // OTP Bank pattern
      {
        regex: /Bankkártya tranzakció: ([-+]?\d{1,3}(?:\s\d{3})*)\s*Ft,\s*(.+?),\s*(\d{4}\.\d{2}\.\d{2})\s*(\d{2}:\d{2})/,
        confidence: 0.95
      },
      // K&H Bank pattern
      {
        regex: /Kártya tranzakció:\s*([-+]?\d{1,3}(?:\s\d{3})*)\s*HUF\s*(.+?)\s*(\d{4}-\d{2}-\d{2})\s*(\d{2}:\d{2})/,
        confidence: 0.90
      },
      // Generic pattern
      {
        regex: /([-+]?\d{1,3}(?:\s\d{3})*)\s*(?:Ft|HUF)\s*(.+?)\s*(\d{4}[.\-/]\d{2}[.\-/]\d{2})\s*(\d{2}:\d{2})/,
        confidence: 0.70
      }
    ];

    for (const pattern of patterns) {
      const match = rawMessage.match(pattern.regex);
      if (match) {
        const [, amountStr, merchant, date, time] = match;
        
        // Parse amount (remove spaces and convert to number)
        const amount = parseInt(amountStr.replace(/\s/g, ''));
        
        // Normalize date format
        const normalizedDate = date.replace(/[-/]/g, '.');
        
        return {
          merchant: merchant.trim(),
          amount,
          date: normalizedDate,
          time,
          confidence: pattern.confidence
        };
      }
    }

    // If no pattern matched, return low-confidence parse
    return {
      merchant: 'Ismeretlen kereskedő',
      amount: 0,
      date: new Date().toISOString().split('T')[0].replace(/-/g, '.'),
      time: new Date().toTimeString().substring(0, 5),
      confidence: 0.10
    };
  }

  // Add new notification
  async addNotification(notificationData) {
    const { rawMessage, source = 'Unknown', timestamp } = notificationData;
    
    const id = this.generateNotificationId();
    const parsed = this.parseNotificationMessage(rawMessage, source);
    
    const newNotification = {
      id,
      timestamp: timestamp || new Date().toISOString(),
      source,
      rawMessage,
      parsed,
      processed: false,
      transactionLogId: null,
      processingStatus: 'pending'
    };

    this.rawNotifications.unshift(newNotification); // Add to beginning
    
    // Keep only last 1000 notifications
    if (this.rawNotifications.length > 1000) {
      this.rawNotifications = this.rawNotifications.slice(0, 1000);
    }

    await this.save();
    
    console.log(`📱 New notification added: ${parsed.merchant} - ${parsed.amount} HUF`);
    return newNotification;
  }

  // Mark notification as processed
  async markAsProcessed(notificationId, transactionLogId, status = 'success') {
    const notification = this.rawNotifications.find(notif => notif.id === notificationId);
    if (notification) {
      notification.processed = true;
      notification.transactionLogId = transactionLogId;
      notification.processingStatus = status;
      await this.save();
    }
    return notification;
  }

  // Get all notifications
  getAllNotifications(limit = 50) {
    return this.rawNotifications.slice(0, limit);
  }

  // Get unprocessed notifications
  getUnprocessedNotifications() {
    return this.rawNotifications.filter(notif => !notif.processed);
  }

  // Get notifications by source
  getNotificationsBySource(source) {
    return this.rawNotifications.filter(notif => notif.source === source);
  }

  // Get notification by ID
  getNotificationById(id) {
    return this.rawNotifications.find(notif => notif.id === id);
  }

  // Get notifications by date range
  getNotificationsByDateRange(startDate, endDate) {
    const start = new Date(startDate);
    const end = new Date(endDate);
    
    return this.rawNotifications.filter(notif => {
      const notifDate = new Date(notif.timestamp);
      return notifDate >= start && notifDate <= end;
    });
  }

  // Get processing statistics
  getProcessingStatistics() {
    const total = this.rawNotifications.length;
    const processed = this.rawNotifications.filter(notif => notif.processed).length;
    const successful = this.rawNotifications.filter(notif => 
      notif.processingStatus === 'success'
    ).length;
    const failed = this.rawNotifications.filter(notif => 
      notif.processingStatus === 'failed'
    ).length;
    
    const averageConfidence = this.rawNotifications.reduce((sum, notif) => 
      sum + (notif.parsed.confidence || 0), 0) / total || 0;

    return {
      totalNotifications: total,
      processedNotifications: processed,
      pendingNotifications: total - processed,
      successfulProcessing: successful,
      failedProcessing: failed,
      processingRate: total > 0 ? (processed / total) * 100 : 0,
      averageConfidence: averageConfidence * 100,
      sources: [...new Set(this.rawNotifications.map(notif => notif.source))]
    };
  }

  // Search notifications
  searchNotifications(query, field = 'all') {
    const searchTerm = query.toLowerCase();
    
    return this.rawNotifications.filter(notif => {
      if (field === 'merchant' || field === 'all') {
        if (notif.parsed.merchant.toLowerCase().includes(searchTerm)) return true;
      }
      if (field === 'message' || field === 'all') {
        if (notif.rawMessage.toLowerCase().includes(searchTerm)) return true;
      }
      if (field === 'source' || field === 'all') {
        if (notif.source.toLowerCase().includes(searchTerm)) return true;
      }
      return false;
    });
  }

  // Delete old notifications (cleanup)
  async deleteOldNotifications(daysToKeep = 90) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
    
    const originalCount = this.rawNotifications.length;
    this.rawNotifications = this.rawNotifications.filter(notif => 
      new Date(notif.timestamp) > cutoffDate
    );
    
    const deletedCount = originalCount - this.rawNotifications.length;
    
    if (deletedCount > 0) {
      await this.save();
      console.log(`🧹 Deleted ${deletedCount} old notifications (older than ${daysToKeep} days)`);
    }
    
    return deletedCount;
  }
}

module.exports = PushNotificationStore;