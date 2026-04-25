import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Vibration,
  PanResponder,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
// StatusBar import removed to prevent edge-to-edge warnings
import { Ionicons } from '@expo/vector-icons';
import { MonthCard } from './monthcard';
import { slideUpAnimationFast, slideDownAnimationFast, createSlideInterpolation } from './animations';

// Optimized Month Card Component with React.memo and useMemo
const SimpleMonthCard = React.memo(({ year, month, transactions, onPress, isCurrent }) => {
  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
  ];
  
  // Memoized month stats calculation - only recalculate when transactions change
  const monthStats = useMemo(() => {
    let count = 0;
    let expense = 0;
    let income = 0;
    
    transactions.forEach(t => {
      const tDate = new Date(t.date);
      if (tDate.getFullYear() === year && tDate.getMonth() === month) {
        count++;
        if (t.type === 'expense') expense += t.amount;
        else income += t.amount;
      }
    });
    
    return { count, expense, income };
  }, [transactions, year, month]);
  
  const handlePress = () => {
    if (onPress) {
      onPress({ year, month });
    }
  };
  
  return (
    <TouchableOpacity
      style={[
        simpleCardStyles.card,
        isCurrent && simpleCardStyles.currentCard
      ]}
      onPress={handlePress}
      activeOpacity={0.7}
    >
      <Text style={[
        simpleCardStyles.monthName,
        isCurrent && simpleCardStyles.currentText
      ]}>
        {monthNames[month]} {year}
      </Text>
      
      {monthStats.count > 0 && (
        <View style={simpleCardStyles.stats}>
          <Text style={simpleCardStyles.count}>{monthStats.count} trx</Text>
          {monthStats.expense > 0 && (
            <Text style={simpleCardStyles.expense}>-{monthStats.expense.toLocaleString()}</Text>
          )}
          {monthStats.income > 0 && (
            <Text style={simpleCardStyles.income}>+{monthStats.income.toLocaleString()}</Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
});

// Simple card styles
const simpleCardStyles = {
  card: {
    width: '48%',
    backgroundColor: '#f8fafc',
    borderRadius: 15,
    padding: 16,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
  },
  currentCard: {
    backgroundColor: '#dbeafe',
    borderColor: '#3b82f6',
  },
  monthName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1e293b',
    marginBottom: 8,
  },
  currentText: {
    color: '#1d4ed8',
  },
  stats: {
    alignItems: 'center',
    gap: 4,
  },
  count: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
  },
  expense: {
    fontSize: 12,
    color: '#dc2626',
    fontWeight: '600',
  },
  income: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '600',
  },
};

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
 * CalendarPanel component - wrapper for calendar overlay
 */
export const CalendarPanel = ({ showCalendarOverlay, children }) => {
  if (!showCalendarOverlay) return null;
  
  return children;
};

/**
 * CalendarMenu component - Optimized with React.memo
 * Menu that appears when calendar button is pressed (duplicated from CategoryMenu structure)
 */
export const CalendarMenu = React.memo(({
  visible,
  line2Position,
  line5Position,
  transactions = [],
  categories = [], // Add categories for dynamic colors
  categoryRefreshTrigger = 0, // Force refresh trigger
  style = {},
  onMonthSelect,
  calendarCache = null, // Preloaded calendar cache
}) => {
  // ⚡ EMERGENCY PERFORMANCE MODE: Skip heavy calculations temporarily
  const EMERGENCY_FAST_MODE = false;
  // Optimized category change detection with memoization
  const categorySignature = useMemo(() => 
    Array.isArray(categories) ? categories.map(c => ({id: c.id, color: c.color, transactionCategoryID: c.transactionCategoryID})) : [],
    [categories]
  );
  
  const componentKey = useMemo(() => 
    `calendar-${categoryRefreshTrigger}-${categorySignature.length}`,
    [categoryRefreshTrigger, categorySignature]
  );
  const slideAnimation = useRef(new Animated.Value(0)).current;
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [isLoading, setIsLoading] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [renderContent, setRenderContent] = useState(false);
  const [viewMode, setViewMode] = useState('normal'); // 'normal', 'summary', 'heatmap', 'category'
  const [isViewModeChanging, setIsViewModeChanging] = useState(false); // Prevent rapid changes
  const [thresholdValue, setThresholdValue] = useState(1000); // Threshold for normal mode - start high
  const [heatmapMaxValue, setHeatmapMaxValue] = useState(50000); // Maximum turkis value for heatmap mode
  const [isEditingHeatmapMax, setIsEditingHeatmapMax] = useState(false); // Heatmap max editing mode
  const [heatmapMinValue, setHeatmapMinValue] = useState(0); // Minimum white value for heatmap mode
  const [isEditingHeatmapMin, setIsEditingHeatmapMin] = useState(false); // Heatmap min editing mode
  const [tempHeatmapMinValue, setTempHeatmapMinValue] = useState(''); // Temporary heatmap min input
  const [tempHeatmapMaxValue, setTempHeatmapMaxValue] = useState(''); // Temporary heatmap max input
  const [tempHeatmapCurrentValue, setTempHeatmapCurrentValue] = useState(''); // Temporary slider position input
  const [heatmapCurrentValue, setHeatmapCurrentValue] = useState(10000); // Current slider position - this controls coloring
  const [isEditingHeatmapRangeMax, setIsEditingHeatmapRangeMax] = useState(false); // Range max editing mode
  const [customMinValue, setCustomMinValue] = useState(null); // Custom min value
  const [customMaxValue, setCustomMaxValue] = useState(null); // Custom max value
  const [isEditingThreshold, setIsEditingThreshold] = useState(false); // Manual input mode
  const [isEditingMin, setIsEditingMin] = useState(false); // Min value editing
  const [isEditingMax, setIsEditingMax] = useState(false); // Max value editing
  const [customMin, setCustomMin] = useState(null); // Custom min value
  const [customMax, setCustomMax] = useState(null); // Custom max value
  const [tempMinValue, setTempMinValue] = useState(''); // Temporary min input value
  const [tempMaxValue, setTempMaxValue] = useState(''); // Temporary max input value
  const scrollViewRef = useRef(null);
  const thresholdTimeoutRef = useRef(null);
  const lastSwipeValueRef = useRef(0);
  const lastHeatmapValueRef = useRef(50000);
  
  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (thresholdTimeoutRef.current) {
        clearTimeout(thresholdTimeoutRef.current);
      }
    };
  }, []);
  
  // Memoize transactions to prevent unnecessary recalculations
  const memoizedTransactions = useMemo(() => transactions, [transactions]);
  
  // Cache optimization - use preloaded data when available
  const getCachedMonthData = (year, month, viewMode) => {
    if (!calendarCache) return null;
    
    const cacheKey = `${year}-${month}`;
    const cachedData = calendarCache[viewMode]?.[cacheKey];
    
    if (cachedData && cachedData.isPreloaded) {
      console.log(`📅 Using cached data for ${year}-${month} in ${viewMode} mode`);
      return cachedData;
    }
    
    return null;
  };
  
  // MEMOIZE THRESHOLD RANGE - prevent jumping during slider interaction
  const thresholdRange = useMemo(() => {
    // Use custom values if set, otherwise calculate from transactions
    if (customMinValue !== null && customMaxValue !== null) {
      return { min: customMinValue, max: customMaxValue };
    }
    
    if (!memoizedTransactions || !memoizedTransactions.length) return { min: 0, max: 1000 };
    
    try {
      // Calculate daily expenses for all days across all months
      const dailyExpenses = {};
      memoizedTransactions.forEach(t => {
        // Handle backend date format safely
        let transactionDate;
        if (t.datetime) {
          transactionDate = new Date(t.datetime);
        } else if (t.date) {
          const dateStr = t.date.replace(/\./g, '-');
          transactionDate = new Date(dateStr);
        } else {
          return;
        }
        
        // Validate date
        if (isNaN(transactionDate.getTime())) {
          console.warn('📅 Invalid transaction date:', t.date || t.datetime);
          return;
        }
        
        // Only count expenses (negative amounts)
        const amount = t.amount || 0;
        if (amount < 0) {
          const dateKey = `${transactionDate.getFullYear()}-${transactionDate.getMonth()}-${transactionDate.getDate()}`;
          const expenseAmount = Math.abs(amount);
          dailyExpenses[dateKey] = (dailyExpenses[dateKey] || 0) + expenseAmount;
        }
      });
      
      const amounts = Object.values(dailyExpenses);
      if (amounts.length === 0) return { min: 0, max: 1000 };
      
      const min = Math.min(...amounts);
      const max = Math.max(...amounts);
      
      // Ensure min and max are valid numbers
      if (isNaN(min) || isNaN(max)) {
        console.warn('📊 Invalid threshold range calculated:', { min, max });
        return { min: 0, max: 1000 };
      }
      
      return { min, max };
    } catch (error) {
      console.error('📊 Error calculating threshold range:', error);
      return { min: 0, max: 1000 };
    }
  }, [memoizedTransactions, customMinValue, customMaxValue]);
  
  // REMOVED: Auto-initialization that was causing slider to jump
  // Let user manually set threshold value - no automatic resets
  
  // Cleanup timeout on unmount to prevent memory leaks
  useEffect(() => {
    return () => {
      if (thresholdTimeoutRef.current) {
        clearTimeout(thresholdTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (visible) {
      setIsAnimating(true);
      setRenderContent(true); // Start rendering content when opening
      // Even faster animation for calendar to reduce lag perception
      slideUpAnimationFast(slideAnimation, 80).start(() => {
        setIsAnimating(false);
      });
      
      // Immediate scroll without delay for faster response
      if (scrollViewRef.current) {
        scrollViewRef.current.scrollTo({ x: 0, y: 0, animated: false });
      }
    } else if (slideAnimation._value > 0) {
      setIsAnimating(true);
      // Faster close animation
      slideDownAnimationFast(slideAnimation, 60).start(() => {
        setIsAnimating(false);
        setRenderContent(false); // Stop rendering content after closing
      });
    }
  }, [visible]);

  // Calendar menu starts from line5 (bottom of screen - nav height)
  const defaultLine2Position = 286; // Same as SummaryPill top position
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine2Position = line2Position || defaultLine2Position;
  const actualLine5Position = line5Position || defaultLine5Position;
  
  // Menu should start from line5 and slide UP to line2
  const menuStartPosition = actualLine5Position; // Start from bottom
  const menuEndPosition = actualLine2Position;   // End at line2
  
  // Removed debug logging for better performance

  // Memoized month pairs generation - only regenerate when currentYear changes
  const generateMonthPairs = useMemo(() => {
    const result = [];
    const currentMonth = new Date().getMonth();
    const currentYearValue = new Date().getFullYear();
    
    // Create pairs of months for 2-column layout (6 rows of 2 months each)
    for (let i = 0; i < 12; i += 2) {
      const pair = [];
      
      // First month in pair
      pair.push({
        year: currentYear,
        month: i,
        key: `${currentYear}-${i}`,
        isCurrent: i === currentMonth && currentYear === currentYearValue
      });
      
      // Second month in pair (if exists)
      if (i + 1 < 12) {
        pair.push({
          year: currentYear,
          month: i + 1,
          key: `${currentYear}-${i + 1}`,
          isCurrent: (i + 1) === currentMonth && currentYear === currentYearValue
        });
      }
      
      result.push({
        id: `row-${Math.floor(i / 2)}`,
        months: pair
      });
    }
    
    return result;
  }, [currentYear]);

  // Handle year navigation with loading state
  const handlePreviousYear = () => {
    setIsLoading(true);
    setTimeout(() => {
      setCurrentYear(prev => prev - 1);
      setIsLoading(false);
    }, 50); // Small delay to show loading state
  };

  const handleNextYear = () => {
    setIsLoading(true);
    setTimeout(() => {
      setCurrentYear(prev => prev + 1);
      setIsLoading(false);
    }, 50); // Small delay to show loading state
  };

  // Handle year navigation with swipe gestures
  const handleSwipeLeft = () => {
    // Haptic feedback for year swipe - same as datepickermenu.js month swipe
    Vibration.vibrate(10); // Match datepicker vibration
    handleNextYear();
  };

  const handleSwipeRight = () => {
    // Haptic feedback for year swipe - same as datepickermenu.js month swipe  
    Vibration.vibrate(10); // Match datepicker vibration
    handlePreviousYear();
  };

  // Gesture handler for year swipe
  const onGestureEvent = ({ nativeEvent }) => {
    const { translationX, velocityX, state } = nativeEvent;
    
    if (state === 5) { // END state
      // Allow flexible swipe - short, medium, or long swipes
      if (Math.abs(translationX) > 30 || Math.abs(velocityX) > 300) {
        if (translationX > 0) {
          handleSwipeRight();
        } else {
          handleSwipeLeft();
        }
      }
    }
  };



  const headerBottomHeight = 50; // Header height increased by 30px total
  
  const menuHeight = menuStartPosition - menuEndPosition; // Height from line5 to line2
  
  // Centralized slide interpolation
  const slideTranslateY = createSlideInterpolation(slideAnimation, menuHeight);
  
  // Only unmount when fully closed and not animating
  if (!visible && !isAnimating && slideAnimation._value === 0) return null;

  return (
    <Animated.View 
      style={[
        styles.menuContainer,
        {
          top: menuEndPosition, // Position at line2 when visible
          height: menuHeight,   // Height from line2 to line5
          transform: [{ translateY: slideTranslateY }], // Slide from bottom
        },
        style
      ]}>
        {/* Menu Header - OUTSIDE PanGestureHandler for better touch responsiveness */}
        <View style={[styles.menuHeader, { height: headerBottomHeight }]}>
          <View style={styles.headerInner}>
            {/* Left spacer to balance the layout */}
            <View style={styles.headerSpacer} />
            
            {/* Center: Year with navigation arrows */}
            <View style={styles.yearNavigationContainer}>
              <TouchableOpacity 
                style={styles.yearNavButton} 
                onPress={handlePreviousYear}
                activeOpacity={0.6}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                delayPressIn={0}
                delayPressOut={0}
              >
                <Ionicons name="chevron-back" size={24} color="#64748b" />
              </TouchableOpacity>
              <Text style={styles.menuHeaderText}>{currentYear}</Text>
              <TouchableOpacity 
                style={styles.yearNavButton} 
                onPress={handleNextYear}
                activeOpacity={0.6}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                delayPressIn={0}
                delayPressOut={0}
              >
                <Ionicons name="chevron-forward" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            {/* Right side: View Mode Buttons - OUTSIDE gesture handler */}
            <View style={styles.headerViewModeContainer}>
              {/* Normal Mode - Gray button (Oval shape) */}
              <TouchableOpacity 
                style={[
                  styles.viewModeButton, 
                  styles.normalModeButtonOval,
                  viewMode === 'normal' && styles.viewModeButtonActive,
                  viewMode === 'normal' && styles.normalModeButtonOvalActive
                ]}
                onPress={() => {
                  if (isViewModeChanging || viewMode === 'normal') return;
                  console.log('🎯 Normal mode selected - viewMode changed to: normal');
                  setIsViewModeChanging(true);
                  setViewMode('normal');
                  setTimeout(() => setIsViewModeChanging(false), 300);
                }}
                activeOpacity={0.6}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                delayPressIn={0}
                delayPressOut={0}
                pressRetentionOffset={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <View style={styles.normalModeButtonInner} />
              </TouchableOpacity>
              
              {/* Summary Mode - Green/Red split button */}
              <TouchableOpacity 
                style={[styles.viewModeButton, viewMode === 'summary' && styles.viewModeButtonActive]}
                onPress={() => {
                  if (isViewModeChanging || viewMode === 'summary') return;
                  console.log('🎯 Summary mode selected - viewMode changed to: summary');
                  setIsViewModeChanging(true);
                  setViewMode('summary');
                  setTimeout(() => setIsViewModeChanging(false), 300);
                }}
                activeOpacity={0.6}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                delayPressIn={0}
                delayPressOut={0}
                pressRetentionOffset={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <View style={styles.summaryModeButtonInner} />
              </TouchableOpacity>
              
              {/* Heatmap Mode - Square button (always) */}
              <TouchableOpacity 
                style={[
                  styles.viewModeButton, 
                  styles.heatmapModeButton, // Always square
                  viewMode === 'heatmap' && styles.heatmapModeButtonActive // Special square active style
                ]}
                onPress={() => {
                  if (isViewModeChanging || viewMode === 'heatmap') return;
                  console.log('🎯 Heatmap mode selected - viewMode changed to: heatmap');
                  setIsViewModeChanging(true);
                  setViewMode('heatmap');
                  setTimeout(() => setIsViewModeChanging(false), 300);
                }}
                activeOpacity={0.6}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                delayPressIn={0}
                delayPressOut={0}
                pressRetentionOffset={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <View style={styles.heatmapModeButtonInner} />
              </TouchableOpacity>
              
              {/* Category Mode - Orange button */}
              <TouchableOpacity 
                style={[styles.viewModeButton, viewMode === 'category' && styles.viewModeButtonActive]}
                onPress={() => {
                  if (isViewModeChanging || viewMode === 'category') return;
                  console.log('🎯 Category mode selected - viewMode changed to: category');
                  setIsViewModeChanging(true);
                  setViewMode('category');
                  setTimeout(() => setIsViewModeChanging(false), 300);
                }}
                activeOpacity={0.6}
                hitSlop={{ top: 15, bottom: 15, left: 15, right: 15 }}
                delayPressIn={0}
                delayPressOut={0}
                pressRetentionOffset={{ top: 15, bottom: 15, left: 15, right: 15 }}
              >
                <View style={styles.categoryModeButtonInner} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      
      {/* Content area - ScrollView covers entire content area */}
      <ScrollView
        ref={scrollViewRef}
        style={{ 
          flex: 1, 
          marginTop: 0,
          position: 'relative',
        }}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: 150,
        }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate={0.99}
        bounces={false}
        removeClippedSubviews={true}
        maxToRenderPerBatch={4}
        initialNumToRender={6}
        windowSize={10}
        getItemLayout={null}
        keyboardShouldPersistTaps="handled"
        contentOffset={{ x: 0, y: 0 }}
      >
        <View style={styles.fadeOverlay}>
          <View style={styles.fadeBottom} />
          <View style={styles.fadeTop} />
        </View>
        
        {/* Hungarian Title for each view mode */}
        <View style={styles.viewModeTitleContainer}>
          <Text style={styles.viewModeTitle}>
            {viewMode === 'normal' && 'Küszöbérték nézet'}
            {viewMode === 'summary' && 'Összefoglaló'}
            {viewMode === 'heatmap' && 'Hőtérkép'}
            {viewMode === 'category' && 'Domináns kategória'}
          </Text>
        </View>
        
        {/* Month Cards Content - Optimized with proper memoization */}
        {renderContent && !isViewModeChanging ? (
          EMERGENCY_FAST_MODE ? (
            // ⚡ EMERGENCY FAST MODE: Simple placeholder cards
            <View style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
            }}>
              {generateMonthPairs.map((rowData) => 
                rowData.months.map((monthData) => (
                  <View
                    key={`${monthData.key}-${viewMode}-simple`}
                    style={{
                      width: '48%',
                      backgroundColor: '#f8fafc',
                      borderRadius: 15,
                      padding: 16,
                      marginBottom: 15,
                      alignItems: 'center',
                      borderWidth: 1,
                      borderColor: '#e2e8f0',
                    }}
                  >
                    <Text style={{ fontSize: 16, fontWeight: '600', color: '#1e293b' }}>
                      {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][monthData.month]} {monthData.year}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#64748b', marginTop: 8 }}>
                      Fast Mode
                    </Text>
                  </View>
                ))
              )}
            </View>
          ) : (
            <View 
              key={`calendar-grid-${componentKey}`}
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
              }}>
              {generateMonthPairs.map((rowData) => 
                rowData.months.map((monthData) => {
                  // Try to get cached data first for faster rendering
                  const cachedData = getCachedMonthData(monthData.year, monthData.month, viewMode);
                  
                  return (
                    <MonthCard
                      key={`${monthData.key}-${viewMode}-${componentKey}`}
                      year={monthData.year}
                      month={monthData.month}
                      transactions={cachedData?.transactions || memoizedTransactions}
                      categories={cachedData?.categories || categories}
                      categoryRefreshTrigger={categoryRefreshTrigger}
                      locale="en"
                      style={{ width: '48%', marginBottom: 15 }}
                      onPress={onMonthSelect}
                      viewMode={viewMode}
                      thresholdValue={thresholdValue}
                      heatmapMinValue={heatmapMinValue}
                      heatmapMaxValue={heatmapMaxValue}
                      heatmapCurrentValue={heatmapCurrentValue}
                      // Pass cached stats if available for instant rendering
                      cachedStats={cachedData?.monthStats}
                      isPreloaded={cachedData?.isPreloaded}
                    />
                  );
                })
              )}
            </View>
          )
        ) : isViewModeChanging ? (
          <View style={{ 
            height: 200, 
            justifyContent: 'center', 
            alignItems: 'center',
            marginTop: 50
          }}>
            <Text style={{ 
              fontSize: 14, 
              color: '#64748b', 
              fontWeight: '500' 
            }}>
              Nézet váltása...
            </Text>
          </View>
        ) : (
          <View style={{ height: 1080 }} />
        )}
      </ScrollView>
      
      {/* Threshold Slider - only show in normal mode, outside ScrollView */}
      {viewMode === 'normal' && thresholdRange.min !== thresholdRange.max && (
        <View style={[
          styles.thresholdSliderContainer,
          {
            bottom: (isEditingThreshold || isEditingMin || isEditingMax) ? 200 : 40, // Move higher when editing to avoid keyboard
          }
        ]}>
          {!isEditingThreshold ? (
            <TouchableOpacity
              onPress={() => setIsEditingThreshold(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.thresholdLabel}>
                Küszöbérték: {Math.round(thresholdValue).toLocaleString()} Ft
              </Text>
            </TouchableOpacity>
          ) : (
            <TextInput
              style={styles.thresholdInput}
              value={Math.round(thresholdValue).toString()}
              onChangeText={(text) => {
                // Allow clearing the input or typing new values
                if (text === '') {
                  // Allow empty input temporarily
                  return;
                }
                const numericValue = parseInt(text.replace(/[^0-9]/g, '')) || 0;
                // Update value immediately without range validation during typing
                setThresholdValue(numericValue);
              }}
              onSubmitEditing={(event) => {
                const inputValue = event.nativeEvent.text;
                const numericValue = parseInt(inputValue.replace(/[^0-9]/g, '')) || 0;
                
                // Validate range only on submit
                if (numericValue < thresholdRange.min || numericValue > thresholdRange.max) {
                  // Reset to previous valid value if out of range
                  setThresholdValue(Math.max(thresholdRange.min, Math.min(thresholdRange.max, numericValue)));
                  return; // Don't exit editing mode
                }
                
                // Only exit editing if value is valid
                setThresholdValue(numericValue);
                setIsEditingThreshold(false);
              }}
              onBlur={() => {
                // On blur, ensure value is within valid range
                const currentValue = Math.max(thresholdRange.min, Math.min(thresholdRange.max, thresholdValue));
                setThresholdValue(currentValue);
                setIsEditingThreshold(false);
              }}
              keyboardType="numeric"
              placeholder={`${Math.round(thresholdValue)}`}
              selectTextOnFocus={true}
              autoFocus={true}
            />
          )}
          <View style={[styles.sliderWrapper, { backgroundColor: 'transparent' }]}>
            <Slider
              style={[styles.thresholdSlider, { backgroundColor: 'transparent' }]}
              minimumValue={thresholdRange.min}
              maximumValue={thresholdRange.max}
              value={thresholdValue}
              step={1}
              onValueChange={(value) => {
                // No state updates during dragging to prevent jumping
                lastSwipeValueRef.current = value;
              }}
              onSlidingComplete={(value) => {
                // Only update state when sliding is complete
                setThresholdValue(value);
              }}
              minimumTrackTintColor="#06b6d4"
              maximumTrackTintColor="#e2e8f0"
              thumbStyle={{ backgroundColor: '#06b6d4', width: 20, height: 20, borderRadius: 10 }}
              thumbTintColor="#06b6d4"
              trackStyle={[styles.sliderTrack, { backgroundColor: 'transparent' }]}
              tapToSeek={false}
              allowTouchTrack={false}
            />
          </View>
          <View style={styles.thresholdLabels}>
            {/* Editable Min Value */}
            {!isEditingMin ? (
              <TouchableOpacity onPress={() => {
                setTempMinValue(Math.round(thresholdRange.min).toString());
                setIsEditingMin(true);
              }}>
                <Text style={styles.thresholdEndLabel}>
                  Min: {Math.round(thresholdRange.min).toLocaleString()} Ft
                </Text>
              </TouchableOpacity>
            ) : (
              <TextInput
                style={styles.thresholdMinMaxInput}
                value={tempMinValue}
                onChangeText={(text) => {
                  // Allow any input including empty string
                  setTempMinValue(text);
                }}
                onSubmitEditing={() => {
                  const numericValue = parseInt(tempMinValue.replace(/\D/g, '')) || 0;
                  // Allow any value - auto-correct to minimum possible (0)
                  const correctedValue = Math.max(0, numericValue);
                  setCustomMinValue(correctedValue);
                  setIsEditingMin(false);
                }}
                onBlur={() => {
                  const numericValue = parseInt(tempMinValue.replace(/\D/g, '')) || 0;
                  // On blur, auto-correct to minimum possible (0)
                  const correctedValue = Math.max(0, numericValue);
                  setCustomMinValue(correctedValue);
                  setIsEditingMin(false);
                }}
                keyboardType="numeric"
                autoFocus={true}
                placeholder="Min érték"
                selectTextOnFocus={true}
              />
            )}
            
            {/* Editable Max Value */}
            {!isEditingMax ? (
              <TouchableOpacity onPress={() => {
                setTempMaxValue(Math.round(thresholdRange.max).toString());
                setIsEditingMax(true);
              }}>
                <Text style={styles.thresholdEndLabel}>
                  Max: {Math.round(thresholdRange.max).toLocaleString()} Ft
                </Text>
              </TouchableOpacity>
            ) : (
              <TextInput
                style={styles.thresholdMinMaxInput}
                value={tempMaxValue}
                onChangeText={(text) => {
                  // Allow any input including empty string
                  setTempMaxValue(text);
                }}
                onSubmitEditing={() => {
                  const numericValue = parseInt(tempMaxValue.replace(/\D/g, '')) || 1000;
                  // Allow any value - auto-correct to minimum possible (min + 1)
                  const correctedValue = Math.max(thresholdRange.min + 1, numericValue);
                  setCustomMaxValue(correctedValue);
                  setIsEditingMax(false);
                }}
                onBlur={() => {
                  const numericValue = parseInt(tempMaxValue.replace(/\D/g, '')) || 1000;
                  // On blur, auto-correct to minimum possible (min + 1)
                  const correctedValue = Math.max(thresholdRange.min + 1, numericValue);
                  setCustomMaxValue(correctedValue);
                  setIsEditingMax(false);
                }}
                keyboardType="numeric"
                autoFocus={true}
                placeholder="Max érték"
                selectTextOnFocus={true}
              />
            )}
          </View>
        </View>
      )}

      {/* Heatmap Maximum Slider - only show in heatmap mode */}
      {viewMode === 'heatmap' && (
        <View style={[
          styles.thresholdSliderContainer,
          {
            bottom: (isEditingHeatmapMax || isEditingHeatmapMin || isEditingHeatmapRangeMax) ? 200 : 40, // Move higher when editing to avoid keyboard
          }
        ]}>
          {!isEditingHeatmapMax ? (
            <TouchableOpacity
              onPress={() => {
                setTempHeatmapCurrentValue(Math.round(heatmapCurrentValue).toString());
                setIsEditingHeatmapMax(true);
              }}
              activeOpacity={0.7}
            >
              <Text style={styles.thresholdLabel}>
                Aktuális színezés: {Math.round(heatmapCurrentValue).toLocaleString()} Ft
              </Text>
            </TouchableOpacity>
          ) : (
            <TextInput
              style={styles.thresholdInput}
              value={tempHeatmapCurrentValue}
              onChangeText={(text) => {
                setTempHeatmapCurrentValue(text);
              }}
              onSubmitEditing={(event) => {
                const inputValue = event.nativeEvent.text;
                const numericValue = parseInt(inputValue.replace(/[^0-9]/g, '')) || 10000;
                setHeatmapCurrentValue(Math.max(heatmapMinValue, Math.min(heatmapMaxValue, numericValue)));
                setIsEditingHeatmapMax(false);
              }}
              onBlur={() => {
                const numericValue = parseInt(tempHeatmapCurrentValue.replace(/[^0-9]/g, '')) || 10000;
                const correctedValue = Math.max(heatmapMinValue, Math.min(heatmapMaxValue, numericValue));
                setHeatmapCurrentValue(correctedValue);
                setIsEditingHeatmapMax(false);
              }}
              keyboardType="numeric"
              placeholder={`${Math.round(heatmapCurrentValue)}`}
              selectTextOnFocus={true}
              autoFocus={true}
            />
          )}
          <View style={[styles.sliderWrapper, { backgroundColor: 'transparent' }]}>
            {/* Custom gradient track background */}
            <View style={{
              position: 'absolute',
              left: 10,  // Account for thumb radius (20px/2 = 10px)
              right: 10, // Account for thumb radius (20px/2 = 10px)
              top: '50%',
              marginTop: -2,
              height: 4,
              backgroundColor: '#e2e8f0',
              borderRadius: 2,
              zIndex: 1,
            }}>
              {/* Gradient overlay from left to grab point position */}
              <View style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: `${((heatmapCurrentValue - heatmapMinValue) / (heatmapMaxValue - heatmapMinValue)) * 100}%`,
                backgroundColor: 'transparent',
                borderRadius: 2,
                overflow: 'hidden',
              }}>
                <LinearGradient
                  colors={[
                    'rgb(255, 255, 255)',        // Pure white at start (0% intensity)
                    'rgb(230, 245, 250)',        // Very light turquoise (stretched to 22.5% position)
                    'rgb(204, 234, 244)',        // Light turquoise (stretched to 37.5% position)
                    'rgb(179, 224, 239)',        // Medium-light turquoise (stretched to 60% position)
                    'rgb(153, 213, 234)',        // Medium turquoise (75% intensity)
                    'rgb(128, 203, 229)',        // Medium-strong turquoise (87.5% intensity)
                    'rgb(102, 192, 223)',        // Strong turquoise (95% intensity)
                    'rgb(6, 182, 212)',          // Max turquoise at grab point (100% intensity)
                  ]}
                  locations={[0, 0.225, 0.375, 0.6, 0.75, 0.875, 0.95, 1.0]}  // Stretched 0-40% range to 0-60%
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{
                    flex: 1,
                    borderRadius: 2,
                  }}
                />
              </View>
            </View>
            <Slider
              style={[
                styles.thresholdSlider, 
                { 
                  backgroundColor: 'transparent', 
                  zIndex: 2,
                  marginHorizontal: 0,  // Ensure no horizontal margins
                  paddingHorizontal: 0, // Ensure no horizontal padding
                }
              ]}
              minimumValue={heatmapMinValue}
              maximumValue={heatmapMaxValue}
              value={heatmapCurrentValue}
              step={100}
              onValueChange={(value) => {
                // No state updates during dragging to prevent jumping
                lastHeatmapValueRef.current = value;
              }}
              onSlidingComplete={(value) => {
                // Update current position when sliding is complete
                setHeatmapCurrentValue(value);
              }}
              minimumTrackTintColor="transparent"
              maximumTrackTintColor="transparent"
              thumbStyle={{ backgroundColor: '#06b6d4', width: 20, height: 20, borderRadius: 10 }}
              thumbTintColor="#06b6d4"
              trackStyle={[
                styles.sliderTrack, 
                { 
                  backgroundColor: 'transparent',
                  marginHorizontal: 0,  // Remove any track margins
                  width: '100%',        // Ensure track spans full width
                }
              ]}
              tapToSeek={false}
              allowTouchTrack={false}
            />
          </View>
          <View style={styles.thresholdLabels}>
            {/* Editable Min Value */}
            {!isEditingHeatmapMin ? (
              <TouchableOpacity
                onPress={() => {
                  setTempHeatmapMinValue(Math.round(heatmapMinValue).toString());
                  setIsEditingHeatmapMin(true);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.thresholdEndLabel}>
                  Min: {Math.round(heatmapMinValue).toLocaleString()} Ft
                </Text>
              </TouchableOpacity>
            ) : (
              <TextInput
                style={styles.thresholdMinMaxInput}
                value={tempHeatmapMinValue}
                onChangeText={(text) => {
                  setTempHeatmapMinValue(text);
                }}
                onSubmitEditing={(event) => {
                  const inputValue = event.nativeEvent.text;
                  const numericValue = parseInt(inputValue.replace(/[^0-9]/g, '')) || 0;
                  setHeatmapMinValue(Math.max(0, numericValue));
                  setIsEditingHeatmapMin(false);
                }}
                onBlur={() => {
                  const numericValue = parseInt(tempHeatmapMinValue.replace(/[^0-9]/g, '')) || 0;
                  setHeatmapMinValue(Math.max(0, numericValue));
                  setIsEditingHeatmapMin(false);
                }}
                keyboardType="numeric"
                autoFocus={true}
                placeholder="Min érték"
                selectTextOnFocus={true}
              />
            )}

            {/* Editable Max Value */}
            {!isEditingHeatmapRangeMax ? (
              <TouchableOpacity
                onPress={() => {
                  setTempHeatmapMaxValue(Math.round(heatmapMaxValue).toString());
                  setIsEditingHeatmapRangeMax(true);
                }}
                activeOpacity={0.7}
              >
                <Text style={styles.thresholdEndLabel}>
                  Max: {Math.round(heatmapMaxValue).toLocaleString()} Ft
                </Text>
              </TouchableOpacity>
            ) : (
              <TextInput
                style={styles.thresholdMinMaxInput}
                value={tempHeatmapMaxValue}
                onChangeText={(text) => {
                  setTempHeatmapMaxValue(text);
                }}
                onSubmitEditing={(event) => {
                  const inputValue = event.nativeEvent.text;
                  const numericValue = parseInt(inputValue.replace(/[^0-9]/g, '')) || 50000;
                  setHeatmapMaxValue(Math.max(heatmapMinValue + 1000, numericValue));
                  setIsEditingHeatmapRangeMax(false);
                }}
                onBlur={() => {
                  const numericValue = parseInt(tempHeatmapMaxValue.replace(/[^0-9]/g, '')) || 50000;
                  const correctedValue = Math.max(heatmapMinValue + 1000, numericValue);
                  setHeatmapMaxValue(correctedValue);
                  setIsEditingHeatmapRangeMax(false);
                }}
                keyboardType="numeric"
                autoFocus={true}
                placeholder="Max érték"
                selectTextOnFocus={true}
              />
            )}
          </View>
        </View>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.white, // White background
    zIndex: 15, // Higher than basic content but lower than other menus
    elevation: 0,                // No elevation to prevent override
    borderTopLeftRadius: 30,     // Match header radius
    borderTopRightRadius: 30,    // Match header radius
    borderWidth: 1,              // Full border
    borderColor: theme.colors.gray200, // Grey border color
    borderBottomWidth: 0,        // No bottom border
    overflow: 'hidden',          // Ensure children respect border radius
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

  // Left spacer to balance the right-side view mode buttons
  headerSpacer: {
    width: 100, // Approximate width of view mode container to balance layout
  },

  // Year navigation container - groups year text with arrows (centered)
  yearNavigationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0, // No gap between arrows and year text
    flex: 1, // Take remaining space and center content
    marginLeft: 15, // Move 15px to the right
  },

  // Header View Mode Container - right side of header
  headerViewModeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ffffff', // Pure white background
    borderWidth: 1,
    borderColor: '#e2e8f0', // Light gray border
    borderRadius: 15,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 0,
    marginHorizontal: 0, // Remove horizontal margins for direct adjacency
  },
  
  // Year Navigation Button - larger touch area
  yearNavButton: {
    width: 48, // Increased from 32 to 48
    height: 48, // Increased from 32 to 48
    borderRadius: 24, // Increased from 16 to 24
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 0, // No margin for direct adjacency to year text
  },
  
  
  // Common View Mode Button Style - Circular (default)
  viewModeButton: {
    width: 20, // 2px larger than original 18px
    height: 20, // 2px larger than original 18px
    borderRadius: 10, // Circular
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1, // Original thin border
    borderColor: '#e2e8f0', // Original light border
  },
  
  viewModeButtonActive: {
    width: 24, // 4px larger than normal circular (20px -> 24px) - 1px bigger than before
    height: 24, // 4px larger than normal (20px -> 24px) - 1px bigger than before
    borderRadius: 12, // Circular proportional (24/2 = 12)
    borderWidth: 2, // Turquoise outline
    borderColor: '#06b6d4', // Turquoise color
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  
  // Heatmap Mode Button - Square parent container
  heatmapModeButton: {
    borderRadius: 0, // Override parent borderRadius for square shape
  },
  
  // Heatmap Mode Button Active - Square with larger size
  heatmapModeButtonActive: {
    width: 24, // Same as viewModeButtonActive - 1px bigger than before
    height: 24, // Same as viewModeButtonActive - 1px bigger than before
    borderRadius: 0, // Keep square even when active
    borderWidth: 2, // Turquoise outline
    borderColor: '#06b6d4', // Turquoise color
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  
  // Normal Mode Button - Circle shape with thick dark border
  normalModeButtonOval: {
    width: 20, // Same as height for perfect circle
    height: 20,
    borderRadius: 10, // Perfect circle (width/2)
    borderWidth: 2, // Thick border for threshold button
    borderColor: '#9ca3af', // Dark border for threshold button
  },
  
  normalModeButtonOvalActive: {
    width: 24, // Same as height for perfect circle when active - 1px bigger than before
    height: 24, // Same width for perfect circle - 1px bigger than before
    borderRadius: 12, // Perfect circle (width/2 = 24/2 = 12)
    borderWidth: 2, // Turquoise outline
    borderColor: '#06b6d4', // Turquoise color
  },
  
  // Normal Mode Button - Light Gray (matches card background)
  normalModeButtonInner: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    backgroundColor: '#f8fafc', // Light gray matching card background
  },
  
  // Summary Mode Button - Green/Red split
  summaryModeButtonInner: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    backgroundColor: '#22c55e', // Green background
    borderRightWidth: 10,
    borderRightColor: '#ef4444', // Red right half
  },
  
  // Heatmap Mode Button - White/Turquoise split (square shape)
  heatmapModeButtonInner: {
    width: '100%',
    height: '100%',
    borderRadius: 0, // Square shape instead of circle
    backgroundColor: '#ffffff', // White background
    borderRightWidth: 10,
    borderRightColor: '#06b6d4', // Turquoise right half
  },
  
  // Category Mode Button - Orange
  categoryModeButtonInner: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    backgroundColor: '#f97316', // Orange background
  },
  
  // Threshold Slider Styles - larger corner radius like log boxes
  thresholdSliderContainer: {
    position: 'absolute',
    bottom: 40, // Moved 10px up (was 30, now 40)
    left: 20,
    right: 20,
    backgroundColor: '#ffffff', // Solid white background
    borderRadius: 20, // Large corner radius like log boxes
    paddingHorizontal: 15,
    paddingVertical: 0, // Reduced by 10px total (was 10, then 5, now 0) for 20px less total height
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 5,
    zIndex: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0', // Light gray border
  },
  
  thresholdLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 10,
    marginTop: 5, // Move threshold title 5px down
  },
  
  sliderWrapper: {
    backgroundColor: 'transparent', // Ensure wrapper has no background
    overflow: 'hidden', // Prevent any internal backgrounds from showing
    marginBottom: 10, // Add 10px padding between slider and min-max labels
  },
  
  thresholdSlider: {
    width: '100%',
    height: 40,
    marginBottom: 0, // Removed bottom margin
    marginTop: 0, // Removed top margin
    paddingTop: 0, // Ensure no top padding
    paddingBottom: 0, // Ensure no bottom padding
    backgroundColor: 'transparent', // Explicitly transparent background
  },
  
  sliderThumb: {
    backgroundColor: '#06b6d4',
    width: 20,
    height: 20,
    borderRadius: 10, // Round thumb
  },
  
  sliderTrack: {
    backgroundColor: 'transparent', // Explicitly transparent
    borderRadius: 0,
    height: 2,
    borderWidth: 0, // No borders that might show white
  },
  
  thresholdLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  
  thresholdEndLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
    marginTop: -15, // Move min/max labels 15px up total (5px further up from current position)
    marginBottom: 5, // Add 5px bottom margin to redistribute space
  },
  
  thresholdInput: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 10,
    marginTop: 5,
    borderWidth: 1,
    borderColor: '#06b6d4',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#ffffff',
  },

  thresholdMinMaxInput: {
    fontSize: 12,
    fontWeight: '500',
    color: '#1e293b',
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#06b6d4',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#ffffff',
    minWidth: 80,
    marginTop: -15,
    marginBottom: 5,
  },
  
  // View Mode Title Styles
  viewModeTitleContainer: {
    alignItems: 'center',
    marginBottom: 15,
    marginTop: -15, // Reduced by 30px total (15 + 15 = 30px reduction)
  },
  
  viewModeTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b', // Dark gray
    textAlign: 'center',
    letterSpacing: 0.5,
    paddingTop: 10, // Add 10px padding to top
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
});

export default CalendarMenu;