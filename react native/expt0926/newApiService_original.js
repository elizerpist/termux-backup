const API_BASE_URL = 'http://localhost:3001';

class NewApiService {
  // Generic API call method
  static async apiCall(endpoint, options = {}) {
    try {
      const url = `${API_BASE_URL}${endpoint}`;
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        ...options,
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      return data;
    } catch (error) {
      console.error(`API call failed for ${endpoint}:`, error);
      throw error;
    }
  }

  // ===========================================
  // TRANSACTION CATEGORY ENDPOINTS (TCID-based)
  // ===========================================

  // Get all transaction categories
  static async getAllTransactionCategories() {
    return await this.apiCall('/transaction-categories');
  }

  // Get categories by type (bevétel/kiadás)
  static async getTransactionCategoriesByType(type) {
    return await this.apiCall(`/transaction-categories/${type}`);
  }

  // Get category by TCID
  static async getTransactionCategoryByTCID(tcid) {
    return await this.apiCall(`/transaction-categories/tcid/${tcid}`);
  }

  // Add new transaction category
  static async addTransactionCategory(categoryData) {
    return await this.apiCall('/transaction-categories', {
      method: 'POST',
      body: JSON.stringify(categoryData),
    });
  }

  // Update transaction category by TCID
  static async updateTransactionCategory(tcid, categoryData) {
    return await this.apiCall(`/transaction-categories/tcid/${tcid}`, {
      method: 'PUT',
      body: JSON.stringify(categoryData),
    });
  }

  // Delete transaction category by TCID
  static async deleteTransactionCategory(tcid) {
    return await this.apiCall(`/transaction-categories/tcid/${tcid}`, {
      method: 'DELETE',
    });
  }

  // ===========================================
  // TRANSACTION LOG ENDPOINTS (TID-based)
  // ===========================================

  // Get all transaction logs
  static async getAllTransactionLogs() {
    return await this.apiCall('/transaction-logs');
  }

  // Get transaction log by TID
  static async getTransactionLogByTID(tid) {
    return await this.apiCall(`/transaction-logs/tid/${tid}`);
  }

  // Get transaction logs by category TCID
  static async getTransactionLogsByTCID(tcid) {
    return await this.apiCall(`/transaction-logs/category/${tcid}`);
  }

  // Add new transaction log
  static async addTransactionLog(logData) {
    return await this.apiCall('/transaction-logs', {
      method: 'POST',
      body: JSON.stringify(logData),
    });
  }

  // Update transaction log by TID
  static async updateTransactionLog(tid, logData) {
    return await this.apiCall(`/transaction-logs/tid/${tid}`, {
      method: 'PUT',
      body: JSON.stringify(logData),
    });
  }

  // Delete transaction log by TID
  static async deleteTransactionLog(tid) {
    return await this.apiCall(`/transaction-logs/tid/${tid}`, {
      method: 'DELETE',
    });
  }

  // ===========================================
  // BUDGET ENDPOINTS (BID-based)
  // ===========================================

  // Get all budgets
  static async getAllBudgets() {
    return await this.apiCall('/budgets');
  }

  // Get budget by BID
  static async getBudgetByBID(bid) {
    return await this.apiCall(`/budgets/bid/${bid}`);
  }

  // Add new budget
  static async addBudget(budgetData) {
    return await this.apiCall('/budgets', {
      method: 'POST',
      body: JSON.stringify(budgetData),
    });
  }

  // Update budget by BID
  static async updateBudget(bid, budgetData) {
    return await this.apiCall(`/budgets/bid/${bid}`, {
      method: 'PUT',
      body: JSON.stringify(budgetData),
    });
  }

  // Delete budget by BID
  static async deleteBudget(bid) {
    return await this.apiCall(`/budgets/bid/${bid}`, {
      method: 'DELETE',
    });
  }

  // ===========================================
  // PUSH NOTIFICATION ENDPOINTS (PID-based)
  // ===========================================

  // Get all push notifications
  static async getAllPushNotifications() {
    return await this.apiCall('/push-notifications');
  }

  // Get push notification by PID
  static async getPushNotificationByPID(pid) {
    return await this.apiCall(`/push-notifications/pid/${pid}`);
  }

