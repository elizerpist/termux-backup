const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const TransactionCategoryStore = require('./transaction-category-store');
const TransactionLogsStore = require('./transaction-logs-store');
const PushNotificationStore = require('./push-notification-store');
const UserPreferencesStore = require('./user-preferences-store');
const SearchHistoryStore = require('./search-history-store');
const FastInfoStore = require('./fastinfo-store');
const TestNotificationStore = require('./test-notification-store');
const RecurringTransactionNotificationStore = require('./recurring-transaction-notification-store');
const BudgetLimitNotificationStore = require('./budget-limit-notification-store');
const NotificationMonitoringService = require('./notification-monitoring-service');
const ColoursAndIconsService = require('./coloursandicons');
const repeatableExpensesRouter = require('./repeatativeexpenses');
console.log('🔄 Repeatable expenses router loaded:', typeof repeatableExpensesRouter);

const app = express();
const port = 3001;

// Configure multer for custom icon uploads
const customIconsDir = path.join(__dirname, 'uploads', 'custom-icons');

// Ensure uploads directory exists
if (!fs.existsSync(customIconsDir)) {
  fs.mkdirSync(customIconsDir, { recursive: true });
  console.log('📁 Created custom icons upload directory:', customIconsDir);
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, customIconsDir);
  },
  filename: function (req, file, cb) {
    // Generate filename: icon_[slot]_[timestamp].[ext]
    const slot = req.params.slot;
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    cb(null, `icon_${slot}_${timestamp}${ext}`);
  }
});

const upload = multer({ 
  storage: storage,
  fileFilter: function (req, file, cb) {
    // Accept images only
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  },
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Middleware
app.use(cors());
app.use(express.json());

// Serve uploaded custom icons statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve shared icons statically
app.use('/shared-icons', express.static(path.join(__dirname, 'shared-icons')));

// Shared Icons API endpoint for dynamic icon discovery
const sharedIconsPath = path.join(__dirname, 'shared-icons');
app.get('/api/shared-icons', (req, res) => {
  try {
    // Read shared-icons directory
    const files = fs.readdirSync(sharedIconsPath)
      .filter(file => file.match(/\.(png|jpg|jpeg|svg)$/i))
      .sort(); // ABC order
    
    const icons = files.map((file, index) => {
      const baseName = path.basename(file, path.extname(file));
      const extension = path.extname(file);
      
      return {
        id: index,
        slot: index,
        fileName: file,
        path: `./shared-icons/${file}`,
        name: baseName.replace(/^\d+-/, ''), // Remove number prefix for display
        displayName: baseName.replace(/^\d+-/, '').replace(/-/g, ' '), // User-friendly name
        extension: extension,
        isImage: ['.png', '.jpg', '.jpeg'].includes(extension.toLowerCase()),
        isSvg: extension.toLowerCase() === '.svg',
        icon: baseName.replace(/^\d+-/, ''), // For icon manager compatibility
        fullPath: path.join(__dirname, 'shared-icons', file)
      };
    });
    
    console.log(`📦 Served ${icons.length} shared icons in ABC order`);
    res.json({ icons });
  } catch (error) {
    console.error('❌ Error reading shared-icons directory:', error);
    res.status(500).json({ error: 'Failed to read shared icons' });
  }
});

// Mount routers
app.use('/api/repeatable-expenses', repeatableExpensesRouter);
console.log('🔄 Repeatable expenses router mounted at /api/repeatable-expenses');

// Initialize stores
const categoryStore = new TransactionCategoryStore();
const logsStore = new TransactionLogsStore();
const coloursAndIconsService = new ColoursAndIconsService();

// Dummy budget stores for compatibility - budgetLimitNotificationStore moved to line 193

const budgetStore = {
  updateSpentAmount: async (...args) => {},
  getAllBudgets: () => [],
  getActiveBudgets: () => [],
  getBudgetById: (id) => null,
  addBudget: async (data) => null,
  updateBudget: async (id, data) => null,
  deleteBudget: async (id) => null,
  getAlertHistory: (limit) => [],
  getUnreadAlerts: () => [],
  markAlertAsRead: async (id) => null,
  getBudgetStatistics: () => ({}),
  updateOverviewBudget: async (data) => data
};

// Monthly budget store for monthly budget limits
const monthlyBudgetStore = {
  // In-memory storage for monthly budgets
  monthlyBudgets: new Map(),
  
  getOverviewBudget: (year, month) => {
    const key = `overview-${year}-${month}`;
    return monthlyBudgetStore.monthlyBudgets.get(key) || { hasLimit: false, limitAmount: 0, alertActive: false };
  },
  
  setOverviewBudget: async (year, month, hasLimit, limitAmount, alertActive) => {
    const key = `overview-${year}-${month}`;
    const budget = { hasLimit, limitAmount, alertActive };
    monthlyBudgetStore.monthlyBudgets.set(key, budget);
    return budget;
  },
  
  getBudgetLimit: (year, month, categoryId, categoryType = 'category') => {
    const key = `${categoryType}-${categoryId}-${year}-${month}`;
    return monthlyBudgetStore.monthlyBudgets.get(key) || { hasLimit: false, limitAmount: 0, alertActive: false };
  },
  
  setBudgetLimit: async (year, month, categoryId, categoryType, hasLimit, limitAmount, alertActive) => {
    const key = `${categoryType}-${categoryId}-${year}-${month}`;
    const budget = { hasLimit, limitAmount, alertActive, categoryType };
    monthlyBudgetStore.monthlyBudgets.set(key, budget);
    return budget;
  },
  
  getMonthlyBudgets: (year, month) => {
    const results = [];
    for (const [key, value] of monthlyBudgetStore.monthlyBudgets.entries()) {
      if (key.includes(`-${year}-${month}`)) {
        results.push({ key, ...value });
      }
    }
    return results;
  },
  
  deleteBudgetLimit: async (year, month, categoryId, categoryType = 'category') => {
    const key = `${categoryType}-${categoryId}-${year}-${month}`;
    return monthlyBudgetStore.monthlyBudgets.delete(key);
  }
};

const notificationStore = new PushNotificationStore();
const preferencesStore = new UserPreferencesStore();
const searchStore = new SearchHistoryStore();
const fastInfoStore = new FastInfoStore();
const testNotificationStore = new TestNotificationStore();
const recurringTransactionNotificationStore = new RecurringTransactionNotificationStore();
const budgetLimitNotificationStore = new BudgetLimitNotificationStore();

// Initialize notification monitoring service
const notificationMonitoringService = new NotificationMonitoringService(testNotificationStore, notificationStore);

// Initialize data on server start
async function initializeData() {
  try {
    await categoryStore.load();
    await logsStore.load();
    // await budgetStore.load();
    // await monthlyBudgetStore.load();
    await notificationStore.load();
    await preferencesStore.load();
    await searchStore.load();
    await fastInfoStore.load();
    await testNotificationStore.load();
    await budgetLimitNotificationStore.load();
    await recurringTransactionNotificationStore.load();
    await coloursAndIconsService.loadCustomIcons(); // Load custom icons
    await loadMonthlyLimits();
    await loadThemeSettings();
    console.log('🚀 All data stores initialized successfully!');
  } catch (error) {
    console.error('❌ Failed to initialize data stores:', error);
    process.exit(1);
  }
}

// ===========================================
// TRANSACTION CATEGORY ENDPOINTS (TCID-based)
// ===========================================

// Get all transaction categories (with custom icon support)
app.get('/transaction-categories', (req, res) => {
  try {
    const categories = categoryStore.getAllCategories();
    
    // Enhance categories with custom icon information
    const categoriesWithCustomIcons = categories.map(category => {
      if (category.iconSlot !== undefined && coloursAndIconsService.hasCustomIcon(category.iconSlot)) {
        const customIconPath = coloursAndIconsService.getCustomIconPath(category.iconSlot);
        return {
          ...category,
          icon: customIconPath,
          isCustomIcon: true,
          originalIcon: coloursAndIconsService.getIconBySlot(category.iconSlot)
        };
      }
      return category;
    });
    
    res.json(categoriesWithCustomIcons);
  } catch (error) {
    console.error('❌ Error fetching categories:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Get categories by type (bevétel/kiadás)
app.get('/transaction-categories/:type', (req, res) => {
  try {
    const { type } = req.params;
    if (type !== 'bevétel' && type !== 'kiadás') {
      return res.status(400).json({ error: 'Type must be "bevétel" or "kiadás"' });
    }
    
    const categories = categoryStore.getCategoriesByType(type);
    res.json(categories);
  } catch (error) {
    console.error('❌ Error fetching categories by type:', error);
    res.status(500).json({ error: 'Failed to fetch categories by type' });
  }
});

// Get category by TCID
app.get('/transaction-categories/tcid/:tcid', (req, res) => {
  try {
    const { tcid } = req.params;
    const category = categoryStore.getCategoryByTCID(tcid);
    
    if (!category) {
      return res.status(404).json({ error: `Category with TCID ${tcid} not found` });
    }
    
    res.json(category);
  } catch (error) {
    console.error('❌ Error fetching category by TCID:', error);
    res.status(500).json({ error: 'Failed to fetch category' });
  }
});

// Create new transaction category
app.post('/transaction-categories', async (req, res) => {
  try {
    const { name, type, backgroundColor, icon, notification, colorSlot, iconSlot } = req.body;
    
    // Validation - support both slot-based and legacy format
    if (!name || !type) {
      return res.status(400).json({ 
        error: 'Missing required fields: name, type' 
      });
    }
    
    if (type !== 'bevétel' && type !== 'kiadás') {
      return res.status(400).json({ error: 'Type must be "bevétel" or "kiadás"' });
    }
    
    // Validate slots if provided
    if (colorSlot !== undefined && !coloursAndIconsService.isValidSlot(colorSlot)) {
      return res.status(400).json({ error: 'Invalid colorSlot. Must be 0-20.' });
    }
    
    if (iconSlot !== undefined && !coloursAndIconsService.isValidSlot(iconSlot)) {
      return res.status(400).json({ error: 'Invalid iconSlot. Must be 0-20.' });
    }
    
    // Get actual color and icon values from slots if provided
    const actualBackgroundColor = colorSlot !== undefined ? 
      coloursAndIconsService.getColorBySlot(colorSlot) : backgroundColor;
    const actualIcon = iconSlot !== undefined ? 
      coloursAndIconsService.getIconBySlot(iconSlot) : icon;
    
    const newCategory = await categoryStore.addCategory({
      name,
      type,
      backgroundColor: actualBackgroundColor,
      icon: actualIcon,
      notification,
      colorSlot: colorSlot !== undefined ? colorSlot : coloursAndIconsService.getSlotByColor(backgroundColor),
      iconSlot: iconSlot !== undefined ? iconSlot : coloursAndIconsService.getSlotByIcon(icon)
    });
    
    // Enhance category with custom icon information if it uses iconSlot
    if (newCategory.iconSlot !== undefined && coloursAndIconsService.hasCustomIcon(newCategory.iconSlot)) {
      const customIconPath = coloursAndIconsService.getCustomIconPath(newCategory.iconSlot);
      newCategory.icon = customIconPath;
      newCategory.isCustomIcon = true;
      newCategory.originalIcon = coloursAndIconsService.getIconBySlot(newCategory.iconSlot);
    }
    
    res.status(201).json(newCategory);
  } catch (error) {
    console.error('❌ Error creating category:', error);
    res.status(500).json({ error: 'Failed to create category' });
  }
});

// Update transaction category
app.put('/transaction-categories/:tcid', async (req, res) => {
  try {
    const { tcid } = req.params;
    const updateData = req.body;
    
    const updatedCategory = await categoryStore.updateCategory(tcid, updateData);
    
    // Enhance category with custom icon information if it uses iconSlot
    if (updatedCategory.iconSlot !== undefined && coloursAndIconsService.hasCustomIcon(updatedCategory.iconSlot)) {
      const customIconPath = coloursAndIconsService.getCustomIconPath(updatedCategory.iconSlot);
      updatedCategory.icon = customIconPath;
      updatedCategory.isCustomIcon = true;
      updatedCategory.originalIcon = coloursAndIconsService.getIconBySlot(updatedCategory.iconSlot);
    }
    
    res.json(updatedCategory);
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error updating category:', error);
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Delete transaction category
app.delete('/transaction-categories/:tcid', async (req, res) => {
  try {
    const { tcid } = req.params;
    const deletedCategory = await categoryStore.deleteCategory(tcid);
    res.json({ message: 'Category deleted successfully', category: deletedCategory });
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error deleting category:', error);
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

// ===========================================
// COLOURS AND ICONS SLOT-BASED ENDPOINTS
// ===========================================

// Get all colors with slot numbers
app.get('/transaction-categories/options/colors', (req, res) => {
  try {
    const colors = coloursAndIconsService.getAllColors();
    res.json({ colors });
  } catch (error) {
    console.error('❌ Error fetching colors:', error);
    res.status(500).json({ error: 'Failed to fetch colors' });
  }
});

// Get all icons with slot numbers (including custom icons)
app.get('/transaction-categories/options/icons', (req, res) => {
  try {
    const icons = coloursAndIconsService.getAllIcons();
    const customIcons = coloursAndIconsService.getAllCustomIcons();
    
    // Merge custom icons with default icons
    const iconsWithCustom = icons.map(iconData => {
      const customPath = customIcons[iconData.slot];
      if (customPath) {
        return {
          ...iconData,
          icon: customPath,
          isCustom: true,
          originalIcon: iconData.icon
        };
      }
      return iconData;
    });
    
    res.json({ icons: iconsWithCustom, customIcons });
  } catch (error) {
    console.error('❌ Error fetching icons:', error);
    res.status(500).json({ error: 'Failed to fetch icons' });
  }
});

// Get color by slot number
app.get('/transaction-categories/options/colors/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number. Must be 0-20.' });
    }
    const colorData = coloursAndIconsService.getColorDataBySlot(slot);
    res.json(colorData);
  } catch (error) {
    console.error('❌ Error fetching color by slot:', error);
    res.status(500).json({ error: 'Failed to fetch color by slot' });
  }
});

// Get icon by slot number
app.get('/transaction-categories/options/icons/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number. Must be 0-20.' });
    }
    const iconData = coloursAndIconsService.getIconDataBySlot(slot);
    res.json(iconData);
  } catch (error) {
    console.error('❌ Error fetching icon by slot:', error);
    res.status(500).json({ error: 'Failed to fetch icon by slot' });
  }
});

// Get slot display names for category
app.get('/transaction-categories/options/slots/:colorSlot/:iconSlot', (req, res) => {
  try {
    const { colorSlot, iconSlot } = req.params;
    if (!coloursAndIconsService.isValidSlot(colorSlot) || !coloursAndIconsService.isValidSlot(iconSlot)) {
      return res.status(400).json({ error: 'Invalid slot numbers. Must be 0-20.' });
    }
    const displayNames = coloursAndIconsService.getSlotDisplayNames(colorSlot, iconSlot);
    res.json(displayNames);
  } catch (error) {
    console.error('❌ Error fetching slot display names:', error);
    res.status(500).json({ error: 'Failed to fetch slot display names' });
  }
});

// Update icon in slot (for custom icon uploads)
app.put('/transaction-categories/icons/:slot', async (req, res) => {
  try {
    const { slot } = req.params;
    const { iconPath, customIcon } = req.body;
    
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number. Must be 0-20.' });
    }
    
    // Update the icon slot with custom icon path
    const success = await coloursAndIconsService.updateIconSlot(slot, iconPath, customIcon);
    
    if (success) {
      console.log(`🎨 Updated icon slot ${slot} with custom icon: ${iconPath}`);
      res.json({ 
        success: true, 
        slot: parseInt(slot), 
        iconPath,
        customIcon: Boolean(customIcon)
      });
    } else {
      res.status(500).json({ error: 'Failed to update icon slot' });
    }
  } catch (error) {
    console.error('❌ Error updating icon slot:', error);
    res.status(500).json({ error: 'Failed to update icon slot' });
  }
});

// Reset icon in slot to default
app.post('/transaction-categories/icons/:slot/reset', async (req, res) => {
  try {
    const { slot } = req.params;
    
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number. Must be 0-20.' });
    }
    
    // Reset the icon slot to default
    const success = await coloursAndIconsService.resetIconSlot(slot);
    
    if (success) {
      console.log(`🔄 Reset icon slot ${slot} to default`);
      const defaultIconData = coloursAndIconsService.getIconDataBySlot(slot);
      res.json({ 
        success: true, 
        slot: parseInt(slot),
        defaultIcon: defaultIconData
      });
    } else {
      res.status(500).json({ error: 'Failed to reset icon slot' });
    }
  } catch (error) {
    console.error('❌ Error resetting icon slot:', error);
    res.status(500).json({ error: 'Failed to reset icon slot' });
  }
});

