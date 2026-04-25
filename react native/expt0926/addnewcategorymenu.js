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
} from 'react-native';
// StatusBar import removed to prevent edge-to-edge warnings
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
    console.log('🎨 AddNewCategory: Loading colors and icons from SlotManager...');
    
    // First, load slot mappings from backend API
    await SlotManager.loadSlotConfigFromBackend();
    
    // Load all colors from SlotManager (21 colors)
    const allColors = SlotManager.getAllColors();
    colorPalette = allColors.map(colorSlot => SlotManager.colorConfig[colorSlot]);
    console.log('🎨 AddNewCategory: Loaded colors from SlotManager:', colorPalette.length);
    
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
    console.log('🎨 AddNewCategory: Loaded all icon slots (including empty):', iconSlots.length);
    
    // Format data for compatibility
    const colorsData = allColors.map((colorSlot, index) => ({
      slot: colorSlot,
      color: SlotManager.colorConfig[colorSlot]
    }));
    
    const iconsData = iconSlots;
    
    return { colors: colorsData, icons: iconsData };
  } catch (error) {
    console.error('❌ AddNewCategory: Failed to load colors and icons from SlotManager:', error);
    // Fallback - csak slot 0 aktív
    colorPalette = [SlotManager.colorConfig[4]]; // Green color for slot 0
    iconList = ['br']; // Only broccoli icon available
    return { colors: [{ slot: 0, color: SlotManager.colorConfig[4] }], icons: [{ slot: 0, iconId: 'br', isEmpty: false }] };
  }
};

