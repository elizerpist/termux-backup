import React, { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StyleSheet,
  Animated,
  PanResponder,
  Image,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SvgUri } from 'react-native-svg';
import { slideUpAnimation, slideDownAnimation, createSlideInterpolation } from './animations';
import { HapticFeedback } from './haptics';
import { SlotManager } from './SlotManager';
import { HardcodedIcons } from './HardcodedIcons';
import { IconPickerMenu } from './IconPickerMenu';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

// Slot-based color and icon data - loaded from SlotManager
let colorPalette = [];
let iconList = [];

// Load colors and icons from SlotManager
const loadColoursAndIcons = async () => {
  try {
    console.log('🎨 ModifyCategory: Loading colors and icons from SlotManager...');
    
    // IMPORTANT: Load fresh data from backend first
    await SlotManager.loadSlotConfigFromBackend();
    console.log('🎨 ModifyCategory: SlotManager refreshed from backend');
    
    // Load all colors from SlotManager (21 colors)
    const allColors = SlotManager.getAllColors();
    colorPalette = allColors.map(colorSlot => SlotManager.colorConfig[colorSlot]);
    console.log('🎨 ModifyCategory: Loaded colors from SlotManager:', colorPalette.length);
    
    // Load ALL icon slots (0-20), including empty ones
    const iconSlots = [];
    for (let slotNumber = 0; slotNumber <= 20; slotNumber++) {
      const slotData = SlotManager.getSlotDataByNumber(slotNumber);
      iconSlots.push({
        slot: slotNumber,
        iconId: slotData.iconId, // Will be 'br' for slot 0, null for empty slots
        isEmpty: slotData.iconId === null
      });
    }
    
    iconList = iconSlots.map(slot => slot.iconId);
    console.log('🎨 ModifyCategory: Loaded all icon slots (including empty):', iconSlots.length);
    
    // Format data for compatibility
    const colorsData = allColors.map((colorSlot, index) => ({
      slot: colorSlot,
      color: SlotManager.colorConfig[colorSlot]
    }));
    
    const iconsData = iconSlots;
    
    return { colors: colorsData, icons: iconsData };
  } catch (error) {
    console.error('❌ ModifyCategory: Failed to load colors and icons from SlotManager:', error);
    // Fallback - csak slot 0 aktív
    colorPalette = [SlotManager.colorConfig[4]]; // Green color for slot 0
    iconList = ['br']; // Only broccoli icon available
    return { colors: [{ slot: 0, color: SlotManager.colorConfig[4] }], icons: [{ slot: 0, iconId: 'br', isEmpty: false }] };
  }
};

