// Import real HardcodedIcons for React Native environment
import { HardcodedIcons } from './HardcodedIcons';

// SlotManager - Backend rendszerező fájl, amely kezeli melyik sloton milyen szín és ikon van
// Ez NEM menu komponens, hanem logikai backend
export const SlotManager = {
  
  // Slot konfiguráció: most már teljesen dinamikus, backend adatokból töltődik
  // Nincs hardcoded konfiguráció
  slotConfig: {},

  // Szín konfiguráció: 21 szín slot (0-20)
  colorConfig: {
    0: '#ef4444',  // red-500
    1: '#f97316',  // orange-500
    2: '#eab308',  // yellow-500
    3: '#84cc16',  // lime-500
    4: '#22c55e',  // green-500
    5: '#10b981',  // emerald-500
    6: '#06b6d4',  // cyan-500
    7: '#0ea5e9',  // blue-500
    8: '#3b82f6',  // blue-600
    9: '#6366f1',  // indigo-500
    10: '#8b5cf6', // violet-500
    11: '#a855f7', // purple-500
    12: '#d946ef', // fuchsia-500
    13: '#ec4899', // pink-500
    14: '#f43f5e', // rose-500
    15: '#6b7280', // gray-500
    16: '#374151', // gray-700
    17: '#1f2937', // gray-800
    18: '#064e3b', // emerald-900
    19: '#7c2d12', // orange-900
    20: '#4c1d95', // violet-900
  },

  // Slot alapján ikon component lekérése 
  getIconForSlot: (slotNumber, props = {}) => {
    const slotData = SlotManager.slotConfig[slotNumber];
    if (!slotData) return null;
    
    return HardcodedIcons.getIcon(slotData.iconId, props);
  },

  // Slot alapján szín lekérése
  getColorForSlot: (slotNumber) => {
    const slotData = SlotManager.slotConfig[slotNumber];
    if (!slotData) return '#64748b'; // default gray
    
    return SlotManager.colorConfig[slotData.colorSlot];
  },

  // Slot alapján ikon ID lekérése
  getIconIdForSlot: (slotNumber) => {
    const slotData = SlotManager.slotConfig[slotNumber];
    return slotData ? slotData.iconId : null;
  },

  // Slot alapján color slot ID lekérése
  getColorSlotForSlot: (slotNumber) => {
    const slotData = SlotManager.slotConfig[slotNumber];
    return slotData ? slotData.colorSlot : null;
  },

  // Slot konfigurációjának módosítása (most már backend-be is menti)
  updateSlot: async (slotNumber, iconId, colorSlot, backendSaveFunction = null) => {
    if (slotNumber >= 0 && slotNumber <= 20) {
      // 🎯 ÚJ: Ikon egyediség ellenőrzése
      if (iconId && SlotManager.isIconUsed(iconId, slotNumber)) {
        console.warn('⚠️ Icon already used in another slot:', iconId);
        return false; // Icon already used, reject update
      }
      
      // Helyi frissítés
      SlotManager.slotConfig[slotNumber] = { iconId, colorSlot };
      console.log('🎯 Slot updated locally:', slotNumber, iconId, colorSlot);
      
      // Backend mentés - használjuk az új backend API-t
      try {
        const response = await fetch('http://localhost:3001/slot-mappings/' + slotNumber, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ iconId, colorSlot })
        });
        
        if (!response.ok) {
          throw new Error('Backend save failed: ' + response.statusText);
        }
        
        const result = await response.json();
        console.log('✅ Slot saved to backend via API:', result);
      } catch (error) {
        console.error('❌ Failed to save slot to backend:', error);
        // Rollback helyi változtatás hiba esetén
        delete SlotManager.slotConfig[slotNumber];
        return false;
      }
      
      return true;
    }
    return false;
  },

  // Slot alapján teljes konfiguráció lekérése
  getSlotConfig: (slotNumber) => {
    return SlotManager.slotConfig[slotNumber] || null;
  },

  // Összes elérhető slot lekérése (csak aktív slotok)
  getAllSlots: () => {
    return Object.keys(SlotManager.slotConfig).map(Number);
  },

  // Összes elérhető szín lekérése
  getAllColors: () => {
    return Object.keys(SlotManager.colorConfig).map(Number);
  },

  // Összes elérhető ikon ID lekérése (HardcodedIcons-ból)
  getAllIconIds: () => {
    return HardcodedIcons.getAllIconIds();
  },

  // 🎯 ÚJ: Már használt ikonok lekérése (egyediség biztosításához)
  getUsedIconIds: () => {
    const usedIcons = new Set();
    Object.values(SlotManager.slotConfig).forEach(slotData => {
      if (slotData && slotData.iconId) {
        usedIcons.add(slotData.iconId);
      }
    });
    return Array.from(usedIcons);
  },

  // 🎯 ÚJ: Elérhető (még nem használt) ikonok lekérése
  getAvailableIconIds: (excludeCurrentSlot = null) => {
    const allIcons = HardcodedIcons.getAllIconIds();
    const usedIcons = new Set();
    
    // Összes használt ikon összegyűjtése (kivéve a jelenlegi slot-ot)
    Object.entries(SlotManager.slotConfig).forEach(([slotNumber, slotData]) => {
      if (slotData && slotData.iconId && parseInt(slotNumber) !== excludeCurrentSlot) {
        usedIcons.add(slotData.iconId);
      }
    });
    
    // Csak a még nem használt ikonok visszaadása
    const availableIcons = allIcons.filter(iconId => !usedIcons.has(iconId));
    console.log('🎯 SlotManager getAvailableIconIds:', {
      totalIcons: allIcons.length,
      usedIcons: usedIcons.size,
      availableIcons: availableIcons.length,
      excludeCurrentSlot
    });
    
    return availableIcons;
  },

  // 🎯 ÚJ: Ikon elfoglaltság ellenőrzése
  isIconUsed: (iconId, excludeSlot = null) => {
    return Object.entries(SlotManager.slotConfig).some(([slotNumber, slotData]) => {
      return slotData && 
             slotData.iconId === iconId && 
             parseInt(slotNumber) !== excludeSlot;
    });
  },

  // 🔄 Backend adatok alapján SlotConfig frissítése (új API-val)
  loadSlotConfigFromBackend: async () => {
    try {
      console.log('🔄 Loading slot mappings from backend API...');
      const response = await fetch('http://localhost:3001/slot-mappings');
      
      if (!response.ok) {
        throw new Error('Failed to load slot mappings: ' + response.statusText);
      }
      
      const data = await response.json();
      
      // Üres slotConfig kezdéshez
      SlotManager.slotConfig = {};
      
      // Backend mappings betöltése
      if (data.success && data.slotMappings && typeof data.slotMappings === 'object' && data.slotMappings !== null) {
        Object.entries(data.slotMappings).forEach(([slotNumber, mapping]) => {
          if (mapping && mapping.iconId) {
            SlotManager.slotConfig[parseInt(slotNumber)] = {
              iconId: mapping.iconId,
              colorSlot: mapping.colorSlot || 4 // default green
            };
          }
        });
      }
      
      console.log('🔄 SlotManager loaded from backend API:', Object.keys(SlotManager.slotConfig).length, 'active slots');
      return true;
    } catch (error) {
      console.error('❌ Failed to load slot mappings from backend:', error);
      SlotManager.slotConfig = {}; // fallback to empty
      return false;
    }
  },

  // 🔄 Backend adatok alapján SlotConfig frissítése (legacy method for compatibility)
  updateSlotConfigFromBackend: (backendData) => {
    // Üres slotConfig kezdéshez
    SlotManager.slotConfig = {};
    
    if (backendData && backendData.icons) {
      backendData.icons.forEach(iconData => {
        if (!iconData.isEmpty && iconData.iconId) {
          SlotManager.slotConfig[iconData.slot] = {
            iconId: iconData.iconId,
            colorSlot: iconData.colorSlot || 4 // default green
          };
        }
      });
    }
    
    console.log('🔄 SlotManager updated from backend data (legacy):', Object.keys(SlotManager.slotConfig).length, 'active slots');
  },

  // ===========================================
  // 🎯 KÖZPONTI SZÍNEZŐ ENDPOINT 1: getAllSlotData
  // ===========================================
  // Az összes AKTÍV slot adatainak lekérése (slotNumber, color, iconId)
  getAllSlotData: () => {
    const allSlotData = {};
    
    // Csak az aktív slotokat dolgozzuk fel
    Object.keys(SlotManager.slotConfig).forEach(slotNumber => {
      const slotConfig = SlotManager.slotConfig[slotNumber];
      if (slotConfig) {
        allSlotData[slotNumber] = {
          slotNumber: parseInt(slotNumber),
          color: SlotManager.colorConfig[slotConfig.colorSlot],
          iconId: slotConfig.iconId,
          colorSlot: slotConfig.colorSlot
        };
      }
    });
    
    console.log('🎨 SlotManager getAllSlotData called, returning', Object.keys(allSlotData).length, 'active slots');
    return allSlotData;
  },

  // ===========================================
  // 🎯 KÖZPONTI SZÍNEZŐ ENDPOINT 2: getSlotDataByNumber
  // ===========================================
  // Egy konkrét slot adatainak lekérése slotNumber alapján
  getSlotDataByNumber: (slotNumber) => {
    const slotConfig = SlotManager.slotConfig[slotNumber];
    
    if (!slotConfig) {
      // Üres slot - visszaadjuk null iconId-val
      return {
        slotNumber: slotNumber,
        color: SlotManager.colorConfig[4], // default green color
        iconId: null, // nincs ikon
        colorSlot: 4 // default green slot
      };
    }
    
    const slotData = {
      slotNumber: slotNumber,
      color: SlotManager.colorConfig[slotConfig.colorSlot],
      iconId: slotConfig.iconId,
      colorSlot: slotConfig.colorSlot
    };
    
    console.log('🎨 SlotManager getSlotDataByNumber called for slot', slotNumber, '→', slotData);
    return slotData;
  },

  // ===========================================
  // 🎯 KATEGORIKUS SZÍNEZŐ ENDPOINT 3: getCategoryColorBySlot
  // ===========================================
  // Kategória colorSlot alapján szín lekérése
  getCategoryColorBySlot: (colorSlot) => {
    return SlotManager.colorConfig[colorSlot] || SlotManager.colorConfig[4]; // default green
  },

  // ===========================================
  // 🎯 KATEGORIKUS SZÍNEZŐ ENDPOINT 4: getCategoryIconBySlot
  // ===========================================
  // Kategória iconSlot alapján ikon lekérése
  getCategoryIconBySlot: (iconSlot, props = {}) => {
    if (iconSlot === null || iconSlot === undefined) {
      return null; // nincs ikon
    }
    
    const slotConfig = SlotManager.slotConfig[iconSlot];
    if (!slotConfig || !slotConfig.iconId) {
      return null; // üres slot vagy nincs ikon
    }
    
    return HardcodedIcons.getIcon(slotConfig.iconId, props);
  },

  // ===========================================
  // 🎯 KATEGORIKUS SZÍNEZŐ ENDPOINT 5: getCategoryIconIdBySlot
  // ===========================================
  // Kategória iconSlot alapján ikon ID lekérése
  getCategoryIconIdBySlot: (iconSlot) => {
    if (iconSlot === null || iconSlot === undefined) {
      return null; // nincs ikon
    }
    
    const slotConfig = SlotManager.slotConfig[iconSlot];
    return (slotConfig && slotConfig.iconId) ? slotConfig.iconId : null;
  }
};

export default SlotManager;