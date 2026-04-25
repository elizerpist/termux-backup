import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Keyboard,
} from 'react-native';
// StatusBar import removed to prevent edge-to-edge warnings
import { Ionicons } from '@expo/vector-icons';
import { CategoryCard } from './categorycard';
import { slideUpAnimation, slideDownAnimation, createSlideInterpolation } from './animations';
import NewApiService from './newApiService';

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
 * CategoryMenu component
 * Menu that appears when category button is pressed
 */
export const CategoryMenu = React.memo(({
  visible,
  line2Position,
  line5Position,
  onCancel,
  onSelectCategory,
  onAddNewCategory,
  onOpenIconManagement, // New: for icon management
  onDeleteCategory,
  onEditCategory, // New: for icon tap handling
  onCardPress,    // New: for card tap handling 
  onSwitchTab,    // New: callback to switch between income/expense tabs
  transactions = [],
  categories = [], // Add categories prop
  activeTransactionTab = 'main', // Add activeTransactionTab prop
  logboxTransactionType = null, // Override transaction type for logbox context
  title = 'Válassz kategóriát', // Add title prop for customization
  style = {},
  categoryMenuContext = 'main', // Add context prop to determine z-index
}) => {
  const slideAnimation = useRef(new Animated.Value(0)).current;
  const [isAnimating, setIsAnimating] = useState(false);
  const [categoryTransactionCounts, setCategoryTransactionCounts] = useState({});
  
  // Memoize transactions to prevent re-processing on every render
  const memoizedTransactions = useMemo(() => transactions, [transactions.length]);
  const memoizedCategories = useMemo(() => categories, [categories]);
  
  // Filter categories based on activeTransactionTab or logbox override (optimized)
  const filteredCategories = useMemo(() => {
    // Skip filtering if no categories available to prevent spam
    if (!memoizedCategories || !Array.isArray(memoizedCategories) || memoizedCategories.length === 0) {
      console.log('🔍 CategoryMenu: No categories available for filtering');
      return [];
    }
    
    // Use logbox override if provided, otherwise use activeTransactionTab
    const effectiveTab = logboxTransactionType || activeTransactionTab;
    
    // DEBUG: Log first few categories to see their structure
    console.log('🔍 CategoryMenu: First few raw categories:', memoizedCategories.slice(0, 3).map(c => ({ name: c.name, type: c.type, id: c.id })));
    
    // Filter categories by transaction tab type
    let filtered = [];
    if (effectiveTab === 'income') {
      filtered = memoizedCategories.filter(cat => cat.type === 'income');
    } else if (effectiveTab === 'expense') {
      filtered = memoizedCategories.filter(cat => cat.type === 'expense');
    } else {
      // For 'main' tab, show all categories
      filtered = memoizedCategories;
    }
    
    console.log(`🔍 CategoryMenu: Filtered ${filtered.length} categories for tab "${effectiveTab}" from ${memoizedCategories.length} total`);
    console.log('🔍 CategoryMenu: First few filtered categories:', filtered.slice(0, 3).map(c => ({ name: c.name, type: c.type })));
    
    return filtered;
  }, [memoizedCategories, activeTransactionTab, logboxTransactionType]);


  // Load transaction counts for all categories from backend
  useEffect(() => {
    const loadTransactionCounts = async () => {
      try {
        console.log('🔢 CategoryMenu: Loading transaction counts for categories...');
        
        // Get all transactions from backend
        const allTransactions = await NewApiService.getAllTransactionLogs();
        
        // Count transactions by category ID
        const counts = {};
        allTransactions.forEach(transaction => {
          const categoryId = transaction.transactionCategoryID;
          counts[categoryId] = (counts[categoryId] || 0) + 1;
        });
        
        console.log('✅ CategoryMenu: Transaction counts loaded:', counts);
        setCategoryTransactionCounts(counts);
      } catch (error) {
        console.error('❌ CategoryMenu: Failed to load transaction counts:', error);
        setCategoryTransactionCounts({});
      }
    };

    // Load counts when menu becomes visible
    if (visible) {
      loadTransactionCounts();
    }
  }, [visible]);
  
  useEffect(() => {
    if (visible) {
      // Dismiss keyboard when category menu opens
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
  
  // Only unmount when fully closed and not animating
  if (!visible && !isAnimating && slideAnimation._value === 0) return null;

  // Default values - align with SummaryPill top (286) and line5 bottom
  const defaultLine2Position = 286; // Same as SummaryPill top position
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine2Position = line2Position || defaultLine2Position;
  const actualLine5Position = line5Position || defaultLine5Position;
  
  // Removed excessive render logging for performance

  const headerBottomHeight = categoryMenuContext === 'repeatable' ? 160 : 54; // Full height header when repeatable (80px top + 40px bottom padding)
  
  // CONDITIONAL SIZING: When repeatable context, use full screen like OptionsMenu
  let menuStartPosition, menuEndPosition, menuHeight, slideTranslateY;
  
  if (categoryMenuContext === 'repeatable') {
    // Full screen mode like OptionsMenu - use smaller slide animation
    menuStartPosition = actualLine5Position; // Start from bottom
    menuEndPosition = -6; // Start 40px higher than OptionsMenu (34 - 40 = -6px from top)
    menuHeight = actualLine5Position - (-6); // Full height plus 40px extension upwards
    slideTranslateY = createSlideInterpolation(slideAnimation, 400); // Use fixed smaller height for smooth animation
  } else {
    // Normal mode - CategoryMenu should start from line5 and slide UP to line2
    menuStartPosition = actualLine5Position; // Start from bottom
    menuEndPosition = actualLine2Position;   // End at line2
    menuHeight = menuStartPosition - menuEndPosition; // Height from line5 to line2
    slideTranslateY = createSlideInterpolation(slideAnimation, menuHeight);
  }
  
  // UPDATED: 3-condition z-index system with Stage0 priority
  const dynamicZIndex = (() => {
    switch (categoryMenuContext) {
      case 'fab':
        return 50; // High above AddNewTransactionMenu (25) when triggered from FAB menu
      case 'repeatable':
        return 8600; // Above RepeatableOptionsMenu (8500) but below Stage0 card (1000)
      case 'logbox':
        return 21; // Slightly above main level
      case 'main':
      default:
        return 20; // Above CalendarMenu, below Stage0 card (50)
    }
  })();
  
  return (
    <>
      <Animated.View style={[
          styles.menuContainer,
          {
            top: menuEndPosition, // Position at line2 when visible (or 34 for repeatable)
            height: menuHeight,   // Height from line2 to line5 (or full screen for repeatable)
            transform: [{ translateY: slideTranslateY }], // Slide animation for all contexts
            zIndex: dynamicZIndex, // Dynamic z-index for overlay mode
            backgroundColor: theme.colors.white,
            borderTopLeftRadius: categoryMenuContext === 'repeatable' ? 0 : 30,
            borderTopRightRadius: categoryMenuContext === 'repeatable' ? 0 : 30,
            borderWidth: categoryMenuContext === 'repeatable' ? 0 : 1,
            borderColor: categoryMenuContext === 'repeatable' ? 'transparent' : theme.colors.gray200,
            pointerEvents: categoryMenuContext === 'repeatable' ? 'auto' : 'box-none', // Allow touch passthrough for non-repeatable
          },
          style
        ]}>
        {/* Menu Header - conditional styling based on context */}
        <View style={[
          styles.menuHeader, 
          { 
            height: headerBottomHeight,
            backgroundColor: theme.colors.white,
            paddingHorizontal: categoryMenuContext === 'repeatable' ? 20 : 0,
            paddingTop: categoryMenuContext === 'repeatable' ? 80 : 0,
            paddingBottom: categoryMenuContext === 'repeatable' ? 40 : 0
          }
        ]}>
          <View style={styles.headerInner}>
            {/* Back Arrow - Left Side */}
            <View style={[styles.backButtonWrapper, { marginLeft: 12, zIndex: 1001 }]}>
              <TouchableOpacity 
                style={[styles.backButtonContainer, { zIndex: 1001 }]} 
                onPress={onCancel}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="arrow-back" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            
            <Text style={[
              styles.menuHeaderText,
              {
                fontSize: categoryMenuContext === 'repeatable' ? 18 : 16,
                marginTop: categoryMenuContext === 'repeatable' ? 0 : -3
              }
            ]}>{title}</Text>
            
            {/* Add New Category Button - Right Side */}
            <View style={[styles.addButtonWrapper, { transform: [{ translateY: 0 }], marginRight: 12, zIndex: 1001 }]}>
              <TouchableOpacity 
                style={[styles.addButtonContainer, { zIndex: 1001 }]} 
                onPress={onAddNewCategory}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="add" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
          </View>
          
        </View>
      
      {/* Menu Content - Extended to bottom */}
      <View style={[
        styles.menuContent, 
        { 
          flex: 1, 
          marginTop: 0,
          backgroundColor: 'transparent'
        }
      ]}>
        {/* Fade overlay - only show when NOT in repeatable context */}
        {categoryMenuContext !== 'repeatable' && (
          <View style={styles.fadeOverlay}>
            <View style={styles.fadeBottom} />
            <View style={styles.fadeTop} />
          </View>
        )}
        <CategoryCard 
          onSelectCategory={onSelectCategory}
          onCancel={onCancel}
          categories={filteredCategories}
          transactions={memoizedTransactions}
          categoryTransactionCounts={categoryTransactionCounts}
          onDeleteCategory={onDeleteCategory}
          onEditCategory={onEditCategory}
          onCardPress={onCardPress}
          categoryMenuContext={categoryMenuContext} // Pass context to CategoryCard
        />
      </View>
      
      {/* Arrow Button - CENTERED AT BOTTOM - matches stage 0 size with double down arrows */}
      <View style={[styles.arrowButtonContainer, { elevation: 0 }]}>
        <TouchableOpacity
          style={[styles.arrowButton, { elevation: 0 }]}
          onPress={() => {
            console.log('🔽🔽 [CategoryMenu] Double arrow button pressed - closing menu');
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
      
    </Animated.View>
    </>
  );
});

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.white, // White background
    zIndex: 200, // Higher than Calendar Menu (15), below AddNew/Modify (250)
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
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
    marginTop: -3, // MOVED DOWN: -5 + 2 = -3px (text moved down by 2px)
  },
  
  // Add Button Wrapper
  addButtonWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  
  // Add Button Container
  addButtonContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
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
  
  // Menu Content Styles
  menuContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'stretch', // Allow full width
    position: 'relative',
  },
  
  // Fade overlay at top of content
  fadeOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    zIndex: 1000,
    pointerEvents: 'none',
  },
  
  // Bottom pixel - very transparent
  fadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  
  // Top pixel - medium transparent
  fadeTop: {
    position: 'absolute',
    bottom: 1,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
  },
  
  // Menu Bottom Styles
  menuBottom: {
    backgroundColor: theme.colors.primary, // Turquoise background
    borderTopLeftRadius: 30,     // Rounded top corners to match header
    borderTopRightRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',        // For child positioning
  },
  
  // Bottom Button Container
  bottomButtons: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Add Button Styles (matching FAB)
  addButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: theme.borderRadius.button,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  
  addButtonText: {
    color: theme.colors.white,
    fontSize: theme.typography.base.fontSize,
    fontWeight: '600',
    textAlign: 'center',
  },

  // Arrow Button Styles (matching stage0 button)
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
    backgroundColor: theme.colors.primary, // Same turquoise as stage0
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

export default CategoryMenu;