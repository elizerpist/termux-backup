/**
 * Recurring Transaction Notification Store
 * Manages notifications for recurring transaction triggers
 * Creates warning notifications when recurring transactions are processed
 */

const fs = require('fs').promises;
const path = require('path');

class RecurringTransactionNotificationStore {
  constructor() {
    this.filePath = path.join(__dirname, 'data', 'recurring-transaction-notifications.json');
    this.notifications = [];
    this.ensureDataDirectory();
  }

  async ensureDataDirectory() {
    const dataDir = path.dirname(this.filePath);
    try {
      await fs.mkdir(dataDir, { recursive: true });
    } catch (error) {
      console.error('❌ Error creating data directory:', error);
    }
  }

  async load() {
    try {
      const data = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(data);
      this.notifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
      console.log(`📊 Recurring transaction notifications loaded: ${this.notifications.length}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        // File doesn't exist, start with empty array
        this.notifications = [];
        await this.save();
        console.log('📊 Created new recurring transaction notifications store');
      } else {
        console.error('❌ Error loading recurring transaction notifications:', error);
        this.notifications = [];
      }
    }
  }

  async save() {
    try {
      const data = {
        notifications: this.notifications,
        lastUpdated: new Date().toISOString(),
        count: this.notifications.length
      };
      await fs.writeFile(this.filePath, JSON.stringify(data, null, 2));
      console.log(`💾 Recurring transaction notifications saved: ${this.notifications.length}`);
    } catch (error) {
      console.error('❌ Error saving recurring transaction notifications:', error);
    }
  }

  /**
   * Create a notification for a recurring transaction trigger
   * @param {Object} recurringTransaction - The recurring transaction data
   * @param {Object} createdTransaction - The created transaction data
   */
  async createRecurringTriggerNotification(recurringTransaction, createdTransaction) {
    const notification = {
      id: `recurring_${recurringTransaction.id}_${Date.now()}`,
      type: 'recurring_transaction_alert',
      recurringTransactionId: recurringTransaction.id,
      transactionId: createdTransaction.id,
      recurringName: recurringTransaction.name,
      amount: recurringTransaction.amount,
      categoryId: recurringTransaction.categoryId,
      categoryName: recurringTransaction.categoryName,
      triggerDate: new Date().toISOString(),
      nextDueDate: this.calculateNextDueDate(recurringTransaction),
      title: `Ismétlődő tranzakció: ${recurringTransaction.name}`,
      message: `${Math.abs(recurringTransaction.amount).toLocaleString()} Ft automatikusan hozzáadva - ${recurringTransaction.categoryName}`,
      timestamp: new Date().toISOString(),
      isRead: false,
      isActive: true,
      priority: 'medium'
    };

    this.notifications.unshift(notification);
    await this.save();
    
    console.log(`🔄 Recurring transaction notification created: ${recurringTransaction.name} - ${Math.abs(recurringTransaction.amount).toLocaleString()} Ft`);
    
    return notification;
  }

  /**
   * Calculate next due date for recurring transaction
   * @param {Object} recurringTransaction 
   */
  calculateNextDueDate(recurringTransaction) {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, recurringTransaction.dayOfMonth);
    return nextMonth.toISOString();
  }

  /**
   * Get all active recurring transaction notifications
   */
  getAllNotifications() {
    return this.notifications.filter(notification => notification.isActive);
  }

  /**
   * Mark notification as read
   * @param {string} notificationId 
   */
  async markAsRead(notificationId) {
    const notification = this.notifications.find(n => n.id === notificationId);
    if (notification) {
      notification.isRead = true;
      await this.save();
      console.log(`📖 Recurring transaction notification marked as read: ${notificationId}`);
      return true;
    }
    return false;
  }

  /**
   * Delete notification
   * @param {string} notificationId 
   */
  async deleteNotification(notificationId) {
    const index = this.notifications.findIndex(n => n.id === notificationId);
    if (index !== -1) {
      const deleted = this.notifications.splice(index, 1)[0];
      await this.save();
      console.log(`🗑️ Recurring transaction notification deleted: ${notificationId}`);
      return deleted;
    }
    return null;
  }

  /**
   * Get unread count
   */
  getUnreadCount() {
    return this.notifications.filter(n => !n.isRead && n.isActive).length;
  }

  /**
   * Clean old notifications (older than 30 days)
   */
  async cleanOldNotifications() {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const originalCount = this.notifications.length;
    this.notifications = this.notifications.filter(notification => {
      const notificationDate = new Date(notification.timestamp);
      return notificationDate > thirtyDaysAgo;
    });
    
    const removedCount = originalCount - this.notifications.length;
    if (removedCount > 0) {
      await this.save();
      console.log(`🧹 Cleaned ${removedCount} old recurring transaction notifications`);
    }
    
    return removedCount;
  }
}

module.exports = RecurringTransactionNotificationStore;