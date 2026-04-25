const fs = require('fs').promises;
const path = require('path');

class TransactionCategoryStore {
  constructor() {
    this.dataDir = path.join(__dirname, 'data');
    this.categoriesFile = path.join(this.dataDir, 'transaction-categories.json');
    this.categories = [];
    this.nextTCID = 1; // TCID starts from 1 and increments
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
      const data = await fs.readFile(this.categoriesFile, 'utf8');
      const loadedData = JSON.parse(data);
      this.categories = loadedData.categories || [];
      this.nextTCID = loadedData.nextTCID || this.calculateNextTCID();
      
      // Migrate existing categories to include budget limit fields
      let needsSave = false;
      this.categories.forEach(category => {
        if (category.hasLimit === undefined) {
          category.hasLimit = false;
          category.limitAmount = 0;
          category.alertActive = false;
          needsSave = true;
        }
      });
      
      // Save if migration was needed
      if (needsSave) {
        await this.save();
        console.log('🔄 Categories migrated to include budget limit fields');
      }
      
      console.log(`📂 Transaction Categories loaded: ${this.categories.length} categories`);
      console.log(`🔢 Next TCID: ${this.nextTCID}`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Transaction Categories file not found, creating with defaults...');
        await this.createDefaultCategories();
      } else {
        console.error('❌ Error loading transaction categories:', error);
        throw error;
      }
    }
  }

  async save() {
    await this.ensureDataDirectory();
    
    try {
      const dataToSave = {
        categories: this.categories,
        nextTCID: this.nextTCID
      };
      const data = JSON.stringify(dataToSave, null, 2);
      await fs.writeFile(this.categoriesFile, data, 'utf8');
      
      // Create backup
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupFile = path.join(this.dataDir, `transaction-categories-backup-${timestamp}.json`);
      await fs.writeFile(backupFile, data, 'utf8');
      
      console.log(`💾 Transaction Categories saved: ${this.categoriesFile}`);
      console.log(`🔄 Backup created: ${backupFile}`);
    } catch (error) {
      console.error('❌ Error saving transaction categories:', error);
      throw error;
    }
  }

  async createDefaultCategories() {
    this.nextTCID = 1;
    this.categories = [
      {
        transactionCategoryID: 1,
        name: 'Élelmiszer',
        type: 'kiadás',
        colorSlot: 6, // Yellow/orange
        iconSlot: 0, // restaurant
        backgroundColor: '#f59e0b', // For backward compatibility
        icon: 'restaurant', // For backward compatibility
        notification: null, // No alert set by default
        hasLimit: false, // No budget limit by default
        limitAmount: 0, // Budget limit amount
        alertActive: false // Alert notification active
      },
      {
        transactionCategoryID: 2,
        name: 'Szórakozás',
        type: 'kiadás', 
        colorSlot: 19, // Dark Purple
        iconSlot: 13, // musical-notes
        backgroundColor: '#7c3aed', // For backward compatibility
        icon: 'musical-notes', // For backward compatibility
        notification: null,
        hasLimit: false,
        limitAmount: 0,
        alertActive: false
      },
      {
        transactionCategoryID: 3,
        name: 'Utazás',
        type: 'kiadás',
        colorSlot: 18, // Purple
        iconSlot: 1, // car
        backgroundColor: '#8b5cf6', // For backward compatibility
        icon: 'car', // For backward compatibility
        notification: null,
        hasLimit: false,
        limitAmount: 0,
        alertActive: false
      },
      {
        transactionCategoryID: 4,
        name: 'Fizetés',
        type: 'bevétel',
        colorSlot: 9, // Green
        iconSlot: 16, // card
        backgroundColor: '#22c55e', // For backward compatibility
        icon: 'card', // For backward compatibility
        notification: null,
        hasLimit: false,
        limitAmount: 0,
        alertActive: false
      },
      {
        transactionCategoryID: 5,
        name: 'Freelance',
        type: 'bevétel',
        colorSlot: 12, // Cyan
        iconSlot: 17, // laptop
        backgroundColor: '#06b6d4', // For backward compatibility
        icon: 'laptop', // For backward compatibility
        notification: null,
        hasLimit: false,
        limitAmount: 0,
        alertActive: false
      },
      {
        transactionCategoryID: 6,
        name: 'Értékesítés',
        type: 'bevétel',
        colorSlot: 10, // Dark Green
        iconSlot: 19, // gift
        backgroundColor: '#16a34a', // For backward compatibility
        icon: 'gift', // For backward compatibility
        notification: null,
        hasLimit: false,
        limitAmount: 0,
        alertActive: false
      }
    ];
    
    // EMPTY DATABASE: No default categories
    this.categories = [];
    this.nextTCID = 1; // Next available TCID
    await this.save();
  }

  // Calculate next TCID based on existing categories
  calculateNextTCID() {
    if (this.categories.length === 0) return 1;
    
    const maxTCID = Math.max(...this.categories.map(cat => cat.transactionCategoryID));
    return maxTCID + 1;
  }

  // Get all categories
  getAllCategories() {
    return this.categories;
  }

  // Get categories by type
  getCategoriesByType(type) {
    return this.categories.filter(cat => cat.type === type);
  }

  // Get category by TCID
  getCategoryByTCID(tcid) {
    return this.categories.find(cat => cat.transactionCategoryID === parseInt(tcid));
  }

  // Add new category
  async addCategory(categoryData) {
    const { name, type, backgroundColor, icon, notification, colorSlot, iconSlot } = categoryData;
    
    const newCategory = {
      transactionCategoryID: this.nextTCID,
      name,
      type, // 'bevétel' or 'kiadás'
      colorSlot: colorSlot !== undefined ? colorSlot : 0, // Use slot if provided
      iconSlot: iconSlot !== undefined ? iconSlot : 0, // Use slot if provided
      backgroundColor: backgroundColor || '#64748b', // Keep for backward compatibility
      icon: icon || 'help', // Keep for backward compatibility
      notification: notification || null,
      hasLimit: false, // Default budget limit settings
      limitAmount: 0,
      alertActive: false
    };

    this.categories.push(newCategory);
    this.nextTCID++; // Increment for next category
    await this.save();
    
    console.log(`✅ New category added: TCID=${newCategory.transactionCategoryID}, Name=${name}, Type=${type}, ColorSlot=${colorSlot}, IconSlot=${iconSlot}`);
    return newCategory;
  }

  // Update category
  async updateCategory(tcid, updateData) {
    const categoryIndex = this.categories.findIndex(cat => cat.transactionCategoryID === parseInt(tcid));
    if (categoryIndex === -1) {
      throw new Error(`Category with TCID '${tcid}' not found`);
    }

    // Update category data
    Object.assign(this.categories[categoryIndex], updateData);
    await this.save();
    return this.categories[categoryIndex];
  }

  // Get category by ID
  async getCategoryById(tcid) {
    const category = this.categories.find(cat => cat.transactionCategoryID === parseInt(tcid));
    if (!category) {
      throw new Error(`Category with TCID '${tcid}' not found`);
    }
    return category;
  }

  // Update budget limit for category
  async updateBudgetLimit(tcid, hasLimit, limitAmount, alertActive = false) {
    const categoryIndex = this.categories.findIndex(cat => cat.transactionCategoryID === parseInt(tcid));
    if (categoryIndex === -1) {
      throw new Error(`Category with TCID '${tcid}' not found`);
    }

    // Update budget limit fields
    this.categories[categoryIndex].hasLimit = hasLimit;
    this.categories[categoryIndex].limitAmount = limitAmount || 0;
    this.categories[categoryIndex].alertActive = alertActive;
    
    await this.save();
    console.log(`💰 Budget limit updated: TCID=${tcid}, hasLimit=${hasLimit}, amount=${limitAmount}`);
    return this.categories[categoryIndex];
  }

  // Get category budget limit
  getBudgetLimit(tcid) {
    const category = this.categories.find(cat => cat.transactionCategoryID === parseInt(tcid));
    if (!category) {
      throw new Error(`Category with TCID '${tcid}' not found`);
    }
    
    return {
      hasLimit: category.hasLimit || false,
      limitAmount: category.limitAmount || 0,
      alertActive: category.alertActive || false
    };
  }

  // Add new category with slot-based design
  async addCategory(categoryData) {
    const { name, type, backgroundColor, icon, notification, colorSlot, iconSlot } = categoryData;
    
    const newCategory = {
      transactionCategoryID: this.nextTCID,
      name,
      type, 
      colorSlot: colorSlot !== undefined ? colorSlot : 4, // Default to green slot
      iconSlot: iconSlot !== undefined ? iconSlot : null, // Default to no icon
      backgroundColor: backgroundColor || '#22c55e', // For backward compatibility
      icon: icon || null, // For backward compatibility
      notification: notification || null,
      hasLimit: false,
      limitAmount: 0,
      alertActive: false
    };

    this.categories.push(newCategory);
    this.nextTCID++; // Increment for next category
    await this.save();
    
    console.log(`✅ Category added: TCID=${newCategory.transactionCategoryID}, Name='${name}', ColorSlot=${colorSlot}, IconSlot=${iconSlot}`);
    return newCategory;
  }

  // Delete category
  async deleteCategory(tcid) {
    const categoryIndex = this.categories.findIndex(cat => cat.transactionCategoryID === parseInt(tcid));
    if (categoryIndex === -1) {
      throw new Error(`Category with TCID '${tcid}' not found`);
    }

    const deletedCategory = this.categories.splice(categoryIndex, 1)[0];
    await this.save();
    
    console.log(`🗑️ Category deleted: TCID=${tcid}`);
    return deletedCategory;
  }

  // Available colors (21 colors as specified)
  getAvailableColors() {
    return [
      '#ef4444', '#dc2626', '#b91c1c', // Red shades
      '#f97316', '#ea580c', '#c2410c', // Orange shades  
      '#f59e0b', '#d97706', '#b45309', // Yellow/Amber shades
      '#22c55e', '#16a34a', '#15803d', // Green shades
      '#06b6d4', '#0891b2', '#0e7490', // Cyan shades
      '#3b82f6', '#2563eb', '#1d4ed8', // Blue shades
      '#8b5cf6', '#7c3aed', '#6d28d9', // Purple shades
      '#ec4899', '#db2777', '#be185d', // Pink shades
      '#6b7280' // Gray
    ];
  }

  // Available icons (21 icons as specified)
  getAvailableIcons() {
    return [
      'restaurant', 'car', 'home', 'medical', 'school', 'fitness',
      'shopping-bag', 'coffee', 'airplane', 'phone', 'wifi', 
      'game-controller', 'book', 'music', 'camera', 'bicycle',
      'card', 'laptop', 'briefcase', 'gift', 'star'
    ];
  }
}

module.exports = TransactionCategoryStore;