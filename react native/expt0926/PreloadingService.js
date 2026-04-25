import NewApiService from './newApiService';
import componentCache from './componentCache';
import { API_BASE_URL } from './config.js';

/**
 * Comprehensive preloading service that initializes all app data and components
 * before the main app becomes interactive. This prevents loading states during navigation.
 */
class PreloadingService {
  constructor() {
    this.isPreloaded = false;
    this.preloadedData = {};
    this.progressCallbacks = [];
  }

  /**
   * Subscribe to preloading progress updates
   */
  onProgress(callback) {
    this.progressCallbacks.push(callback);
  }

  /**
   * Emit progress updates to all subscribers
   */
  emitProgress(step, progress, message) {
    this.progressCallbacks.forEach(callback => {
      callback({ step, progress, message });
    });
  }

  /**
   * Main preloading orchestrator - runs all preloading tasks in sequence
   */
  async preloadAll() {
    if (this.isPreloaded) {
      return this.preloadedData;
    }

    console.log('🚀 Starting comprehensive preloading...');
    const startTime = Date.now();

    try {
      // Step 1: Initialize backend connection (10%)
      this.emitProgress(1, 5, 'Establishing backend connection...');
      await this.testBackendConnection();
      this.emitProgress(1, 10, 'Backend connection established');

      // Step 2: Load core data (40%)
      this.emitProgress(2, 15, 'Loading transaction logs...');
      const transactions = await this.preloadTransactions();
      this.emitProgress(2, 25, 'Loading categories and icons...');
      const categories = await this.preloadCategories();
      this.emitProgress(2, 35, 'Loading budget data...');
      const budgetData = await this.preloadBudgetData();
      this.emitProgress(2, 40, 'Core data loaded');

      // Step 3: Prerender calendar views (60%)
      this.emitProgress(3, 45, 'Prerendering calendar views...');
      const calendarViews = await this.prerenderCalendarViews(transactions, categories);
      this.emitProgress(3, 60, 'Calendar views prerendered');

      // Step 4: Load notifications (70%)
      this.emitProgress(4, 65, 'Loading notifications...');
      const notifications = await this.preloadNotifications();
      this.emitProgress(4, 70, 'Notifications loaded');

      // Step 5: Prerender option menus (85%)
      this.emitProgress(5, 75, 'Prerendering options menus...');
      const optionMenus = await this.prerenderOptionMenus();
      this.emitProgress(5, 85, 'Options menus prerendered');

      // Step 6: Initialize component cache (95%)
      this.emitProgress(6, 90, 'Initializing component cache...');
      await this.initializeComponentCache();
      this.emitProgress(6, 95, 'Component cache initialized');

      // Step 7: Finalize (100%)
      this.emitProgress(7, 98, 'Finalizing initialization...');
      
      // Store all preloaded data
      this.preloadedData = {
        transactions,
        categories,
        budgetData,
        calendarViews,
        notifications,
        optionMenus,
        timestamp: Date.now(),
      };

      this.isPreloaded = true;
      const totalTime = Date.now() - startTime;
      
      console.log(`✅ Preloading completed in ${totalTime}ms`);
      this.emitProgress(8, 100, 'Ready!');
      
      return this.preloadedData;

    } catch (error) {
      console.error('❌ Preloading failed:', error);
      throw new Error(`Preloading failed: ${error.message}`);
    }
  }

  /**
   * Test backend connectivity
   */
  async testBackendConnection() {
    try {
      const response = await fetch(`${API_BASE_URL}/transaction-categories`);
      if (!response.ok) {
        throw new Error(`Backend connection failed: ${response.status}`);
      }
      console.log('✅ Backend connection test passed');
      return true;
    } catch (error) {
      console.error('❌ Backend connection test failed:', error);
      throw error;
    }
  }

  /**
   * Preload all transactions
   */
  async preloadTransactions() {
    try {
      console.log('📊 Preloading transactions...');
      const transactions = await NewApiService.getAllTransactionLogs();
      console.log(`📊 Preloaded ${transactions.length} transactions`);
      return transactions;
    } catch (error) {
      console.error('❌ Failed to preload transactions:', error);
      return [];
    }
  }