// ===========================================
// CATEGORY BUDGET LIMIT ENDPOINTS
// ===========================================

// Update category budget limit
app.put('/transaction-categories/:tcid/budget-limit', async (req, res) => {
  try {
    const { tcid } = req.params;
    const { hasLimit, limitAmount, alertActive } = req.body;
    
    const updatedCategory = await categoryStore.updateBudgetLimit(tcid, hasLimit, limitAmount, alertActive);
    res.json(updatedCategory);
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error updating budget limit:', error);
    res.status(500).json({ error: 'Failed to update budget limit' });
  }
});


// Get category budget limit
app.get('/transaction-categories/:tcid/budget-limit', (req, res) => {
  try {
    const { tcid } = req.params;
    const budgetLimit = categoryStore.getBudgetLimit(tcid);
    res.json(budgetLimit);
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error fetching budget limit:', error);
    res.status(500).json({ error: 'Failed to fetch budget limit' });
  }
});

// ===========================================
// TRANSACTION LOGS ENDPOINTS (YYMMNN ID-based)
// ===========================================

// Get all transaction logs
app.get('/transaction-logs', (req, res) => {
  try {
    const logs = logsStore.getAllLogs();
    res.json(logs);
  } catch (error) {
    console.error('❌ Error fetching transaction logs:', error);
    res.status(500).json({ error: 'Failed to fetch transaction logs' });
  }
});

// Get logs by month (format: YYMM)
app.get('/transaction-logs/month/:yearMonth', (req, res) => {
  try {
    const { yearMonth } = req.params;
    const logs = logsStore.getLogsByMonth(yearMonth);
    res.json(logs);
  } catch (error) {
    console.error('❌ Error fetching logs by month:', error);
    res.status(500).json({ error: 'Failed to fetch logs by month' });
  }
});

// Get logs by month and category (format: YYMM)
app.get('/transaction-logs/month/:yearMonth/category/:tcid', (req, res) => {
  try {
    const { yearMonth, tcid } = req.params;
    console.log('📅🏷️ Category filtering request - Month:', yearMonth, 'TCID:', tcid);
    
    // First get all logs for the month
    const monthLogs = logsStore.getLogsByMonth(yearMonth);
    console.log('📊 Found', monthLogs.length, 'logs for month', yearMonth);
    
    // Then filter by category TCID (convert to number if needed)
    const filteredLogs = monthLogs.filter(log => log.transactionCategoryID === parseInt(tcid));
    console.log('🏷️ Filtered to', filteredLogs.length, 'logs for TCID', tcid);
    
    res.json(filteredLogs);
  } catch (error) {
    console.error('❌ Error fetching logs by month and category:', error);
    res.status(500).json({ error: 'Failed to fetch logs by month and category' });
  }
});

// Get logs by month and merchant (format: YYMM)
app.get('/transaction-logs/month/:yearMonth/merchant/:merchantName', (req, res) => {
  try {
    const { yearMonth, merchantName } = req.params;
    const decodedMerchant = decodeURIComponent(merchantName);
    console.log('📅🏪 Merchant filtering request - Month:', yearMonth, 'Merchant:', decodedMerchant);
    
    // First get all logs for the month
    const monthLogs = logsStore.getLogsByMonth(yearMonth);
    console.log('📊 Found', monthLogs.length, 'logs for month', yearMonth);
    
    // Then filter by merchant name (check both merchant and userAssignedName)
    const filteredLogs = monthLogs.filter(log => {
      const logMerchant = log.userAssignedName || log.merchant || '';
      return logMerchant === decodedMerchant;
    });
    console.log('🏪 Filtered to', filteredLogs.length, 'logs for merchant:', decodedMerchant);
    
    res.json(filteredLogs);
  } catch (error) {
    console.error('❌ Error fetching logs by month and merchant:', error);
    res.status(500).json({ error: 'Failed to fetch logs by month and merchant' });
  }
});

// Get log by ID (must come after specific routes to avoid conflicts)
app.get('/transaction-logs/:id', (req, res) => {
  try {
    const { id } = req.params;
    const log = logsStore.getLogById(id);
    
    if (!log) {
      return res.status(404).json({ error: `Log with ID ${id} not found` });
    }
    
    res.json(log);
  } catch (error) {
    console.error('❌ Error fetching log by ID:', error);
    res.status(500).json({ error: 'Failed to fetch log' });
  }
});

// Get logs by merchant (for renaming functionality)
app.get('/transaction-logs/merchant/:merchant', (req, res) => {
  try {
    const { merchant } = req.params;
    const logs = logsStore.getLogsByMerchant(decodeURIComponent(merchant));
    res.json(logs);
  } catch (error) {
    console.error('❌ Error fetching logs by merchant:', error);
    res.status(500).json({ error: 'Failed to fetch logs by merchant' });
  }
});

