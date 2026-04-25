// ===========================================
// COLOURS AND ICONS SLOT-BASED SYSTEM
// ===========================================
// Each color and icon has a slot number (0-20)
// Categories store iconSlot and colorSlot instead of direct values

// Check if running in Node.js environment (backend)
// React Native has process but no file system access
const isBackend = typeof process !== 'undefined' && 
                  process.versions && 
                  process.versions.node && 
                  typeof window === 'undefined';

// Backend-only imports
let fs, path;
if (isBackend) {
  try {
    fs = require('fs').promises;
    path = require('path');
  } catch (error) {
    console.warn('⚠️ File system modules not available, running in React Native mode');
  }
}

class ColoursAndIconsService {
  constructor() {
    // Store for custom icon uploads
    this.customIcons = new Map(); // slot -> iconPath mapping
    
    // Backend-only file path setup
    if (isBackend) {
      this.customIconsFile = path.join(__dirname, 'data', 'custom-icons.json');
      
      // Initialize default custom icons for slots 0, 1, 2
      this.initializeDefaultCustomIcons();
    }
    
    // 21 colors with slot numbers (0-20)
    this.colors = [
      { slot: 0, color: '#ef4444', name: 'Red' },        // Red
      { slot: 1, color: '#dc2626', name: 'Dark Red' },   // Dark Red  
      { slot: 2, color: '#b91c1c', name: 'Deep Red' },   // Deep Red
      { slot: 3, color: '#f97316', name: 'Orange' },     // Orange
      { slot: 4, color: '#ea580c', name: 'Dark Orange' }, // Dark Orange
      { slot: 5, color: '#c2410c', name: 'Deep Orange' }, // Deep Orange
      { slot: 6, color: '#f59e0b', name: 'Yellow' },     // Yellow/Amber
      { slot: 7, color: '#d97706', name: 'Dark Yellow' }, // Dark Yellow
      { slot: 8, color: '#b45309', name: 'Deep Yellow' }, // Deep Yellow
      { slot: 9, color: '#22c55e', name: 'Green' },      // Green
      { slot: 10, color: '#16a34a', name: 'Dark Green' }, // Dark Green
      { slot: 11, color: '#15803d', name: 'Deep Green' }, // Deep Green
      { slot: 12, color: '#06b6d4', name: 'Cyan' },      // Cyan
      { slot: 13, color: '#0891b2', name: 'Dark Cyan' }, // Dark Cyan
      { slot: 14, color: '#0e7490', name: 'Deep Cyan' }, // Deep Cyan
      { slot: 15, color: '#3b82f6', name: 'Blue' },      // Blue
      { slot: 16, color: '#2563eb', name: 'Dark Blue' }, // Dark Blue
      { slot: 17, color: '#1d4ed8', name: 'Deep Blue' }, // Deep Blue
      { slot: 18, color: '#8b5cf6', name: 'Purple' },    // Purple
      { slot: 19, color: '#7c3aed', name: 'Dark Purple' }, // Dark Purple
      { slot: 20, color: '#6d28d9', name: 'Deep Purple' } // Deep Purple
    ];

    // 21 icon slots - EMPTY by default, user must assign icons manually
    // This ensures fresh restart has no hardcoded icons
    this.icons = [];
  }

  // Get all colors
  getAllColors() {
    return this.colors;
  }

  // Get all icons  
  getAllIcons() {
    return this.icons;
  }

  // Get color by slot number
  getColorBySlot(slot) {
    const colorData = this.colors.find(c => c.slot === parseInt(slot));
    return colorData ? colorData.color : '#64748b'; // Default gray if slot not found
  }

  // Get icon by slot number
  getIconBySlot(slot) {
    const iconData = this.icons.find(i => i.slot === parseInt(slot));
    return iconData ? iconData.icon : null; // Return null if slot is empty - no default icon
  }

  // Get color data by slot number (includes name)
  getColorDataBySlot(slot) {
    return this.colors.find(c => c.slot === parseInt(slot)) || { slot: -1, color: '#64748b', name: 'Default' };
  }

  // Get icon data by slot number (includes name)
  getIconDataBySlot(slot) {
    return this.icons.find(i => i.slot === parseInt(slot)) || { slot: -1, icon: null, name: 'Empty' };
  }

  // Find slot number by color value
  getSlotByColor(color) {
    const colorData = this.colors.find(c => c.color === color);
    return colorData ? colorData.slot : 0; // Default to slot 0 if not found
  }

  // Find slot number by icon name
  getSlotByIcon(icon) {
    const iconData = this.icons.find(i => i.icon === icon);
    return iconData ? iconData.slot : 0; // Default to slot 0 if not found
  }

  // Validate slot number (0-20)
  isValidSlot(slot) {
    const slotNum = parseInt(slot);
    return slotNum >= 0 && slotNum <= 20;
  }

  // Get total number of slots
  getTotalSlots() {
    return 21;
  }

  // Get color and icon names for slot
  getSlotDisplayNames(colorSlot, iconSlot) {
    const colorData = this.getColorDataBySlot(colorSlot);
    const iconData = this.getIconDataBySlot(iconSlot);
    return {
      colorName: colorData.name,
      iconName: iconData.name,
      colorValue: colorData.color,
      iconValue: iconData.icon
    };
  }

  // Legacy compatibility - convert old format to slot-based format
  convertLegacyToSlot(legacyData) {
    const colorSlot = legacyData.backgroundColor ? this.getSlotByColor(legacyData.backgroundColor) : 0;
    const iconSlot = legacyData.icon ? this.getSlotByIcon(legacyData.icon) : 0;
    
    return {
      ...legacyData,
      colorSlot,
      iconSlot,
      backgroundColor: this.getColorBySlot(colorSlot),
      icon: this.getIconBySlot(iconSlot)
    };
  }