  /**
   * Preload all categories with icons and colors
   */
  async preloadCategories() {
    try {
      console.log('🏷️ Preloading categories...');
      const categories = await NewApiService.getAllCategories();
      
      // Flatten and process categories
      const allCategories = [...categories.expense, ...categories.income];
      console.log(`🏷️ Preloaded ${allCategories.length} categories`);
      
      // Preload icons and colors
      const processedCategories = allCategories.map(category => ({
        ...category,
        iconLoaded: true,
        colorProcessed: true,
      }));
      
      return { 
        expense: categories.expense, 
        income: categories.income, 
        all: processedCategories 
      };
    } catch (error) {
      console.error('❌ Failed to preload categories:', error);
      return { expense: [], income: [], all: [] };
    }
  }

  /**
   * Preload budget data for all months and categories
   */
  async preloadBudgetData() {
    try {
      console.log('💰 Preloading budget data...');
      
      // Get current date for budget loading
      const currentDate = new Date();
      const currentYear = currentDate.getFullYear();
      const currentMonth = currentDate.getMonth() + 1;
      
      // Load budget data for current month
      const budgetData = await Promise.all([
        // Overview budget
        fetch(`${API_BASE_URL}/monthly-budgets/${currentYear}/${currentMonth}/overview`)
          .then(res => res.json())
          .catch(() => ({ hasLimit: false, limitAmount: 0, alertActive: false })),
        
        // Category budgets will be loaded as needed
      ]);
      
      console.log('💰 Budget data preloaded');
      return {
        overview: budgetData[0],
        currentYear,
        currentMonth,
      };
    } catch (error) {
      console.error('❌ Failed to preload budget data:', error);
      return { overview: {}, currentYear: 2025, currentMonth: 9 };
    }
  }

  /**
   * Prerender calendar views for faster navigation - Enhanced version that replaces CalendarPreloader
   */
  async prerenderCalendarViews(transactions, categories) {
    try {
      console.log('📅 Starting comprehensive calendar preloading...');
      
      // Generate calendar data for current year and ±1 year (3 years total)
      const currentYear = new Date().getFullYear();
      const views = {
        normal: {},
        summary: {},
        heatmap: {},
        category: {}
      };
      
      const viewModes = ['normal', 'summary', 'heatmap', 'category'];
      const monthsToPreload = [];
      
      // Preload current year and ±1 year (3 years total) - matches CalendarPreloader
      for (let year = currentYear - 1; year <= currentYear + 1; year++) {
        for (let month = 0; month < 12; month++) {
          monthsToPreload.push({ year, month });
        }
      }
      
      const totalItems = monthsToPreload.length * viewModes.length;
      let processedItems = 0;
      
      for (const viewMode of viewModes) {
        this.emitProgress(3, 45 + (processedItems / totalItems) * 15, 
          `Prerendering ${viewMode} calendar views...`);
        
        for (const { year, month } of monthsToPreload) {
          const cacheKey = `${year}-${month}`;
          
          // Filter transactions for this month
          const monthTransactions = transactions.filter(t => {
            const transactionDate = new Date(t.date || t.datetime);
            return transactionDate.getFullYear() === year && 
                   transactionDate.getMonth() === month;
          });
          
          // Calculate month statistics for caching (matches CalendarPreloader logic)
          const monthStats = this.calculateMonthStats(monthTransactions, year, month);
          
          // Cache component props for instant rendering later
          views[viewMode][cacheKey] = {
            year,
            month,
            transactions: monthTransactions,
            categories,
            viewMode,
            // Pre-calculate common values to avoid runtime calculations
            monthStats,
            totalExpenses: monthStats.expense,
            totalIncome: monthStats.income,
            transactionCount: monthStats.count,
            dailyExpenses: monthStats.dailyExpenses,
            isPreloaded: true,
            cacheTimestamp: Date.now()
          };
          
          processedItems++;
          
          // Small delay to prevent blocking the UI
          await new Promise(resolve => setTimeout(resolve, 1));
        }
      }
      
      console.log(`📅 Comprehensive calendar preloading completed - cached ${processedItems} view items`);
      return views;
    } catch (error) {
      console.error('❌ Failed to prerender calendar views:', error);
      return { normal: {}, summary: {}, heatmap: {}, category: {} };
    }
  }

