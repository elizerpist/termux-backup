import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { slideUpAnimation, slideDownAnimation, createSlideInterpolation } from './animations';
import { HardcodedIcons } from './HardcodedIcons';
import { SlotManager } from './SlotManager';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray500: '#64748b',        // Secondary text
    gray800: '#1e293b',        // Primary text
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
  },
  typography: {
    base: {
      fontSize: 14,
      lineHeight: 20,
    },
  },
  borderRadius: {
    button: 25,              // Pill-shaped border radius
  },
};

/**
 * IconPickerMenu component
 * Triggered by long tap on icon slots in category modification or add new transaction menus
 * Overlays other menus at the same position and size
 */
export const IconPickerMenu = React.memo(({
  visible,
  line2Position,
  line5Position,
  currentSlot = 0,
  currentIconId = null,
  onSelectIcon,
  onCancel,
  style,
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [isAnimating, setIsAnimating] = useState(false);
  const [selectedIconId, setSelectedIconId] = useState(currentIconId);

  // 🎯 ÚJ: Get only available (unused) icons, excluding current slot
  const availableIconIds = SlotManager.getAvailableIconIds(currentSlot);
  
  // If current slot has an icon, add it to the list so it can be reselected
  const currentSlotIcon = SlotManager.getIconIdForSlot(currentSlot);
  const iconList = currentSlotIcon && !availableIconIds.includes(currentSlotIcon) 
    ? [currentSlotIcon, ...availableIconIds] 
    : availableIconIds;

  useEffect(() => {
    if (visible) {
      // Dismiss keyboard when icon picker opens
      Keyboard.dismiss();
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

  // Update selected icon when currentIconId changes
  useEffect(() => {
    setSelectedIconId(currentIconId);
  }, [currentIconId]);

  // Only unmount when fully closed and not animating
  if (!visible && !isAnimating && slideAnimation._value === 0) return null;

  // Default values - align with other menus
  const defaultLine2Position = 286; // Same as SummaryPill top position
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine2Position = line2Position || defaultLine2Position;
  const actualLine5Position = line5Position || defaultLine5Position;

  const headerBottomHeight = 54; // Header height matching other menus
  
  // IconPickerMenu should start from line5 and slide UP to line2 (same as other menus)
  const menuStartPosition = actualLine5Position; // Start from bottom
  const menuEndPosition = actualLine2Position;   // End at line2
  
  const menuHeight = menuStartPosition - menuEndPosition; // Height from line5 to line2
  
  // Centralized slide interpolation
  const slideTranslateY = createSlideInterpolation(slideAnimation, menuHeight);

  // Handle icon tap (only highlight, don't select)
  const handleIconTap = (iconId) => {
    console.log('🎯 IconPickerMenu: Icon tapped (highlighted):', iconId, 'for slot:', currentSlot);
    setSelectedIconId(iconId);
    // Don't call onSelectIcon here - only highlight
  };

  // Handle confirm selection
  const handleConfirm = () => {
    console.log('✅ IconPickerMenu: Confirming selection:', selectedIconId, 'for slot:', currentSlot);
    if (selectedIconId && onSelectIcon) {
      onSelectIcon(selectedIconId, currentSlot);
    }
    if (onCancel) {
      onCancel(); // Close the menu
    }
  };

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: menuEndPosition, // Position at line2 when visible
          height: menuHeight,   // Height from line2 to line5
          transform: [{ translateY: slideTranslateY }], // Slide from bottom
          zIndex: 9000, // Very high z-index to overlay over other menus
        },
        style
      ]}>
      {/* Menu Header */}
      <View style={[styles.menuHeader, { height: headerBottomHeight }]}>
        <View style={styles.headerInner}>
          {/* Back button */}
          <View style={styles.backButtonWrapper}>
            <TouchableOpacity
              style={styles.backButtonContainer}
              onPress={() => {
                console.log('⬅️ IconPickerMenu: Back button pressed - closing menu');
                if (onCancel) {
                  onCancel();
                }
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="arrow-back" size={18} color={theme.colors.gray500} />
            </TouchableOpacity>
          </View>

          {/* Header Title */}
          <Text style={styles.menuHeaderText}>
            Ikon választás (Slot {currentSlot}) - {iconList.length} elérhető
          </Text>

          {/* Empty placeholder to keep title centered */}
          <View style={styles.headerPlaceholder} />
        </View>
      </View>

      {/* Menu Content - Icon Grid */}
      <View style={styles.menuContent}>
        <ScrollView 
          style={styles.scrollContainer}
          contentContainerStyle={styles.iconGrid}
          showsVerticalScrollIndicator={false}
        >
          {iconList.map((iconId) => {
            const isSelected = selectedIconId === iconId;
            const currentColor = SlotManager.getColorForSlot(currentSlot);
            
            return (
              <TouchableOpacity
                key={iconId}
                style={[
                  styles.iconSlot,
                  isSelected && styles.iconSlotSelected,
                  { borderColor: isSelected ? theme.colors.primary : theme.colors.gray200 }
                ]}
                onPress={() => handleIconTap(iconId)}
                activeOpacity={0.7}
              >
                {HardcodedIcons.getIcon(iconId, { 
                  size: 44, // Same size as slots: all icons 44px
                  color: isSelected ? '#FFFFFF' : '#6b7280' // White for selected, light gray for non-selected
                })}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Menu Bottom */}
      <View style={styles.menuBottom}>
        <View style={styles.bottomButtons}>
          <TouchableOpacity
            style={styles.selectButton}
            onPress={handleConfirm}
            activeOpacity={0.8}
          >
            <Text style={styles.selectButtonText}>
              Ikon kiválasztása
            </Text>
          </TouchableOpacity>
        </View>

        {/* Arrow Button to close menu */}
        <View style={styles.arrowButtonContainer}>
          <TouchableOpacity
            style={styles.arrowButton}
            onPress={() => {
              console.log('🔽🔽 [IconPickerMenu] Double arrow button pressed - closing menu');
              if (onCancel) {
                onCancel();
              }
            }}
            activeOpacity={0.7}
          >
            <View style={styles.doubleArrowContainer}>
              <Ionicons 
                name="chevron-down"
                size={10} 
                color={theme.colors.white}
                style={{ marginBottom: -2 }}
              />
              <Ionicons 
                name="chevron-down"
                size={10} 
                color={theme.colors.white}
                style={{ marginTop: -2 }}
              />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </Animated.View>
  );
}, (prevProps, nextProps) => {
  // Only re-render if these specific props change
  return (
    prevProps.visible === nextProps.visible &&
    prevProps.line2Position === nextProps.line2Position &&
    prevProps.line5Position === nextProps.line5Position &&
    prevProps.currentSlot === nextProps.currentSlot &&
    prevProps.currentIconId === nextProps.currentIconId &&
    JSON.stringify(prevProps.style) === JSON.stringify(nextProps.style) &&
    prevProps.onSelectIcon === nextProps.onSelectIcon &&
    prevProps.onCancel === nextProps.onCancel
  );
});

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.white, // White background
    zIndex: 9000, // Very high z-index to overlay over other menus
    borderTopLeftRadius: 30,     // Match header radius
    borderTopRightRadius: 30,    // Match header radius
    borderWidth: 1,              // Full border
    borderColor: theme.colors.gray200, // Grey border color
    borderBottomWidth: 0,        // No bottom border
    overflow: 'visible',         // Allow button to extend outside
    elevation: 0,                // No elevation to prevent override
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 30,     // Header card matching radius
    borderTopRightRadius: 30,    // Header card matching radius
    minHeight: 54,               // Minimum height instead of fixed height
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
    marginTop: -3, // Match other menus
  },
  
  // Back Button Wrapper
  backButtonWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  
  // Back Button Container
  backButtonContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  
  // Confirm Button Wrapper
  confirmButtonWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  
  // Header Placeholder to center title
  headerPlaceholder: {
    width: 32, // Same width as back button to center title
    height: 32,
  },
  
  // Menu Content Styles
  menuContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },

  scrollContainer: {
    flex: 1,
  },

  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start', // Left align to prevent space-between gaps
    paddingHorizontal: 10,
    paddingBottom: 20,
  },

  iconSlot: {
    width: '16%', // 5 icons per row: 16% x 5 + 4% x 4 margins = 96%
    aspectRatio: 1, // Keep circular shape
    marginRight: '4%', // Add consistent spacing between icons
    borderRadius: 24, // Circular like slots
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    backgroundColor: theme.colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },

  iconSlotSelected: {
    backgroundColor: '#06b6d4', // FAB color (primary turquoise)
    borderColor: '#06b6d4', // FAB color border
    borderWidth: 3, // Make border more prominent
    borderRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 3,
  },

  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },

  iconLabel: {
    fontSize: 10,
    fontWeight: '500',
    textAlign: 'center',
  },
  
  // Menu Bottom Styles
  menuBottom: {
    backgroundColor: theme.colors.primary, // Turquoise background
    borderTopLeftRadius: 30,     // Rounded top corners to match header
    borderTopRightRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',        // For child positioning
    paddingVertical: 16,
  },
  
  // Bottom Button Container
  bottomButtons: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Select Button Styles (matching FAB)
  selectButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: theme.borderRadius.button,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  
  selectButtonText: {
    color: theme.colors.white,
    fontSize: theme.typography.base.fontSize,
    fontWeight: '600',
    textAlign: 'center',
  },

  // Arrow Button Styles (matching other menus)
  arrowButtonContainer: {
    position: 'absolute',
    bottom: -15, // Positioned to overlap bottom of menu
    left: '50%',
    marginLeft: -15, // Half of width (30/2) to center
    width: 30,
    height: 30,
    zIndex: 100, // Above menu content
  },

  arrowButton: {
    width: 30,
    height: 30,
    backgroundColor: theme.colors.primary, // Same turquoise
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 0, // No shadow
  },

  doubleArrowContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    height: 20,
  },
});

export default IconPickerMenu;