// Create new transaction log (manual or from push notification)
app.post('/transaction-logs', async (req, res) => {
  try {
    const {
      date,
      time,
      geolocation,
      merchant,
      amount,
      transactionCategoryID,
      userAssignedName
    } = req.body;
    
    // Validation
    if (!date || !time || !merchant || amount === undefined || !transactionCategoryID) {
      return res.status(400).json({
        error: 'Missing required fields: date, time, merchant, amount, transactionCategoryID'
      });
    }
    
    // Check if TCID exists
    const category = categoryStore.getCategoryByTCID(transactionCategoryID);
    if (!category) {
      return res.status(400).json({ error: `Invalid TCID: ${transactionCategoryID}` });
    }
    
    const newLog = await logsStore.addLog({
      date,
      time,
      geolocation,
      merchant,
      amount: parseFloat(amount),
      transactionCategoryID,
      userAssignedName
    });
    
    // Update budget spending if it's an expense (negative amount)
    if (parseFloat(amount) < 0) {
      await budgetStore.updateSpentAmount(transactionCategoryID, Math.abs(parseFloat(amount)), date, category.name);
    }
    
    // Update merchant frequency for search suggestions
    await searchStore.updateMerchantFrequency(merchant, parseFloat(amount), date, transactionCategoryID);
    
    res.status(201).json(newLog);
  } catch (error) {
    console.error('❌ Error creating transaction log:', error);
    res.status(500).json({ error: 'Failed to create transaction log' });
  }
});

// Update transaction log
app.put('/transaction-logs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    // Get original log before update for budget adjustments
    const originalLog = logsStore.getLogById(id);
    const updatedLog = await logsStore.updateLog(id, updateData);
    
    // If amount or category changed, update budgets
    if (originalLog && (updateData.amount !== undefined || updateData.transactionCategoryID !== undefined)) {
      // Reverse original budget impact
      if (originalLog.amount < 0) {
        const originalCategory = categoryStore.getCategoryByTCID(originalLog.transactionCategoryID);
        await budgetStore.updateSpentAmount(originalLog.transactionCategoryID, -Math.abs(originalLog.amount), originalLog.date, originalCategory?.name);
      }
      
      // Apply new budget impact
      const newAmount = updateData.amount !== undefined ? parseFloat(updateData.amount) : originalLog.amount;
      const newCategoryID = updateData.transactionCategoryID !== undefined ? updateData.transactionCategoryID : originalLog.transactionCategoryID;
      
      if (newAmount < 0) {
        const newCategory = categoryStore.getCategoryByTCID(newCategoryID);
        await budgetStore.updateSpentAmount(newCategoryID, Math.abs(newAmount), originalLog.date, newCategory?.name);
      }
    }
    
    res.json(updatedLog);
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error updating log:', error);
    res.status(500).json({ error: 'Failed to update log' });
  }
});

// Delete transaction log
app.delete('/transaction-logs/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get log before deletion for budget adjustments
    const logToDelete = logsStore.getLogById(id);
    const deletedLog = await logsStore.deleteLog(id);
    
    // Reverse budget impact if it was an expense
    if (logToDelete && logToDelete.amount < 0) {
      const deletedCategory = categoryStore.getCategoryByTCID(logToDelete.transactionCategoryID);
      await budgetStore.updateSpentAmount(logToDelete.transactionCategoryID, -Math.abs(logToDelete.amount), logToDelete.date, deletedCategory?.name);
    }
    
    res.json({ message: 'Log deleted successfully', log: deletedLog });
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    
    console.error('❌ Error deleting log:', error);
    res.status(500).json({ error: 'Failed to delete log' });
  }
});

// Rename merchant (all transactions from same merchant)
app.post('/transaction-logs/rename-merchant', async (req, res) => {
  try {
    const { originalMerchant, newName } = req.body;
    
    if (!originalMerchant || !newName) {
      return res.status(400).json({ error: 'Missing originalMerchant or newName' });
    }
    
    const updatedLogs = await logsStore.renameMerchant(originalMerchant, newName);
    res.json({
      message: `Renamed ${updatedLogs.length} transactions`,
      updatedLogs
    });
  } catch (error) {
    console.error('❌ Error renaming merchant:', error);
    res.status(500).json({ error: 'Failed to rename merchant' });
  }
});

// Reset merchant name to original
app.post('/transaction-logs/reset-merchant', async (req, res) => {
  try {
    const { originalMerchant } = req.body;
    
    if (!originalMerchant) {
      return res.status(400).json({ error: 'Missing originalMerchant' });
    }
    
    const updatedLogs = await logsStore.resetMerchantName(originalMerchant);
    res.json({
      message: `Reset ${updatedLogs.length} transactions to original name`,
      updatedLogs
    });
  } catch (error) {
    console.error('❌ Error resetting merchant name:', error);
    res.status(500).json({ error: 'Failed to reset merchant name' });
  }
});

// Auto-categorize merchant transactions
app.post('/transaction-logs/auto-categorize', async (req, res) => {
  try {
    const { merchant, transactionCategoryID } = req.body;
    
    if (!merchant || !transactionCategoryID) {
      return res.status(400).json({ error: 'Missing merchant or transactionCategoryID' });
    }
    
    // Check if TCID exists
    const category = categoryStore.getCategoryByTCID(transactionCategoryID);
    if (!category) {
      return res.status(400).json({ error: `Invalid TCID: ${transactionCategoryID}` });
    }
    
    const updatedLogs = await logsStore.autoCategorizeMerchant(merchant, transactionCategoryID);
    res.json({
      message: `Auto-categorized ${updatedLogs.length} transactions`,
      category: category.name,
      updatedLogs
    });
  } catch (error) {
    console.error('❌ Error auto-categorizing merchant:', error);
    res.status(500).json({ error: 'Failed to auto-categorize merchant' });
  }
});

// ===========================================
// STATISTICS AND ANALYTICS ENDPOINTS
// ===========================================

// Get totals by category
app.get('/stats/by-category', (req, res) => {
  try {
    const totals = logsStore.getTotalsByCategory();
    
    // Add category details to each total
    const detailedTotals = Object.keys(totals).map(tcid => {
      const category = categoryStore.getCategoryByTCID(tcid);
      return {
        transactionCategoryID: parseInt(tcid),
        categoryName: category ? category.name : 'Unknown Category',
        categoryType: category ? category.type : 'unknown',
        total: totals[tcid],
        category: category
      };
    });
    
    res.json(detailedTotals);
  } catch (error) {
    console.error('❌ Error fetching category statistics:', error);
    res.status(500).json({ error: 'Failed to fetch category statistics' });
  }
});

// Get monthly totals
app.get('/stats/monthly', (req, res) => {
  try {
    const monthlyTotals = logsStore.getMonthlyTotals();
    res.json(monthlyTotals);
  } catch (error) {
    console.error('❌ Error fetching monthly statistics:', error);
    res.status(500).json({ error: 'Failed to fetch monthly statistics' });
  }
});

// Get general statistics
app.get('/stats/general', (req, res) => {
  try {
    const logs = logsStore.getAllLogs();
    const categories = categoryStore.getAllCategories();
    
    const totalTransactions = logs.length;
    const totalIncome = logs.filter(log => log.amount > 0).reduce((sum, log) => sum + log.amount, 0);
    const totalExpenses = logs.filter(log => log.amount < 0).reduce((sum, log) => sum + Math.abs(log.amount), 0);
    const balance = totalIncome - totalExpenses;
    
    res.json({
      totalTransactions,
      totalCategories: categories.length,
      totalIncome,
      totalExpenses,
      balance,
      expenseCategories: categories.filter(cat => cat.type === 'kiadás').length,
      incomeCategories: categories.filter(cat => cat.type === 'bevétel').length
    });
  } catch (error) {
    console.error('❌ Error fetching general statistics:', error);
    res.status(500).json({ error: 'Failed to fetch general statistics' });
  }
});

// ===========================================
// BUDGET & ALERT SYSTEM ENDPOINTS
// ===========================================

// Get all budgets
app.get('/budgets', (req, res) => {
  try {
    const budgets = budgetStore.getAllBudgets();
    res.json(budgets);
  } catch (error) {
    console.error('❌ Error fetching budgets:', error);
    res.status(500).json({ error: 'Failed to fetch budgets' });
  }
});

// Get active budgets
app.get('/budgets/active', (req, res) => {
  try {
    const budgets = budgetStore.getActiveBudgets();
    res.json(budgets);
  } catch (error) {
    console.error('❌ Error fetching active budgets:', error);
    res.status(500).json({ error: 'Failed to fetch active budgets' });
  }
});

// Get budget by ID
app.get('/budgets/:id', (req, res) => {
  try {
    const { id } = req.params;
    const budget = budgetStore.getBudgetById(id);
    
    if (!budget) {
      return res.status(404).json({ error: `Budget with ID ${id} not found` });
    }
    
    res.json(budget);
  } catch (error) {
    console.error('❌ Error fetching budget by ID:', error);
    res.status(500).json({ error: 'Failed to fetch budget' });
  }
});

// Create new budget
app.post('/budgets', async (req, res) => {
  try {
    const budgetData = req.body;
    const newBudget = await budgetStore.addBudget(budgetData);
    res.status(201).json(newBudget);
  } catch (error) {
    console.error('❌ Error creating budget:', error);
    res.status(500).json({ error: 'Failed to create budget' });
  }
});

// Update budget
app.put('/budgets/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    const updatedBudget = await budgetStore.updateBudget(id, updateData);
    res.json(updatedBudget);
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    console.error('❌ Error updating budget:', error);
    res.status(500).json({ error: 'Failed to update budget' });
  }
});

// Delete budget
app.delete('/budgets/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deletedBudget = await budgetStore.deleteBudget(id);
    res.json({ message: 'Budget deleted successfully', budget: deletedBudget });
  } catch (error) {
    if (error.message.includes('not found')) {
      return res.status(404).json({ error: error.message });
    }
    console.error('❌ Error deleting budget:', error);
    res.status(500).json({ error: 'Failed to delete budget' });
  }
});

// Get alert history
app.get('/budgets/alerts/history', (req, res) => {
  try {
    const { limit } = req.query;
    const alerts = budgetStore.getAlertHistory(limit ? parseInt(limit) : undefined);
    res.json(alerts);
  } catch (error) {
    console.error('❌ Error fetching alert history:', error);
    res.status(500).json({ error: 'Failed to fetch alert history' });
  }
});

// Get unread alerts
app.get('/budgets/alerts/unread', (req, res) => {
  try {
    const unreadAlerts = budgetStore.getUnreadAlerts();
    res.json(unreadAlerts);
  } catch (error) {
    console.error('❌ Error fetching unread alerts:', error);
    res.status(500).json({ error: 'Failed to fetch unread alerts' });
  }
});

// Mark alert as read
app.put('/budgets/alerts/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    const alert = await budgetStore.markAlertAsRead(id);
    res.json(alert);
  } catch (error) {
    console.error('❌ Error marking alert as read:', error);
    res.status(500).json({ error: 'Failed to mark alert as read' });
  }
});

// Get budget statistics
app.get('/budgets/statistics', (req, res) => {
  try {
    const stats = budgetStore.getBudgetStatistics();
    res.json(stats);
  } catch (error) {
    console.error('❌ Error fetching budget statistics:', error);
    res.status(500).json({ error: 'Failed to fetch budget statistics' });
  }
});

// Overall budget overview endpoints
app.get('/budget/overview', (req, res) => {
  try {
    // Mock budget overview data since budgetStore is disabled
    const overviewBudget = {
      hasLimit: false,
      limitAmount: 0,
      spentAmount: 0,
      remainingAmount: 0,
      isAlertActive: false
    };
    res.json(overviewBudget);
  } catch (error) {
    console.error('❌ Error fetching overview budget:', error);
    res.status(500).json({ error: 'Failed to fetch overview budget' });
  }
});

