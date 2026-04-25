const fs = require('fs').promises;
const path = require('path');

class FastInfoStore {
  constructor() {
    this.dataFile = path.join(__dirname, 'data', 'fastinfo.json');
    this.fastInfo = {
      pills: [
        { id: 'megtakaritas', icon: 'diamond-outline', label: 'Megtakarítás', value: '156,780 Ft', type: 'pill' },
        null,
        null
      ],
      boxes: [
        { id: 'mai_nap', icon: 'calendar-outline', label: 'Mai nap', value: '2 db', extra: '-4,500 Ft', type: 'box' },
        { id: 'havi_limit', icon: 'flag-outline', label: 'Havi limit', value: '180k / 200k', progress: 0.9, type: 'box' },
        { id: 'trend', icon: 'stats-chart-outline', label: 'Trend', value: '+12%', type: 'box' }
      ]
    };
  }

  async load() {
    try {
      // Ensure data directory exists
      const dataDir = path.dirname(this.dataFile);
      await fs.mkdir(dataDir, { recursive: true });

      // Try to load existing data
      try {
        const data = await fs.readFile(this.dataFile, 'utf8');
        this.fastInfo = JSON.parse(data);
        console.log('📊 FastInfo data loaded successfully');
      } catch (error) {
        // File doesn't exist, create with default data
        console.log('📊 Creating new FastInfo data file with defaults');
        await this.save();
      }
    } catch (error) {
      console.error('❌ Error loading FastInfo data:', error);
      throw error;
    }
  }

  async save() {
    try {
      await fs.writeFile(this.dataFile, JSON.stringify(this.fastInfo, null, 2));
      console.log('💾 FastInfo data saved successfully');
    } catch (error) {
      console.error('❌ Error saving FastInfo data:', error);
      throw error;
    }
  }

  // Get all FastInfo configuration
  getFastInfoConfig() {
    // Convert internal format to frontend format (pills/boxes arrays)
    if (this.fastInfo.pill1 !== undefined) {
      // Convert from pill1/pill2/box1/box2 format to pills/boxes array format
      return {
        pills: [
          this.fastInfo.pill1 || null,
          this.fastInfo.pill2 || null,
          this.fastInfo.pill3 || null
        ],
        boxes: [
          this.fastInfo.box1 || null,
          this.fastInfo.box2 || null,
          this.fastInfo.box3 || null
        ]
      };
    }
    // Return original format if already in pills/boxes format
    return { ...this.fastInfo };
  }

  // Update FastInfo configuration
  async updateFastInfoConfig(config) {
    try {
      // Handle both frontend format (pills/boxes arrays) and legacy format (pill1/pill2/box1/box2)
      let newConfig = {};
      
      if (config.pills !== undefined && config.boxes !== undefined) {
        // Frontend format: convert pills/boxes arrays to internal format
        newConfig = {
          pill1: config.pills?.[0] || null,
          pill2: config.pills?.[1] || null,
          pill3: config.pills?.[2] || null,
          box1: config.boxes?.[0] || null,
          box2: config.boxes?.[1] || null,
          box3: config.boxes?.[2] || null
        };
      } else {
        // Legacy format: use as-is
        const validSlots = ['pill1', 'pill2', 'pill3', 'box1', 'box2', 'box3'];
        validSlots.forEach(slot => {
          newConfig[slot] = config[slot] || null;
        });
      }

      this.fastInfo = newConfig;
      await this.save();
      
      console.log('✅ FastInfo configuration updated:', this.fastInfo);
      return this.getFastInfoConfig(); // Return in frontend format
    } catch (error) {
      console.error('❌ Error updating FastInfo config:', error);
      throw error;
    }
  }

  // Clear all FastInfo configuration
  async clearFastInfoConfig() {
    try {
      this.fastInfo = {
        pill1: null,
        pill2: null,
        pill3: null,
        box1: null,
        box2: null,
        box3: null
      };
      await this.save();
      
      console.log('🗑️ FastInfo configuration cleared');
      return this.fastInfo;
    } catch (error) {
      console.error('❌ Error clearing FastInfo config:', error);
      throw error;
    }
  }

  // Set specific slot
  async setSlot(slot, content) {
    try {
      const validSlots = ['pill1', 'pill2', 'pill3', 'box1', 'box2', 'box3'];
      
      if (!validSlots.includes(slot)) {
        throw new Error(`Invalid slot: ${slot}. Valid slots are: ${validSlots.join(', ')}`);
      }

      this.fastInfo[slot] = content;
      await this.save();
      
      console.log(`📌 FastInfo slot '${slot}' set to:`, content);
      return this.fastInfo;
    } catch (error) {
      console.error(`❌ Error setting FastInfo slot '${slot}':`, error);
      throw error;
    }
  }

  // Get specific slot
  getSlot(slot) {
    const validSlots = ['pill1', 'pill2', 'pill3', 'box1', 'box2', 'box3'];
    
    if (!validSlots.includes(slot)) {
      throw new Error(`Invalid slot: ${slot}. Valid slots are: ${validSlots.join(', ')}`);
    }

    return this.fastInfo[slot];
  }
}

module.exports = FastInfoStore;