export const ModifyCategoryMenu = forwardRef(({
  visible,
  onCancel,
  onSave,
  line2Position,
  line5Position,
  editingCategory,  // The category being edited
  categoryMenuContext = 'main', // Add context prop for dynamic z-index
  onIconLongPress, // Callback for icon long press (triggers IconPickerMenu)
  slotRefreshTrigger, // Trigger to refresh slot data when slots are updated
}, ref) => {
  const slideAnimation = useRef(new Animated.Value(0)).current;
  const swipeAnimation = useRef(new Animated.Value(0)).current;
  const [isAnimating, setIsAnimating] = useState(false);
  const [categoryName, setCategoryName] = useState('');
  const [selectedColorSlot, setSelectedColorSlot] = useState(0); // Track slot numbers
  const [selectedIconSlot, setSelectedIconSlot] = useState(0); // Track slot numbers
  const [selectedColor, setSelectedColor] = useState('#ef4444'); // Display value
  const [selectedIcon, setSelectedIcon] = useState('br'); // Display value - use HardcodedIcon
  const [pressedColorIndex, setPressedColorIndex] = useState(null);
  const [pressedIconIndex, setPressedIconIndex] = useState(null);
  const [currentView, setCurrentView] = useState('colors'); // 'colors' or 'icons'
  const [backendData, setBackendData] = useState({ colors: [], icons: [] }); // Store backend data
  const [isDataLoaded, setIsDataLoaded] = useState(false); // Track if backend data is loaded
  
  // IconPickerMenu state
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [iconPickerSlot, setIconPickerSlot] = useState(0);
  
  // Update form when editingCategory changes
  useEffect(() => {
    if (editingCategory && backendData.colors.length > 0 && backendData.icons.length > 0) {
      console.log('🔄 ModifyCategory: Initializing with editingCategory:', editingCategory);
      setCategoryName(editingCategory.name || '');
      
      // Set color slot and value
      if (editingCategory.colorSlot !== undefined) {
        setSelectedColorSlot(editingCategory.colorSlot);
        const colorData = backendData.colors.find(c => c.slot === editingCategory.colorSlot);
        setSelectedColor(colorData?.color || backendData.colors[0].color);
      } else {
        // Fallback for legacy categories without colorSlot
        const categoryColor = Array.isArray(editingCategory.color) 
          ? editingCategory.color[0] 
          : editingCategory.color;
        setSelectedColor(categoryColor || backendData.colors[0].color);
        setSelectedColorSlot(0);
      }
      
      // Set icon slot and value  
      if (editingCategory.iconSlot !== undefined) {
        setSelectedIconSlot(editingCategory.iconSlot);
        const iconData = backendData.icons.find(i => i.slot === editingCategory.iconSlot);
        const iconName = iconData?.iconId || backendData.icons[0]?.iconId;
        
        console.log('🎨 ModifyCategory: Setting selectedIcon from iconSlot', editingCategory.iconSlot, 'iconId:', iconName);
        // Only use HardcodedIcons in ModifyCategory menu
        setSelectedIcon(iconName || 'br'); // Use HardcodedIcons ID directly, fallback to broccoli
      } else {
        // Fallback for legacy categories without iconSlot - check the icon field
        const iconName = editingCategory.icon || backendData.icons[0]?.icon;
        
        // IMPORTANT: Remove any path prefixes or -outline suffixes from legacy data
        let cleanIconName = iconName;
        if (typeof cleanIconName === 'string') {
          // Remove asset path prefix
          if (cleanIconName.startsWith('./assets/')) {
            cleanIconName = cleanIconName.replace('./assets/', '').replace('.png', '');
          }
          // Remove -outline suffix if present
          if (cleanIconName.endsWith('-outline')) {
            cleanIconName = cleanIconName.replace('-outline', '');
          }
        }
        
        console.log('🎨 ModifyCategory: Setting selectedIcon from legacy icon field:', iconName, '→', cleanIconName);
        // Only use HardcodedIcons in ModifyCategory menu
        setSelectedIcon(cleanIconName || 'br'); // Use cleaned HardcodedIcons ID, fallback to broccoli
        setSelectedIconSlot(0);
      }
    }
  }, [editingCategory, backendData]);

  // Load backend data when component mounts or slots are updated
  useEffect(() => {
    const initializeData = async () => {
      console.log('🔄 ModifyCategory: Refreshing slot data due to slotRefreshTrigger:', slotRefreshTrigger);
      setIsDataLoaded(false); // Reset loading state
      const data = await loadColoursAndIcons();
      setBackendData(data);
      setIsDataLoaded(true); // Mark data as loaded
      console.log('🎨 ModifyCategory: Data loaded, icons available:', data.icons.filter(i => !i.isEmpty).length, 'of', data.icons.length);
      // Set initial values
      if (data.colors.length > 0) {
        setSelectedColor(data.colors[0].color);
        setSelectedColorSlot(0);
      }
      if (data.icons.length > 0) {
        const firstIcon = data.icons[0].iconId;
        // Handle custom icons (file://) vs HardcodedIcons vs Ionicons for initial selection
        if (firstIcon && firstIcon.startsWith && (firstIcon.startsWith('file://') || firstIcon.startsWith('logo-'))) {
          setSelectedIcon(firstIcon); // Keep custom icons unchanged
        } else if (firstIcon && HardcodedIcons.getAllIconIds().includes(firstIcon)) {
          setSelectedIcon(firstIcon); // Keep HardcodedIcons IDs unchanged
        } else {
          // Only use HardcodedIcons in ModifyCategory menu
          setSelectedIcon('br'); // Default to broccoli
        }
        setSelectedIconSlot(0);
      }
    };
    initializeData();
  }, [slotRefreshTrigger]); // Re-run when slots are updated

  React.useEffect(() => {
    if (visible) {
      setIsAnimating(true);
      // Centralized slide up animation
      slideUpAnimation(slideAnimation, 192).start(() => {
        setIsAnimating(false);
      });
    } else if (slideAnimation._value > 0) {
      setIsAnimating(true);
      // Centralized slide down animation
      slideDownAnimation(slideAnimation, 192).start(() => {
        setIsAnimating(false);
        // Reset form only after menu is fully closed
        setCategoryName('');
        // DO NOT reset color and icon selection - maintain user's choice
        setCurrentView('colors');
      });
    }
  }, [visible]);

  // IconPicker kezelő funkciók
  const handleIconSelect = async (iconId, slotNumber) => {
    console.log('🎯 IconPickerMenu selected:', iconId, 'for slot:', slotNumber);
    
    // Backend mentés (később implementáljuk a tényleges backend hívást)
    try {
      // Itt kellene a backend API hívás az ikon mentéséhez
      console.log('💾 Saving icon to backend:', { slotNumber, iconId });
      
      // Helyi SlotManager frissítés
      const currentColorSlot = SlotManager.getColorSlotForSlot(slotNumber) || 4; // default green
      await SlotManager.updateSlot(slotNumber, iconId, currentColorSlot);
      
      // UI frissítés
      setSelectedIconSlot(slotNumber);
      setSelectedIcon(iconId);
      
      // Backend data frissítése újratöltéssel (később optimalizálható)
      const refreshedData = await loadColoursAndIcons();
      setBackendData(refreshedData);
      
      // SlotManager frissítése a friss backend adatokkal
      SlotManager.updateSlotConfigFromBackend(refreshedData);
      
      console.log('✅ Icon successfully saved and UI updated');
    } catch (error) {
      console.error('❌ Failed to save icon:', error);
    }
  };

  // Expose handleSave to parent component via ref (must be before early return)
  useImperativeHandle(ref, () => ({
    save: handleSave
  }));

  // Only unmount when fully closed and not animating
  if (!visible && !isAnimating && slideAnimation._value === 0) return null;

  // Create PanResponder for swipe gesture between colors and icons
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only respond to horizontal swipes with higher threshold
      return Math.abs(gestureState.dx) > 30 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
    },
    onPanResponderMove: (evt, gestureState) => {
      // Real-time swipe animation with smoother calculation
      const swipeProgress = Math.max(-1, Math.min(1, gestureState.dx / 250));
      swipeAnimation.setValue(swipeProgress);
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Determine if we should switch views (infinite loop) with lower threshold for easier switching
      if (Math.abs(gestureState.dx) > 80) {
        if (gestureState.dx > 0) {
          // Swipe right: infinite loop (colors -> icons, icons -> colors)
          HapticFeedback.iconColorSwipe(); // Haptic feedback for view change
          setCurrentView(currentView === 'colors' ? 'icons' : 'colors');
          Animated.timing(swipeAnimation, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }).start();
        } else if (gestureState.dx < 0) {
          // Swipe left: infinite loop (colors -> icons, icons -> colors)
          HapticFeedback.iconColorSwipe(); // Haptic feedback for view change
          setCurrentView(currentView === 'colors' ? 'icons' : 'colors');
          Animated.timing(swipeAnimation, {
            toValue: 0,
            duration: 150,
            useNativeDriver: true,
          }).start();
        }
      } else {
        // Snap back to current view with faster animation
        Animated.timing(swipeAnimation, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }).start();
      }
    },
  });

  // EXTENDED: Use CategoryMenu top position for extended height (same as AddNewCategoryMenu)
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  const categoryMenuTopPosition = 286; // Same as CategoryMenu top position (actualLine2Position in categorymenu.js)
  
  const actualLine2Position = categoryMenuTopPosition; // CHANGED: Start from CategoryMenu top instead of line2Position
  const actualLine5Position = line5Position || defaultLine5Position;
  const headerBottomHeight = 50; // Same as categorymenu.js

  // Centralized slide interpolation - EXTENDED HEIGHT
  const menuHeight = actualLine5Position - actualLine2Position;
  const slideTranslateY = createSlideInterpolation(slideAnimation, menuHeight);

  // Dynamic z-index based on categoryMenuContext (matching CategoryMenu logic)
  const dynamicZIndex = (() => {
    switch (categoryMenuContext) {
      case 'fab':
        return 27; // Above CategoryMenu fab context (26)
      case 'repeatable':
        return 8700; // Above CategoryMenu repeatable context (8600)
      case 'logbox':
        return 22; // Above CategoryMenu logbox context (21)
      case 'main':
      default:
        return 250; // Above CategoryMenu main context (20), original static value
    }
  })();

  const handleSave = () => {
    // For editing, preserve the original category's type and ID
    onSave({
      id: editingCategory?.id,
      name: categoryName.trim() || 'Új kategória',
      colorSlot: selectedColorSlot, // Send slot number
      iconSlot: selectedIconSlot, // Send slot number
      color: selectedColor, // Keep for backward compatibility
      icon: selectedIcon, // Use HardcodedIcon ID directly
      type: editingCategory?.type || 'expense',
    });
    
    // Only reset category name, maintain user's color and icon selection
    setCategoryName('');
    // DO NOT reset color and icon selection - maintain user's choice
  };

  // Don't render if not visible
  if (!visible) return null;

  return (
    <>
    <Animated.View
      style={[
        styles.menuContainer,
        {
          top: actualLine2Position,
          height: menuHeight,
          transform: [{ translateY: slideTranslateY }],
          zIndex: dynamicZIndex,
        },
      ]}
    >
      {/* Header */}
      <View style={[styles.header, { height: headerBottomHeight }]}>
        <View style={styles.headerContent}>
          {/* Back Arrow - Left Side */}
          <TouchableOpacity 
            style={styles.backButton} 
            onPress={onCancel}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
          </TouchableOpacity>
          
          <Text style={styles.headerTitle}>
            Kategória módosítása
          </Text>
          
          {/* Spacer for centering */}
          <View style={styles.headerSpacer} />
        </View>
      </View>

      {/* Content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 30, // INCREASED: Same as AddNewCategoryMenu - 30px to move content up
          paddingBottom: 35, // Increased to accommodate shadow overflow
        }}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
      >
        {/* Name Input */}
        <View style={styles.inputGroup}>
          <Text style={styles.label}>Kategória neve</Text>
          <TextInput
            style={styles.input}
            placeholder="pl. Utazás, Hobbi..."
            value={categoryName}
            onChangeText={setCategoryName}
            placeholderTextColor={theme.colors.gray500}
          />
        </View>

        {/* Swipeable Color/Icon Selection */}
        <View style={styles.section}>
          <Text style={styles.label}>
            {currentView === 'colors' ? 'Válassz színt' : 'Válassz ikont'}
            <Text style={styles.swipeHint}> (swipe: váltás)</Text>
          </Text>
          <View 
            style={styles.swipeableContainer}
            {...panResponder.panHandlers}
          >
            <Animated.View 
              style={[
                styles.gridContainer,
                {
                  transform: [{
                    translateX: swipeAnimation.interpolate({
                      inputRange: [-1, 0, 1],
                      outputRange: [-50, 0, 50],
                    })
                  }]
                }
              ]}
            >
              {currentView === 'colors' ? (
                <View style={styles.grid}>
                  {backendData.colors.map((colorData, index) => (
                    <TouchableOpacity
                      key={colorData.slot}
                      style={[
                        styles.gridButton,
                        styles.colorButton,
                        selectedColorSlot === colorData.slot && styles.colorButtonSelected,
                      ]}
                      onPress={() => {
                        console.log('🎨 Color selected - Slot:', colorData.slot, 'Color:', colorData.color);
                        setSelectedColorSlot(colorData.slot); // Set slot number
                        setSelectedColor(colorData.color); // Set display color
                      }}
                      onPressIn={() => setPressedColorIndex(index)}
                      onPressOut={() => setPressedColorIndex(null)}
                      activeOpacity={1}
                    >
                      <View style={[styles.colorInner, { backgroundColor: colorData.color }]} />
                      {/* Semi-transparent white overlay for press state */}
                      {pressedColorIndex === index && (
                        <View style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          borderRadius: 25,
                          backgroundColor: 'rgba(255, 255, 255, 0.25)',
                        }} />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View style={styles.grid}>
                  {isDataLoaded ? backendData.icons.map((iconData, index) => (
                    <TouchableOpacity
                      key={iconData.slot}
                      style={[
                        styles.gridButton,
                        styles.iconButton,
                        selectedIconSlot === iconData.slot && styles.iconButtonSelected,
                        iconData.isEmpty && styles.iconButtonEmpty, // Add empty slot styling
                      ]}
                      onPress={() => {
                        console.log('🎯 Icon selected - Slot:', iconData.slot, 'IconId:', iconData.iconId, 'isEmpty:', iconData.isEmpty);
                        setSelectedIconSlot(iconData.slot); // Set slot number
                        
                        // For SlotManager, we use iconId directly (no -outline needed)
                        // Handle null iconId for empty slots
                        setSelectedIcon(iconData.iconId || 'br'); // Default to broccoli
                      }}
                      onLongPress={() => {
                        console.log('🖱️ Long press detected on icon slot:', iconData.slot, '- Opening IconPickerMenu');
                        HapticFeedback.categoryEdit(); // Haptic feedback for long press
                        setIconPickerSlot(iconData.slot);
                        setIconPickerVisible(true);
                      }}
                      delayLongPress={500} // 500ms for long press
                      onPressIn={() => setPressedIconIndex(index)}
                      onPressOut={() => setPressedIconIndex(null)}
                      activeOpacity={1}
                    >
                      {/* DEBUG - let's see what we're rendering */}
                      {(() => {
                        console.log('🎨 ModifyCategory - ALL icon render:', iconData.slot, iconData.iconId, 'isEmpty:', iconData.isEmpty);
                        return null; // This won't render anything
                      })()}
                      {/* Render icon using SlotManager or placeholder for empty slots */}
                      {iconData.isEmpty ? (
                        // Empty slot placeholder
                        <View style={styles.emptySlotPlaceholder}>
                          <Text style={styles.emptySlotText}>{iconData.slot}</Text>
                        </View>
                      ) : (
                        // Render icon using HardcodedIcons directly
                        iconData.iconId && HardcodedIcons.getAllIconIds().includes(iconData.iconId) ? (
                          (() => {
                            console.log('🎨 ModifyCategory rendering icon:', iconData.slot, iconData.iconId, 'isEmpty:', iconData.isEmpty);
                            return HardcodedIcons.getIcon(iconData.iconId, {
                              size: 44, // All icons same size as slot 0 (broccoli)
                              color: selectedIconSlot === iconData.slot ? '#FFFFFF' : '#6b7280', // White for highlighted, light gray for non-highlighted
                            });
                          })()
                        ) : (
                          <View style={styles.emptySlotPlaceholder}>
                            <Text style={styles.emptySlotText}>{iconData.slot}</Text>
                          </View>
                        )
                      )}
                      {/* Semi-transparent white overlay for press state */}
                      {pressedIconIndex === index && (
                        <View style={{
                          position: 'absolute',
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          borderRadius: 25,
                          backgroundColor: 'rgba(255, 255, 255, 0.25)',
                        }} />
                      )}
                    </TouchableOpacity>
                  )) : (
                    // Loading state - show placeholder until data is loaded
                    Array.from({ length: 21 }, (_, index) => (
                      <View 
                        key={index}
                        style={[
                          styles.gridButton,
                          styles.iconButton,
                          styles.iconButtonEmpty
                        ]}
                      >
                        <View style={styles.emptySlotPlaceholder}>
                          <Text style={styles.emptySlotText}>{index}</Text>
                        </View>
                      </View>
                    ))
                  )}
                </View>
              )}
            </Animated.View>
          </View>
        </View>

        {/* Preview */}
        <View style={styles.previewSection}>
          <Text style={styles.label}>Előnézet</Text>
          <View style={styles.previewContainer}>
            <View style={[styles.previewCircle, { backgroundColor: selectedColor }]}>
              {/* Render custom icons: SVG, Image, or Ionicons */}
              {(selectedIcon && selectedIcon.startsWith && (selectedIcon.startsWith('file://') || selectedIcon.startsWith('./assets/'))) ? (
                selectedIcon.toLowerCase().endsWith('.svg') ? (
                  <SvgUri
                    uri={selectedIcon}
                    width={44}
                    height={44}
                    preserveAspectRatio="xMidYMid meet"
                    onError={(error) => {
                      console.log('Preview SVG failed to load:', selectedIcon, error);
                    }}
                  />
                ) : (selectedIcon && selectedIcon.startsWith && selectedIcon.startsWith('./assets/')) ? (
                  <Image 
                    source={selectedIcon === './assets/broccoli.png' ? require('./assets/broccoli.png') : 
                            selectedIcon === './assets/hamburger.png' ? require('./assets/hamburger.png') :
                            selectedIcon === './assets/mushroom.png' ? require('./assets/mushroom.png') : 
                            { uri: selectedIcon }}
                    style={{
                      width: 44,
                      height: 44
                    }}
                  />
                ) : (
                  <Image 
                    source={{ uri: selectedIcon }}
                    style={{
                      width: 44,
                      height: 44
                    }}
                  />
                )
              ) : (
                // Only render HardcodedIcons in ModifyCategory menu
                HardcodedIcons.getIcon(selectedIcon || 'br', { size: 44, color: theme.colors.white })
              )}
            </View>
            <Text style={styles.previewName}>{categoryName || 'Kategória neve'}</Text>
          </View>
          
        </View>
      </ScrollView>
    </Animated.View>

    {/* IconPickerMenu overlay - MOVED OUTSIDE parent container */}
    <IconPickerMenu
      visible={iconPickerVisible}
      line2Position={286}
      line5Position={Dimensions.get('window').height - 80}
      currentSlot={iconPickerSlot}
      currentIconId={SlotManager.getIconIdForSlot(iconPickerSlot)}
      onSelectIcon={handleIconSelect}
      onCancel={() => setIconPickerVisible(false)}
    />
  </>);
});

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.white,
    zIndex: 1000000, // Above FAB (999999) and BottomNav (9999)
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },

  header: {
    backgroundColor: theme.colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },

  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 20,
    height: '100%',
  },

  headerTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    flex: 1,
    textAlign: 'center',
    marginTop: -5,
  },

  backButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },

  headerSpacer: {
    width: 32,
    height: 32,
  },



  inputGroup: {
    marginBottom: 40, // INCREASED: Same as AddNewCategoryMenu - 40px for more separation
    marginTop: -15, // MOVED UP: Same as AddNewCategoryMenu - -15px to move category name and input up
  },

  section: {
    marginBottom: 40, // INCREASED: Same as AddNewCategoryMenu - 40px for more separation
    marginTop: -3, // INCREASED: Same as AddNewCategoryMenu - -3px for more separation from previous section
  },

  label: {
    fontSize: 14,
    color: theme.colors.gray500,
    marginBottom: 10,
    fontWeight: '500',
  },

  swipeHint: {
    fontSize: 12,
    color: theme.colors.gray300,
    fontWeight: '400',
  },

  swipeableContainer: {
    overflow: 'hidden',
  },

  gridContainer: {
    flex: 1,
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
    paddingBottom: 10, // Extra padding to prevent shadow clipping
  },

  gridButton: {
    width: 48,
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },

  input: {
    backgroundColor: theme.colors.gray100,
    paddingHorizontal: 15,
    paddingVertical: 12,
    borderRadius: 25,
    fontSize: 16,
    color: theme.colors.gray800,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
  },

  colorButton: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },

  colorInner: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },

  colorButtonSelected: {
    borderWidth: 3,
    borderColor: theme.colors.primary,
  },

  iconButton: {
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },

  iconButtonSelected: {
    backgroundColor: '#06b6d4', // FAB color (primary turquoise)
    borderColor: '#06b6d4', // FAB color border
    borderWidth: 3, // Make border more prominent like color picker
    borderRadius: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },

  iconButtonEmpty: {
    backgroundColor: theme.colors.gray100,
    borderColor: theme.colors.gray300,
    borderStyle: 'solid', // Solid border for empty slots
  },

  emptySlotPlaceholder: {
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },

  emptySlotText: {
    fontSize: 10,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  previewSection: {
    marginBottom: 35, // INCREASED: Same as AddNewCategoryMenu - 35px for more separation
    marginTop: -8, // INCREASED: Same as AddNewCategoryMenu - -8px for more separation from previous section
  },

  previewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 70,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  previewCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },

  previewName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    flex: 1,
  },

  previewActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 25,
    gap: 10,
  },

  previewCancelButton: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 25,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    alignItems: 'center',
    minHeight: 52,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  previewCancelButtonText: {
    color: theme.colors.gray500,
    fontSize: 16,
    fontWeight: '600',
  },

  previewAddButton: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderRadius: 25,
    backgroundColor: theme.colors.primary,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    alignItems: 'center',
    minHeight: 52,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  previewAddButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
  },

  actions: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray200,
  },

  addButton: {
    backgroundColor: theme.colors.primary,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },

  addButtonDisabled: {
    backgroundColor: theme.colors.gray300,
    borderColor: theme.colors.gray300,
  },

  addButtonText: {
    fontSize: 18,
    color: theme.colors.white,
    fontWeight: '600',
  },
});

export default ModifyCategoryMenu;