  // Add new push notification
  static async addPushNotification(notificationData) {
    return await this.apiCall('/push-notifications', {
      method: 'POST',
      body: JSON.stringify(notificationData),
    });
  }

  // ===========================================
  // USER PREFERENCES ENDPOINTS
  // ===========================================

  // Get user preferences
  static async getUserPreferences() {
    return await this.apiCall('/user-preferences');
  }

  // Update user preferences
  static async updateUserPreferences(preferencesData) {
    return await this.apiCall('/user-preferences', {
      method: 'PUT',
      body: JSON.stringify(preferencesData),
    });
  }

  // ===========================================
  // SEARCH HISTORY ENDPOINTS (SID-based)
  // ===========================================

  // Get search history
  static async getSearchHistory() {
    return await this.apiCall('/search-history');
  }

  // Add search entry
  static async addSearchEntry(searchData) {
    return await this.apiCall('/search-history', {
      method: 'POST',
      body: JSON.stringify(searchData),
    });
  }

  // ===========================================
  // GENERAL STATISTICS ENDPOINTS
  // ===========================================

  // Get general statistics
  static async getGeneralStatistics() {
    return await this.apiCall('/statistics');
  }

  // ===========================================
  // LEGACY COMPATIBILITY METHODS
  // ===========================================

  // For compatibility with existing frontend code
  static async getAllTransactions() {
    return await this.getAllTransactionLogs();
  }

  static async addTransaction(transactionData) {
    // Convert old format to new format
    const logData = {
      date: transactionData.date || new Date().toISOString().split('T')[0],
      time: transactionData.time || new Date().toLocaleTimeString('hu-HU', { hour12: false }),
      geolocation: transactionData.geolocation || null,
      merchant: transactionData.merchant || transactionData.name || 'Unknown Merchant',
      amount: parseFloat(transactionData.amount),
      transactionCategoryID: transactionData.transactionCategoryID || transactionData.categoryId || 1,
      userAssignedName: transactionData.userAssignedName || null
    };

    return await this.addTransactionLog(logData);
  }

  static async getAllCategories() {
    // Use new-backend.js (now simple-backend.js) endpoints
    const categories = await this.getAllTransactionCategories();
    
    // Transform to match frontend format
    const transformedCategories = categories.map(cat => ({
      id: cat.transactionCategoryID, // Map TCID to id
      name: cat.name,
      color: cat.backgroundColor || '#64748b', // Use backgroundColor directly, with fallback
      icon: cat.icon + '-outline', // Add -outline suffix for Ionicons
      type: cat.type === 'kiadás' ? 'expense' : 'income', // Convert Hungarian to English
      transactions: 0, // Default value for frontend compatibility
      transactionCategoryID: cat.transactionCategoryID // Keep original TCID for API calls
    }));
    
    // Group by type for App.js compatibility
    const grouped = {
      expense: transformedCategories.filter(cat => cat.type === 'expense'),
      income: transformedCategories.filter(cat => cat.type === 'income')
    };
    
    return grouped;
  }

  static async addCategory(categoryData) {
    // Convert old format to new format
    const newCategoryData = {
      name: categoryData.name,
      type: categoryData.type === 'expense' ? 'kiadás' : 
            categoryData.type === 'income' ? 'bevétel' : categoryData.type,
      backgroundColor: Array.isArray(categoryData.color) ? categoryData.color[0] : categoryData.color,
      icon: categoryData.icon.replace('-outline', ''), // Remove -outline suffix for backend
      notification: categoryData.notification || null
    };

    const newCategory = await this.addTransactionCategory(newCategoryData);
    
    // Transform back to frontend format
    return {
      id: newCategory.transactionCategoryID,
      name: newCategory.name,
      color: [newCategory.backgroundColor, newCategory.backgroundColor],
      icon: newCategory.icon + '-outline',
      type: newCategory.type === 'kiadás' ? 'expense' : 'income',
      transactions: 0,
      transactionCategoryID: newCategory.transactionCategoryID
    };
  }

  static async deleteCategory(id) {
    // Use TCID for deletion
    return await this.deleteTransactionCategory(id);
  }

  static async updateCategory(id, categoryData) {
    return await this.updateTransactionCategory(id, categoryData);
  }

  static async getStatistics() {
    return await this.getGeneralStatistics();
  }
}

export default NewApiService;