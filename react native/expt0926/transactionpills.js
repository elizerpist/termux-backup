import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { getThemeColor } from './themeutils';

// Complete transaction pills implementation based on ExpenseTracker project analysis
// Colors: Grey/Turquoise design with exact specifications

// Theme colors (matching FAB color)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    primaryDark: '#0891b2',    // Darker turquoise for active states
    primaryLight: '#67e8f9',   // Light turquoise
    white: '#ffffff',
    gray50: '#f8fafc',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',        // Default text color
    gray800: '#1e293b',        // Primary text color
  },
  spacing: {
    sm: 8,
    base: 12,
    lg: 15,
    xl: 20,
  },
  borderRadius: {
    button: 25,               // Pill-shaped buttons
    chip: 20,
    full: 999,
  },
  typography: {
    base: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: '600',      // Semi-bold
    },
  },
};

// Transaction Pills Component
export const TransactionPills = ({ currentTab = 'expense', switchTab, style = {}, themeSettings }) => {
  const handlePillPress = (tabType) => {
    if (switchTab) {
      switchTab(tabType);
    }
  };

  // Dynamic theme color
  const themeColor = getThemeColor(themeSettings);

  // Only one pill is active at a time, even in main view
  const isIncomeActive = currentTab === 'income';
  const isExpenseActive = currentTab === 'expense' || (currentTab !== 'income');

  return (
    <View style={[styles.transactionPills, style]}>
      {/* Bevétel (Income) Pill */}
      <TouchableOpacity
        style={[
          styles.transactionPill,
          isIncomeActive && { ...styles.transactionPillActive, backgroundColor: themeColor },
        ]}
        onPress={() => handlePillPress('income')}
        activeOpacity={0.8}
        hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
      >
        <Text
          style={[
            styles.transactionPillText,
            isIncomeActive && styles.transactionPillTextActive,
          ]}
        >
          Bevétel
        </Text>
      </TouchableOpacity>

      {/* Kiadás (Expense) Pill */}
      <TouchableOpacity
        style={[
          styles.transactionPill,
          isExpenseActive && { ...styles.transactionPillActive, backgroundColor: themeColor },
        ]}
        onPress={() => handlePillPress('expense')}
        activeOpacity={0.8}
        hitSlop={{ top: 5, bottom: 5, left: 5, right: 5 }}
      >
        <Text
          style={[
            styles.transactionPillText,
            isExpenseActive && styles.transactionPillTextActive,
          ]}
        >
          Kiadás
        </Text>
      </TouchableOpacity>
    </View>
  );
};

// Modern Implementation (with borders and flex layout)
export const TransactionPillsModern = ({ currentTab = 'expense', switchTab, themeSettings }) => {
  const handlePillPress = (tabType) => {
    if (switchTab) {
      switchTab(tabType);
    }
  };

  // Dynamic theme color
  const themeColor = getThemeColor(themeSettings);

  return (
    <View style={styles.modernContainer}>
      {/* Bevétel (Income) Pill */}
      <TouchableOpacity
        style={[
          styles.modernPill,
          currentTab === 'income' && { ...styles.modernPillActive, backgroundColor: themeColor, borderColor: themeColor },
        ]}
        onPress={() => handlePillPress('income')}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.modernPillText,
            currentTab === 'income' && styles.modernPillTextActive,
          ]}
        >
          Bevétel
        </Text>
      </TouchableOpacity>

      {/* Kiadás (Expense) Pill */}
      <TouchableOpacity
        style={[
          styles.modernPill,
          currentTab === 'expense' && { ...styles.modernPillActive, backgroundColor: themeColor, borderColor: themeColor },
        ]}
        onPress={() => handlePillPress('expense')}
        activeOpacity={0.8}
      >
        <Text
          style={[
            styles.modernPillText,
            currentTab === 'expense' && styles.modernPillTextActive,
          ]}
        >
          Kiadás
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  // Updated Implementation Styles (bigger pills aligned to margins)
  transactionPills: {
    flexDirection: 'row',
    paddingHorizontal: 20,                      // 20px padding to match category menu buttons
    paddingVertical: 8,                         // Increased padding for better shadow visibility
    backgroundColor: 'transparent',             // Transparent background - don't block header shadow/buttons
    justifyContent: 'center',                   // Center pills
    gap: 10,                                    // Reduced gap from 15px to 10px to match category buttons
    overflow: 'visible',                        // Ensure shadows are not clipped
  },
  
  transactionPill: {
    flex: 1,                                    // Take equal width
    marginHorizontal: 0,                        // No horizontal margin to match category menu buttons
    marginTop: 7,                               // Reduced from 10px to 7px (3px higher)
    marginBottom: 38,                           // Increased from 35px to 38px (balance the total)
    paddingHorizontal: theme.spacing.xl,        // 20px horizontal padding
    paddingVertical: 15,                        // Increased to 15px to make it bigger
    borderRadius: theme.borderRadius.button,    // 25px border radius (pill shape)
    backgroundColor: '#ffffff',                 // White background instead of gray
    borderWidth: 1,                             // 1px border
    borderColor: theme.colors.gray200,          // Same border as summary pill
    alignItems: 'center',                       // Center alignment
    minHeight: 52,                              // Increased from 48px to 52px
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  transactionPillActive: {
    backgroundColor: theme.colors.primary,      // #06b6d4 - FAB matching turquoise
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  
  transactionPillText: {
    fontSize: 16,   // Decreased from 17px to 16px
    fontWeight: theme.typography.base.fontWeight, // 600 - Semi-bold weight
    color: theme.colors.gray500,                // #64748b - Default grey text
    lineHeight: theme.typography.base.lineHeight, // 20px line height
  },
  
  transactionPillTextActive: {
    color: theme.colors.white,                  // White text when active
  },

  // Modern Implementation Styles (with borders and flex layout)
  modernContainer: {
    flexDirection: 'row',
    paddingHorizontal: theme.spacing.xl,        // 20px
    paddingVertical: 0,                         // No vertical padding - transparent
    backgroundColor: 'transparent',             // Transparent background - don't block content below
    justifyContent: 'center',
    gap: theme.spacing.base,                    // 12px gap
  },
  
  modernPill: {
    flex: 1,                                    // Equal width distribution
    paddingHorizontal: theme.spacing.xl,        // 20px horizontal padding
    paddingVertical: 15,                        // 15px vertical padding - increased to match regular pills
    borderRadius: theme.borderRadius.button,    // 25px border radius
    backgroundColor: '#ffffff',                 // White background instead of gray
    alignItems: 'center',
    borderWidth: 1,                             // 1px border
    borderColor: theme.colors.gray200,          // #e2e8f0 - Same as cancel button
    maxWidth: 120,                              // Maximum width constraint
    minHeight: 52,                              // Increased to match regular pills
  },
  
  modernPillActive: {
    backgroundColor: theme.colors.primary,      // #06b6d4 - Primary turquoise
    borderColor: theme.colors.primary,          // Matching border
  },
  
  modernPillText: {
    fontSize: theme.typography.base.fontSize,   // 14px
    fontWeight: theme.typography.base.fontWeight, // 600
    color: theme.colors.gray500,                // #64748b
    lineHeight: theme.typography.base.lineHeight, // 20px
  },
  
  modernPillTextActive: {
    color: theme.colors.white,                  // White text when active
  },
});

// Export default as the legacy version for backwards compatibility
export default TransactionPills;

// Export theme for external use if needed
export { theme as TransactionPillsTheme };