app.put('/budget/overview', async (req, res) => {
  try {
    const { limit, hasLimit, alertActive } = req.body;
    const overviewBudget = await budgetStore.updateOverviewBudget({
      limit: limit || 0,
      hasLimit: hasLimit || false,
      alertActive: alertActive || false
    });
    res.json(overviewBudget);
  } catch (error) {
    console.error('❌ Error updating overview budget:', error);
    res.status(500).json({ error: 'Failed to update overview budget' });
  }
});

// ===========================================
// PUSH NOTIFICATION LOGS ENDPOINTS
// ===========================================

// Get all notifications
app.get('/notifications', (req, res) => {
  try {
    const { limit } = req.query;
    
    // Combine all notification types
    const pushNotifications = notificationStore.getAllNotifications();
    const budgetLimitNotifications = budgetLimitNotificationStore.getAllNotifications();
    const recurringNotifications = recurringTransactionNotificationStore.getAllNotifications();
    
    // Merge all notifications
    const allNotifications = [
      ...pushNotifications,
      ...budgetLimitNotifications,
      ...recurringNotifications
    ];
    
    // Sort by timestamp (newest first)
    allNotifications.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    
    // Apply limit if specified
    const notifications = limit ? allNotifications.slice(0, parseInt(limit)) : allNotifications;
    
    console.log(`📱 Combined notifications: ${pushNotifications.length} push + ${budgetLimitNotifications.length} budget + ${recurringNotifications.length} recurring = ${allNotifications.length} total`);
    
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching notifications:', error);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// Get unprocessed notifications
app.get('/notifications/unprocessed', (req, res) => {
  try {
    const notifications = notificationStore.getUnprocessedNotifications();
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching unprocessed notifications:', error);
    res.status(500).json({ error: 'Failed to fetch unprocessed notifications' });
  }
});

// Add new notification
app.post('/notifications', async (req, res) => {
  try {
    const notificationData = req.body;
    const newNotification = await notificationStore.addNotification(notificationData);
    res.status(201).json(newNotification);
  } catch (error) {
    console.error('❌ Error adding notification:', error);
    res.status(500).json({ error: 'Failed to add notification' });
  }
});

// Mark notification as read
app.put('/notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Try to mark as read in all notification stores
    let marked = false;
    
    // Check recurring transaction notifications
    if (id.startsWith('recurring_')) {
      marked = await recurringTransactionNotificationStore.markAsRead(id);
    }
    // Check budget limit notifications
    else if (id.startsWith('budget_limit_') || id.startsWith('category_limit_')) {
      marked = await budgetLimitNotificationStore.markAsRead(id);
    }
    // Check push notifications (fallback)
    else {
      const notification = await notificationStore.markAsProcessed(id, null, 'read');
      marked = !!notification;
    }
    
    if (marked) {
      res.json({ success: true, message: 'Notification marked as read' });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    console.error('❌ Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Delete notification
app.delete('/notifications/:id', async (req, res) => {
  try {
    const { id } = req.params;
    
    // Try to delete from all notification stores
    let deleted = false;
    
    // Check recurring transaction notifications
    if (id.startsWith('recurring_')) {
      deleted = await recurringTransactionNotificationStore.deleteNotification(id);
    }
    // Check budget limit notifications
    else if (id.startsWith('budget_limit_') || id.startsWith('category_limit_')) {
      deleted = await budgetLimitNotificationStore.deleteNotification(id);
    }
    // Check push notifications (fallback)
    else {
      // Push notification store doesn't have delete method, so we skip
      deleted = false;
    }
    
    if (deleted) {
      res.json({ success: true, message: 'Notification deleted' });
    } else {
      res.status(404).json({ error: 'Notification not found or cannot be deleted' });
    }
  } catch (error) {
    console.error('❌ Error deleting notification:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Clear all notifications
app.delete('/notifications/clear-all', async (req, res) => {
  try {
    // Clear from all stores
    const recurringCleared = await recurringTransactionNotificationStore.cleanOldNotifications(0); // Clear all
    const budgetCleared = await budgetLimitNotificationStore.cleanOldNotifications(0); // Clear all
    
    res.json({ 
      success: true, 
      message: 'All notifications cleared',
      cleared: {
        recurring: recurringCleared,
        budget: budgetCleared
      }
    });
  } catch (error) {
    console.error('❌ Error clearing all notifications:', error);
    res.status(500).json({ error: 'Failed to clear all notifications' });
  }
});

// Mark notification as processed
app.put('/notifications/:id/processed', async (req, res) => {
  try {
    const { id } = req.params;
    const { transactionLogId, status } = req.body;
    const notification = await notificationStore.markAsProcessed(id, transactionLogId, status);
    res.json(notification);
  } catch (error) {
    console.error('❌ Error marking notification as processed:', error);
    res.status(500).json({ error: 'Failed to mark notification as processed' });
  }
});

// Get notifications by source
app.get('/notifications/source/:source', (req, res) => {
  try {
    const { source } = req.params;
    const notifications = notificationStore.getNotificationsBySource(decodeURIComponent(source));
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching notifications by source:', error);
    res.status(500).json({ error: 'Failed to fetch notifications by source' });
  }
});

// Get processing statistics
app.get('/notifications/statistics', (req, res) => {
  try {
    const stats = notificationStore.getProcessingStatistics();
    res.json(stats);
  } catch (error) {
    console.error('❌ Error fetching processing statistics:', error);
    res.status(500).json({ error: 'Failed to fetch processing statistics' });
  }
});

// Search notifications
app.get('/notifications/search', (req, res) => {
  try {
    const { query, field } = req.query;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    const notifications = notificationStore.searchNotifications(query, field);
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error searching notifications:', error);
    res.status(500).json({ error: 'Failed to search notifications' });
  }
});

// ===========================================
// BUDGET LIMIT NOTIFICATION ENDPOINTS
// ===========================================

// Get all active budget limit notifications
app.get('/budget-limit-notifications', (req, res) => {
  try {
    const notifications = budgetLimitNotificationStore.getAllNotifications();
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching budget limit notifications:', error);
    res.status(500).json({ error: 'Failed to fetch budget limit notifications' });
  }
});

// Reload budget limit notifications from file
app.post('/budget-limit-notifications/reload', async (req, res) => {
  try {
    // await budgetLimitNotificationStore.load();
    const notifications = budgetLimitNotificationStore.getAllNotifications();
    console.log(`🔄 Budget limit notifications reloaded: ${notifications.length} notifications`);
    res.json({ 
      success: true, 
      count: notifications.length,
      notifications: notifications 
    });
  } catch (error) {
    console.error('❌ Error reloading budget limit notifications:', error);
    res.status(500).json({ error: 'Failed to reload budget limit notifications' });
  }
});

// Get unread count
app.get('/budget-limit-notifications/unread-count', (req, res) => {
  try {
    const count = budgetLimitNotificationStore.getUnreadCount();
    res.json({ unreadCount: count });
  } catch (error) {
    console.error('❌ Error fetching unread count:', error);
    res.status(500).json({ error: 'Failed to fetch unread count' });
  }
});

// Mark notification as read
app.patch('/budget-limit-notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    const notification = await budgetLimitNotificationStore.markAsRead(id);
    if (notification) {
      res.json(notification);
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    console.error('❌ Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Delete notification
app.delete('/budget-limit-notifications/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const success = await budgetLimitNotificationStore.deleteNotification(id);
    if (success) {
      res.json({ success: true });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    console.error('❌ Error deleting notification:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Trigger budget limit check (called when transactions change)
app.post('/budget-limit-notifications/check', async (req, res) => {
  try {
    const { categoryId, categoryName, spent, limit } = req.body;
    
    if (!categoryId || !categoryName || spent === undefined || !limit) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const percentage = (spent / limit) * 100;
    
    // Only create notification if spending is at 100% or above
    if (percentage >= 100) {
      const notification = await budgetLimitNotificationStore.createLimitWarning(
        categoryId, categoryName, spent, limit, percentage
      );
      res.json({ created: true, notification });
    } else {
      // Remove notification if it exists but spending is now below 100%
      const removed = await budgetLimitNotificationStore.removeLimitWarning(categoryId);
      res.json({ created: false, removed });
    }
  } catch (error) {
    console.error('❌ Error checking budget limit:', error);
    res.status(500).json({ error: 'Failed to check budget limit' });
  }
});

// Increase budget limit by 25% for a category
app.post('/budget-limit-notifications/:categoryId/increase-limit', async (req, res) => {
  try {
    const { categoryId } = req.params;
    
    // Find the category in transaction categories
    const allCategories = categoryStore.getAllCategories();
    const category = allCategories.find(cat => cat.transactionCategoryID == categoryId);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    
    if (!category.limitAmount) {
      return res.status(400).json({ error: 'Category has no limit set' });
    }
    
    // Increase limit by 25%
    const oldLimit = category.limitAmount;
    const newLimit = Math.round(oldLimit * 1.25);
    category.limitAmount = newLimit;
    
    // Save updated categories  
    await categoryStore.save();
    
    // Remove the notification for this category since limit was increased
    await budgetLimitNotificationStore.removeLimitWarning(categoryId.toString());
    
    console.log(`📈 Increased limit for ${category.name}: ${oldLimit} → ${newLimit} Ft (+25%)`);
    
    res.json({ 
      success: true, 
      categoryName: category.name,
      oldLimit,
      newLimit,
      increase: newLimit - oldLimit 
    });
  } catch (error) {
    console.error('❌ Error increasing budget limit:', error);
    res.status(500).json({ error: 'Failed to increase budget limit' });
  }
});

// Test endpoint to add sample budget limit notifications
app.post('/budget-limit-notifications/test', async (req, res) => {
  try {
    const { categoryId, categoryName, spent, limit } = req.body;
    const percentage = (spent / limit) * 100;
    
    await budgetLimitNotificationStore.createLimitWarning(
      categoryId, 
      categoryName, 
      spent, 
      limit, 
      percentage
    );
    
    console.log(`📋 Test notification created: ${categoryName} - ${spent}/${limit} Ft (${Math.round(percentage)}%)`);
    
    res.json({ 
      success: true, 
      message: `Test notification created for ${categoryName}`,
      notification: {
        categoryId,
        categoryName,
        spent,
        limit,
        percentage: Math.round(percentage)
      }
    });
  } catch (error) {
    console.error('❌ Error creating test notification:', error);
    res.status(500).json({ error: 'Failed to create test notification' });
  }
});

// ===========================================
// RECURRING TRANSACTION NOTIFICATION ENDPOINTS
// ===========================================

// Get all recurring transaction notifications
app.get('/recurring-transaction-notifications', (req, res) => {
  try {
    const notifications = recurringTransactionNotificationStore.getAllNotifications();
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching recurring transaction notifications:', error);
    res.status(500).json({ error: 'Failed to fetch recurring transaction notifications' });
  }
});

// Get unread count for recurring transaction notifications
app.get('/recurring-transaction-notifications/unread-count', (req, res) => {
  try {
    const count = recurringTransactionNotificationStore.getUnreadCount();
    res.json({ unreadCount: count });
  } catch (error) {
    console.error('❌ Error getting unread count:', error);
    res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// Mark recurring transaction notification as read
app.patch('/recurring-transaction-notifications/:id/read', async (req, res) => {
  try {
    const { id } = req.params;
    const success = await recurringTransactionNotificationStore.markAsRead(id);
    
    if (success) {
      res.json({ success: true, message: 'Notification marked as read' });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    console.error('❌ Error marking notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Delete recurring transaction notification
app.delete('/recurring-transaction-notifications/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await recurringTransactionNotificationStore.deleteNotification(id);
    
    if (deleted) {
      res.json({ success: true, message: 'Notification deleted', notification: deleted });
    } else {
      res.status(404).json({ error: 'Notification not found' });
    }
  } catch (error) {
    console.error('❌ Error deleting notification:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Trigger a recurring transaction (for testing)
app.post('/recurring-transaction-notifications/trigger', async (req, res) => {
  try {
    const { recurringTransaction, createdTransaction } = req.body;
    
    const notification = await recurringTransactionNotificationStore.createRecurringTriggerNotification(
      recurringTransaction,
      createdTransaction
    );
    
    console.log(`🔄 Recurring transaction notification triggered: ${recurringTransaction.name}`);
    
    res.json({ 
      success: true, 
      message: `Recurring transaction notification created for ${recurringTransaction.name}`,
      notification
    });
  } catch (error) {
    console.error('❌ Error triggering recurring transaction notification:', error);
    res.status(500).json({ error: 'Failed to trigger recurring transaction notification' });
  }
});

// ===========================================
// USER PREFERENCES ENDPOINTS
// ===========================================

// Get all preferences
app.get('/preferences', (req, res) => {
  try {
    const preferences = preferencesStore.getAllPreferences();
    res.json(preferences);
  } catch (error) {
    console.error('❌ Error fetching preferences:', error);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
});

// Get specific preference category
app.get('/preferences/general', (req, res) => {
  try {
    const preferences = preferencesStore.getPreferences();
    res.json(preferences);
  } catch (error) {
    console.error('❌ Error fetching general preferences:', error);
    res.status(500).json({ error: 'Failed to fetch general preferences' });
  }
});

app.get('/preferences/dashboard', (req, res) => {
  try {
    const dashboard = preferencesStore.getDashboardSettings();
    res.json(dashboard);
  } catch (error) {
    console.error('❌ Error fetching dashboard settings:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard settings' });
  }
});

app.get('/preferences/notifications', (req, res) => {
  try {
    const notifications = preferencesStore.getNotificationSettings();
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error fetching notification settings:', error);
    res.status(500).json({ error: 'Failed to fetch notification settings' });
  }
});

app.get('/preferences/privacy', (req, res) => {
  try {
    const privacy = preferencesStore.getPrivacySettings();
    res.json(privacy);
  } catch (error) {
    console.error('❌ Error fetching privacy settings:', error);
    res.status(500).json({ error: 'Failed to fetch privacy settings' });
  }
});

app.get('/preferences/advanced', (req, res) => {
  try {
    const advanced = preferencesStore.getAdvancedSettings();
    res.json(advanced);
  } catch (error) {
    console.error('❌ Error fetching advanced settings:', error);
    res.status(500).json({ error: 'Failed to fetch advanced settings' });
  }
});

// Update preferences
app.put('/preferences/general', async (req, res) => {
  try {
    const updates = req.body;
    const preferences = await preferencesStore.updatePreferences(updates);
    res.json(preferences);
  } catch (error) {
    console.error('❌ Error updating preferences:', error);
    res.status(500).json({ error: 'Failed to update preferences' });
  }
});

app.put('/preferences/dashboard', async (req, res) => {
  try {
    const updates = req.body;
    const dashboard = await preferencesStore.updateDashboardSettings(updates);
    res.json(dashboard);
  } catch (error) {
    console.error('❌ Error updating dashboard settings:', error);
    res.status(500).json({ error: 'Failed to update dashboard settings' });
  }
});

app.put('/preferences/notifications', async (req, res) => {
  try {
    const updates = req.body;
    const notifications = await preferencesStore.updateNotificationSettings(updates);
    res.json(notifications);
  } catch (error) {
    console.error('❌ Error updating notification settings:', error);
    res.status(500).json({ error: 'Failed to update notification settings' });
  }
});

app.put('/preferences/privacy', async (req, res) => {
  try {
    const updates = req.body;
    const privacy = await preferencesStore.updatePrivacySettings(updates);
    res.json(privacy);
  } catch (error) {
    console.error('❌ Error updating privacy settings:', error);
    res.status(500).json({ error: 'Failed to update privacy settings' });
  }
});

app.put('/preferences/advanced', async (req, res) => {
  try {
    const updates = req.body;
    const advanced = await preferencesStore.updateAdvancedSettings(updates);
    res.json(advanced);
  } catch (error) {
    console.error('❌ Error updating advanced settings:', error);
    res.status(500).json({ error: 'Failed to update advanced settings' });
  }
});

// Reset preferences
app.post('/preferences/reset', async (req, res) => {
  try {
    const { category } = req.body;
    await preferencesStore.resetToDefaults(category || 'all');
    res.json({ message: 'Preferences reset successfully' });
  } catch (error) {
    console.error('❌ Error resetting preferences:', error);
    res.status(500).json({ error: 'Failed to reset preferences' });
  }
});

// ===========================================
// SEARCH & FILTER HISTORY ENDPOINTS
// ===========================================

// Get search history
app.get('/search/history', (req, res) => {
  try {
    const { limit } = req.query;
    const history = searchStore.getSearchHistory(limit ? parseInt(limit) : undefined);
    res.json(history);
  } catch (error) {
    console.error('❌ Error fetching search history:', error);
    res.status(500).json({ error: 'Failed to fetch search history' });
  }
});

// Add search to history
app.post('/search/history', async (req, res) => {
  try {
    const { query, resultCount, searchType } = req.body;
    if (!query) {
      return res.status(400).json({ error: 'Query is required' });
    }
    const newSearch = await searchStore.addSearch(query, resultCount, searchType);
    res.status(201).json(newSearch);
  } catch (error) {
    console.error('❌ Error adding search to history:', error);
    res.status(500).json({ error: 'Failed to add search to history' });
  }
});

// Get frequent merchants
app.get('/search/merchants', (req, res) => {
  try {
    const { limit } = req.query;
    const merchants = searchStore.getFrequentMerchants(limit ? parseInt(limit) : undefined);
    res.json(merchants);
  } catch (error) {
    console.error('❌ Error fetching frequent merchants:', error);
    res.status(500).json({ error: 'Failed to fetch frequent merchants' });
  }
});

// Update merchant frequency
app.post('/search/merchants/update', async (req, res) => {
  try {
    const { merchantName, transactionAmount, transactionDate, suggestedTCID } = req.body;
    if (!merchantName || transactionAmount === undefined || !transactionDate) {
      return res.status(400).json({ error: 'Missing required fields: merchantName, transactionAmount, transactionDate' });
    }
    const merchant = await searchStore.updateMerchantFrequency(merchantName, transactionAmount, transactionDate, suggestedTCID);
    res.json(merchant);
  } catch (error) {
    console.error('❌ Error updating merchant frequency:', error);
    res.status(500).json({ error: 'Failed to update merchant frequency' });
  }
});

// Get suggestions
app.get('/search/suggestions', (req, res) => {
  try {
    const { query, limit } = req.query;
    const suggestions = searchStore.generateSuggestions(query || '', limit ? parseInt(limit) : undefined);
    res.json(suggestions);
  } catch (error) {
    console.error('❌ Error generating suggestions:', error);
    res.status(500).json({ error: 'Failed to generate suggestions' });
  }
});

// Get search analytics
app.get('/search/analytics', (req, res) => {
  try {
    const analytics = searchStore.getSearchAnalytics();
    res.json(analytics);
  } catch (error) {
    console.error('❌ Error fetching search analytics:', error);
    res.status(500).json({ error: 'Failed to fetch search analytics' });
  }
});

// ===========================================
// FASTINFO ENDPOINTS
// ===========================================

// Get FastInfo configuration
app.get('/fastinfo', (req, res) => {
  try {
    const config = fastInfoStore.getFastInfoConfig();
    console.log('📊 FastInfo config requested:', config);
    res.json(config);
  } catch (error) {
    console.error('❌ Error fetching FastInfo config:', error);
    res.status(500).json({ error: 'Failed to fetch FastInfo configuration' });
  }
});

// Update FastInfo configuration (complete overwrite)
app.put('/fastinfo', async (req, res) => {
  try {
    const { config } = req.body;
    if (!config) {
      return res.status(400).json({ error: 'Config object is required' });
    }
    
    const updatedConfig = await fastInfoStore.updateFastInfoConfig(config);
    console.log('📊 FastInfo config updated:', updatedConfig);
    res.json({ success: true, config: updatedConfig });
  } catch (error) {
    console.error('❌ Error updating FastInfo config:', error);
    res.status(500).json({ error: 'Failed to update FastInfo configuration' });
  }
});

// Set specific FastInfo slot
app.put('/fastinfo/:slot', async (req, res) => {
  try {
    const { slot } = req.params;
    const { content } = req.body;
    
    const updatedConfig = await fastInfoStore.setSlot(slot, content);
    console.log(`📌 FastInfo slot '${slot}' updated to:`, content);
    res.json({ success: true, slot, content, config: updatedConfig });
  } catch (error) {
    console.error(`❌ Error updating FastInfo slot '${slot}':`, error);
    res.status(500).json({ error: `Failed to update FastInfo slot '${slot}'` });
  }
});

// Get specific FastInfo slot
app.get('/fastinfo/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    const content = fastInfoStore.getSlot(slot);
    console.log(`📌 FastInfo slot '${slot}' requested:`, content);
    res.json({ slot, content });
  } catch (error) {
    console.error(`❌ Error fetching FastInfo slot '${slot}':`, error);
    res.status(500).json({ error: `Failed to fetch FastInfo slot '${slot}'` });
  }
});

// Clear all FastInfo configuration
app.delete('/fastinfo', async (req, res) => {
  try {
    const clearedConfig = await fastInfoStore.clearFastInfoConfig();
    console.log('🗑️ FastInfo config cleared');
    res.json({ success: true, config: clearedConfig });
  } catch (error) {
    console.error('❌ Error clearing FastInfo config:', error);
    res.status(500).json({ error: 'Failed to clear FastInfo configuration' });
  }
});

// ===========================================
// TEST NOTIFICATION MONITORING ENDPOINTS
// ===========================================

// Get selected app for monitoring
app.get('/test-notifications/selected-app', (req, res) => {
  try {
    const selectedApp = testNotificationStore.getSelectedApp();
    res.json(selectedApp);
  } catch (error) {
    console.error('❌ Error fetching selected app:', error);
    res.status(500).json({ error: 'Failed to fetch selected app' });
  }
});

// Set selected app for monitoring
app.post('/test-notifications/selected-app', async (req, res) => {
  try {
    const { appName } = req.body;
    if (!appName) {
      return res.status(400).json({ error: 'App name is required' });
    }
    
    const result = await testNotificationStore.setSelectedApp(appName);
    res.json(result);
  } catch (error) {
    console.error('❌ Error setting selected app:', error);
    res.status(500).json({ error: 'Failed to set selected app' });
  }
});

// Get all test notifications
app.get('/test-notifications', (req, res) => {
  try {
    const { limit } = req.query;
    const testNotifications = testNotificationStore.getAllTestNotifications(limit ? parseInt(limit) : undefined);
    res.json(testNotifications);
  } catch (error) {
    console.error('❌ Error fetching test notifications:', error);
    res.status(500).json({ error: 'Failed to fetch test notifications' });
  }
});

// Add test notification
app.post('/test-notifications', async (req, res) => {
  try {
    const notificationData = req.body;
    const newTestNotification = await testNotificationStore.addTestNotification(notificationData);
    res.status(201).json(newTestNotification);
  } catch (error) {
    console.error('❌ Error adding test notification:', error);
    res.status(500).json({ error: 'Failed to add test notification' });
  }
});

// Get test notifications by source
app.get('/test-notifications/source/:source', (req, res) => {
  try {
    const { source } = req.params;
    const testNotifications = testNotificationStore.getTestNotificationsBySource(decodeURIComponent(source));
    res.json(testNotifications);
  } catch (error) {
    console.error('❌ Error fetching test notifications by source:', error);
    res.status(500).json({ error: 'Failed to fetch test notifications by source' });
  }
});

// Get test notification by ID
app.get('/test-notifications/:testId', (req, res) => {
  try {
    const { testId } = req.params;
    const testNotification = testNotificationStore.getTestNotificationById(parseInt(testId));
    
    if (!testNotification) {
      return res.status(404).json({ error: `Test notification with ID ${testId} not found` });
    }
    
    res.json(testNotification);
  } catch (error) {
    console.error('❌ Error fetching test notification by ID:', error);
    res.status(500).json({ error: 'Failed to fetch test notification' });
  }
});

// Get test notifications by selected app
app.get('/test-notifications/app/:appName', (req, res) => {
  try {
    const { appName } = req.params;
    const testNotifications = testNotificationStore.getTestNotificationsBySelectedApp(decodeURIComponent(appName));
    res.json(testNotifications);
  } catch (error) {
    console.error('❌ Error fetching test notifications by app:', error);
    res.status(500).json({ error: 'Failed to fetch test notifications by app' });
  }
});

// Get test statistics
app.get('/test-notifications/statistics', (req, res) => {
  try {
    const stats = testNotificationStore.getTestStatistics();
    res.json(stats);
  } catch (error) {
    console.error('❌ Error fetching test statistics:', error);
    res.status(500).json({ error: 'Failed to fetch test statistics' });
  }
});

// Search test notifications
app.get('/test-notifications/search', (req, res) => {
  try {
    const { query, field } = req.query;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    const testNotifications = testNotificationStore.searchTestNotifications(query, field);
    res.json(testNotifications);
  } catch (error) {
    console.error('❌ Error searching test notifications:', error);
    res.status(500).json({ error: 'Failed to search test notifications' });
  }
});

// Clear test table
app.delete('/test-notifications/clear', async (req, res) => {
  try {
    const result = await testNotificationStore.clearTestTable();
    res.json(result);
  } catch (error) {
    console.error('❌ Error clearing test table:', error);
    res.status(500).json({ error: 'Failed to clear test table' });
  }
});

// ===========================================
// NOTIFICATION MONITORING SERVICE ENDPOINTS
// ===========================================

// Start notification monitoring
app.post('/monitoring/start', async (req, res) => {
  try {
    await notificationMonitoringService.startMonitoring();
    const status = notificationMonitoringService.getMonitoringStatus();
    res.json({ message: 'Notification monitoring started', status });
  } catch (error) {
    console.error('❌ Error starting notification monitoring:', error);
    res.status(500).json({ error: 'Failed to start notification monitoring' });
  }
});

// Stop notification monitoring
app.post('/monitoring/stop', (req, res) => {
  try {
    notificationMonitoringService.stopMonitoring();
    const status = notificationMonitoringService.getMonitoringStatus();
    res.json({ message: 'Notification monitoring stopped', status });
  } catch (error) {
    console.error('❌ Error stopping notification monitoring:', error);
    res.status(500).json({ error: 'Failed to stop notification monitoring' });
  }
});

// Get monitoring status
app.get('/monitoring/status', (req, res) => {
  try {
    const status = notificationMonitoringService.getMonitoringStatus();
    res.json(status);
  } catch (error) {
    console.error('❌ Error fetching monitoring status:', error);
    res.status(500).json({ error: 'Failed to fetch monitoring status' });
  }
});

// Get monitoring statistics
app.get('/monitoring/statistics', (req, res) => {
  try {
    const statistics = notificationMonitoringService.getMonitoringStatistics();
    res.json(statistics);
  } catch (error) {
    console.error('❌ Error fetching monitoring statistics:', error);
    res.status(500).json({ error: 'Failed to fetch monitoring statistics' });
  }
});

// Update selected app for monitoring
app.put('/monitoring/selected-app', async (req, res) => {
  try {
    const { appName } = req.body;
    if (!appName) {
      return res.status(400).json({ error: 'App name is required' });
    }
    
    await notificationMonitoringService.updateSelectedApp(appName);
    const status = notificationMonitoringService.getMonitoringStatus();
    res.json({ message: 'Selected app updated', status });
  } catch (error) {
    console.error('❌ Error updating selected app:', error);
    res.status(500).json({ error: 'Failed to update selected app' });
  }
});

// Simulate test notification
app.post('/monitoring/simulate-notification', async (req, res) => {
  try {
    const { source, customMessage } = req.body;
    const notification = await notificationMonitoringService.simulateTestNotification(source, customMessage);
    res.status(201).json({ message: 'Test notification simulated', notification });
  } catch (error) {
    console.error('❌ Error simulating test notification:', error);
    res.status(500).json({ error: 'Failed to simulate test notification' });
  }
});

// ===========================================
// MONTHLY BUDGET ENDPOINTS
// ===========================================

// Get all monthly budgets for a specific month
app.get('/monthly-budgets/:year/:month', (req, res) => {
  try {
    const { year, month } = req.params;
    const budgets = monthlyBudgetStore.getMonthlyBudgets(parseInt(year), parseInt(month));
    res.json(budgets);
  } catch (error) {
    console.error('❌ Error fetching monthly budgets:', error);
    res.status(500).json({ error: 'Failed to fetch monthly budgets' });
  }
});

// Get specific budget limit for category in a month
app.get('/monthly-budgets/:year/:month/category/:categoryId', (req, res) => {
  try {
    const { year, month, categoryId } = req.params;
    const { categoryType } = req.query;
    const budgetLimit = monthlyBudgetStore.getBudgetLimit(
      parseInt(year), 
      parseInt(month), 
      categoryId, 
      categoryType || 'category'
    );
    res.json(budgetLimit);
  } catch (error) {
    console.error('❌ Error fetching budget limit:', error);
    res.status(500).json({ error: 'Failed to fetch budget limit' });
  }
});

// Set budget limit for a category in a month
app.put('/monthly-budgets/:year/:month/category/:categoryId', async (req, res) => {
  try {
    const { year, month, categoryId } = req.params;
    const { categoryType = 'category', hasLimit, limitAmount, alertActive } = req.body;
    
    const budgetData = await monthlyBudgetStore.setBudgetLimit(
      parseInt(year), 
      parseInt(month), 
      categoryId, 
      categoryType, 
      hasLimit, 
      limitAmount, 
      alertActive
    );
    
    res.json(budgetData);
  } catch (error) {
    console.error('❌ Error setting budget limit:', error);
    res.status(500).json({ error: 'Failed to set budget limit' });
  }
});

// Get overview budget for a specific month
app.get('/monthly-budgets/:year/:month/overview', (req, res) => {
  try {
    const { year, month } = req.params;
    const overviewBudget = monthlyBudgetStore.getOverviewBudget(parseInt(year), parseInt(month));
    res.json(overviewBudget);
  } catch (error) {
    console.error('❌ Error fetching overview budget:', error);
    res.status(500).json({ error: 'Failed to fetch overview budget' });
  }
});

// Set overview budget for a specific month
app.put('/monthly-budgets/:year/:month/overview', async (req, res) => {
  try {
    const { year, month } = req.params;
    const { hasLimit, limitAmount, alertActive } = req.body;
    
    const overviewBudget = await monthlyBudgetStore.setOverviewBudget(
      parseInt(year), 
      parseInt(month), 
      hasLimit, 
      limitAmount, 
      alertActive
    );
    
    res.json(overviewBudget);
  } catch (error) {
    console.error('❌ Error setting overview budget:', error);
    res.status(500).json({ error: 'Failed to set overview budget' });
  }
});

// Delete budget limit for a category in a month
app.delete('/monthly-budgets/:year/:month/category/:categoryId', async (req, res) => {
  try {
    const { year, month, categoryId } = req.params;
    const { categoryType = 'category' } = req.query;
    
    const deleted = await monthlyBudgetStore.deleteBudgetLimit(
      parseInt(year), 
      parseInt(month), 
      categoryId, 
      categoryType
    );
    
    if (deleted) {
      res.json({ success: true, message: 'Budget limit deleted successfully' });
    } else {
      res.status(404).json({ error: 'Budget limit not found' });
    }
  } catch (error) {
    console.error('❌ Error deleting budget limit:', error);
    res.status(500).json({ error: 'Failed to delete budget limit' });
  }
});

// Get available months that have budget data
app.get('/monthly-budgets/available-months', (req, res) => {
  try {
    const months = monthlyBudgetStore.getAvailableMonths();
    res.json(months);
  } catch (error) {
    console.error('❌ Error fetching available months:', error);
    res.status(500).json({ error: 'Failed to fetch available months' });
  }
});

// Get budget statistics for a month
app.get('/monthly-budgets/:year/:month/statistics', (req, res) => {
  try {
    const { year, month } = req.params;
    const stats = monthlyBudgetStore.getMonthStatistics(parseInt(year), parseInt(month));
    res.json(stats);
  } catch (error) {
    console.error('❌ Error fetching month statistics:', error);
    res.status(500).json({ error: 'Failed to fetch month statistics' });
  }
});

// Get bulk budget limits for multiple categories in a month
app.post('/monthly-budgets/:year/:month/bulk-get', (req, res) => {
  try {
    const { year, month } = req.params;
    const { categoryIds } = req.body;
    
    if (!Array.isArray(categoryIds)) {
      return res.status(400).json({ error: 'categoryIds must be an array' });
    }
    
    const bulkLimits = monthlyBudgetStore.getBulkBudgetLimits(
      parseInt(year), 
      parseInt(month), 
      categoryIds
    );
    
    res.json(bulkLimits);
  } catch (error) {
    console.error('❌ Error fetching bulk budget limits:', error);
    res.status(500).json({ error: 'Failed to fetch bulk budget limits' });
  }
});

// Set multiple budget limits at once (bulk operation)
app.post('/monthly-budgets/:year/:month/bulk-set', async (req, res) => {
  try {
    const { year, month } = req.params;
    const { budgetUpdates } = req.body;
    
    if (!Array.isArray(budgetUpdates)) {
      return res.status(400).json({ error: 'budgetUpdates must be an array' });
    }
    
    const results = await monthlyBudgetStore.setBulkBudgetLimits(
      parseInt(year), 
      parseInt(month), 
      budgetUpdates
    );
    
    res.json(results);
  } catch (error) {
    console.error('❌ Error setting bulk budget limits:', error);
    res.status(500).json({ error: 'Failed to set bulk budget limits' });
  }
});

// Clear all budget data for a specific month
app.delete('/monthly-budgets/:year/:month', async (req, res) => {
  try {
    const { year, month } = req.params;
    const deletedCount = await monthlyBudgetStore.clearMonth(parseInt(year), parseInt(month));
    res.json({ 
      success: true, 
      message: `Cleared ${deletedCount} budget entries for ${year}-${month}`,
      deletedCount 
    });
  } catch (error) {
    console.error('❌ Error clearing month budgets:', error);
    res.status(500).json({ error: 'Failed to clear month budgets' });
  }
});

// Search budgets
app.get('/monthly-budgets/search', (req, res) => {
  try {
    const { query } = req.query;
    if (!query) {
      return res.status(400).json({ error: 'Query parameter is required' });
    }
    
    const results = monthlyBudgetStore.searchBudgets(query);
    res.json(results);
  } catch (error) {
    console.error('❌ Error searching budgets:', error);
    res.status(500).json({ error: 'Failed to search budgets' });
  }
});

// Get all budget data (for debugging/admin)
app.get('/monthly-budgets/all', (req, res) => {
  try {
    const allBudgets = monthlyBudgetStore.getAllBudgets();
    res.json(allBudgets);
  } catch (error) {
    console.error('❌ Error fetching all budgets:', error);
    res.status(500).json({ error: 'Failed to fetch all budgets' });
  }
});

// ===========================================
// BUDGET LIMIT NOTIFICATIONS ENDPOINTS
// ===========================================

// Log budget limit notification
app.post('/budget-limit-notifications/log', async (req, res) => {
  try {
    const { 
      categoryId, 
      categoryName, 
      limitAmount, 
      currentAmount, 
      color, 
      type = 'category',  // 'category' or 'monthly'
      yearMonth,
      message,
      percentage
    } = req.body;
    
    console.log('📊 Logging budget limit notification:', { 
      type, categoryId, categoryName, limitAmount, currentAmount, yearMonth 
    });
    
    let notification;
    
    if (type === 'monthly') {
      // Handle monthly budget limit notifications
      notification = await budgetLimitNotificationStore.createMonthlyLimitWarning(
        yearMonth,
        categoryName || 'Havi költségvetés',
        currentAmount,
        limitAmount,
        percentage || Math.round((currentAmount / limitAmount) * 100),
        message
      );
    } else {
      // Handle category budget limit notifications (existing behavior)
      const computedPercentage = percentage || (currentAmount / limitAmount) * 100;
      notification = await budgetLimitNotificationStore.createLimitWarning(
        categoryId, 
        categoryName, 
        currentAmount, 
        limitAmount, 
        computedPercentage
      );
    }
    
    res.json(notification);
  } catch (error) {
    console.error('❌ Error logging budget limit notification:', error);
    res.status(500).json({ error: 'Failed to log budget limit notification' });
  }
});

// ===========================================
// THEME SETTINGS ENDPOINTS
// ===========================================

// Get theme settings
app.get('/theme-settings', (req, res) => {
  try {
    // Return default theme settings
    const defaultTheme = {
      mode: 'light',
      primaryColor: '#3b82f6',
      accentColor: '#10b981'
    };
    res.json(defaultTheme);
  } catch (error) {
    console.error('❌ Error fetching theme settings:', error);
    res.status(500).json({ error: 'Failed to fetch theme settings' });
  }
});

// Update theme settings
app.post('/theme-settings', (req, res) => {
  try {
    const { mode, primaryColor, accentColor } = req.body;
    console.log('🎨 Updating theme settings:', { mode, primaryColor, accentColor });
    
    // For now, just return the received settings (could be stored later)
    const updatedTheme = { mode, primaryColor, accentColor };
    res.json(updatedTheme);
  } catch (error) {
    console.error('❌ Error updating theme settings:', error);
    res.status(500).json({ error: 'Failed to update theme settings' });
  }
});

// ===========================================
// MONTHLY BUDGET LIMITS (SIMPLIFIED) ENDPOINTS
// ===========================================

// Simple monthly limits data structure: { "2024-9": { limit: 100000, hasLimit: true, updatedAt: "..." }, ... }
let monthlyLimits = {};

// Load monthly limits from file
async function loadMonthlyLimits() {
  try {
    const fs = require('fs').promises;
    const path = require('path');
    const dataFile = path.join(__dirname, 'data', 'monthly-limits.json');
    
    const data = await fs.readFile(dataFile, 'utf8');
    monthlyLimits = JSON.parse(data);
    console.log(`📊 Loaded ${Object.keys(monthlyLimits).length} monthly limits`);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log('📊 Monthly limits file not found, starting with empty data');
      monthlyLimits = {};
      await saveMonthlyLimits();
    } else {
      console.error('❌ Error loading monthly limits:', error);
    }
  }
}

// Save monthly limits to file
async function saveMonthlyLimits() {
  try {
    const fs = require('fs').promises;
    const path = require('path');
    const dataDir = path.join(__dirname, 'data');
    const dataFile = path.join(dataDir, 'monthly-limits.json');
    
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(dataFile, JSON.stringify(monthlyLimits, null, 2));
    console.log(`💾 Saved ${Object.keys(monthlyLimits).length} monthly limits`);
  } catch (error) {
    console.error('❌ Error saving monthly limits:', error);
  }
}

// Get all monthly budget limits
app.get('/monthly-budget-limits', (req, res) => {
  try {
    // Convert object to array format
    const limitsArray = Object.entries(monthlyLimits).map(([yearMonth, data]) => ({
      yearMonth,
      ...data
    }));
    res.json(limitsArray);
  } catch (error) {
    console.error('❌ Error fetching monthly limits:', error);
    res.status(500).json({ error: 'Failed to fetch monthly limits' });
  }
});

// Get monthly budget limit for specific year-month
app.get('/monthly-budget-limits/:yearMonth', (req, res) => {
  try {
    const { yearMonth } = req.params;
    const limitData = monthlyLimits[yearMonth];
    
    if (limitData) {
      res.json({ yearMonth, ...limitData });
    } else {
      res.status(404).json({ error: 'Monthly limit not found' });
    }
  } catch (error) {
    console.error('❌ Error fetching monthly limit:', error);
    res.status(500).json({ error: 'Failed to fetch monthly limit' });
  }
});

// Set/update monthly budget limit for specific year-month
app.put('/monthly-budget-limits/:yearMonth', async (req, res) => {
  try {
    const { yearMonth } = req.params;
    const { limit, hasLimit } = req.body;
    
    console.log(`📊 Setting monthly budget limit for ${yearMonth}:`, { limit, hasLimit });
    
    monthlyLimits[yearMonth] = {
      limit: parseFloat(limit) || 0,
      hasLimit: Boolean(hasLimit),
      updatedAt: new Date().toISOString()
    };
    
    await saveMonthlyLimits();
    res.json({ 
      success: true, 
      yearMonth,
      ...monthlyLimits[yearMonth]
    });
  } catch (error) {
    console.error('❌ Error setting monthly limit:', error);
    res.status(500).json({ error: 'Failed to set monthly limit' });
  }
});

// Delete monthly budget limit for specific year-month
app.delete('/monthly-budget-limits/:yearMonth', async (req, res) => {
  try {
    const { yearMonth } = req.params;
    
    if (monthlyLimits[yearMonth]) {
      delete monthlyLimits[yearMonth];
      await saveMonthlyLimits();
      res.json({ success: true, message: 'Monthly limit deleted successfully' });
    } else {
      res.status(404).json({ error: 'Monthly limit not found' });
    }
  } catch (error) {
    console.error('❌ Error deleting monthly limit:', error);
    res.status(500).json({ error: 'Failed to delete monthly limit' });
  }
});

// ===========================================
// THEME SETTINGS ENDPOINTS
// ===========================================

let themeSettings = {
  mode: 'light',
  primaryColor: '#3b82f6',
  accentColor: '#10b981',
  cardColor: 'lightgray'
};

// Load theme settings from file
async function loadThemeSettings() {
  try {
    const fs = require('fs').promises;
    const path = require('path');
    const dataDir = path.join(__dirname, 'data');
    const dataFile = path.join(dataDir, 'theme-settings.json');
    
    const data = await fs.readFile(dataFile, 'utf8');
    themeSettings = JSON.parse(data);
    console.log('🎨 Theme settings loaded:', themeSettings);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.log('🎨 No theme settings file found, using defaults');
      await saveThemeSettings();
    } else {
      console.error('❌ Error loading theme settings:', error);
    }
  }
}

// Save theme settings to file
async function saveThemeSettings() {
  try {
    const fs = require('fs').promises;
    const path = require('path');
    const dataDir = path.join(__dirname, 'data');
    const dataFile = path.join(dataDir, 'theme-settings.json');
    
    await fs.mkdir(dataDir, { recursive: true });
    await fs.writeFile(dataFile, JSON.stringify(themeSettings, null, 2));
    console.log('💾 Theme settings saved:', themeSettings);
  } catch (error) {
    console.error('❌ Error saving theme settings:', error);
  }
}

// Get theme settings
app.get('/theme-settings', (req, res) => {
  try {
    res.json(themeSettings);
  } catch (error) {
    console.error('❌ Error fetching theme settings:', error);
    res.status(500).json({ error: 'Failed to fetch theme settings' });
  }
});

// Update theme settings
app.post('/theme-settings', async (req, res) => {
  try {
    const { mode, primaryColor, accentColor, cardColor } = req.body;
    
    if (mode) themeSettings.mode = mode;
    if (primaryColor) themeSettings.primaryColor = primaryColor;
    if (accentColor) themeSettings.accentColor = accentColor;
    if (cardColor) themeSettings.cardColor = cardColor;
    
    await saveThemeSettings();
    res.json(themeSettings);
  } catch (error) {
    console.error('❌ Error updating theme settings:', error);
    res.status(500).json({ error: 'Failed to update theme settings' });
  }
});

// ===========================================
// COLORS AND ICONS ENDPOINTS
// ===========================================

// Get all icons (including custom ones)
app.get('/colors-and-icons/icons', (req, res) => {
  try {
    const iconsWithCustom = coloursAndIconsService.getAllIcons().map(icon => ({
      ...icon,
      isCustom: coloursAndIconsService.customIcons.has(icon.slot),
      customPath: coloursAndIconsService.customIcons.get(icon.slot) || null
    }));
    
    res.json({
      icons: iconsWithCustom,
      total: iconsWithCustom.length
    });
  } catch (error) {
    console.error('❌ Error fetching icons:', error);
    res.status(500).json({ error: 'Failed to fetch icons' });
  }
});

// Get dynamic shared icons from directory (ABC sorted)
app.get('/shared-icons', (req, res) => {
  try {
    const fs = require('fs');
    const path = require('path');
    const sharedIconsPath = path.join(__dirname, 'shared-icons');
    
    // Check if directory exists
    if (!fs.existsSync(sharedIconsPath)) {
      return res.json({ icons: [], total: 0 });
    }
    
    // Read directory and filter for image files
    const files = fs.readdirSync(sharedIconsPath)
      .filter(file => file.match(/\.(png|jpg|jpeg|svg)$/i))
      .sort(); // ABC order
    
    // Map files to icon objects
    const icons = files.map((file, index) => {
      const extension = path.extname(file);
      const baseName = path.basename(file, extension);
      const displayName = baseName.replace(/^\d+-/, ''); // Remove number prefix
      
      return {
        id: index,
        fileName: file,
        path: `./shared-icons/${file}`,
        name: displayName,
        extension: extension,
        isImage: ['.png', '.jpg', '.jpeg'].includes(extension.toLowerCase()),
        isSvg: extension.toLowerCase() === '.svg'
      };
    });
    
    console.log(`🎨 Serving ${icons.length} shared icons from directory`);
    
    res.json({
      icons: icons,
      total: icons.length,
      path: sharedIconsPath
    });
  } catch (error) {
    console.error('❌ Error reading shared icons:', error);
    res.status(500).json({ error: 'Failed to read shared icons directory' });
  }
});

// Get all colors
app.get('/colors-and-icons/colors', (req, res) => {
  try {
    const colors = coloursAndIconsService.getAllColors();
    res.json({
      colors: colors,
      total: colors.length
    });
  } catch (error) {
    console.error('❌ Error fetching colors:', error);
    res.status(500).json({ error: 'Failed to fetch colors' });
  }
});

// Update custom icon for slot
app.put('/colors-and-icons/icons/:slot', upload.single('icon'), (req, res) => {
  try {
    const slot = parseInt(req.params.slot);
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number' });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No icon file provided' });
    }

    const iconPath = req.file.path;
    coloursAndIconsService.setCustomIcon(slot, iconPath);
    
    res.json({
      slot: slot,
      iconPath: iconPath,
      message: 'Custom icon updated successfully'
    });
  } catch (error) {
    console.error('❌ Error updating custom icon:', error);
    res.status(500).json({ error: 'Failed to update custom icon' });
  }
});

// Reset icon to default
app.post('/colors-and-icons/icons/:slot/reset', (req, res) => {
  try {
    const slot = parseInt(req.params.slot);
    if (!coloursAndIconsService.isValidSlot(slot)) {
      return res.status(400).json({ error: 'Invalid slot number' });
    }

    coloursAndIconsService.removeCustomIcon(slot);
    const defaultIcon = coloursAndIconsService.getIconDataBySlot(slot);
    
    res.json({
      slot: slot,
      defaultIcon: defaultIcon,
      message: 'Icon reset to default successfully'
    });
  } catch (error) {
    console.error('❌ Error resetting icon:', error);
    res.status(500).json({ error: 'Failed to reset icon' });
  }
});

// ===========================================
// 🎯 SLOT MAPPING ENDPOINTS
// ===========================================

// Slot mappings store - in-memory with file persistence
const slotMappingsStore = {
  slotMappings: {}, // { slot: { iconId, colorSlot } }
  filePath: path.join(__dirname, 'slot-mappings.json'),
  
  // Load slot mappings from file
  loadSlotMappings: function() {
    try {
      if (fs.existsSync(this.filePath)) {
        const data = fs.readFileSync(this.filePath, 'utf8');
        this.slotMappings = JSON.parse(data);
        console.log('📍 Slot mappings loaded:', Object.keys(this.slotMappings).length, 'active slots');
      } else {
        console.log('📍 No existing slot mappings file, starting with empty mappings');
        this.slotMappings = {};
      }
    } catch (error) {
      console.error('❌ Error loading slot mappings:', error);
      this.slotMappings = {};
    }
  },
  
  // Save slot mappings to file
  saveSlotMappings: function() {
    try {
      fs.writeFileSync(this.filePath, JSON.stringify(this.slotMappings, null, 2));
      console.log('💾 Slot mappings saved:', Object.keys(this.slotMappings).length, 'active slots');
    } catch (error) {
      console.error('❌ Error saving slot mappings:', error);
      throw error;
    }
  },
  
  // Get all slot mappings
  getAllSlotMappings: function() {
    return { ...this.slotMappings };
  },
  
  // Update specific slot mapping
  updateSlotMapping: function(slot, iconId, colorSlot) {
    const slotNumber = parseInt(slot);
    
    // Validate slot range
    if (slotNumber < 0 || slotNumber > 20) {
      throw new Error('Slot must be between 0 and 20');
    }
    
    // Check if icon is already used in another slot
    if (iconId) {
      for (const [existingSlot, existingData] of Object.entries(this.slotMappings)) {
        if (parseInt(existingSlot) !== slotNumber && existingData.iconId === iconId) {
          throw new Error(`Icon ${iconId} is already used in slot ${existingSlot}`);
        }
      }
    }
    
    // Update or create slot mapping
    if (iconId && colorSlot !== undefined) {
      this.slotMappings[slotNumber] = { iconId, colorSlot };
    } else {
      // Remove slot mapping if no icon provided
      delete this.slotMappings[slotNumber];
    }
    
    this.saveSlotMappings();
    return this.slotMappings[slotNumber] || null;
  },
  
  // Get slot mapping by slot number
  getSlotMapping: function(slot) {
    return this.slotMappings[parseInt(slot)] || null;
  },
  
  // Get all used icon IDs
  getUsedIconIds: function() {
    return Object.values(this.slotMappings)
      .filter(mapping => mapping.iconId)
      .map(mapping => mapping.iconId);
  }
};

// GET /slot-mappings - Get all current slot mappings
app.get('/slot-mappings', (req, res) => {
  try {
    console.log('📍 GET /slot-mappings - Retrieving all slot mappings');
    const mappings = slotMappingsStore.getAllSlotMappings();
    
    res.json({
      success: true,
      slotMappings: mappings,
      totalSlots: Object.keys(mappings).length,
      usedIconIds: slotMappingsStore.getUsedIconIds()
    });
  } catch (error) {
    console.error('❌ Error getting slot mappings:', error);
    res.status(500).json({ error: 'Failed to get slot mappings' });
  }
});

// GET /slot-mappings/:slot - Get specific slot mapping
app.get('/slot-mappings/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    const slotNumber = parseInt(slot);
    
    if (isNaN(slotNumber) || slotNumber < 0 || slotNumber > 20) {
      return res.status(400).json({ error: 'Slot must be a number between 0 and 20' });
    }
    
    console.log(`📍 GET /slot-mappings/${slot} - Retrieving slot mapping`);
    const mapping = slotMappingsStore.getSlotMapping(slotNumber);
    
    res.json({
      success: true,
      slot: slotNumber,
      mapping: mapping
    });
  } catch (error) {
    console.error('❌ Error getting slot mapping:', error);
    res.status(500).json({ error: 'Failed to get slot mapping' });
  }
});

// PUT /slot-mappings/:slot - Update specific slot mapping
app.put('/slot-mappings/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    const { iconId, colorSlot } = req.body;
    const slotNumber = parseInt(slot);
    
    if (isNaN(slotNumber) || slotNumber < 0 || slotNumber > 20) {
      return res.status(400).json({ error: 'Slot must be a number between 0 and 20' });
    }
    
    console.log(`📍 PUT /slot-mappings/${slot} - Updating slot mapping:`, { iconId, colorSlot });
    
    const updatedMapping = slotMappingsStore.updateSlotMapping(slotNumber, iconId, colorSlot);
    
    res.json({
      success: true,
      slot: slotNumber,
      mapping: updatedMapping,
      message: updatedMapping ? 'Slot mapping updated successfully' : 'Slot mapping removed successfully'
    });
  } catch (error) {
    console.error('❌ Error updating slot mapping:', error);
    
    if (error.message.includes('already used')) {
      res.status(409).json({ error: error.message }); // Conflict
    } else {
      res.status(500).json({ error: 'Failed to update slot mapping' });
    }
  }
});

// DELETE /slot-mappings/:slot - Remove specific slot mapping
app.delete('/slot-mappings/:slot', (req, res) => {
  try {
    const { slot } = req.params;
    const slotNumber = parseInt(slot);
    
    if (isNaN(slotNumber) || slotNumber < 0 || slotNumber > 20) {
      return res.status(400).json({ error: 'Slot must be a number between 0 and 20' });
    }
    
    console.log(`📍 DELETE /slot-mappings/${slot} - Removing slot mapping`);
    
    const wasRemoved = slotMappingsStore.getSlotMapping(slotNumber) !== null;
    slotMappingsStore.updateSlotMapping(slotNumber, null, null); // Remove mapping
    
    res.json({
      success: true,
      slot: slotNumber,
      message: wasRemoved ? 'Slot mapping removed successfully' : 'Slot was already empty'
    });
  } catch (error) {
    console.error('❌ Error removing slot mapping:', error);
    res.status(500).json({ error: 'Failed to remove slot mapping' });
  }
});

// ===========================================
// SERVER STARTUP
// ===========================================

// Start server
async function startServer() {
  await initializeData();
  
  // Initialize slot mappings
  slotMappingsStore.loadSlotMappings();
  
  app.listen(port, '0.0.0.0', async () => {
    console.log(`🚀 New Expense Tracker Backend running at http://0.0.0.0:${port}`);
    console.log('💾 Persistent storage enabled with new schema');
    console.log(`📊 Transaction Categories: ${categoryStore.getAllCategories().length}`);
    console.log(`📋 Transaction Logs: ${logsStore.getAllLogs().length}`);
    // console.log(`💰 Budgets: ${budgetStore.getAllBudgets().length}`);
    // console.log(`📅 Monthly Budgets: ${monthlyBudgetStore.getAllBudgets().length} entries`);
    console.log(`📱 Notifications: ${notificationStore.getAllNotifications().length}`);
    console.log(`⚙️ User Preferences: Loaded`);
    console.log(`🔍 Search History: ${searchStore.getSearchHistory().length} entries`);
    console.log(`📊 FastInfo Configuration: Loaded`);
    console.log(`🧪 Test Notification Table: ${testNotificationStore.getAllTestNotifications().length} test notifications, selected app: ${testNotificationStore.getSelectedApp().selectedApp || 'None'}`);
    console.log(`🔍 Notification Monitoring Service: Ready`);
    console.log(`📍 Slot Mappings: ${Object.keys(slotMappingsStore.slotMappings).length} active slots loaded`);
    
    // Auto-start monitoring if an app is selected
    const selectedAppData = testNotificationStore.getSelectedApp();
    if (selectedAppData.selectedApp) {
      await notificationMonitoringService.startMonitoring();
      console.log(`🚀 Auto-started monitoring for: ${selectedAppData.selectedApp}`);
    }
    
    // Create backup on startup
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    console.log(`🔄 Startup backup created: ${timestamp}`);
  });
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n💤 Shutting down server gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n💤 Shutting down server gracefully...');
  process.exit(0);
});

// Start the server
startServer().catch(error => {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
});