export const AddNewCategoryMenu = forwardRef(({
  visible,
  onCancel,
  onSave,
  line2Position,
  line5Position,
  title = 'Új kategória',
  activeTransactionTab = 'main',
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
  const [selectedIcon, setSelectedIcon] = useState('logo-google-playstore'); // Display value
  const [pressedColorIndex, setPressedColorIndex] = useState(null);
  const [pressedIconIndex, setPressedIconIndex] = useState(null);
  const [currentView, setCurrentView] = useState('colors'); // 'colors' or 'icons'
  const [backendData, setBackendData] = useState({ colors: [], icons: [] }); // Store backend data
  
  // IconPickerMenu states
  const [iconPickerVisible, setIconPickerVisible] = useState(false);
  const [currentLongPressSlot, setCurrentLongPressSlot] = useState(null);
  const [currentLongPressIconId, setCurrentLongPressIconId] = useState(null);

  // Load backend data when component mounts or slots are updated
  useEffect(() => {
    const initializeData = async () => {
      console.log('🔄 AddNewCategory: Refreshing slot data due to slotRefreshTrigger:', slotRefreshTrigger);
      const data = await loadColoursAndIcons();
      setBackendData(data);
      // Set initial values
      if (data.colors.length > 0) {
        setSelectedColor(data.colors[0].color);
        setSelectedColorSlot(0);
      }
      if (data.icons.length > 0) {
        // Find first non-empty icon slot (should be slot 0 with broccoli)
        const firstActiveIcon = data.icons.find(icon => icon.iconId !== null);
        if (firstActiveIcon) {
          setSelectedIcon(firstActiveIcon.iconId);
          setSelectedIconSlot(firstActiveIcon.slot);
        } else {
          // Fallback if no active icons
          setSelectedIcon(null);
          setSelectedIconSlot(0);
        }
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
      });
    }
  }, [visible]);

  // Save handler function
  const handleSave = () => {
    console.log('💾 AddNewCategory handleSave called');
    
    if (!categoryName || !categoryName.trim()) {
      console.log('❌ Category name is required');
      return;
    }

    // Prepare category data
    const categoryData = {
      name: categoryName.trim(),
      type: activeTransactionTab === 'income' ? 'bevétel' : 'kiadás',
      colorSlot: selectedColorSlot,
      iconSlot: selectedIconSlot
    };

    console.log('💾 Saving category:', categoryData);

    // Call parent's onSave function
    if (onSave) {
      onSave(categoryData);
    }

    // Only reset category name, keep user's color and icon selection
    setCategoryName('');
    // DO NOT reset color and icon selection - maintain user's choice for next category
  };

  // IconPickerMenu callback handlers
  const handleIconSelection = async (iconId, slotNumber) => {
    console.log('🎯 IconPickerMenu icon selected:', iconId, 'for slot:', slotNumber);
    
    try {
      // Update slot mapping via SlotManager (includes backend API call)
      const currentColorSlot = SlotManager.getColorSlotForSlot(slotNumber) || 4; // default green
      const success = await SlotManager.updateSlot(slotNumber, iconId, currentColorSlot);
      
      if (success) {
        console.log('✅ Slot mapping updated successfully');
        
        // Refresh the icon data by reloading from backend (includes SlotManager cache refresh)
        const updatedData = await loadColoursAndIcons();
        setBackendData(updatedData);
        
        // Update display if this slot is currently selected
        if (selectedIconSlot === slotNumber) {
          setSelectedIcon(iconId);
        }
        
        // Trigger parent refresh if callback provided
        if (slotRefreshTrigger) {
          slotRefreshTrigger();
        }
      } else {
        console.error('❌ Failed to update slot mapping');
      }
    } catch (error) {
      console.error('❌ Error updating slot:', error);
    }
  };

  const handleIconPickerCancel = () => {
    console.log('🚫 IconPickerMenu cancelled');
    setIconPickerVisible(false);
    setCurrentLongPressSlot(null);
    setCurrentLongPressIconId(null);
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

  // EXTENDED: Use CategoryMenu top position for extended height
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  const categoryMenuTopPosition = 286; // Same as CategoryMenu top position (actualLine2Position in categorymenu.js)
  
  const actualLine2Position = categoryMenuTopPosition; // CHANGED: Start from CategoryMenu top instead of line2Position + 20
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
        return 60; // Above CategoryMenu main context (20), original static value
    }
  })();


  // Don't render if not visible
  if (!visible) return null;

  return (
    <>
      {/* StatusBar removed to prevent edge-to-edge warnings */}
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
      {/* Header with back arrow */}
      <View style={[styles.header, { height: headerBottomHeight }]}>
        <View style={styles.headerContent}>
          <TouchableOpacity 
            style={styles.backButton}
            onPress={onCancel}
            activeOpacity={0.7}
          >
            <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {activeTransactionTab === 'income' ? 'Új bevételi kategória' : 'Új kiadási kategória'}
          </Text>
          <View style={styles.headerPlaceholder} />
        </View>
      </View>

      {/* Content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 30, // MOVED UP: 40 - 10 = 30px to move entire content up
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
                  {backendData.icons.map((iconData, index) => (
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
                        console.log('🖱️ Long press detected on icon slot:', iconData.slot, 'Opening IconPickerMenu');
                        HapticFeedback.categoryEdit(); // Haptic feedback for long press
                        
                        // Store current slot info and open IconPickerMenu
                        setCurrentLongPressSlot(iconData.slot);
                        setCurrentLongPressIconId(iconData.iconId);
                        setIconPickerVisible(true);
                        
                        // Call parent callback if provided
                        if (onIconLongPress) {
                          onIconLongPress(iconData.slot, iconData.iconId);
                        }
                      }}
                      delayLongPress={500} // 500ms for long press
                      onPressIn={() => setPressedIconIndex(index)}
                      onPressOut={() => setPressedIconIndex(null)}
                      activeOpacity={1}
                    >
                      {/* Render icon using SlotManager or placeholder for empty slots */}
                      {iconData.isEmpty ? (
                        // Empty slot placeholder
                        <View style={styles.emptySlotPlaceholder}>
                          <Text style={styles.emptySlotText}>{iconData.slot}</Text>
                        </View>
                      ) : (
                        // Render icon using HardcodedIcons directly
                        iconData.iconId && HardcodedIcons.getAllIconIds().includes(iconData.iconId) ? (
                          HardcodedIcons.getIcon(iconData.iconId, {
                            size: 44, // All icons same size as slot 0 (broccoli)
                            color: selectedIconSlot === iconData.slot ? '#FFFFFF' : '#6b7280', // White for highlighted, light gray for non-highlighted
                          })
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
                  ))}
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
              {/* Render icon using SlotManager for consistency */}
              {SlotManager.getIconForSlot(selectedIconSlot, {
                size: 44, // All icons same size as slot 0 (broccoli)
                color: theme.colors.white, // Preview-ban mindig fehér
              })}
            </View>
            <Text style={styles.previewName}>{categoryName || 'Kategória neve'}</Text>
          </View>
          
          {/* FAB save button will be handled outside this component */}
        </View>
      </ScrollView>
    </Animated.View>

    {/* IconPickerMenu - triggered by long press on icon slots */}
    <IconPickerMenu
      visible={iconPickerVisible}
      line2Position={actualLine2Position}
      line5Position={actualLine5Position}
      currentSlot={currentLongPressSlot}
      currentIconId={currentLongPressIconId}
      onSelectIcon={handleIconSelection}
      onCancel={handleIconPickerCancel}
    />
    </>
  );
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

  inputGroup: {
    marginBottom: 20,
  },

  input: {
    backgroundColor: theme.colors.white,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: theme.colors.gray800,
    marginTop: 8,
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
    padding: 8,
    marginLeft: -8,
  },

  headerPlaceholder: {
    width: 40, // Same width as back button to center title
  },



  inputGroup: {
    marginBottom: 40, // INCREASED: 35 + 5 = 40px for more separation
    marginTop: -15, // MOVED UP: -5 - 10 = -15px to move category name and input up
  },

  section: {
    marginBottom: 40, // INCREASED: 35 + 5 = 40px for more separation
    marginTop: -3, // INCREASED: -8 + 5 = -3px for more separation from previous section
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
    marginBottom: 35, // INCREASED: 30 + 5 = 35px for more separation
    marginTop: -8, // INCREASED: -13 + 5 = -8px for more separation from previous section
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

export default AddNewCategoryMenu;