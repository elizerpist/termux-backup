const fs = require('fs').promises;
const path = require('path');

class SearchHistoryStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.searchFile = path.join(this.dataDir, 'search-history.json');
    this.searchHistory = [];
    this.frequentMerchants = [];
    this.filterHistory = [];
    this.suggestions = [];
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
      const data = await fs.readFile(this.searchFile, 'utf8');
      const loadedData = JSON.parse(data);
      
      this.searchHistory = loadedData.searchHistory || [];
      this.frequentMerchants = loadedData.frequentMerchants || [];
      this.filterHistory = loadedData.filterHistory || [];
      this.suggestions = loadedData.suggestions || [];
      
      console.log(`📂 Search History loaded: ${this.searchHistory.length} searches, ${this.frequentMerchants.length} frequent merchants`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Search History file not found, creating defaults...');
        await this.createDefaultData();
      } else {
        console.error('❌ Error loading search history:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        searchHistory: this.searchHistory,
        frequentMerchants: this.frequentMerchants,
        filterHistory: this.filterHistory,
        suggestions: this.suggestions,
        lastUpdated: new Date().toISOString()
      };
      
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.searchFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `search-history-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Search History saved: ${this.searchFile}`);
    } catch (error) {
      console.error('❌ Error saving search history:', error);
      throw error;
    }
  }

  async createDefaultData() {
    this.searchHistory = [
      {
        id: 1,
        query: 'Tesco',
        timestamp: '2025-08-08T10:00:00Z',
        resultCount: 5,
        searchType: 'merchant'
      },
      {
        id: 2,
        query: 'Cinema',
        timestamp: '2025-08-07T15:30:00Z',
        resultCount: 2,
        searchType: 'merchant'
      },
      {
        id: 3,
        query: 'ABC Kft',
        timestamp: '2025-08-06T09:15:00Z',
        resultCount: 8,
        searchType: 'merchant'
      }
    ];

    this.frequentMerchants = [
      {
        name: 'Tesco Áruház',
        frequency: 15,
        lastTransactionDate: '2025-08-08',
        totalAmount: -187500, // Negative for expenses
        averageAmount: -12500,
        suggestedTCID: 1, // Élelmiszer kategória
        confidence: 0.95
      },
      {
        name: 'Cinema City',
        frequency: 8,
        lastTransactionDate: '2025-08-03',
        totalAmount: -30400,
        averageAmount: -3800,
        suggestedTCID: 2, // Szórakozás kategória
        confidence: 0.90
      },
      {
        name: 'ABC Kft.',
        frequency: 12,
        lastTransactionDate: '2025-08-02',
        totalAmount: 3360000, // Positive for income
        averageAmount: 280000,
        suggestedTCID: 4, // Fizetés kategória
        confidence: 0.98
      }
    ];

    this.filterHistory = [
      {
        id: 1,
        filterType: 'category',
        filterValue: 'Élelmiszer',
        timestamp: '2025-08-08T12:00:00Z',
        usageCount: 5
      },
      {
        id: 2,
        filterType: 'dateRange',
        filterValue: '2025-08-01_to_2025-08-31',
        timestamp: '2025-08-07T14:20:00Z',
        usageCount: 3
      },
      {
        id: 3,
        filterType: 'amountRange',
        filterValue: '10000_to_50000',
        timestamp: '2025-08-06T16:45:00Z',
        usageCount: 2
      }
    ];

    this.suggestions = [];
    
    await this.save();
  }

  // Search history management
  async addSearch(query, resultCount = 0, searchType = 'general') {
    const searchId = Date.now();
    
    const newSearch = {
      id: searchId,
      query: query.trim(),
      timestamp: new Date().toISOString(),
      resultCount,
      searchType
    };

    // Remove duplicate if exists
    this.searchHistory = this.searchHistory.filter(search => 
      search.query.toLowerCase() !== query.toLowerCase()
    );

    // Add to beginning
    this.searchHistory.unshift(newSearch);

    // Keep only last 100 searches
    if (this.searchHistory.length > 100) {
      this.searchHistory = this.searchHistory.slice(0, 100);
    }

    await this.save();
    return newSearch;
  }

  getSearchHistory(limit = 20) {
    return this.searchHistory.slice(0, limit);
  }

  async clearSearchHistory() {
    this.searchHistory = [];
    await this.save();
  }

  // Frequent merchants management
  async updateMerchantFrequency(merchantName, transactionAmount, transactionDate, suggestedTCID = null) {
    let merchant = this.frequentMerchants.find(m => 
      m.name.toLowerCase() === merchantName.toLowerCase()
    );

    if (merchant) {
      // Update existing merchant
      merchant.frequency++;
      merchant.lastTransactionDate = transactionDate;
      merchant.totalAmount += transactionAmount;
      merchant.averageAmount = merchant.totalAmount / merchant.frequency;
      
      // Update suggested category if provided and confidence is high
      if (suggestedTCID && merchant.confidence < 0.90) {
        merchant.suggestedTCID = suggestedTCID;
        merchant.confidence = Math.min(merchant.confidence + 0.1, 0.95);
      }
    } else {
      // Add new merchant
      merchant = {
        name: merchantName,
        frequency: 1,
        lastTransactionDate: transactionDate,
        totalAmount: transactionAmount,
        averageAmount: transactionAmount,
        suggestedTCID: suggestedTCID,
        confidence: suggestedTCID ? 0.70 : 0.50
      };
      
      this.frequentMerchants.push(merchant);
    }

    // Sort by frequency (descending)
    this.frequentMerchants.sort((a, b) => b.frequency - a.frequency);

    // Keep only top 50 merchants
    if (this.frequentMerchants.length > 50) {
      this.frequentMerchants = this.frequentMerchants.slice(0, 50);
    }

    await this.save();
    return merchant;
  }

  getFrequentMerchants(limit = 10) {
    return this.frequentMerchants
      .slice(0, limit)
      .map(merchant => ({
        ...merchant,
        formattedAmount: new Intl.NumberFormat('hu-HU', {
          style: 'currency',
          currency: 'HUF',
          minimumFractionDigits: 0
        }).format(Math.abs(merchant.averageAmount))
      }));
  }

  getMerchantByName(merchantName) {
    return this.frequentMerchants.find(m => 
      m.name.toLowerCase() === merchantName.toLowerCase()
    );
  }

  // Filter history management
  async addFilter(filterType, filterValue, usageCount = 1) {
    let existingFilter = this.filterHistory.find(f => 
      f.filterType === filterType && f.filterValue === filterValue
    );

    if (existingFilter) {
      existingFilter.usageCount += usageCount;
      existingFilter.timestamp = new Date().toISOString();
    } else {
      const newFilter = {
        id: Date.now(),
        filterType,
        filterValue,
        timestamp: new Date().toISOString(),
        usageCount
      };
      this.filterHistory.push(newFilter);
    }

    // Sort by usage count (descending)
    this.filterHistory.sort((a, b) => b.usageCount - a.usageCount);

    // Keep only top 30 filters
    if (this.filterHistory.length > 30) {
      this.filterHistory = this.filterHistory.slice(0, 30);
    }

    await this.save();
  }

  getFilterHistory(filterType = null, limit = 10) {
    let filters = this.filterHistory;
    
    if (filterType) {
      filters = filters.filter(f => f.filterType === filterType);
    }
    
    return filters.slice(0, limit);
  }

  // Search suggestions
  generateSuggestions(query = '', limit = 10) {
    const searchTerm = query.toLowerCase();
    const suggestions = [];

    // Add merchant suggestions
    const merchantSuggestions = this.frequentMerchants
      .filter(merchant => 
        merchant.name.toLowerCase().includes(searchTerm) ||
        searchTerm === '' // Show all if no query
      )
      .slice(0, 5)
      .map(merchant => ({
        type: 'merchant',
        value: merchant.name,
        frequency: merchant.frequency,
        icon: 'storefront-outline',
        subtitle: `${merchant.frequency} tranzakció`
      }));

    suggestions.push(...merchantSuggestions);

    // Add search history suggestions
    if (query.length > 0) {
      const historySuggestions = this.searchHistory
        .filter(search => 
          search.query.toLowerCase().includes(searchTerm) &&
          !suggestions.some(s => s.value.toLowerCase() === search.query.toLowerCase())
        )
        .slice(0, 3)
        .map(search => ({
          type: 'history',
          value: search.query,
          frequency: 1,
          icon: 'time-outline',
          subtitle: 'Korábbi keresés'
        }));

      suggestions.push(...historySuggestions);
    }

    // Add filter suggestions
    const filterSuggestions = this.filterHistory
      .filter(filter => 
        filter.filterValue.toLowerCase().includes(searchTerm) ||
        searchTerm === ''
      )
      .slice(0, 2)
      .map(filter => ({
        type: 'filter',
        value: filter.filterValue,
        frequency: filter.usageCount,
        icon: 'filter-outline',
        subtitle: `${filter.filterType} szűrő`
      }));

    suggestions.push(...filterSuggestions);

    // Sort by frequency and return limited results
    return suggestions
      .sort((a, b) => b.frequency - a.frequency)
      .slice(0, limit);
  }

  // Analytics and insights
  getSearchAnalytics() {
    const totalSearches = this.searchHistory.length;
    const uniqueQueries = new Set(this.searchHistory.map(s => s.query.toLowerCase())).size;
    
    // Most searched terms
    const queryFrequency = {};
    this.searchHistory.forEach(search => {
      const query = search.query.toLowerCase();
      queryFrequency[query] = (queryFrequency[query] || 0) + 1;
    });
    
    const mostSearched = Object.entries(queryFrequency)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([query, count]) => ({ query, count }));

    // Search type distribution
    const searchTypes = {};
    this.searchHistory.forEach(search => {
      searchTypes[search.searchType] = (searchTypes[search.searchType] || 0) + 1;
    });

    return {
      totalSearches,
      uniqueQueries,
      averageResultsPerSearch: this.searchHistory.length > 0 
        ? this.searchHistory.reduce((sum, s) => sum + s.resultCount, 0) / totalSearches 
        : 0,
      mostSearchedTerms: mostSearched,
      searchTypeDistribution: searchTypes,
      frequentMerchantCount: this.frequentMerchants.length,
      topMerchantByFrequency: this.frequentMerchants[0]?.name || null
    };
  }

  // Cleanup old data
  async cleanupOldData(daysToKeep = 30) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const originalSearchCount = this.searchHistory.length;
    this.searchHistory = this.searchHistory.filter(search => 
      new Date(search.timestamp) > cutoffDate
    );

    const originalFilterCount = this.filterHistory.length;
    this.filterHistory = this.filterHistory.filter(filter => 
      new Date(filter.timestamp) > cutoffDate
    );

    // Remove merchants not seen for 90 days
    const merchantCutoffDate = new Date();
    merchantCutoffDate.setDate(merchantCutoffDate.getDate() - 90);
    
    const originalMerchantCount = this.frequentMerchants.length;
    this.frequentMerchants = this.frequentMerchants.filter(merchant => 
      new Date(merchant.lastTransactionDate) > merchantCutoffDate
    );

    const deletedSearches = originalSearchCount - this.searchHistory.length;
    const deletedFilters = originalFilterCount - this.filterHistory.length;
    const deletedMerchants = originalMerchantCount - this.frequentMerchants.length;

    if (deletedSearches > 0 || deletedFilters > 0 || deletedMerchants > 0) {
      await this.save();
      console.log(`🧹 Cleanup: ${deletedSearches} searches, ${deletedFilters} filters, ${deletedMerchants} merchants deleted`);
    }

    return { deletedSearches, deletedFilters, deletedMerchants };
  }

  // Export/Import functionality
  exportData() {
    return {
      exported: new Date().toISOString(),
      version: '1.0',
      data: {
        searchHistory: this.searchHistory,
        frequentMerchants: this.frequentMerchants,
        filterHistory: this.filterHistory
      }
    };
  }

  async importData(importedData) {
    if (importedData.version && importedData.data) {
      const { searchHistory, frequentMerchants, filterHistory } = importedData.data;
      
      if (searchHistory) this.searchHistory = [...searchHistory];
      if (frequentMerchants) this.frequentMerchants = [...frequentMerchants];
      if (filterHistory) this.filterHistory = [...filterHistory];
      
      await this.save();
      console.log('📥 Search history imported successfully');
      return true;
    }
    return false;
  }
}

module.exports = SearchHistoryStore;