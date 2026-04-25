// Simple storage utility for persisting app state
// Expo-compatible storage without additional dependencies

const storage = {};

export const SimpleStorage = {
  // Store string value
  setItem: async (key, value) => {
    try {
      storage[key] = value;
      console.log(`📦 SimpleStorage: Stored ${key}:`, value);
      return Promise.resolve();
    } catch (error) {
      console.error('❌ SimpleStorage: Failed to store', key, error);
      return Promise.reject(error);
    }
  },

  // Retrieve string value
  getItem: async (key) => {
    try {
      const value = storage[key] || null;
      console.log(`📦 SimpleStorage: Retrieved ${key}:`, value);
      return Promise.resolve(value);
    } catch (error) {
      console.error('❌ SimpleStorage: Failed to retrieve', key, error);
      return Promise.resolve(null);
    }
  },

  // Remove specific key
  removeItem: async (key) => {
    try {
      delete storage[key];
      console.log(`📦 SimpleStorage: Removed ${key}`);
      return Promise.resolve();
    } catch (error) {
      console.error('❌ SimpleStorage: Failed to remove', key, error);
      return Promise.reject(error);
    }
  },

  // Clear all storage
  clear: async () => {
    try {
      Object.keys(storage).forEach(key => delete storage[key]);
      console.log('📦 SimpleStorage: Cleared all storage');
      return Promise.resolve();
    } catch (error) {
      console.error('❌ SimpleStorage: Failed to clear storage', error);
      return Promise.reject(error);
    }
  }
};

// App-specific storage keys
export const STORAGE_KEYS = {
  LAST_TRANSACTION_TAB: 'lastTransactionTab',
  LAST_NAV_ITEM: 'lastNavItem',
  APP_PREFERENCES: 'appPreferences'
};