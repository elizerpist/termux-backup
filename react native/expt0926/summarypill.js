import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  Animated,
} from 'react-native';
import { HapticFeedback } from './haptics';

// Theme colors and spacing (matching ExpenseTracker design system)
const theme = {
  colors: {
    // Primary Colors
    primary: '#06b6d4',          // Turquoise - main brand color
    primaryDark: '#0891b2',      // Darker turquoise
    primaryLight: '#67e8f9',     // Light turquoise
    
    // Semantic Colors
    success: '#16a34a',          // Green for income/success states
    error: '#dc2626',            // Red for expense/danger actions
    
    // Neutral Colors
    white: '#ffffff',
    gray50: '#f8fafc',           // Lightest backgrounds
    gray100: '#f1f5f9',          // Card backgrounds
    gray200: '#e2e8f0',          // Borders, dividers
    gray300: '#cbd5e1',          // Disabled states
    gray400: '#94a3b8',          // Placeholder text
    gray500: '#64748b',          // Secondary text
    gray600: '#475569',          // Primary text (lighter)
    gray800: '#1e293b',          // Primary text (main)
    gray900: '#0f172a',          // Headings, emphasis
  },
  spacing: {
    xs: 4,
    sm: 8,
    base: 16,
    md: 12,
    lg: 20,
  },
  typography: {
    xs: {
      fontSize: 10,
      lineHeight: 14,
    },
    sm: {
      fontSize: 12,
      lineHeight: 16,
    },
    base: {
      fontSize: 14,
      lineHeight: 20,
    },
    md: {
      fontSize: 16,
      lineHeight: 24,
    },
    weights: {
      semibold: '600',
      bold: '700',
    },
  },
  borderRadius: {
    button: 25,              // Pill-shaped border radius
  },
};

/**
 * Basic Card component (simplified from ExpenseTracker Card.js)
 * Reusable card container with consistent design
 */
const Card = ({
  variant = 'flat',
  padding = 0,
  background = '#ffffff',
  borderRadius = 12,
  style = {},
  children,
  onPress,
  ...props
}) => {
  // Create card styles based on variant
  const getCardStyles = () => {
    const baseStyle = {
      backgroundColor: background,
      borderRadius,
      padding: typeof padding === 'number' ? padding : 16,
    };

    // Add variant-specific styles
    switch (variant) {
      case 'elevated':
        return {
          ...baseStyle,
          elevation: 4,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 4,
        };
      case 'outlined':
        return {
          ...baseStyle,
          borderWidth: 1,
          borderColor: theme.colors.gray200,
        };
      case 'flat':
      default:
        return baseStyle;
    }
  };

  const cardStyles = getCardStyles();
  const combinedStyle = [cardStyles, style];
  
  // Return touchable card if onPress is provided
  if (onPress) {
    return (
      <TouchableOpacity
        style={combinedStyle}
        onPress={onPress}
        activeOpacity={0.8}
        {...props}
      >
        {children}
      </TouchableOpacity>
    );
  }
  
  // Return regular view card
  return (
    <View style={combinedStyle} {...props}>
      {children}
    </View>
  );
};

/**
 * SummaryCard component (from ExpenseTracker Card.js)
 * For displaying summary information in a pill format
 */
export const SummaryCard = ({
  title,
  value,
  subtitle,
  variant = 'income',
  style = {},
  onPress,
  ...props
}) => {
  const variantStyle = variant === 'income' 
    ? styles.incomeCard 
    : styles.expenseCard;
  
  return (
    <Card
      variant="flat"
      padding={0}
      background={theme.colors.white}
      borderRadius={25}
      onPress={onPress}
      style={[
        styles.summaryPill, 
        {
          paddingHorizontal: 16,
          paddingVertical: 12,
          minHeight: 70,                    // 30px taller (40 + 30 = 70) - set to 70px
          borderWidth: 1,
          borderColor: theme.colors.gray200,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 3,
          elevation: 2,
        }, 
        style
      ]}
      {...props}
    >
      <View style={styles.pillContent}>
        <Text style={[styles.summaryTitle, styles.pillTitle]}>{title}</Text>
        <Text style={[styles.summaryValue, styles.pillValue, variantStyle]}>
          {value}
        </Text>
      </View>
      {subtitle && (
        <Text style={styles.summarySubtitle}>{subtitle}</Text>
      )}
    </Card>
  );
};

/**
 * SummaryPill component with 3-window swipeable functions
 * Function A: Monthly summaries (current month)
 * Function B: Yearly summaries (current year) 
 * Function C: All-time summaries (complete history)
 * Swipe left/right to cycle between A → B → C → A
 */
