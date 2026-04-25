import { API_BASE_URL } from './config.js';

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
    return await this.apiCall(`/transaction-categories/${tcid}`, {
      method: 'PUT',
      body: JSON.stringify(categoryData),
    });
  }

  // Delete transaction category by TCID
  static async deleteTransactionCategory(tcid) {
    return await this.apiCall(`/transaction-categories/${tcid}`, {
      method: 'DELETE',
    });
  }

  // Update category budget limit
  static async updateCategoryBudgetLimit(tcid, hasLimit, limitAmount, alertActive = false) {
    return await this.apiCall(`/transaction-categories/${tcid}/budget-limit`, {
      method: 'PUT',
      body: JSON.stringify({
        hasLimit,
        limitAmount,
        alertActive
      }),
    });
  }

  // Get category budget limit
  static async getCategoryBudgetLimit(tcid) {
    return await this.apiCall(`/transaction-categories/${tcid}/budget-limit`);
  }

  // Increase category budget limit by percentage
  static async increaseBudgetLimit(categoryId, percentageIncrease = 25) {
    try {
      console.log(`📈 NewApiService: Increasing budget limit for category ${categoryId} by ${percentageIncrease}%`);
      
      // First get the current category data
      const category = await this.getTransactionCategoryByTCID(categoryId);
      console.log(`📈 Current category data:`, category);
      
      if (!category || !category.hasLimit || !category.limitAmount) {
        throw new Error(`Category ${categoryId} does not have a valid budget limit to increase`);
      }
      
      // Calculate new limit amount
      const currentLimit = category.limitAmount;
      const increaseAmount = Math.round(currentLimit * (percentageIncrease / 100));
      const newLimit = currentLimit + increaseAmount;
      
      console.log(`📈 Increasing budget limit: ${currentLimit} + ${increaseAmount} = ${newLimit}`);
      
      // Update the budget limit
      const result = await this.updateCategoryBudgetLimit(
        categoryId, 
        true, // hasLimit 
        newLimit, 
        category.alertActive || false
      );
      
      console.log(`📈 Budget limit increased successfully:`, result);
      
      // After increasing limit, check if the notification should be cleared
      console.log('🔍 Checking if budget limit notification should be cleared after increase');
      try {
        await this.checkBudgetLimitsAfterTransaction(categoryId);
      } catch (error) {
        console.error('❌ Failed to check budget limits after limit increase:', error);
      }
      
      return {
        success: true,
        categoryId,
        oldLimit: currentLimit,
        newLimit: newLimit,
        increaseAmount: increaseAmount,
        percentageIncrease: percentageIncrease
      };
      
    } catch (error) {
      console.error(`📈 Error increasing budget limit for category ${categoryId}:`, error);
      throw error;
    }
  }

  // ===========================================
  // CATEGORY ENDPOINTS 
  // ===========================================

  // Get all categories from backend API ONLY (single source of truth)
  static async getAllCategories() {
    console.log('🏷️ Loading categories from backend API...');
    
    try {
      // Use backend API as single source of truth
      const response = await this.apiCall('/transaction-categories');
      
      console.log(`🏷️ Loaded ${response.categories?.length || 0} categories from backend API`);
      
      // Transform backend data to expected frontend format
      const categories = response.categories || [];
      const transformedCategories = categories.map(cat => {
        // Apply SlotManager coloring based on colorSlot
        let finalColor = cat.backgroundColor || '#64748b'; // Default grey
        
        if (cat.colorSlot !== undefined && cat.colorSlot !== null) {
          // Import SlotManager to get colors
          const SlotManager = require('./SlotManager');
          finalColor = SlotManager.colorConfig[cat.colorSlot] || cat.backgroundColor;
        }
        
        return {
          id: cat.transactionCategoryID,
          transactionCategoryID: cat.transactionCategoryID,
          name: cat.name,
          type: cat.type === 'kiadás' ? 'expense' : 'income',
          color: finalColor,
          icon: cat.icon,
          colorSlot: cat.colorSlot,
          iconSlot: cat.iconSlot
        };
      });
      
      console.log(`🏷️ Transformed ${transformedCategories.length} categories with SlotManager colors`);
      return transformedCategories;
      
    } catch (error) {
      console.error('❌ Failed to load categories from backend API:', error);
      return [];
    }
  }

  // ===========================================
  // TRANSACTION LOG ENDPOINTS (TID-based)
  // ===========================================

  // Get all transaction logs
  static async getAllTransactionLogs() {
    // LOAD REAL TRANSACTIONS from local JSON database
    console.log('💳 Loading real transactions from local database...');
    
    try {
      // Import file data directly for React Native
      const transactionData = require('./data/transaction-logs.json');
      
      console.log(`💳 Loaded ${transactionData.logs.length} transactions from database`);
      
      // Transform to expected format
      const transformedTransactions = transactionData.logs.map(log => {
        // Parse date to determine type based on amount
        const amount = log.amount || 0;
        const type = amount < 0 ? 'expense' : 'income';
        
        // Generate yearMonth format (YYMM) from date
        // Handle date format "2025.09.24" - replace dots with dashes for proper parsing
        const normalizedDate = log.date.replace(/\./g, '-');
        const dateObj = new Date(normalizedDate);
        const yearMonth = `${String(dateObj.getFullYear()).slice(-2)}${String(dateObj.getMonth() + 1).padStart(2, '0')}`;
        
        return {
          transactionID: `TID${log.id}`,
          id: log.id,
          amount: amount,
          description: log.userAssignedName || log.merchant || 'Transaction',
          merchant: log.merchant || 'Unknown Merchant',
          transactionCategoryID: log.transactionCategoryID,
          date: log.date,
          time: log.time,
          geolocation: log.geolocation,
          userAssignedName: log.userAssignedName,
          yearMonth: yearMonth,
          type: type
        };
      });
      
      console.log(`💳 Transformed ${transformedTransactions.length} real transactions`);
      return transformedTransactions;
      
    } catch (error) {
      console.error('❌ Failed to load real transactions, using empty array:', error);
      return [];
    }
  }

  // Get transaction log by TID
  static async getTransactionLogByTID(tid) {
    return await this.apiCall(`/transaction-logs/tid/${tid}`);
  }

  // Get transaction logs by category TCID
  static async getTransactionLogsByTCID(tcid) {
    return await this.apiCall(`/transaction-logs/category/${tcid}`);
  }

  // Get transaction logs by month (format: YYMM)
  static async getTransactionLogsByMonth(yearMonth) {
    console.log(`💳 Getting real transactions for month: ${yearMonth}`);
    
    // Get all real transactions and filter by month
    const allTransactions = await this.getAllTransactionLogs();
    const filteredTransactions = allTransactions.filter(transaction => 
      transaction.yearMonth === yearMonth
    );
    
    console.log(`💳 Found ${filteredTransactions.length} real transactions for month ${yearMonth}`);
    return filteredTransactions;
  }

  // Get transaction logs by month and category (format: YYMM)
  static async getTransactionLogsByMonthAndCategory(yearMonth, tcid) {
    return await this.apiCall(`/transaction-logs/month/${yearMonth}/category/${tcid}`);
  }

  // Get transaction logs by month and merchant (format: YYMM)
  static async getTransactionLogsByMonthAndMerchant(yearMonth, merchantName) {
    const encodedMerchant = encodeURIComponent(merchantName);
    return await this.apiCall(`/transaction-logs/month/${yearMonth}/merchant/${encodedMerchant}`);
  }

  // Add new transaction log
  static async addTransactionLog(logData) {
    return await this.apiCall('/transaction-logs', {
      method: 'POST',
      body: JSON.stringify(logData),
    });
  }

  // Update transaction log by ID
  static async updateTransactionLog(id, logData) {
    return await this.apiCall(`/transaction-logs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(logData),
    });
  }

  // Delete transaction log by ID
  static async deleteTransactionLog(id) {
    return await this.apiCall(`/transaction-logs/${id}`, {
      method: 'DELETE',
    });
  }

  // Rename merchant (all transactions from same merchant)
  static async renameMerchant(renameData) {
    return await this.apiCall('/transaction-logs/rename-merchant', {
      method: 'POST',
      body: JSON.stringify(renameData),
    });
  }

  // Auto-categorize merchant (all transactions from same merchant) - COLLECTIVE CATEGORY UPDATE
  static async autoCategorize(merchant, transactionCategoryID) {
    return await this.apiCall('/transaction-logs/auto-categorize', {
      method: 'POST',
      body: JSON.stringify({
        merchant,
        transactionCategoryID
      }),
    });
  }

  // ===========================================
  // NOTIFICATION ENDPOINTS
  // ===========================================

  // Get all notifications (combined from all stores)
  static async getAllNotifications(limit = null) {
    const endpoint = limit ? `/notifications?limit=${limit}` : '/notifications';
    return await this.apiCall(endpoint);
  }

  // Get unprocessed notifications
  static async getUnprocessedNotifications() {
    return await this.apiCall('/notifications/unprocessed');
  }

  // Mark notification as read
  static async markNotificationAsRead(notificationId) {
    return await this.apiCall(`/notifications/${notificationId}/read`, {
      method: 'PUT',
    });
  }

  // Delete notification
  static async deleteNotification(notificationId) {
    return await this.apiCall(`/notifications/${notificationId}`, {
      method: 'DELETE',
    });
  }

  // Clear all notifications
  static async clearAllNotifications() {
    return await this.apiCall('/notifications/clear-all', {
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
    console.log('🔍 NewApiService.addTransaction received:', transactionData);
    
    // Calculate amount with correct sign based on transaction type
    let amount = parseFloat(transactionData.amount);
    const type = transactionData.type || 'expense';
    
    // Apply correct sign: expenses are negative, income is positive
    if (type === 'expense') {
      amount = -Math.abs(amount); // Force negative for expenses
    } else if (type === 'income') {
      amount = Math.abs(amount);  // Force positive for income
    }
    
    // Convert old format to new format
    const logData = {
      date: transactionData.date || new Date().toISOString().split('T')[0],
      time: transactionData.time || new Date().toLocaleTimeString('hu-HU', { hour12: false }),
      geolocation: transactionData.geolocation || null,
      merchant: transactionData.name || transactionData.merchant || 'Unknown Merchant',
      amount: amount, // Use amount with correct sign
      transactionCategoryID: transactionData.transactionCategoryID || transactionData.categoryId || 1,
      userAssignedName: transactionData.userAssignedName || null
    };

    console.log('🔍 NewApiService sending to backend:', logData);
    console.log('💡 Type:', type, 'Original amount:', transactionData.amount, 'Final amount:', amount);
    
    const result = await this.addTransactionLog(logData);
    
    // After adding transaction, trigger automatic budget limit check
    if (result && type === 'expense') {
      console.log('💰 Transaction added - triggering automatic budget limit check');
      try {
        // Check category budget limits
        await this.checkBudgetLimitsAfterTransaction(logData.transactionCategoryID);
        
        // Check monthly budget limits
        const transactionDate = new Date(logData.date);
        await this.checkMonthlyBudgetLimitAfterTransaction(
          transactionDate.getFullYear(), 
          transactionDate.getMonth()
        );
      } catch (error) {
        console.error('❌ Failed to check budget limits after transaction:', error);
      }
    }
    
    return result;
  }

  static async getAllCategories() {
    // LOAD REAL CATEGORIES from local JSON database with SlotManager colors
    console.log('🏷️ Loading real categories from local database with SlotManager colors...');
    
    try {
      // Import SlotManager and data directly for React Native
      const SlotManager = require('./SlotManager.js').default;
      const categoryData = require('./data/transaction-categories.json');
      
      console.log(`🏷️ Loaded ${categoryData.categories.length} categories from database`);
      
      // Transform categories to use SlotManager colors
      const transformedCategories = categoryData.categories.map(cat => {
        // Determine final color: use SlotManager if colorSlot exists, otherwise keep backgroundColor
        let finalColor = cat.backgroundColor;
        if (cat.colorSlot !== undefined && cat.colorSlot !== null) {
          finalColor = SlotManager.colorConfig[cat.colorSlot] || cat.backgroundColor;
          console.log(`🎨 Category "${cat.name}" using SlotManager color slot ${cat.colorSlot}: ${finalColor}`);
        }
        
        return {
          id: cat.transactionCategoryID,
          name: cat.name,
          color: finalColor,
          backgroundColor: finalColor,
          icon: cat.icon, // Keep original icon path/name
          type: cat.type === 'kiadás' ? 'expense' : (cat.type === 'bevétel' ? 'income' : cat.type),
          transactions: 0,
          transactionCategoryID: cat.transactionCategoryID,
          colorSlot: cat.colorSlot || 0,
          iconSlot: cat.iconSlot || 0,
          hasLimit: cat.hasLimit || false,
          limitAmount: cat.limitAmount || 0,
          alertActive: cat.alertActive || false
        };
      });
      
      // Group by type for App.js compatibility
      const grouped = {
        expense: transformedCategories.filter(cat => cat.type === 'expense'),
        income: transformedCategories.filter(cat => cat.type === 'income')
      };
      
      console.log(`🏷️ Grouped: ${grouped.expense.length} expense + ${grouped.income.length} income categories`);
      return grouped;
      
    } catch (error) {
      console.error('❌ Failed to load real categories, using fallback:', error);
      // Fallback to simple structure
      return { expense: [], income: [] };
    }
  }

  static async addCategory(categoryData) {
    console.log('📝 NewApiService.addCategory received:', categoryData);
    
    // Convert old format to new slot-based format
    const newCategoryData = {
      name: categoryData.name,
      type: categoryData.type === 'expense' ? 'kiadás' : 
            categoryData.type === 'income' ? 'bevétel' : categoryData.type,
      // Support both slot-based and legacy format
      colorSlot: categoryData.colorSlot,
      iconSlot: categoryData.iconSlot,
      backgroundColor: Array.isArray(categoryData.color) ? categoryData.color[0] : categoryData.color,
      icon: categoryData.icon ? categoryData.icon.replace('-outline', '') : 'help', // Remove -outline suffix for backend
      notification: categoryData.notification || null
    };

    console.log('📝 NewApiService sending to backend:', newCategoryData);

    const newCategory = await this.addTransactionCategory(newCategoryData);
    
    // Transform back to frontend format
    return {
      id: newCategory.transactionCategoryID,
      name: newCategory.name,
      color: newCategory.backgroundColor,
      icon: (newCategory.icon.startsWith('file://') || newCategory.icon.startsWith('logo-')) ? newCategory.icon : newCategory.icon + '-outline',
      type: newCategory.type === 'kiadás' ? 'expense' : 'income',
      transactions: 0,
      transactionCategoryID: newCategory.transactionCategoryID,
      colorSlot: newCategory.colorSlot || 0,
      iconSlot: newCategory.iconSlot || 0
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

  // ===========================================
  // BUDGET LIMIT CHECKING AFTER TRANSACTION
  // ===========================================

  // Check budget limits after adding a new transaction - ALWAYS LOGS REGARDLESS OF BELL STATE
  static async checkBudgetLimitsAfterTransaction(categoryId) {
    try {
      console.log('🔍 Checking budget limits for category:', categoryId);
      
      // Get category data and current spent amount
      const category = await this.getTransactionCategoryByTCID(categoryId);
      if (!category) {
        console.log('❌ Category not found:', categoryId);
        return;
      }
      
      // Get current month spending for this category
      const now = new Date();
      const yearMonth = `${String(now.getFullYear()).substr(2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const categoryTransactions = await this.getTransactionLogsByMonthAndCategory(yearMonth, categoryId);
      
      // Calculate total spent this month for this category
      const totalSpent = categoryTransactions.reduce((sum, transaction) => {
        return sum + Math.abs(transaction.amount || 0); // Use absolute value for expenses
      }, 0);
      
      console.log(`💰 Category ${category.name} monthly spending: ${totalSpent}`);
      
      // Check if category has a limit set
      if (category.hasLimit && category.limitAmount > 0) {
        const percentage = (totalSpent / category.limitAmount) * 100;
        
        // ALWAYS trigger if spending is at 100% or above, regardless of bell state
        if (percentage >= 100) {
          console.log(`🚨 AUTOMATIC BUDGET LIMIT EXCEEDED - ${category.name}: ${Math.round(percentage)}% (${totalSpent}/${category.limitAmount})`);
          console.log(`🔔 Bell state: ${category.alertActive ? 'ACTIVE' : 'INACTIVE'} - LOGGING ANYWAY`);
          
          const response = await fetch(`${API_BASE_URL}/budget-limit-notifications/log`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              categoryId: categoryId,
              categoryName: category.name,
              categoryColor: category.backgroundColor || '#64748b',
              spent: totalSpent,
              limit: category.limitAmount,
              percentage: Math.round(percentage),
              bellActive: category.alertActive || false,
              timestamp: new Date().toISOString(),
              message: `Budget limit exceeded: ${category.name} - ${Math.round(percentage)}% used (${totalSpent}/${category.limitAmount})`
            }),
          });

          if (response.ok) {
            const result = await response.json();
            console.log('📊 Budget limit notification logged successfully:', result);
            
            // Reload notifications to update the UI immediately
            try {
              const { useNotificationStore } = await import('./notification-store');
              const { loadNotifications } = useNotificationStore.getState();
              await loadNotifications();
              console.log('🔄 Notifications reloaded after category limit trigger');
            } catch (error) {
              console.error('❌ Failed to reload notifications:', error);
            }
          } else {
            console.error('❌ Failed to log budget limit notification:', response.status);
          }
        } else {
          console.log(`✅ Category ${category.name} within budget: ${Math.round(percentage)}%`);
        }
      } else {
        console.log(`ℹ️ Category ${category.name} has no budget limit set`);
      }
      
      // Also check overall budget if this was an expense
      await this.checkOverallBudgetLimitsAfterTransaction();
      
    } catch (error) {
      console.error('❌ Error checking budget limits after transaction:', error);
    }
  }

  // Check overall budget limits after transaction
  static async checkOverallBudgetLimitsAfterTransaction() {
    try {
      // Get overview budget data
      const overviewData = await fetch(`${API_BASE_URL}/budget/overview`)
        .then(res => res.json())
        .catch(() => ({ limit: 0, hasLimit: false, alertActive: false }));
      
      if (!overviewData.hasLimit || !overviewData.limit) {
        return; // No overall limit set
      }
      
      // Get current month spending across all expense categories
      const now = new Date();
      const yearMonth = `${String(now.getFullYear()).substr(2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
      const allTransactions = await this.getTransactionLogsByMonth(yearMonth);
      
      // Calculate total spent this month (only expenses)
      const totalSpent = allTransactions
        .filter(transaction => transaction.amount < 0) // Only expenses (negative amounts)
        .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);
      
      const percentage = (totalSpent / overviewData.limit) * 100;
      
      // ALWAYS trigger if spending is at 100% or above, regardless of bell state
      if (percentage >= 100) {
        console.log(`🚨 AUTOMATIC OVERVIEW BUDGET LIMIT EXCEEDED: ${Math.round(percentage)}% (${totalSpent}/${overviewData.limit})`);
        console.log(`🔔 Bell state: ${overviewData.alertActive ? 'ACTIVE' : 'INACTIVE'} - LOGGING ANYWAY`);
        
        const response = await fetch(`${API_BASE_URL}/budget-limit-notifications/log`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: 'budget-overview',
            categoryName: 'Költségvetés',
            categoryColor: '#06b6d4', // Turquoise color for overview
            spent: totalSpent,
            limit: overviewData.limit,
            percentage: Math.round(percentage),
            bellActive: overviewData.alertActive || false,
            timestamp: new Date().toISOString(),
            message: `Overall budget limit exceeded: ${Math.round(percentage)}% used (${totalSpent}/${overviewData.limit})`
          }),
        });

        if (response.ok) {
          const result = await response.json();
          console.log('📊 Overview budget limit notification logged successfully:', result);
        } else {
          console.error('❌ Failed to log overview budget limit notification:', response.status);
        }
      } else {
        console.log(`✅ Overall budget within limits: ${Math.round(percentage)}%`);
      }
      
    } catch (error) {
      console.error('❌ Error checking overall budget limits after transaction:', error);
    }
  }

  // ===========================================
  // MONTHLY BUDGET LIMITS ENDPOINTS
  // ===========================================

  // Get all monthly budget limits
  static async getAllMonthlyBudgetLimits() {
    return await this.apiCall('/monthly-budget-limits');
  }

  // Get monthly budget limit for specific year-month
  static async getMonthlyBudgetLimit(yearMonth) {
    return await this.apiCall(`/monthly-budget-limits/${yearMonth}`);
  }

  // Set/update monthly budget limit for specific year-month
  static async setMonthlyBudgetLimit(yearMonth, limitData) {
    console.log(`📊 NewApiService: Setting monthly budget limit for ${yearMonth}:`, limitData);
    return await this.apiCall(`/monthly-budget-limits/${yearMonth}`, {
      method: 'PUT',
      body: JSON.stringify({
        yearMonth,
        limit: limitData.limit,
        hasLimit: limitData.hasLimit,
        updatedAt: new Date().toISOString()
      }),
    });
  }

  // Delete monthly budget limit for specific year-month
  static async deleteMonthlyBudgetLimit(yearMonth) {
    return await this.apiCall(`/monthly-budget-limits/${yearMonth}`, {
      method: 'DELETE',
    });
  }

  // Check if monthly budget limit is exceeded for current month
  static async checkMonthlyBudgetLimitAfterTransaction(year, month) {
    try {
      console.log(`📊 Checking monthly budget limit for ${year}-${month + 1}`);
      
      const yearMonth = `${year}-${month + 1}`;
      const limitData = await this.getMonthlyBudgetLimit(yearMonth);
      
      if (!limitData || !limitData.hasLimit || !limitData.limit) {
        console.log(`ℹ️ No monthly budget limit set for ${yearMonth}`);
        return;
      }

      // Get current month expenses
      const currentMonthTransactions = await this.getAllTransactionLogs();
      const monthTransactions = currentMonthTransactions.filter(transaction => {
        const transactionDate = new Date(transaction.date);
        return transactionDate.getFullYear() === year && 
               transactionDate.getMonth() === month &&
               transaction.amount < 0; // Only expenses
      });

      const totalExpenses = Math.abs(monthTransactions.reduce((total, transaction) => 
        total + (transaction.amount || 0), 0));
      
      const limitAmount = limitData.limit;
      const percentage = (totalExpenses / limitAmount) * 100;

      console.log(`📊 Monthly budget check: ${totalExpenses}/${limitAmount} (${Math.round(percentage)}%)`);

      if (totalExpenses > limitAmount) {
        // Log budget limit exceeded notification
        const response = await fetch(`${API_BASE_URL}/budget-limit-notifications/log`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: null, // Monthly limit (no specific category)
            categoryName: 'Havi költségvetés',
            limitAmount: limitAmount,
            currentAmount: totalExpenses,
            percentage: Math.round(percentage),
            isOverLimit: true,
            type: 'monthly',
            yearMonth: yearMonth,
            message: `Havi költségvetési limit túllépve: ${Math.round(percentage)}% használva (${Math.round(totalExpenses)}/${limitAmount} Ft)`
          }),
        });

        if (response.ok) {
          const result = await response.json();
          console.log('📊 Monthly budget limit notification logged successfully:', result);
          
          // Reload notifications to update the UI immediately
          try {
            const { useNotificationStore } = await import('./notification-store');
            const { loadNotifications } = useNotificationStore.getState();
            await loadNotifications();
            console.log('🔄 Notifications reloaded after monthly limit trigger');
          } catch (error) {
            console.error('❌ Failed to reload notifications:', error);
          }
        } else {
          console.error('❌ Failed to log monthly budget limit notification:', response.status);
        }
      } else {
        console.log(`✅ Monthly budget within limits: ${Math.round(percentage)}%`);
      }
    } catch (error) {
      console.error('❌ Error checking monthly budget limit after transaction:', error);
    }
  }

  // ===========================================
  // THEME SETTINGS ENDPOINTS
  // ===========================================

  // Get theme settings
  static async getThemeSettings() {
    return await this.apiCall('/theme-settings');
  }

  // Update theme settings
  static async updateThemeSettings(themeSettings) {
    // Transform frontend format to backend format
    const backendSettings = {
      mode: 'light', // Default mode
      primaryColor: themeSettings.theme === 'Türkiz' ? '#06b6d4' : '#3b82f6',
      accentColor: themeSettings.theme === 'Türkiz' ? '#10b981' : '#10b981',
      cardColor: themeSettings.cardColor === 'white' ? 'white' : 'lightgray'
    };
    
    console.log('🎨 Transforming theme settings:', themeSettings, '→', backendSettings);
    
    return await this.apiCall('/theme-settings', {
      method: 'POST',
      body: JSON.stringify(backendSettings),
    });
  }
}

export default NewApiService;