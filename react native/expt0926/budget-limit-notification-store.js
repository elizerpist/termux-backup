/**
 * Budget Limit Notification Store
 * Manages notifications for budget limit warnings and category limit warnings
 */

const fs = require('fs').promises;
const path = require('path');

class BudgetLimitNotificationStore {
  constructor() {
    this.filePath = path.join(__dirname, 'data', 'budget-limit-notifications.json');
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
      console.log(`💰 Budget limit notifications loaded: ${this.notifications.length}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        // File doesn't exist, start with empty array
        this.notifications = [];
        await this.save();
        console.log('💰 Created new budget limit notifications store');
      } else {
        console.error('❌ Error loading budget limit notifications:', error);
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
      console.log(`💾 Budget limit notifications saved: ${this.notifications.length}`);
    } catch (error) {
      console.error('❌ Error saving budget limit notifications:', error);
    }
  }

  /**
   * Create a budget limit exceeded notification
   * @param {Object} budgetData - Budget limit data
   * @param {number} currentTotal - Current spending total
   */
  async createBudgetLimitNotification(budgetData, currentTotal) {
    const notification = {
      id: `budget_limit_${Date.now()}`,
      type: 'budget_alert',
      budgetType: 'overall',
      budgetLimit: budgetData.limit,
      currentTotal: currentTotal,
      overAmount: currentTotal - budgetData.limit,
      title: 'Költségvetési limit túllépve',
      message: `${Math.abs(currentTotal).toLocaleString()} Ft elköltve (limit: ${Math.abs(budgetData.limit).toLocaleString()} Ft)`,
      timestamp: new Date().toISOString(),
      isRead: false,
      isActive: true,
      priority: 'high'
    };

    this.notifications.unshift(notification);
    await this.save();
    
    console.log(`💰 Budget limit notification created: ${Math.abs(currentTotal).toLocaleString()} Ft / ${Math.abs(budgetData.limit).toLocaleString()} Ft`);
    
    return notification;
  }

  /**
   * Create a category limit exceeded notification
   * @param {Object} category - Category data
   * @param {number} categoryTotal - Current category spending
   */
  async createCategoryLimitNotification(category, categoryTotal) {
    const notification = {
      id: `category_limit_${category.id}_${Date.now()}`,
      type: 'spending_limit',
      budgetType: 'category',
      categoryId: category.id,
      categoryName: category.name,
      categoryLimit: category.limit,
      currentTotal: categoryTotal,
      overAmount: categoryTotal - category.limit,
      title: `Kategória limit túllépve: ${category.name}`,
      message: `${Math.abs(categoryTotal).toLocaleString()} Ft elköltve (limit: ${Math.abs(category.limit).toLocaleString()} Ft)`,
      timestamp: new Date().toISOString(),
      isRead: false,
      isActive: true,
      priority: 'high'
    };

    this.notifications.unshift(notification);
    await this.save();
    
    console.log(`📊 Category limit notification created: ${category.name} - ${Math.abs(categoryTotal).toLocaleString()} Ft / ${Math.abs(category.limit).toLocaleString()} Ft`);
    
    return notification;
  }

  /**
   * Get all active budget limit notifications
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
      console.log(`📖 Budget limit notification marked as read: ${notificationId}`);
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
      console.log(`🗑️ Budget limit notification deleted: ${notificationId}`);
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
      console.log(`🧹 Cleaned ${removedCount} old budget limit notifications`);
    }
    
    return removedCount;
  }
}

module.exports = BudgetLimitNotificationStore;