export const SummaryPill = ({
  // Function A props (monthly)
  title,
  value,
  subtitle,
  variant = 'expense',
  
  // Function B props (yearly)
  titleYearly,
  valueYearly,
  subtitleYearly,
  
  // Function C props (all-time)
  titleAllTime,
  valueAllTime,
  subtitleAllTime,
  
  // Month name for display
  monthName = 'hónap',
  
  onPress,
  style = {},
  ...props
}) => {
  const [currentFunction, setCurrentFunction] = useState('A'); // 'A' = monthly, 'B' = yearly, 'C' = all-time
  const [swipeAnimation] = useState(new Animated.Value(0));
  
  // Create PanResponder for swipe detection
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      const absDx = Math.abs(gestureState.dx);
      const absDy = Math.abs(gestureState.dy);
      return absDx > absDy && absDx > 20; // Horizontal swipe with 20px minimum
    },
    onPanResponderGrant: () => {
      swipeAnimation.setValue(0);
    },
    onPanResponderMove: (evt, gestureState) => {
      // Visual feedback during swipe
      swipeAnimation.setValue(gestureState.dx * 0.1);
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Cycle through 3 functions on sufficient swipe
      if (Math.abs(gestureState.dx) > 60) {
        HapticFeedback.iconColorSwipe(); // Same haptic as icon/color swipe
        
        setCurrentFunction(prev => {
          const nextFunction = prev === 'A' ? 'B' : prev === 'B' ? 'C' : 'A';
          console.log('💫 SummaryPill function cycled from', prev, 'to', nextFunction);
          return nextFunction;
        });
      }
      
      // Reset animation
      Animated.spring(swipeAnimation, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    },
  });
  
  // Determine current display values based on function (A = monthly, B = yearly, C = all-time)
  const displayTitle = currentFunction === 'A' ? title : currentFunction === 'B' ? titleYearly : titleAllTime;
  const displayValue = currentFunction === 'A' ? value : currentFunction === 'B' ? valueYearly : valueAllTime;
  const displaySubtitle = currentFunction === 'A' ? subtitle : currentFunction === 'B' ? subtitleYearly : subtitleAllTime;
  
  return (
    <View style={[styles.summaryPillContainer, style]}>
      <Animated.View
        style={{
          transform: [{ translateX: swipeAnimation }],
        }}
        {...panResponder.panHandlers}
      >
        <SummaryCard
          title={displayTitle}
          value={displayValue}
          subtitle={displaySubtitle}
          variant={variant}
          onPress={onPress}
          style={styles.summaryCardStyle}
          {...props}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  // Summary Pill Container styles
  summaryPillContainer: {
    paddingHorizontal: 20,               // 20px - matches app margins
    paddingVertical: 0,                  // 0px top and bottom padding
    backgroundColor: 'transparent',      // Transparent background
  },
  
  summaryCardStyle: {
    width: '100%',
  },
  
  // Summary Card Styles (from ExpenseTracker Card.js)
  summaryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  
  // Summary Pill Styles
  summaryPill: {
    alignSelf: 'stretch',
  },
  
  pillContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flex: 1, // Take all available space
    paddingVertical: 0, // Remove padding, let flexbox handle centering
  },
  
  pillValue: {
    fontSize: 16,    // 16px (increased from 12px)
    lineHeight: 24,  // 24px
  },
  
  pillTitle: {
    fontSize: 16,  // 16px (increased from 14px)
    textTransform: 'none',
    letterSpacing: 0,
    marginBottom: 0,
    lineHeight: 24, // 24px
  },
  
  summaryTitle: {
    fontSize: theme.typography.sm.fontSize,    // 12px (increased from 10px)
    color: theme.colors.gray500,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 0, // Remove margin for better alignment
    lineHeight: theme.typography.sm.lineHeight, // 16px
  },
  
  summaryValue: {
    fontSize: 16,  // 16px (increased from 14px)
    fontWeight: theme.typography.weights.bold, // 700
    color: theme.colors.gray800,
    lineHeight: 24, // 24px
  },
  
  summarySubtitle: {
    fontSize: theme.typography.xs.fontSize,    // 10px
    color: theme.colors.gray500,
    marginTop: 2,
  },
  
  incomeCard: {
    color: theme.colors.success,               // Green for income
  },
  
  expenseCard: {
    color: theme.colors.error,                 // Red for expenses
  },
});

// Export default as SummaryPill for main usage
export default SummaryPill;

// Export theme for external use if needed
export { theme as SummaryPillTheme };

/**
 * Usage Examples:
 * 
 * // Basic SummaryPill (expense)
 * <SummaryPill
 *   title="Kiadások összesen"
 *   value="-123,456 Ft"
 *   variant="expense"
 * />
 * 
 * // Income SummaryPill
 * <SummaryPill
 *   title="Bevételek összesen"
 *   value="+567,890 Ft"
 *   variant="income"
 * />
 * 
 * // SummaryCard standalone
 * <SummaryCard
 *   title="Expense Summary"
 *   value="-45,600 Ft"
 *   subtitle="This month"
 *   variant="expense"
 *   onPress={() => console.log('Summary pressed')}
 * />
 */