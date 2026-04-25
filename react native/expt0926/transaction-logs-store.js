const fs = require('fs').promises;
const path = require('path');

class TransactionLogsStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.logsFile = path.join(this.dataDir, 'transaction-logs.json');
    this.logs = [];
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
      const data = await fs.readFile(this.logsFile, 'utf8');
      const loadedData = JSON.parse(data);
      this.logs = loadedData.logs || [];
      
      console.log(`📂 Transaction Logs loaded: ${this.logs.length} logs`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Transaction Logs file not found, creating with sample data...');
        await this.createSampleLogs();
      } else {
        console.error('❌ Error loading transaction logs:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        logs: this.logs
      };
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.logsFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `transaction-logs-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Transaction Logs saved: ${this.logsFile}`);
      console.log(`🔄 Backup created: ${backupFile}`);
    } catch (error) {
      console.error('❌ Error saving transaction logs:', error);
      throw error;
    }
  }

  // Generate ID in format: YYMMNN (Year, Month, Sequence Number)
  generateTransactionID(date) {
    const transactionDate = new Date(date);
    const year = transactionDate.getFullYear().toString().slice(-2); // Last 2 digits of year
    const month = String(transactionDate.getMonth() + 1).padStart(2, '0'); // Month with leading zero
    
    // Find the highest sequence number for this month to ensure uniqueness
    const yearMonth = year + month;
    const monthlyTransactions = this.logs.filter(log => 
      log.id.toString().startsWith(yearMonth)
    );
    
    // Extract sequence numbers and find the maximum
    let maxSequence = 0;
    monthlyTransactions.forEach(log => {
      const idStr = log.id.toString();
      if (idStr.length === 6 && idStr.startsWith(yearMonth)) {
        const sequence = parseInt(idStr.slice(4)); // Last 2 digits
        if (sequence > maxSequence) {
          maxSequence = sequence;
        }
      }
    });
    
    // Generate next sequence number (ensuring uniqueness)
    const sequenceNumber = String(maxSequence + 1).padStart(2, '0');
    const newId = parseInt(yearMonth + sequenceNumber);
    
    // Double-check for uniqueness (safety net)
    const existingTransaction = this.logs.find(log => log.id === newId);
    if (existingTransaction) {
      console.warn(`⚠️ ID collision detected for ${newId}, finding next available ID`);
      // Find next available sequence number
      for (let i = maxSequence + 2; i <= 99; i++) {
        const testId = parseInt(yearMonth + String(i).padStart(2, '0'));
        if (!this.logs.find(log => log.id === testId)) {
          console.log(`✅ Using available ID: ${testId}`);
          return testId;
        }
      }
      throw new Error(`No available IDs for month ${yearMonth}`);
    }
    
    console.log(`🆔 Generated unique transaction ID: ${newId} for month ${yearMonth}`);
    return newId;
  }

  async createSampleLogs() {
    this.logs = [
      {
        id: 250801, // 2025 August, 1st transaction
        date: '2025.08.01',
        time: '14:35',
        geolocation: {
          latitude: 47.4979,
          longitude: 19.0402,
          address: 'Budapest, Hungary'
        },
        merchant: 'Tesco Áruház',
        amount: -12500, // Negative for expense
        userAssignedName: null, // Empty until user renames it
        transactionCategoryID: 1 // TCID=1 (Élelmiszer)
      },
      {
        id: 250802, // 2025 August, 2nd transaction  
        date: '2025.08.02',
        time: '09:15',
        geolocation: {
          latitude: 47.5073,
          longitude: 19.0408,
          address: 'Budapest, Hungary'
        },
        merchant: 'ABC Kft.',
        amount: 280000, // Positive for income
        userAssignedName: null,
        transactionCategoryID: 4 // TCID=4 (Fizetés)
      },
      {
        id: 250803, // 2025 August, 3rd transaction
        date: '2025.08.03',
        time: '19:45',
        geolocation: {
          latitude: 47.4813,
          longitude: 19.0515,
          address: 'Budapest, Hungary'
        },
        merchant: 'Cinema City',
        amount: -3800,
        userAssignedName: null,
        transactionCategoryID: 2 // TCID=2 (Szórakozás)
      }
    ];
    
    await this.save();
  }

  // Get all logs
  getAllLogs() {
    return this.logs;
  }

  // Get logs by month (format: YYMM)
  getLogsByMonth(yearMonth) {
    return this.logs.filter(log => 
      log.id.toString().startsWith(yearMonth.toString())
    );
  }

  // Get log by ID
  getLogById(id) {
    return this.logs.find(log => log.id === parseInt(id));
  }

  // Get logs by merchant (for renaming functionality)
  getLogsByMerchant(merchantName) {
    return this.logs.filter(log => 
      log.merchant === merchantName || log.userAssignedName === merchantName
    );
  }

  // Add new log (from push notification or manual entry)
  async addLog(logData) {
    const {
      date,
      time,
      geolocation,
      merchant,
      amount,
      transactionCategoryID,
      userAssignedName
    } = logData;
    
    const id = this.generateTransactionID(date);
    
    const newLog = {
      id,
      date: this.formatDate(date), // Convert to YYYY.MM.DD format
      time,
      geolocation: geolocation || {
        latitude: null,
        longitude: null,
        address: 'Unknown location'
      },
      merchant,
      amount: parseFloat(amount),
      userAssignedName: userAssignedName || null,
      transactionCategoryID: parseInt(transactionCategoryID)
    };

    this.logs.push(newLog);
    await this.save();
    
    console.log(`✅ New transaction log added: ID=${id}, Merchant=${merchant}, Amount=${amount}`);
    return newLog;
  }

  // Update log
  async updateLog(id, updateData) {
    const logIndex = this.logs.findIndex(log => log.id === parseInt(id));
    if (logIndex === -1) {
      throw new Error(`Log with ID '${id}' not found`);
    }

    // Update log data
    Object.assign(this.logs[logIndex], updateData);
    await this.save();
    return this.logs[logIndex];
  }

  // Delete log
  async deleteLog(id) {
    const logIndex = this.logs.findIndex(log => log.id === parseInt(id));
    if (logIndex === -1) {
      throw new Error(`Log with ID '${id}' not found`);
    }

    const deletedLog = this.logs.splice(logIndex, 1)[0];
    await this.save();
    
    console.log(`🗑️ Transaction log deleted: ID=${id}`);
    return deletedLog;
  }

  // Rename all transactions from same merchant
  async renameMerchant(originalMerchant, newName) {
    const logsToUpdate = this.logs.filter(log => 
      log.merchant === originalMerchant || log.userAssignedName === originalMerchant
    );
    
    logsToUpdate.forEach(log => {
      log.userAssignedName = newName;
    });
    
    await this.save();
    console.log(`🏷️ Renamed ${logsToUpdate.length} transactions from '${originalMerchant}' to '${newName}'`);
    return logsToUpdate;
  }

  // Reset merchant name to original (remove user assigned name)
  async resetMerchantName(originalMerchant) {
    const logsToUpdate = this.logs.filter(log => log.merchant === originalMerchant);
    
    logsToUpdate.forEach(log => {
      log.userAssignedName = null;
    });
    
    await this.save();
    console.log(`↩️ Reset ${logsToUpdate.length} transactions back to original name '${originalMerchant}'`);
    return logsToUpdate;
  }

  // Auto-categorize transactions from same merchant
  async autoCategorizeMerchant(merchant, transactionCategoryID) {
    const logsToUpdate = this.logs.filter(log => 
      log.merchant === merchant || log.userAssignedName === merchant
    );
    
    logsToUpdate.forEach(log => {
      log.transactionCategoryID = parseInt(transactionCategoryID);
    });
    
    await this.save();
    console.log(`🔄 Auto-categorized ${logsToUpdate.length} transactions from '${merchant}' with TCID=${transactionCategoryID}`);
    return logsToUpdate;
  }

  // Helper: Format date to YYYY.MM.DD
  formatDate(dateInput) {
    const date = new Date(dateInput);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}.${month}.${day}`;
  }

  // Get display name (user assigned name OR original merchant)
  getDisplayName(log) {
    return log.userAssignedName || log.merchant;
  }

  // Statistics
  getTotalsByCategory() {
    const totals = {};
    this.logs.forEach(log => {
      const tcid = log.transactionCategoryID;
      if (!totals[tcid]) {
        totals[tcid] = 0;
      }
      totals[tcid] += log.amount;
    });
    return totals;
  }

  getMonthlyTotals() {
    const totals = {};
    this.logs.forEach(log => {
      const yearMonth = log.id.toString().substring(0, 4); // First 4 digits: YYMM
      if (!totals[yearMonth]) {
        totals[yearMonth] = { income: 0, expense: 0, total: 0 };
      }
      
      if (log.amount > 0) {
        totals[yearMonth].income += log.amount;
      } else {
        totals[yearMonth].expense += Math.abs(log.amount);
      }
      totals[yearMonth].total += log.amount;
    });
    return totals;
  }
}

module.exports = TransactionLogsStore;