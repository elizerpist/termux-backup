const fs = require('fs').promises;
const path = require('path');

class UserPreferencesStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.preferencesFile = path.join(this.dataDir, 'user-preferences.json');
    this.preferences = {};
    this.dashboard = {};
    this.notifications = {};
    this.privacy = {};
    this.advanced = {};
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
      const data = await fs.readFile(this.preferencesFile, 'utf8');
      const loadedData = JSON.parse(data);
      
      this.preferences = loadedData.preferences || {};
      this.dashboard = loadedData.dashboard || {};
      this.notifications = loadedData.notifications || {};
      this.privacy = loadedData.privacy || {};
      this.advanced = loadedData.advanced || {};
      
      console.log(`📂 User Preferences loaded successfully`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 User Preferences file not found, creating defaults...');
        await this.createDefaultPreferences();
      } else {
        console.error('❌ Error loading user preferences:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        preferences: this.preferences,
        dashboard: this.dashboard,
        notifications: this.notifications,
        privacy: this.privacy,
        advanced: this.advanced,
        lastUpdated: new Date().toISOString()
      };
      
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.preferencesFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `user-preferences-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 User Preferences saved: ${this.preferencesFile}`);
    } catch (error) {
      console.error('❌ Error saving user preferences:', error);
      throw error;
    }
  }

  async createDefaultPreferences() {
    this.preferences = {
      // Alapvető beállítások
      currency: 'HUF',
      language: 'hu',
      dateFormat: 'YYYY.MM.DD',
      timeFormat: '24h',
      numberFormat: 'hu-HU', // Hungarian locale
      
      // Tranzakció beállítások
      defaultTransactionType: 'expense',
      autoCategorizationEnabled: true,
      requireConfirmationForDeletion: true,
      
      // Push notification parsing
      pushNotificationParsing: true,
      autoCreateTransactionsFromNotifications: true,
      
      // Biztonsági beállítások
      requirePinForAccess: false,
      biometricAuthEnabled: false,
      autoLockTimeout: 300, // 5 minutes in seconds
      
      // Adatkezelés
      autoBackupEnabled: true,
      backupFrequency: 'daily', // daily, weekly, monthly
      dataRetentionDays: 365,
      
      // Banki integráció (jövőbeli)
      bankIntegration: {
        enabled: false,
        supportedBanks: ['OTP', 'K&H', 'Erste', 'Raiffeisen'],
        selectedBank: null,
        autoSync: false,
        syncFrequency: 'hourly'
      }
    };

    this.dashboard = {
      // Dashboard nézet beállítások
      defaultView: 'monthly', // daily, weekly, monthly, yearly
      showBalance: true,
      balanceDisplayType: 'actual', // actual, rounded, hidden
      
      // Grafikonok
      showCategoryBreakdown: true,
      showSpendingTrends: true,
      showMonthlyComparison: true,
      chartType: 'bar', // bar, pie, line, donut
      chartAnimationsEnabled: true,
      
      // Színek és témák
      theme: 'auto', // light, dark, auto
      accentColor: '#3b82f6',
      useSystemColors: false,
      
      // Widget-ek sorrendje
      widgetOrder: [
        'balance',
        'spending_trends',
        'category_breakdown',
        'recent_transactions',
        'budget_alerts'
      ],
      
      // Gyorsműveletek
      quickActions: {
        showRecentCategories: true,
        recentCategoryLimit: 5,
        showFrequentMerchants: true,
        frequentMerchantLimit: 3
      }
    };

    this.notifications = {
      // Push értesítések
      pushNotificationsEnabled: true,
      soundEnabled: true,
      vibrationEnabled: true,
      ledEnabled: false,
      
      // Költségkeret értesítések
      budgetAlerts: {
        enabled: true,
        thresholdAlerts: true, // 80%-nál
        limitExceededAlerts: true, // 100%-nál
        dailyDigest: false,
        weeklyReport: true
      },
      
      // Tranzakció értesítések
      transactionAlerts: {
        largeTransactionAlert: true,
        largeTransactionThreshold: 50000, // HUF
        duplicateTransactionAlert: true,
        unusualSpendingAlert: false
      },
      
      // Emlékeztetők
      reminders: {
        monthlyBudgetReview: true,
        categoryReview: false,
        backupReminder: true,
        dataCleanupReminder: true
      }
    };

    this.privacy = {
      // Adatvédelem
      dataCollection: {
        usageAnalytics: false,
        crashReports: true,
        performanceData: false
      },
      
      // Képernyővédelem
      screenSecurity: {
        hideInRecentApps: true,
        preventScreenshots: false,
        blurWhenInBackground: true
      },
      
      // Adatmegosztás
      dataSharing: {
        shareAnonymousUsage: false,
        shareWithBankPartners: false,
        shareForImprovement: false
      }
    };

    this.advanced = {
      // Fejlett beállítások
      debugging: {
        enableDebugLogs: false,
        verboseLogging: false,
        logRetentionDays: 7
      },
      
      // Teljesítmény
      performance: {
        enableAnimations: true,
        reducedMotion: false,
        cacheSize: 50, // MB
        preloadData: true
      },
      
      // Adatbázis
      database: {
        autoOptimize: true,
        optimizeFrequency: 'weekly',
        autoVacuum: true
      },
      
      // Experimentális funkciók
      experimental: {
        aiCategorySuggestions: false,
        predictiveSpending: false,
        smartBudgetAdjustments: false
      }
    };

    await this.save();
  }

  // Get all preferences
  getAllPreferences() {
    return {
      preferences: this.preferences,
      dashboard: this.dashboard,
      notifications: this.notifications,
      privacy: this.privacy,
      advanced: this.advanced
    };
  }

  // Get specific preference category
  getPreferences() { return this.preferences; }
  getDashboardSettings() { return this.dashboard; }
  getNotificationSettings() { return this.notifications; }
  getPrivacySettings() { return this.privacy; }
  getAdvancedSettings() { return this.advanced; }

  // Update preferences
  async updatePreferences(updates) {
    Object.assign(this.preferences, updates);
    await this.save();
    return this.preferences;
  }

  async updateDashboardSettings(updates) {
    Object.assign(this.dashboard, updates);
    await this.save();
    return this.dashboard;
  }

  async updateNotificationSettings(updates) {
    Object.assign(this.notifications, updates);
    await this.save();
    return this.notifications;
  }

  async updatePrivacySettings(updates) {
    Object.assign(this.privacy, updates);
    await this.save();
    return this.privacy;
  }

  async updateAdvancedSettings(updates) {
    Object.assign(this.advanced, updates);
    await this.save();
    return this.advanced;
  }

  // Specific preference getters
  getCurrency() {
    return this.preferences.currency || 'HUF';
  }

  getLanguage() {
    return this.preferences.language || 'hu';
  }

  getTheme() {
    return this.dashboard.theme || 'auto';
  }

  getDateFormat() {
    return this.preferences.dateFormat || 'YYYY.MM.DD';
  }

  // Format values according to preferences
  formatCurrency(amount) {
    const currency = this.getCurrency();
    const locale = this.preferences.numberFormat || 'hu-HU';
    
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  }

  formatDate(dateString) {
    const format = this.getDateFormat();
    const date = new Date(dateString);
    
    switch (format) {
      case 'DD.MM.YYYY':
        return date.toLocaleDateString('hu-HU');
      case 'MM/DD/YYYY':
        return date.toLocaleDateString('en-US');
      case 'YYYY-MM-DD':
        return date.toISOString().split('T')[0];
      default:
        return date.toLocaleDateString('hu-HU');
    }
  }

  formatTime(timeString) {
    const format = this.preferences.timeFormat || '24h';
    const [hours, minutes] = timeString.split(':').map(Number);
    const date = new Date();
    date.setHours(hours, minutes, 0, 0);
    
    if (format === '12h') {
      return date.toLocaleTimeString('en-US', { 
        hour12: true, 
        hour: 'numeric', 
        minute: '2-digit' 
      });
    } else {
      return timeString;
    }
  }

  // Feature flags
  isFeatureEnabled(featureName) {
    switch (featureName) {
      case 'autoCategorizationEnabled':
        return this.preferences.autoCategorizationEnabled !== false;
      case 'pushNotificationParsing':
        return this.preferences.pushNotificationParsing !== false;
      case 'budgetAlerts':
        return this.notifications.budgetAlerts?.enabled !== false;
      case 'biometricAuth':
        return this.preferences.biometricAuthEnabled === true;
      case 'autoBackup':
        return this.preferences.autoBackupEnabled !== false;
      case 'experimental':
        return Object.values(this.advanced.experimental || {}).some(val => val === true);
      default:
        return false;
    }
  }

  // Reset to defaults
  async resetToDefaults(category = 'all') {
    if (category === 'all' || category === 'preferences') {
      await this.createDefaultPreferences();
    } else {
      // Reset specific category
      const defaults = new UserPreferencesStore();
      await defaults.createDefaultPreferences();
      
      switch (category) {
        case 'dashboard':
          this.dashboard = defaults.dashboard;
          break;
        case 'notifications':
          this.notifications = defaults.notifications;
          break;
        case 'privacy':
          this.privacy = defaults.privacy;
          break;
        case 'advanced':
          this.advanced = defaults.advanced;
          break;
      }
      await this.save();
    }
    
    console.log(`🔄 Reset ${category} preferences to defaults`);
  }

  // Export preferences
  exportPreferences() {
    return {
      exported: new Date().toISOString(),
      version: '1.0',
      data: this.getAllPreferences()
    };
  }

  // Import preferences
  async importPreferences(importedData) {
    if (importedData.version && importedData.data) {
      const { preferences, dashboard, notifications, privacy, advanced } = importedData.data;
      
      if (preferences) this.preferences = { ...this.preferences, ...preferences };
      if (dashboard) this.dashboard = { ...this.dashboard, ...dashboard };
      if (notifications) this.notifications = { ...this.notifications, ...notifications };
      if (privacy) this.privacy = { ...this.privacy, ...privacy };
      if (advanced) this.advanced = { ...this.advanced, ...advanced };
      
      await this.save();
      console.log('📥 Preferences imported successfully');
      return true;
    }
    return false;
  }
}

module.exports = UserPreferencesStore;