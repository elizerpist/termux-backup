const fs = require('fs').promises;
const path = require('path');

class MenuStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.menuFile = path.join(this.dataDir, 'menu-state.json');
    this.defaultMenuState = {
      layout: 'grid',
      theme: 'auto',
      quickAccess: {
        showRecent: true,
        recentLimit: 5,
        showCategories: true,
        showStats: true
      },
      dashboard: {
        showSpendingTrends: true,
        showCategoryBreakdown: true,
        showMonthlyComparison: true,
        chartType: 'bar'
      },
      preferences: {
        currency: 'HUF',
        dateFormat: 'YYYY-MM-DD',
        defaultTransactionType: 'expense',
        autoSave: true
      },
      customizations: {
        colors: {
          primary: '#3b82f6',
          secondary: '#06b6d4',
          success: '#22c55e',
          warning: '#f59e0b',
          error: '#ef4444'
        },
        menuOrder: ['dashboard', 'transactions', 'categories', 'statistics', 'settings'],
        hiddenFeatures: []
      }
    };
    this.menuState = { ...this.defaultMenuState };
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
      const data = await fs.readFile(this.menuFile, 'utf8');
      const loadedState = JSON.parse(data);
      
      // Merge with defaults to handle missing properties
      this.menuState = this.mergeWithDefaults(loadedState, this.defaultMenuState);
      
      console.log(`📂 Menu state loaded from: ${this.menuFile}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Menu state file not found, creating with defaults...');
        await this.save();
      } else {
        console.error('❌ Error loading menu state:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const data = JSON.stringify(this.menuState, null, 2);
      await fs.writeFile(this.menuFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `menu-state-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Menu state saved to: ${this.menuFile}`);
    } catch (error) {
      console.error('❌ Error saving menu state:', error);
      throw error;
    }
  }

  mergeWithDefaults(loaded, defaults) {
    const result = { ...defaults };
    
    for (const key in loaded) {
      if (typeof loaded[key] === 'object' && loaded[key] !== null && !Array.isArray(loaded[key])) {
        result[key] = this.mergeWithDefaults(loaded[key], defaults[key] || {});
      } else {
        result[key] = loaded[key];
      }
    }
    
    return result;
  }

  getMenuState() {
    return this.menuState;
  }

  async updateMenuState(updates) {
    this.menuState = this.mergeWithDefaults(updates, this.menuState);
    await this.save();
    return this.menuState;
  }

  async resetMenuState() {
    this.menuState = { ...this.defaultMenuState };
    await this.save();
    return this.menuState;
  }

  // Color and icon presets
  getAvailableColors() {
    return {
      colors: [
        '#ef4444', '#dc2626', '#b91c1c', // Red
        '#f97316', '#ea580c', '#c2410c', // Orange
        '#f59e0b', '#d97706', '#b45309', // Amber
        '#eab308', '#ca8a04', '#a16207', // Yellow
        '#84cc16', '#65a30d', '#4d7c0f', // Lime
        '#22c55e', '#16a34a', '#15803d', // Green
        '#10b981', '#059669', '#047857', // Emerald
        '#14b8a6', '#0d9488', '#0f766e', // Teal
        '#06b6d4', '#0891b2', '#0e7490', // Cyan
        '#0ea5e9', '#0284c7', '#0369a1', // Sky
        '#3b82f6', '#2563eb', '#1d4ed8', // Blue
        '#6366f1', '#4f46e5', '#4338ca', // Indigo
        '#8b5cf6', '#7c3aed', '#6d28d9', // Violet
        '#a855f7', '#9333ea', '#7e22ce', // Purple
        '#d946ef', '#c026d3', '#a21caf', // Fuchsia
        '#ec4899', '#db2777', '#be185d', // Pink
        '#f43f5e', '#e11d48', '#be123c', // Rose
        '#6b7280', '#4b5563', '#374151', // Gray
      ]
    };
  }

  getAvailableIcons() {
    return {
      expense: [
        'restaurant', 'car', 'home', 'medical', 'school', 'fitness',
        'shopping-bag', 'coffee', 'gas-station', 'airplane', 'phone',
        'wifi', 'tv', 'game-controller', 'book', 'music', 'camera',
        'bicycle', 'bus', 'train', 'taxi', 'hospital', 'pharmacy'
      ],
      income: [
        'card', 'cash', 'laptop', 'briefcase', 'trending-up', 'star',
        'gift', 'award', 'diamond', 'trophy', 'ribbon', 'medal',
        'calculator', 'business', 'work', 'chart'
      ],
      general: [
        'home', 'person', 'settings', 'heart', 'star', 'bookmark',
        'flag', 'location', 'time', 'calendar', 'document', 'folder'
      ]
    };
  }
}

module.exports = MenuStore;