  // Convert slot-based format to legacy format (for backward compatibility)
  convertSlotToLegacy(slotData) {
    const backgroundColor = this.getColorBySlot(slotData.colorSlot || 0);
    const icon = this.getIconBySlot(slotData.iconSlot || 0);
    
    return {
      ...slotData,
      backgroundColor,
      icon
    };
  }

  // Get icon by slot number (with custom icon support)
  getIconBySlotWithCustom(slot) {
    const customIcon = this.customIcons.get(parseInt(slot));
    if (customIcon) {
      return customIcon; // Return custom icon path
    }
    return this.getIconBySlot(slot); // Return default icon
  }

  // Get icon data by slot number (with custom icon support)
  getIconDataBySlotWithCustom(slot) {
    const customIcon = this.customIcons.get(parseInt(slot));
    if (customIcon) {
      const defaultData = this.getIconDataBySlot(slot);
      return {
        ...defaultData,
        icon: customIcon,
        isCustom: true,
        customPath: customIcon
      };
    }
    return this.getIconDataBySlot(slot);
  }

  // Update icon slot with custom icon
  async updateIconSlot(slot, iconPath, isCustom = true) {
    try {
      const slotNum = parseInt(slot);
      if (!this.isValidSlot(slotNum)) {
        return false;
      }

      if (isCustom) {
        this.customIcons.set(slotNum, iconPath);
        await this.saveCustomIcons(); // Persist to storage (Backend/React Native compatible)
        console.log(`✅ Updated custom icon for slot ${slotNum}: ${iconPath}`);
      } else {
        // Update default icon (modify the icons array)
        const iconData = this.icons.find(i => i.slot === slotNum);
        if (iconData) {
          iconData.icon = iconPath;
          console.log(`✅ Updated default icon for slot ${slotNum}: ${iconPath}`);
        }
      }

      return true;
    } catch (error) {
      console.error('❌ Error updating icon slot:', error);
      return false;
    }
  }

  // Reset icon slot to default
  async resetIconSlot(slot) {
    try {
      const slotNum = parseInt(slot);
      if (!this.isValidSlot(slotNum)) {
        return false;
      }

      // Remove custom icon if it exists
      if (this.customIcons.has(slotNum)) {
        this.customIcons.delete(slotNum);
        await this.saveCustomIcons(); // Persist to storage (Backend/React Native compatible)
        console.log(`🔄 Reset custom icon for slot ${slotNum} to default`);
      }

      return true;
    } catch (error) {
      console.error('❌ Error resetting icon slot:', error);
      return false;
    }
  }

  // Check if slot has custom icon
  hasCustomIcon(slot) {
    return this.customIcons.has(parseInt(slot));
  }

  // Get custom icon path for slot
  getCustomIconPath(slot) {
    return this.customIcons.get(parseInt(slot));
  }

  // Get all custom icons
  getAllCustomIcons() {
    const customIconsObj = {};
    for (const [slot, path] of this.customIcons.entries()) {
      customIconsObj[slot] = path;
    }
    return customIconsObj;
  }

  // Load custom icons (Backend/React Native compatible)
  async loadCustomIcons() {
    if (!isBackend) {
      // In React Native, custom icons would be loaded from AsyncStorage or other storage
      console.log('📁 Custom icons loading disabled for React Native compatibility');
      return;
    }
    
    try {
      // Ensure data directory exists
      const dataDir = path.dirname(this.customIconsFile);
      try {
        await fs.access(dataDir);
      } catch (error) {
        await fs.mkdir(dataDir, { recursive: true });
      }

      // Load custom icons file
      const data = await fs.readFile(this.customIconsFile, 'utf8');
      const customIconsData = JSON.parse(data);
      
      // Populate the Map
      this.customIcons.clear();
      for (const [slot, path] of Object.entries(customIconsData)) {
        this.customIcons.set(parseInt(slot), path);
      }
      
      console.log(`🎨 Loaded ${this.customIcons.size} custom icons from storage`);
    } catch (error) {
      if (error.code === 'ENOENT') {
        console.log('📁 Custom icons file not found, starting with empty custom icons');
      } else {
        console.error('❌ Error loading custom icons:', error);
      }
    }
  }

  // Save custom icons (Backend/React Native compatible)
  async saveCustomIcons() {
    if (!isBackend) {
      // In React Native, custom icons would be saved to AsyncStorage or other storage
      console.log('💾 Custom icons saving disabled for React Native compatibility');
      return;
    }
    
    try {
      const customIconsObj = this.getAllCustomIcons();
      await fs.writeFile(this.customIconsFile, JSON.stringify(customIconsObj, null, 2));
      console.log(`💾 Saved ${Object.keys(customIconsObj).length} custom icons to storage`);
    } catch (error) {
      console.error('❌ Error saving custom icons:', error);
    }
  }

  // Set custom icon for slot
  setCustomIcon(slot, iconPath) {
    this.customIcons.set(parseInt(slot), iconPath);
    this.saveCustomIcons();
  }

  // Remove custom icon for slot  
  removeCustomIcon(slot) {
    this.customIcons.delete(parseInt(slot));
    this.saveCustomIcons();
  }

  // Initialize default custom icons for assets/
  initializeDefaultCustomIcons() {
    // NO DEFAULT ICONS - fresh restart should have empty slots
    // User must manually assign icons to slots
    
    console.log('🎨 Icon slots initialized EMPTY - no default icons');
  }
}

module.exports = ColoursAndIconsService;