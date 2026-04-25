import React from 'react';
import { View, Text, TouchableOpacity, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export const COLORS = {
  // Primary Colors
  primary: '#06b6d4',          // Turquoise - main brand color
  primaryDark: '#0891b2',      // Darker turquoise for hover/pressed states
  primaryLight: '#67e8f9',     // Light turquoise for backgrounds
  primaryBg: 'rgba(6, 182, 212, 0.1)', // Primary background overlay
  
  // Semantic Colors
  success: '#16a34a',          // Green for income/success states
  successLight: '#4ade80',
  warning: '#f59e0b',          // Amber for warnings
  warningLight: '#fbbf24',
  error: '#dc2626',            // Red for danger/delete actions
  errorLight: '#ef4444',
  
  // Neutral Colors (Slate palette for consistency)
  white: '#ffffff',
  gray50: '#f8fafc',           // Lightest backgrounds
  gray100: '#f1f5f9',          // Card backgrounds, header background
  gray200: '#e2e8f0',          // Borders, dividers
  gray300: '#cbd5e1',          // Disabled states
  gray400: '#94a3b8',          // Placeholder text
  gray500: '#64748b',          // Secondary text
  gray600: '#475569',          // Primary text (lighter)
  gray700: '#334155',
  gray800: '#1e293b',          // Primary text (main)
  gray900: '#0f172a',          // Headings, emphasis
  
  // Transparent overlays
  overlay: 'rgba(0, 0, 0, 0.5)',        // Modal overlay
  overlayLight: 'rgba(0, 0, 0, 0.1)',   // Light overlay
  overlayDark: 'rgba(0, 0, 0, 0.8)',    // Dark overlay
  
  // Category gradient colors (expense categories)
  gradients: {
    food: ['#f59e0b', '#d97706'],        // Amber gradient
    entertainment: ['#ec4899', '#db2777'], // Pink gradient
    shopping: ['#f472b6', '#ec4899'],     // Pink gradient (lighter)
    transport: ['#8b5cf6', '#7c3aed'],    // Purple gradient
    health: ['#ef4444', '#dc2626'],       // Red gradient
    finance: ['#3b82f6', '#2563eb'],      // Blue gradient
    
    // Income categories
    salary: ['#22c55e', '#16a34a'],       // Green gradient
    freelance: ['#06b6d4', '#0891b2'],    // Turquoise gradient
    investment: ['#8b5cf6', '#7c3aed'],   // Purple gradient
  }
};

export const SPACING = {
  // 4px grid system
  xs: 4,      // 4px
  sm: 8,      // 8px
  md: 12,     // 12px
  base: 16,   // 16px - base spacing unit
  lg: 20,     // 20px - container padding
  xl: 24,     // 24px
  xxl: 32,    // 32px
  
  // Semantic spacing
  containerPadding: 20,     // Standard container horizontal padding
  sectionGap: 16,           // Gap between sections
  itemGap: 12,              // Gap between items
  buttonPadding: 12,        // Button padding
  inputPadding: 12,         // Input padding
};

export const TYPOGRAPHY = {
  // Font sizes following 1.125 scale (Major Second)
  xs: {
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.5,
  },
  sm: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.25,
  },
  base: {
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  md: {
    fontSize: 16,
    lineHeight: 24,
    letterSpacing: 0,
  },
  lg: {
    fontSize: 18,
    lineHeight: 28,
    letterSpacing: -0.25,
  },
  xl: {
    fontSize: 20,
    lineHeight: 30,
    letterSpacing: -0.25,
  },
  xxl: {
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  xxxl: {
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.75,
  },
  
  // Font weights
  weights: {
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
  
  // Semantic text styles
  h1: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.75,
  },
  h2: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  h3: {
    fontSize: 20,
    lineHeight: 30,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  h4: {
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.25,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    letterSpacing: 0,
  },
  bodySmall: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    letterSpacing: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.25,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: 0,
  },
};

export const SHADOWS = {
  // Consistent shadow system
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  
  base: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
  
  xl: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 16,
  },
  
  // Colored shadows
  primary: {
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
  
  error: {
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
  },
};

export const BORDER_RADIUS = {
  none: 0,
  xs: 4,
  sm: 8,
  base: 12,
  md: 16,
  lg: 20,
  xl: 24,
  full: 999,    // For pill-shaped elements
  
  // Semantic radii
  button: 25,     // Button border radius (pill-shaped)
  card: 16,       // Card border radius
  input: 25,      // Input border radius (consistent with buttons)
  fab: 33,        // FAB border radius
  chip: 20,       // Chip/pill border radius
};

export const LAYOUT = {
  // Screen dimensions
  screenWidth,
  screenHeight,
  
  // Container constraints
  maxWidth: 390,    // Max container width
  
  // Common dimensions
  headerHeight: 185, // Total height from top of screen to line1
  bottomNavHeight: 80,
  fabSize: 66,
  
  // Grid system
  containerPadding: 20,  // 20px
  
  // Z-index values (imported from existing zIndex.js)
  zIndex: {
    background: 0,
    content: 1,
    header: 100,
    searchBox: 300,
    overlay: 500,
    modal: 2000,
    toast: 3000,
  },
};

export const ANIMATIONS = {
  // Animation durations
  duration: {
    fast: 150,
    normal: 250,
    slow: 350,
  },
  
  // Easing curves
  easing: {
    linear: 'linear',
    ease: 'ease',
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
  },
  
  // Common animations
  fadeIn: {
    from: { opacity: 0 },
    to: { opacity: 1 },
  },
  
  slideUp: {
    from: { transform: [{ translateY: 20 }], opacity: 0 },
    to: { transform: [{ translateY: 0 }], opacity: 1 },
  },
  
  scale: {
    from: { transform: [{ scale: 0.9 }], opacity: 0 },
    to: { transform: [{ scale: 1 }], opacity: 1 },
  },
};

export const theme = {
  colors: COLORS,
  spacing: SPACING,
  typography: TYPOGRAPHY,
  shadows: SHADOWS,
  borderRadius: BORDER_RADIUS,
  layout: LAYOUT,
  animations: ANIMATIONS,
};

export const HeaderCard = ({ 
  balanceHidden, 
  setBalanceHidden, 
  onCategoryPress,
  toggleCalendarPanel,
  style,
  children 
}) => {
  const [isCategoryPressed, setIsCategoryPressed] = React.useState(false);

  return (
  <View style={[{
    position: 'relative',
    overflow: 'visible',
    zIndex: 300, // Same as bottom nav
    elevation: 3, // Proper elevation for shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 }, // Downward shadow
    shadowOpacity: 0.2,
    shadowRadius: 16,
  }, style]}>
    
    
    
    {/* Header Controls */}
    <View style={{
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: theme.spacing.containerPadding,
      paddingTop: 0,
      marginBottom: 0,
      zIndex: 3,
    }}>
      <Text style={{
        fontSize: theme.typography.base.fontSize,
        lineHeight: theme.typography.base.lineHeight,
        color: theme.colors.gray800, 
        fontWeight: '600',
        position: 'absolute',
        top: 45, // Moved down 10px more
        left: 30, // Same margin as balance display
      }}>
        ExpenseTracker
      </Text>
      <TouchableOpacity 
        style={{
          position: 'absolute',
          top: 37, // Moved up 5px
          right: 20, // Aligned so padding edge touches right margin
          backgroundColor: theme.colors.gray100,
          paddingHorizontal: theme.spacing.base,
          paddingVertical: theme.spacing.sm,
          borderRadius: theme.borderRadius.chip,
        }}
        onPress={toggleCalendarPanel}
      >
        <Ionicons name="calendar-outline" size={21} color={theme.colors.gray800} />
      </TouchableOpacity>
    </View>

    {/* Card top section - flat edges */}
    <View style={{
      backgroundColor: theme.colors.gray100,
      borderTopLeftRadius: theme.borderRadius.lg,
      borderTopRightRadius: theme.borderRadius.lg,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      paddingTop: theme.spacing.lg,
      paddingHorizontal: theme.spacing.lg,
      paddingBottom: 0,
      height: 120,
      zIndex: 1,
      ...theme.shadows.lg
    }}>
      {children}
      
      {/* Card Chip */}
      <View style={{
        position: 'absolute',
        top: 75,
        left: 30,
        width: 45,
        height: 35,
        backgroundColor: '#fbbf24', // Lighter warning color
        borderRadius: theme.borderRadius.sm,
        zIndex: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 8,
        elevation: 8,
        // 3D effect with gradient-like appearance
        borderTopWidth: 1,
        borderTopColor: '#fcd34d',
        borderBottomWidth: 2,
        borderBottomColor: '#d97706',
        justifyContent: 'center',
        alignItems: 'center',
      }}>
        {/* 3D inner highlight outline */}
        <View style={{
          position: 'absolute',
          top: 5,
          left: 5,
          bottom: 1,
          right: 5,
          borderWidth: 1,
          borderColor: '#fef3c7',
          borderRadius: 2,
          opacity: 0.8,
        }} />
        
        {/* Groceries Icon */}
        <Ionicons 
          name="bag-outline" 
          size={18} 
          color="#fcd34d" 
          style={{ zIndex: 3 }}
        />
      </View>
      
      {/* Card Numbers (arany vonalak) */}
      <View style={{
        position: 'absolute',
        top: 82,
        left: 90,
        right: 30,
        zIndex: 2,
      }}>
        <View style={{
          height: 3,
          backgroundColor: '#fbbf24', // Lighter warning color
          borderRadius: 2,
          marginBottom: 4,
          opacity: 0.8,
          width: '100%',
        }} />
        <View style={{
          height: 3,
          backgroundColor: '#fbbf24', // Lighter warning color
          borderRadius: 2,
          marginBottom: 4,
          opacity: 0.8,
          width: '70%',
        }} />
      </View>
    </View>
    
    {/* Magnetic Strip - positioned at top of bottom section */}
    <View style={{
      position: 'absolute',
      top: 119, // Moved up 10px more to eliminate remaining gap
      left: 0,
      right: 0,
      height: 35,
      backgroundColor: '#2c2c2c',
      opacity: 0.3,
      zIndex: 100,
    }} />
    
    {/* Card bottom section - with rounded corners */}
    <View style={{
      position: 'absolute',
      top: 119, // Moved up 10px more to eliminate remaining gap
      left: 0,
      right: 0,
      backgroundColor: theme.colors.gray100,
      borderBottomLeftRadius: theme.borderRadius.xl,
      borderBottomRightRadius: theme.borderRadius.xl,
      borderTopLeftRadius: 0,
      borderTopRightRadius: 0,
      height: 85,
      zIndex: 1,
      ...theme.shadows.lg
    }}>
    </View>
    
    {/* Balance Display */}
    <View style={{
      position: 'absolute',
      top: 129, // Bottom section (149px) + 10px padding
      left: 30,
      right: 90,
      zIndex: 2,
    }}>
      <Text style={{
        fontSize: 14,
        color: theme.colors.gray600,
        textTransform: 'uppercase',
        letterSpacing: 1.5,
        marginBottom: 3,
      }}>
        Egyenleg
      </Text>
      <View style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
      }}>
        <Text style={{
          fontSize: 24,
          color: theme.colors.gray800,
          fontWeight: '700',
        }}>
          {balanceHidden ? '••••••• Ft' : '485,340 Ft'}
        </Text>
        <TouchableOpacity onPress={() => setBalanceHidden && setBalanceHidden(!balanceHidden)}>
          <Ionicons 
            name={balanceHidden ? "eye-off-outline" : "eye-outline"} 
            size={20} 
            color={theme.colors.gray800} 
            style={{ opacity: 0.6, marginTop: 3, marginLeft: -10 }}
          />
        </TouchableOpacity>
      </View>
    </View>
    
    {/* Category Button */}
    <TouchableOpacity 
      style={{
        position: 'absolute',
        top: 130, // Moved with magnetic strip and bottom section - 10px more up
        right: 25,
        width: 48,
        height: 48,
        backgroundColor: theme.colors.primary,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 101, // Higher z-index than magnetic strip (100)
        opacity: 1, // Explicitly set opacity
        elevation: 8, // Android shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 16,
      }}
      onPress={onCategoryPress}
      onPressIn={() => setIsCategoryPressed(true)}
      onPressOut={() => setIsCategoryPressed(false)}
      activeOpacity={1}
    >
      <View style={{
        flexDirection: 'column',
        alignItems: 'center',
        gap: 3,
      }}>
        <View style={{ width: 16, height: 3, backgroundColor: 'white', borderRadius: 2 }} />
        <View style={{ width: 16, height: 3, backgroundColor: 'white', borderRadius: 2 }} />
        <View style={{ width: 16, height: 3, backgroundColor: 'white', borderRadius: 2 }} />
      </View>
      {/* Semi-transparent white overlay for press state */}
      {isCategoryPressed && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: 24,
          backgroundColor: 'rgba(255, 255, 255, 0.3)',
        }} />
      )}
    </TouchableOpacity>
  </View>
  );
};

export default HeaderCard;
