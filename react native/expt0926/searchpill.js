import React, { useState, forwardRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SlotManager } from './SlotManager';

// Theme colors and spacing (matching ExpenseTracker design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color matching SummaryCard
    gray300: '#cbd5e1',
    gray400: '#94a3b8',        // Icon and placeholder color
    gray500: '#64748b',
    gray800: '#1e293b',        // Text color
    error: '#dc2626',          // Red for expense categories
    success: '#16a34a',        // Green for income categories
  },
  spacing: {
    xs: 4,
    sm: 8,
    base: 16,
    md: 12,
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
 * SearchInput component (from ExpenseTracker Input.js)
 * Search input with pill-shaped design and consistent styling
 */
export const SearchInput = forwardRef(({
  value,
  onChangeText,
  placeholder = "Keresés...",
  icon = "search-outline",
  onIconPress,
  autoFocus = false,
  style = {},
  disabled = false,
  hasFilters = false, // New prop to detect if filters are present
  ...props
}, ref) => {
  const [focused, setFocused] = useState(false);
  const [manuallyActivated, setManuallyActivated] = useState(false);
  
  // Icon color based on state (from Input.js)
  const getIconColor = () => {
    if (disabled) return theme.colors.gray300;
    // For search inputs, always use grey color even when focused
    return theme.colors.gray400;
  };
  
  // Text color based on state
  const getTextColor = () => {
    if (disabled) return theme.colors.gray400;
    return theme.colors.gray800;
  };
  
  const renderIcon = () => {
    if (!icon) return null;
    
    const iconElement = (
      <Ionicons
        name={icon}
        size={16}
        color={getIconColor()}
      />
    );
    
    if (onIconPress) {
      return (
        <TouchableOpacity
          onPress={onIconPress}
          style={styles.iconButton}
          disabled={disabled}
        >
          {iconElement}
        </TouchableOpacity>
      );
    }
    
    return (
      <View style={styles.iconContainer}>
        {iconElement}
      </View>
    );
  };
  
  const handleInputPress = () => {
    if (!disabled && ref?.current) {
      setManuallyActivated(true);
      ref.current.focus();
    }
  };

  return (
    <View style={[styles.searchContainer, style]}>
      <View style={styles.inputContainer}>
        {renderIcon()}
        
        <View style={styles.inputWrapper}>
          {!hasFilters ? (
            <TouchableWithoutFeedback onPress={handleInputPress}>
              <View style={styles.inputTouchArea}>
                <TextInput
                  ref={ref}
                  style={[
                    styles.input,
                    { color: getTextColor() },
                  ]}
                  placeholder={placeholder}
                  placeholderTextColor={disabled ? theme.colors.gray300 : theme.colors.gray400}
                  value={value}
                  onChangeText={onChangeText}
                  onFocus={() => {
                    setFocused(true);
                    setManuallyActivated(true);
                  }}
                  onBlur={() => setFocused(false)}
                  editable={!disabled}
                  autoFocus={false}
                  {...props}
                />
              </View>
            </TouchableWithoutFeedback>
          ) : (
            <View style={styles.inputTouchArea}>
              <TextInput
                ref={ref}
                style={[
                  styles.input,
                  { color: getTextColor() },
                ]}
                placeholder={placeholder}
                placeholderTextColor={disabled ? theme.colors.gray300 : theme.colors.gray400}
                value={value}
                onChangeText={onChangeText}
                onFocus={() => {
                  setFocused(true);
                  setManuallyActivated(true);
                }}
                onBlur={() => setFocused(false)}
                editable={false} // Disable editing when filters are present
                autoFocus={false}
                {...props}
              />
            </View>
          )}
        </View>
      </View>
    </View>
  );
});

/**
 * SearchPill component
 * Complete search functionality with pill-shaped design
 * Based on TransactionControls.js searchCardContainer styling
 */
export const SearchPill = ({
  searchQuery,
  setSearchQuery,
  clearFilter,
  activeFilter,
  placeholder = "Keresés tranzakciók között...",
  categoryFilter = null, // Selected category for filtering
  onClearCategoryFilter,
  merchantFilter = null, // Selected merchant for filtering
  merchantFilterCategory = null, // Category info for the filtered merchant
  onClearMerchantFilter,
  filteredTransactionsCount = 0, // Count of filtered transactions
  categories = [], // CRITICAL: Categories array for real-time color updates
  style = {},
}) => {
  const [categoryCapsuleWidth, setCategoryCapsuleWidth] = React.useState(100); // Default width estimate
  
  // Real-time category lookup with fresh data
  const getCurrentCategoryData = React.useMemo(() => {
    if (!categoryFilter || !categories.length) return null;
    
    // Find the most up-to-date category data from the categories array
    const freshCategory = categories.find(cat => 
      cat.id === categoryFilter.id || cat.transactionCategoryID === categoryFilter.id
    );
    
    return freshCategory || categoryFilter; // Fallback to original if not found
  }, [categoryFilter, categories]);

  // Debug logging
  React.useEffect(() => {
    if (categoryFilter) {
      console.log('📍 SearchPill received categoryFilter:', categoryFilter);
      console.log('📍 Fresh category data:', getCurrentCategoryData);
    }
  }, [categoryFilter, getCurrentCategoryData]);
  
  // Memoized category color computation for performance using CENTRAL COLORING ALGORITHM
  const getCategoryColor = React.useCallback((category) => {
    if (!category) return theme.colors.gray400;
    
    // Use the freshest category data available
    const freshCategory = getCurrentCategoryData || category;
    
    // 🎨 CENTRAL COLORING: Use SlotManager.colorConfig[colorSlot] like TransactionLogBox
    if (freshCategory.colorSlot !== null && freshCategory.colorSlot !== undefined) {
      const centralColor = SlotManager.colorConfig[freshCategory.colorSlot];
      console.log('🎨 SearchPill: Using SlotManager.colorConfig[' + freshCategory.colorSlot + '] =', centralColor, 'for category:', freshCategory.name);
      return centralColor;
    }
    
    // Fallback: If category has a color property from backend, use it
    if (freshCategory.color) {
      // Handle array colors (from backend)
      if (Array.isArray(freshCategory.color)) {
        return freshCategory.color[0];
      }
      return freshCategory.color;
    }
    // Final fallback to type-based colors
    return freshCategory.type === 'income' ? theme.colors.success : theme.colors.error;
  }, [getCurrentCategoryData]);

  // Memoized colors for current filters
  const categoryFilterColor = React.useMemo(() => {
    return categoryFilter ? getCategoryColor(categoryFilter) : null;
  }, [categoryFilter, getCategoryColor]);

  const merchantFilterColor = React.useMemo(() => {
    return merchantFilterCategory ? getCategoryColor(merchantFilterCategory) : theme.colors.primary;
  }, [merchantFilterCategory, getCategoryColor]);

  return (
    <View style={[styles.searchPill, style]}>
      <View style={styles.pillContainer}>
        <SearchInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder={(categoryFilter || merchantFilter) ? `${filteredTransactionsCount} tranzakció találva` : placeholder}
          autoFocus={false}
          style={styles.searchInput}
          onIconPress={searchQuery ? () => setSearchQuery('') : undefined}
          icon={searchQuery ? "close" : "search-outline"}
          hasFilters={!!(categoryFilter || merchantFilter)} // Pass true if any filters exist
        />
        
        {/* Category Filter Capsule - Always show when categoryFilter exists */}
        {categoryFilter && (
          <View style={styles.categoryFilterContainer}>
            <View 
              style={[
                styles.categoryCapsule, 
                { backgroundColor: categoryFilterColor }
              ]}
              onLayout={(event) => {
                const { width } = event.nativeEvent.layout;
                setCategoryCapsuleWidth(width);
              }}
            >
              <Text style={styles.categoryCapsuleText}>
                {categoryFilter.name}
              </Text>
              <TouchableOpacity 
                onPress={onClearCategoryFilter}
                style={styles.capsuleCloseButton}
              >
                <View style={styles.capsuleCloseButtonInner}>
                  <Ionicons name="close" size={14} color={theme.colors.white} />
                </View>
              </TouchableOpacity>
            </View>
          </View>
        )}
        
        {/* Merchant Filter Capsule - Always show when merchantFilter exists */}
        {merchantFilter && (
          <View style={[
            styles.merchantFilterContainer,
            categoryFilter 
              ? { right: 50 + categoryCapsuleWidth + 20 } // 50 (category position) + actual category width + 20 (gap)
              : { right: 50 }  // Same position as category when only merchant filter active
          ]}>
            <View style={[
              styles.merchantCapsule, 
              { backgroundColor: merchantFilterColor }
            ]}>
              <Text style={styles.merchantCapsuleText} numberOfLines={1} ellipsizeMode="head">
                {merchantFilter}
              </Text>
              <TouchableOpacity 
                onPress={onClearMerchantFilter}
                style={styles.capsuleCloseButton}
              >
                <View style={styles.capsuleCloseButtonInner}>
                  <Ionicons name="close" size={14} color={theme.colors.white} />
                </View>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
      
    </View>
  );
};

const styles = StyleSheet.create({
  // SearchInput styles (based on Input.js search variant)
  searchContainer: {
    marginBottom: 0, // No bottom margin for pill usage
  },
  
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.white,    // White background
    borderWidth: 1,                      // 1px outline
    borderColor: theme.colors.gray200,   // Same border color as SummaryCard
    borderRadius: theme.borderRadius.button, // 25px like pills
    minHeight: 20,                       // Reduced height by 20px total
    marginHorizontal: 20,                // 20px margin on sides for spacing
    marginVertical: 10,                  // 10px margin top/bottom for spacing
    paddingHorizontal: theme.spacing.base, // 16px horizontal padding
    paddingVertical: theme.spacing.md,   // 12px vertical padding
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  input: {
    flex: 1,
    fontSize: theme.typography.base.fontSize,
    lineHeight: theme.typography.base.lineHeight,
    padding: 0,
    margin: 0,
    marginLeft: theme.spacing.sm,        // 8px margin from icon
    paddingRight: 0, // No padding, keep constant width
  },
  
  inputWrapper: {
    flex: 1,
    justifyContent: 'center',
  },
  
  inputTouchArea: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 20, // Ensure adequate touch target - reduced by 20px total
  },
  
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  iconButton: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing.xs,           // 4px padding for touch target
  },
  
  // SearchPill container styles
  searchPill: {
    paddingHorizontal: 0,                // No padding, use margins on input instead
    paddingVertical: 0,                  // No padding, use margins on input instead
    paddingBottom: 10,                   // 10px bottom transparent padding
    backgroundColor: 'transparent',      // Transparent background to show month header
  },
  
  pillContainer: {
    position: 'relative',
    width: '100%',
  },
  
  searchInput: {
    width: '100%',
  },
  
  searchInputWithCategory: {
    // Removed - input width should remain constant
  },
  
  categoryFilterContainer: {
    position: 'absolute',
    right: 50, // Position inside the search pill
    top: '50%', // Use percentage for perfect centering
    transform: [{ translateY: -15 }], // Half of capsule height (30/2) for perfect centering
    zIndex: 10,
    pointerEvents: 'auto', // Capture touches to prevent input activation
  },
  
  categoryCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 2, // Back to 2px right padding
    paddingVertical: 0, // Remove vertical padding to let alignItems work
    borderRadius: 15, // Half of height for perfect pill shape
    minWidth: 60, // Minimum width for small categories
    maxWidth: 150, // Maximum width to prevent overflow
    height: 30, // Fixed height for consistent pill shape
  },
  
  categoryCapsuleText: {
    color: theme.colors.white,
    fontSize: 11,
    fontWeight: '600',
    marginRight: 16, // Back to original spacing
    flexShrink: 0, // Don't shrink text, let capsule grow instead
  },

  // Merchant filter specific styles
  merchantFilterContainer: {
    position: 'absolute',
    right: 50, // Position inside the search pill
    top: '50%', // Use percentage for perfect centering
    transform: [{ translateY: -15 }], // Half of capsule height (30/2) for perfect centering
    zIndex: 10,
    pointerEvents: 'auto', // Capture touches to prevent input activation
    // Allow expanding to the left for long merchant names
    minWidth: 60,
    maxWidth: 250, // Increased max width for long merchant names
  },

  merchantCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 2, // Back to 2px right padding
    paddingVertical: 0, // Remove vertical padding to let alignItems work
    borderRadius: 15, // Half of height for perfect pill shape
    height: 30, // Fixed height for consistent pill shape
    // Allow expanding left for long names
    alignSelf: 'flex-end', // Align to right edge, expand leftward
    minWidth: 60, // Minimum width
    maxWidth: 250, // Maximum width for very long names
  },

  merchantCapsuleText: {
    color: theme.colors.white,
    fontSize: 11,
    fontWeight: '600',
    marginRight: 16, // Back to original spacing
    flexShrink: 1, // Allow text to shrink if necessary
    maxWidth: 180, // Max width for text before ellipsis kicks in
  },
  
  capsuleCloseButton: {
    width: 28,  // Large touch area (5px padding on all sides)
    height: 28, // Large touch area (5px padding on all sides)
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent', // Transparent touch area
  },
  
  capsuleCloseButtonInner: {
    width: 18,  // Smaller visible circle (reduced by 10px total)
    height: 18, // Smaller visible circle (reduced by 10px total)
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 9, // Half of width/height for circular
    backgroundColor: 'rgba(255,255,255,0.3)', // Semi-transparent white circle
  },
  
  transactionCountContainer: {
    paddingHorizontal: 20, // Same as SearchInput margin
    paddingTop: 15,
    paddingBottom: 10,
  },
  
  transactionCountText: {
    fontSize: 12,
    color: theme.colors.gray500,
    textAlign: 'center',
    fontWeight: '500',
  },
  
  transactionCountTextInline: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
    marginLeft: 8,
    alignSelf: 'center',
  },
});

// Export default as SearchPill for main usage
export default SearchPill;

// Export theme for external use if needed
export { theme as SearchPillTheme };

/**
 * Usage Examples:
 * 
 * // Basic SearchPill
 * <SearchPill
 *   searchQuery={searchQuery}
 *   setSearchQuery={setSearchQuery}
 *   clearFilter={() => setSearchQuery('')}
 *   activeFilter={false}
 *   placeholder="Keresés tranzakciók között..."
 * />
 * 
 * // SearchInput standalone
 * <SearchInput
 *   value={searchQuery}
 *   onChangeText={setSearchQuery}
 *   placeholder="Keresés..."
 *   icon="search-outline"
 * />
 */