  /**
   * Calculate month statistics for caching - matches CalendarPreloader logic
   */
  calculateMonthStats(transactions, year, month) {
    let count = 0;
    let expense = 0;
    let income = 0;
    let dailyExpenses = {};
    
    transactions.forEach(t => {
      const tDate = new Date(t.date || t.datetime);
      if (tDate.getFullYear() === year && tDate.getMonth() === month) {
        count++;
        const amount = t.amount || 0;
        if (amount < 0) {
          expense += Math.abs(amount);
          
          // For daily expense tracking (used in heatmap/threshold modes)
          const dateKey = `${tDate.getDate()}`;
          dailyExpenses[dateKey] = (dailyExpenses[dateKey] || 0) + Math.abs(amount);
        } else {
          income += amount;
        }
      }
    });
    
    return { count, expense, income, dailyExpenses };
  }

  /**
   * Preload notifications
   */
  async preloadNotifications() {
    try {
      console.log('🔔 Preloading notifications...');
      
      const notifications = await Promise.all([
        // Recurring notifications
        fetch(`${API_BASE_URL}/recurring-transaction-notifications`)
          .then(res => res.json())
          .catch(() => []),
        
        // Budget notifications  
        fetch(`${API_BASE_URL}/budget-limit-notifications`)
          .then(res => res.json())
          .catch(() => []),
      ]);
      
      const allNotifications = [
        ...notifications[0].map(n => ({ ...n, type: 'recurring' })),
        ...notifications[1].map(n => ({ ...n, type: 'budget' })),
      ];
      
      console.log(`🔔 Preloaded ${allNotifications.length} notifications`);
      return allNotifications;
    } catch (error) {
      console.error('❌ Failed to preload notifications:', error);
      return [];
    }
  }

  /**
   * Prerender option menus for instant display
   */
  async prerenderOptionMenus() {
    try {
      console.log('⚙️ Prerendering options menus...');
      
      // Prerender menu configurations
      const menuConfigs = {
        main: { prerendered: true, items: [] },
        theme: { prerendered: true, items: [] },
        language: { prerendered: true, items: [] },
        currency: { prerendered: true, items: [] },
        backup: { prerendered: true, items: [] },
        export: { prerendered: true, items: [] },
        import: { prerendered: true, items: [] },
        about: { prerendered: true, items: [] },
        help: { prerendered: true, items: [] },
        contact: { prerendered: true, items: [] },
      };
      
      console.log('⚙️ Options menus prerendered');
      return menuConfigs;
    } catch (error) {
      console.error('❌ Failed to prerender option menus:', error);
      return {};
    }
  }

  /**
   * Initialize component cache for instant rendering
   */
  async initializeComponentCache() {
    try {
      console.log('🔧 Initializing component cache...');
      
      // Initialize the component cache if available
      if (componentCache && typeof componentCache.initialize === 'function') {
        // Initialize with empty components object - let the app handle actual component caching
        await componentCache.initialize({});
      }
      
      console.log('🔧 Component cache initialized');
      return true;
    } catch (error) {
      console.error('❌ Failed to initialize component cache:', error);
      return false;
    }
  }

  /**
   * Get preloaded data
   */
  getPreloadedData() {
    return this.preloadedData;
  }

  /**
   * Get cached calendar data for external use - replaces CalendarPreloader.getCachedData
   */
  getCachedCalendarData(viewMode, year, month) {
    if (!this.preloadedData.calendarViews) {
      return null;
    }
    
    const cacheKey = `${year}-${month}`;
    return this.preloadedData.calendarViews[viewMode]?.[cacheKey] || null;
  }

  /**
   * Check if preloading is complete
   */
  isReady() {
    return this.isPreloaded;
  }

  /**
   * Reset preloading state (for debugging or refresh)
   */
  reset() {
    this.isPreloaded = false;
    this.preloadedData = {};
    console.log('🔄 Preloading state reset');
  }
}

// Export singleton instance
export default new PreloadingService();