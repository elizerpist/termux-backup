import React, { useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Dimensions,
} from 'react-native';

const { width } = Dimensions.get('window');

// Month card design styles - based on category card styling
const styles = {
  // Main Month Card Container - no inner horizontal padding
  monthCard: {
    width: '48%', // Match CategoryCard width exactly
    backgroundColor: '#f8fafc', // Lighter grey (was #f1f5f9)
    borderRadius: 15, // Match CategoryCard borderRadius
    paddingVertical: 12, // Only vertical padding
    paddingHorizontal: 0, // Remove horizontal padding to extend to borders
    marginBottom: 15, // Match CategoryCard marginBottom
    alignItems: 'center', // Match CategoryCard alignment initially
    borderWidth: 1,
    borderColor: '#e2e8f0', // Match CategoryCard border color
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 }, // Match CategoryCard shadow
    shadowOpacity: 0.1, // Match CategoryCard shadow
    shadowRadius: 3, // Match CategoryCard shadow
    elevation: 2, // Match CategoryCard elevation
    overflow: 'hidden', // Ensure content stays within borders
  },
  
  // Compact mode - smaller height, shows month name and calendar with corner indicators
  monthCardCompact: {
    minHeight: 140, // Compact height - slightly larger to accommodate calendar
    paddingVertical: 8,
  },
  
  // Expanded mode - larger height, shows all statistics and full calendar
  monthCardExpanded: {
    minHeight: 200, // Expanded height for statistics and enhanced calendar
    paddingVertical: 12,
  },
  
  // Month Header Section - ultra compact
  monthHeader: {
    flexDirection: 'column', // Stack vertically to save space
    alignItems: 'center',
    marginBottom: 5, // Add 5px spacing below header
    paddingBottom: 0, // Remove padding below header
    borderBottomWidth: 0, // Remove grey line
    borderBottomColor: 'transparent',
  },
  
  monthTitle: {
    fontSize: 12, // Even smaller font (14 -> 12)
    fontWeight: '600', // Match CategoryCard font weight
    color: '#1e293b',
    textAlign: 'center',
    marginBottom: 2, // Reduced from 4 to 2
  },
  
  // Month Statistics Section - ultra compact
  monthStats: {
    flexDirection: 'column', // Stack vertically
    alignItems: 'center',
    gap: 2, // Reduced from 4 to 2
  },
  
  monthStatsCount: {
    fontSize: 9, // Even smaller text (10 -> 9)
    color: '#64748b',
    fontWeight: '500',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 4, // Reduced from 6 to 4
    paddingVertical: 1, // Reduced from 2 to 1
    borderRadius: 3, // Reduced from 4 to 3
    textAlign: 'center',
  },
  
  monthStatsAmount: {
    fontSize: 10, // Smaller text (11 -> 10)
    fontWeight: '600',
    paddingHorizontal: 4, // Reduced from 6 to 4
    paddingVertical: 1, // Reduced from 2 to 1
    borderRadius: 3, // Reduced from 4 to 3
    textAlign: 'center',
  },
  
  expenseAmount: {
    color: '#dc2626',
    backgroundColor: 'transparent', // No background highlight
  },
  
  incomeAmount: {
    color: '#059669',
    backgroundColor: 'transparent', // No background highlight
  },
  
  // Calendar Grid Section - ultra compact with no bottom padding
  calendarGrid: {
    marginTop: 4, // Reduced from 8 to 4
    paddingHorizontal: 6, // Reduced from 8 to 6
    paddingBottom: 0, // Remove bottom padding completely
    width: '100%',
  },
  
  // Week Day Labels - full width
  weekDayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between', // Changed from space-around to space-between for alignment consistency
    marginBottom: 6,
    paddingHorizontal: 0, // Remove horizontal padding to match day rows
    width: '100%',
  },
  
  weekDayLabel: {
    flex: 1,
    textAlign: 'center',
    fontSize: 8, // Even smaller (9 -> 8)
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.2, // Reduced letter spacing
  },
  
  // Day Rows - ultra compact with minimal bottom margin for last row
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between', // Changed from space-around to space-between for even distribution
    marginBottom: 2, // Reduced from 3 to 2
    paddingHorizontal: 0, // Remove horizontal padding to prevent offset issues
    width: '100%',
  },
  
  // Last day row with no bottom margin
  lastDayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between', // Changed from space-around to space-between for even distribution
    marginBottom: 0, // No bottom margin for last row
    paddingHorizontal: 0, // Remove horizontal padding to prevent offset issues
    width: '100%',
  },
  
  // Individual Day Cells - square shape for optimal circle display
  dayCell: {
    flex: 1,
    aspectRatio: 1, // Square cells - width = height
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 3,
    position: 'relative',
    // Square cells provide equal space for circles
  },
  
  // Day Cell States - minimal styling, no white boxes
  normalDayCell: {
    backgroundColor: 'transparent', // No background for normal days
    borderWidth: 0, // No borders
    borderColor: 'transparent',
  },
  
  todayCell: {
    backgroundColor: '#06b6d4', // Cyan background
    borderRadius: 50, // Large radius = perfect circle in square cell
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 2,
    // Fill entire square cell as circle
  },
  
  // selectedDayCell: removed - no manual selection allowed
  
  hasTransactionCell: {
    backgroundColor: 'transparent', // No background for transaction days
    borderRadius: 0, // No border radius
    borderWidth: 0, // No border
    borderColor: 'transparent',
  },
  
  emptyDayCell: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    opacity: 0,
  },
  
  // Day Text Styles - grey numbers
  dayText: {
    fontSize: 10, // Reduced from 12 to 10
    fontWeight: '600', // Match CategoryCard fontWeight
    color: '#64748b', // Grey color instead of dark
    textAlign: 'center',
  },
  
  todayText: {
    color: 'white',
    fontWeight: '600', // Consistent fontWeight
  },
  
  // selectedDayText: removed - no manual selection allowed
  
  hasTransactionText: {
    color: '#64748b', // Grey color instead of blue
    fontWeight: '600',
  },
  
  emptyDayCell: {
    opacity: 0,
  },
  
  // Transaction Indicator Dot
  transactionIndicator: {
    position: 'absolute',
    bottom: 2,
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#06b6d4', // Use theme primary
  },
  
  // Multiple transaction indicators
  multipleTransactionIndicator: {
    position: 'absolute',
    bottom: 2,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 1,
  },
  
  indicatorDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#06b6d4', // Use theme primary
  },
  
  expenseIndicator: {
    backgroundColor: '#ef4444', // Match CategoryCard red
  },
  
  incomeIndicator: {
    backgroundColor: '#22c55e', // Match CategoryCard green
  },
  
  // Corner indicators for transaction types in compact mode
  cornerIndicator: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  
  topLeftCorner: {
    top: 1,
    left: 4, // Moved right by 1px more (was 3, now 4)
  },
  
  topRightCorner: {
    top: 1,
    right: 4, // Moved left by 1px more (was 3, now 4)
  },
  
  incomeCornerIndicator: {
    backgroundColor: '#22c55e', // Green for income
  },
  
  expenseCornerIndicator: {
    backgroundColor: '#ef4444', // Red for expense
  },
  
  // Empty space for months without transactions in summary mode
  monthStatsEmpty: {
    height: 18, // Same height as monthStatsAmount text to maintain consistent spacing
    marginVertical: 2, // Same margin as the text elements
  },
  
  // Heatmap cell styles for expense intensity
  heatmapLight: {
    backgroundColor: 'rgba(6, 182, 212, 0.2)', // Light turquoise (20% opacity)
  },
  
  heatmapMedium: {
    backgroundColor: 'rgba(6, 182, 212, 0.5)', // Medium turquoise (50% opacity)
  },
  
  heatmapHeavy: {
    backgroundColor: '#06b6d4', // Full turquoise (FAB color)
  },

  // Today cell in heatmap mode - maintains flex layout
  heatmapToday: {
    backgroundColor: '#06b6d4', // Full turquoise (FAB color) for today
    // Keep flex: 1 from dayCell to maintain grid alignment
    // Do NOT override flex, width, or height
  },
  
  // Category circle styles for dominant category visualization
  categoryCircleCell: {
    backgroundColor: 'transparent', // No background, circle will be overlaid
  },
  
  categoryCircle: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 50, // Large radius = perfect circle in square cell
    justifyContent: 'center',
    alignItems: 'center',
    // Fill entire square cell as circle
  },
  
  categoryCircleText: {
    color: 'white', // White text on colored background
    fontWeight: '600',
    zIndex: 1, // Ensure text appears above circle
  },

  // Threshold text style - only text color change
  thresholdText: {
    color: '#9ca3af', // Gray text for threshold cells
    fontWeight: '700', // Bold text to indicate threshold met
  },
  
  // Threshold cell style - gray oval border with inset positioning
  thresholdCell: {
    borderWidth: 1,
    borderColor: '#9ca3af', // Gray border
    borderRadius: 8, // Smaller radius for tighter fit
    // Use pseudo-inset approach with internal spacing
  },

  // Today cell in threshold mode - same as todayCell but overrides threshold
  todayThresholdCell: {
    backgroundColor: '#06b6d4', // Same color as todayCell
    borderRadius: 50, // Large radius = perfect circle in square cell
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 2,
    borderWidth: 0, // Override threshold border
    borderColor: 'transparent', // Override threshold border color
    // Fill entire square cell as circle
  },
};

// Month names in different languages
const monthNames = {
  en: ['January', 'February', 'March', 'April', 'May', 'June',
       'July', 'August', 'September', 'October', 'November', 'December'],
  hu: ['Január', 'Február', 'Március', 'Április', 'Május', 'Június',
       'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'],
};

const weekDayNames = {
  en: ['M', 'T', 'W', 'T', 'F', 'S', 'S'], // Monday first
  hu: ['H', 'K', 'S', 'C', 'P', 'S', 'V'], // Hétfő first
};

// Helper functions
const getDaysInMonth = (year, month) => {
  return new Date(year, month + 1, 0).getDate();
};

const getFirstDayOfMonth = (year, month) => {
  // Convert Sunday=0 system to Monday=0 system
  const day = new Date(year, month, 1).getDay();
  return day === 0 ? 6 : day - 1; // Sunday becomes 6, Monday becomes 0
};

const formatCurrency = (amount) => {
  return `${amount.toLocaleString()} Ft`;
};

// Enhanced Day Cell Component with corner transaction indicators, heatmap, and category circles
const DayCell = React.memo(({ 
  day, 
  dayProps = {},
  viewMode = 'normal',
  getCategoryColor = null,
  nuclearForceRender = 0
}) => {
  if (!day) {
    return <View style={[styles.dayCell, styles.emptyDayCell]} />;
  }

  // ULTRA-OPTIMIZED: Use pre-computed props
  const cellData = dayProps ? dayProps[day] : null;
  if (!day || !cellData) {
    return <View style={[styles.dayCell, styles.emptyDayCell]} />;
  }

  const { hasTransactions, transactionTypes, isToday, meetsThreshold, dominantCategory, heatmapOverlays } = cellData;
  
  // OPTIMIZED: Pre-compute styles
  let cellStyle = [styles.dayCell, styles.normalDayCell];
  let categoryCircleColor = null;
  
  // Pre-computed category color
  if (viewMode === 'category' && dominantCategory && getCategoryColor) {
    categoryCircleColor = getCategoryColor(dominantCategory);
  }
  
  if (isToday && (viewMode === 'normal' || viewMode === 'summary')) {
    if (viewMode === 'normal' && meetsThreshold) {
      cellStyle.push(styles.todayThresholdCell);
    } else {
      cellStyle.push(styles.todayCell);
    }
  } else if (viewMode === 'category' && categoryCircleColor) {
    cellStyle.push(styles.categoryCircleCell);
  } else if (hasTransactions) {
    cellStyle.push(styles.hasTransactionCell);
  }
      
  const textStyle = (isToday && (viewMode === 'normal' || viewMode === 'summary'))
    ? [styles.dayText, styles.todayText]
    : hasTransactions 
      ? [styles.dayText, styles.hasTransactionText]
      : [styles.dayText];

  // REMOVED: getHeatmapOverlays - now pre-computed at month level

  // Enhanced transaction indicators - only show when summary mode is enabled
  const showCornerIndicators = hasTransactions && !isToday && viewMode === 'summary';
  const showBottomIndicators = false; // Disable bottom indicators, only use corner indicators
  
  const hasIncome = transactionTypes && transactionTypes.includes('income');
  const hasExpense = transactionTypes && transactionTypes.includes('expense');
  
  return (
    <View style={cellStyle}>
      {/* OPTIMIZED: Use pre-computed heatmap overlays */}
      {heatmapOverlays && heatmapOverlays.showWhiteSquares && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#ffffff', // Full white background like cyan overlay
          borderRadius: 3, // Same border radius as cyan overlay
          pointerEvents: 'none',
          zIndex: 1,
        }} />
      )}
      
      {/* Heatmap overlays - cyan layer */}
      {heatmapOverlays && heatmapOverlays.cyanOpacity && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#06b6d4', // Cyan color
          opacity: heatmapOverlays.cyanOpacity,
          borderRadius: 3,
          pointerEvents: 'none',
          zIndex: 1,
        }} />
      )}
      
      {/* Heatmap overlays - white layer */}
      {heatmapOverlays && heatmapOverlays.whiteOpacity > 0 && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: '#ffffff', // White color
          opacity: heatmapOverlays.whiteOpacity,
          borderRadius: 3,
          pointerEvents: 'none',
          zIndex: 2,
        }} />
      )}


      {/* Category circle background for category mode */}
      {viewMode === 'category' && categoryCircleColor && (
        <View style={[
          styles.categoryCircle,
          { backgroundColor: categoryCircleColor, zIndex: 3 }
        ]}>
          <Text style={[
            textStyle,
            styles.categoryCircleText
          ]}>{day}</Text>
        </View>
      )}
      
      {/* Regular text when NOT in category mode or no dominant category */}
      {!(viewMode === 'category' && categoryCircleColor) && (
        <Text style={[textStyle, { zIndex: 3 }]}>{day}</Text>
      )}

      {/* Threshold border overlay - perfect circle like today cell */}
      {viewMode === 'normal' && meetsThreshold && !isToday && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderWidth: 1,
          borderColor: '#9ca3af',
          borderRadius: 50, // Large radius = perfect circle in square cell
          backgroundColor: 'transparent',
          pointerEvents: 'none',
          zIndex: 0,
        }} />
      )}

      
      {/* Corner indicators for compact mode */}
      {showCornerIndicators && (
        <>
          {hasIncome && (
            <View style={[styles.cornerIndicator, styles.topLeftCorner, styles.incomeCornerIndicator]} />
          )}
          {hasExpense && (
            <View style={[styles.cornerIndicator, styles.topRightCorner, styles.expenseCornerIndicator]} />
          )}
        </>
      )}
      
      {/* Bottom indicators for expanded mode */}
      {showBottomIndicators && (
        transactionTypes.length > 1 ? (
          <View style={styles.multipleTransactionIndicator}>
            {hasExpense && <View style={[styles.indicatorDot, styles.expenseIndicator]} />}
            {hasIncome && <View style={[styles.indicatorDot, styles.incomeIndicator]} />}
          </View>
        ) : (
          <View style={[
            styles.transactionIndicator, 
            transactionTypes[0] === 'expense' ? styles.expenseIndicator : styles.incomeIndicator
          ]} />
        )
      )}
    </View>
  );
});

// Ultra-Optimized Month Card Component with enhanced React.memo
export const MonthCard = React.memo(({ 
  year, 
  month, 
  transactions = [],
  categories = [], // Add categories prop for dynamic color lookup
  categoryRefreshTrigger = 0, // Force refresh trigger from parent
  locale = 'en',
  onPress,
  style,
  viewMode = 'normal', // 'normal', 'summary', 'heatmap', 'category'
  thresholdValue = 0, // Threshold value for normal mode
  heatmapMinValue = 0, // Minimum value for heatmap (white)
  heatmapMaxValue = 50000, // Maximum value for heatmap (max cyan)
  heatmapCurrentValue = 10000, // Current slider position - controls where max cyan appears
  cachedStats = null, // Preloaded stats from CalendarPreloader
  isPreloaded = false // Flag indicating if this month data is preloaded
}) => {
  // Memoized category signature for stable keys
  const categorySignature = useMemo(() => {
    if (!categories || !Array.isArray(categories)) {
      return [];
    }
    return categories.map(c => ({
      id: c?.id, 
      color: c?.color || c?.backgroundColor, 
      transactionCategoryID: c?.transactionCategoryID
    }));
  }, [categories]);
  
  const componentKey = useMemo(() => 
    `monthcard-${year}-${month}-${viewMode}-${categoryRefreshTrigger}`,
    [year, month, viewMode, categoryRefreshTrigger]
  );
  const daysInMonth = new Date(year, month, 0).getDate();
  const firstDay = new Date(year, month - 1, 1).getDay();
  const today = new Date();

  // Heatmap color calculation function with 10-step gradient
  const getHeatmapColor = (amount) => {
    if (viewMode !== 'heatmap') return '#f8fafc'; // Default light gray
    
    const absAmount = Math.abs(amount);
    
    // If amount is at or below minimum, keep original gray
    if (absAmount <= heatmapMinValue) {
      return '#f8fafc'; // Original gray color
    }
    
    // Calculate percentage from min to slider position (0 = min, 1 = slider position = max cyan)
    // Everything above slider position gets max cyan
    const percentage = Math.min(1, (absAmount - heatmapMinValue) / (heatmapCurrentValue - heatmapMinValue));
    
    // 10-step color gradient with at least 10% increments
    const step = Math.floor(percentage * 10) / 10; // Round to nearest 10%
    
    // Color steps: white -> light gray -> gray -> light cyan -> cyan -> max cyan
    const colorSteps = [
      { r: 255, g: 255, b: 255 }, // 0% - White
      { r: 250, g: 250, b: 250 }, // 10% - Very light gray
      { r: 245, g: 245, b: 245 }, // 20% - Light gray
      { r: 240, g: 240, b: 240 }, // 30% - Light gray
      { r: 235, g: 240, b: 245 }, // 40% - Very light cyan hint
      { r: 230, g: 245, b: 250 }, // 50% - Light cyan hint (fehéresszürke)
      { r: 220, g: 240, b: 250 }, // 60% - Stronger cyan hint
      { r: 200, g: 235, b: 250 }, // 70% - Light cyan
      { r: 150, g: 220, b: 245 }, // 80% - Medium cyan
      { r: 100, g: 200, b: 240 }, // 90% - Strong cyan
      { r: 6, g: 182, b: 212 }     // 100% - Max cyan (teljes türkiz)
    ];
    
    const stepIndex = Math.min(10, Math.floor(percentage * 10));
    const color = colorSteps[stepIndex] || colorSteps[0]; // Fallback to white if undefined
    
    return `rgb(${color.r}, ${color.g}, ${color.b})`;
  };
  
  // Memoized transaction filtering - only recalculate when transactions, year, or month change
  const monthTransactions = useMemo(() => {
    return transactions.filter(t => {
      // Handle backend date format same as App.js
      let transactionDate;
      
      if (t.datetime) {
        transactionDate = new Date(t.datetime);
      } else if (t.date) {
        // Convert "2025.09.14" format to proper date
        const dateStr = t.date.replace(/\./g, '-'); // "2025-09-14"
        transactionDate = new Date(dateStr);
      } else {
        console.warn('📊 Transaction has no date:', t);
        return false;
      }
      
      return transactionDate.getFullYear() === year && transactionDate.getMonth() === month;
    });
  }, [transactions, year, month]);
  
  // OPTIMIZED: Use cached stats if available, otherwise calculate
  const monthStats = useMemo(() => {
    // If we have cached stats from preloader, use them for instant rendering
    if (cachedStats && isPreloaded) {
      return {
        count: cachedStats.count,
        expense: cachedStats.expense,
        income: cachedStats.income,
        balance: cachedStats.income - cachedStats.expense
      };
    }
    
    // Otherwise calculate normally
    const stats = { count: 0, expense: 0, income: 0, balance: 0 };
    monthTransactions.forEach(t => {
      stats.count++;
      // Use actual data format: transaction.amount > 0 = income, < 0 = expense
      const amount = t.amount || 0;
      if (amount < 0) {
        // Negative amount = expense
        const expenseAmount = Math.abs(amount);
        stats.expense += expenseAmount;
        stats.balance -= expenseAmount;
      } else if (amount > 0) {
        // Positive amount = income
        stats.income += amount;
        stats.balance += amount;
      }
    });
    return stats;
  }, [monthTransactions, cachedStats, isPreloaded, year, month]);
  
  // OPTIMIZED: Memoized overlay style calculation
  const getOverlayStyle = useMemo(() => {
    if (viewMode !== 'summary' || monthStats.count === 0) {
      return null;
    }
    
    const isPositive = monthStats.balance > 0;
    const overlayColor = isPositive ? 'rgba(34, 197, 94, 0.1)' : 'rgba(239, 68, 68, 0.1)'; // Very subtle overlay
    
    return {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: overlayColor,
      borderRadius: 15,
      pointerEvents: 'none', // Allow touches to pass through
      zIndex: 1, // Ensure it appears above the card background
    };
  }, [viewMode, monthStats.count, monthStats.balance]);
  
  // OPTIMIZED: Memoized calendar weeks generation
  const calendarWeeks = useMemo(() => {
    const weeks = [];
    // Calculate actual weeks needed (not always 6)
    const totalWeeks = Math.ceil((daysInMonth + firstDay) / 7);
    
    // Create only the needed weeks
    for (let week = 0; week < totalWeeks; week++) {
      const weekDays = [];
      
      for (let dayOfWeek = 0; dayOfWeek < 7; dayOfWeek++) {
        // Calculate the actual date for this position
        const dayNumber = (week * 7 + dayOfWeek + 1) - firstDay;
        
        // Only show the day if it's within the current month
        if (dayNumber >= 1 && dayNumber <= daysInMonth) {
          weekDays.push(dayNumber);
        } else {
          weekDays.push(null); // Empty cell for days outside current month
        }
      }
      
      weeks.push(weekDays);
    }
    
    return weeks;
  }, [daysInMonth, firstDay]);
  
  // OPTIMIZED: Use cached daily expenses if available, otherwise calculate
  const dayTransactionData = useMemo(() => {
    // If we have cached daily expenses from preloader, use them for instant rendering
    if (cachedStats && cachedStats.dailyExpenses && isPreloaded) {
      console.log(`📅 Using cached daily expenses for ${year}-${month}`);
      const dayData = {};
      
      // Convert cached daily expenses to the expected format
      Object.entries(cachedStats.dailyExpenses).forEach(([day, expense]) => {
        dayData[parseInt(day)] = {
          transactions: [], // We don't cache individual transactions
          types: new Set(['expense']), // Assume expense for cached data
          dailyExpense: expense,
          categoryExpenses: {},
          meetsThreshold: expense >= thresholdValue
        };
      });
      
      return dayData;
    }
    
    // Otherwise calculate normally
    const dayData = {};
    
    monthTransactions.forEach(t => {
      // Handle backend date format same as above
      let transactionDate;
      if (t.datetime) {
        transactionDate = new Date(t.datetime);
      } else if (t.date) {
        const dateStr = t.date.replace(/\./g, '-');
        transactionDate = new Date(dateStr);
      } else {
        return;
      }
      
      const day = transactionDate.getDate();
      if (!dayData[day]) {
        dayData[day] = { transactions: [], types: new Set(), dailyExpense: 0, categoryExpenses: {}, meetsThreshold: false };
      }
      dayData[day].transactions.push(t);
      
      // Determine transaction type based on amount (same logic as App.js)
      const transactionType = (t.amount || 0) > 0 ? 'income' : 'expense';
      dayData[day].types.add(transactionType);
      
      // Calculate daily expense for heatmap and category expenses
      if (transactionType === 'expense') {
        const expenseAmount = Math.abs(t.amount || 0);
        dayData[day].dailyExpense += expenseAmount;
        
        // Track category expenses for category mode
        const categoryId = t.transactionCategoryID || 'unknown';
        if (!dayData[day].categoryExpenses[categoryId]) {
          dayData[day].categoryExpenses[categoryId] = 0;
        }
        dayData[day].categoryExpenses[categoryId] += expenseAmount;
      }
    });
    
    // Check threshold for normal mode - ONLY daily sum of expenses
    if (viewMode === 'normal') {
      Object.keys(dayData).forEach(day => {
        dayData[day].meetsThreshold = dayData[day].dailyExpense >= thresholdValue;
      });
    }
    
    return dayData;
  }, [monthTransactions, cachedStats, isPreloaded, viewMode, thresholdValue, year, month]);
  
  // OPTIMIZED: Memoized heatmap intensity calculation
  const getHeatmapIntensity = useMemo(() => {
    if (viewMode !== 'heatmap') return {};
    
    // Find max daily expense for normalization
    const maxDailyExpense = Math.max(...Object.values(dayTransactionData).map(d => d.dailyExpense), 1);
    
    const intensityMap = {};
    Object.keys(dayTransactionData).forEach(day => {
      const expense = dayTransactionData[day].dailyExpense;
      if (expense > 0) {
        // Normalize to 0-1 range, then categorize
        const intensity = expense / maxDailyExpense;
        if (intensity <= 0.33) {
          intensityMap[day] = 'light'; // Light turquoise
        } else if (intensity <= 0.66) {
          intensityMap[day] = 'medium'; // Medium turquoise
        } else {
          intensityMap[day] = 'heavy'; // Full turquoise (FAB color)
        }
      }
    });
    
    return intensityMap;
  }, [viewMode, dayTransactionData]);
  
  // OPTIMIZED: Memoized dominant category calculation
  const getDominantCategory = useMemo(() => {
    if (viewMode !== 'category') return {};
    
    const dominantMap = {};
    Object.keys(dayTransactionData).forEach(day => {
      const categoryExpenses = dayTransactionData[day].categoryExpenses;
      if (Object.keys(categoryExpenses).length > 0) {
        // Find category with highest expense
        const dominantCategoryId = Object.keys(categoryExpenses).reduce((a, b) => 
          categoryExpenses[a] > categoryExpenses[b] ? a : b
        );
        dominantMap[day] = dominantCategoryId;
      }
    });
    
    return dominantMap;
  }, [viewMode, dayTransactionData]);
  
  // ULTRA-OPTIMIZED: Pre-compute heatmap data at month level
  const heatmapData = useMemo(() => {
    if (viewMode !== 'heatmap') return {};
    
    const data = {};
    Object.entries(dayTransactionData).forEach(([day, dayData]) => {
      const dayExpenses = Math.abs(dayData.dailyExpense || 0);
      
      // Very low expenses (near minimum) get white squares
      if (dayExpenses > heatmapMinValue && dayExpenses <= heatmapMinValue + (heatmapCurrentValue - heatmapMinValue) * 0.15) {
        data[day] = { showWhiteSquares: true };
      }
      // No overlay for expenses at or below minimum
      else if (dayExpenses <= heatmapMinValue) {
        data[day] = null;
      }
      // Calculate gradient overlays
      else {
        const percentage = Math.min(1, (dayExpenses - heatmapMinValue) / (heatmapCurrentValue - heatmapMinValue));
        data[day] = {
          cyanOpacity: percentage * 0.8,
          whiteOpacity: Math.max(0, (1 - percentage) * 0.4)
        };
      }
    });
    
    return data;
  }, [viewMode, dayTransactionData, heatmapMinValue, heatmapCurrentValue]);
  
  // ULTRA-OPTIMIZED: Pre-compute ALL day cell props to eliminate function calls
  const dayProps = useMemo(() => {
    const props = {};
    
    // Pre-compute props for all valid days
    for (let day = 1; day <= daysInMonth; day++) {
      const dayData = dayTransactionData[day];
      const hasTransactions = !!(dayData?.transactions.length > 0);
      
      props[day] = {
        hasTransactions,
        transactionTypes: dayData ? Array.from(dayData.types) : [],
        heatmapIntensity: getHeatmapIntensity[day] || null,
        dominantCategory: getDominantCategory[day] || null,
        heatmapOverlays: heatmapData[day] || null,
        meetsThreshold: dayData?.meetsThreshold || false,
        dailyExpense: dayData?.dailyExpense || 0,
        isToday: today.getFullYear() === year && today.getMonth() === month && today.getDate() === day
      };
    }
    
    return props;
  }, [dayTransactionData, getHeatmapIntensity, getDominantCategory, heatmapData, daysInMonth, today, year, month]);
  
  // OPTIMIZED: Memoized category color lookup with fast hash map
  const getCategoryColor = useMemo(() => {
    // Create fast lookup map
    const colorMap = {
      // Fallback colors
      '1': '#ef4444',   // Red
      '2': '#f97316',   // Orange  
      '4': '#22c55e',   // Green
      '6': '#f472b6',   // Pink
      '11': '#38bdf8',  // Sky blue
      '15': '#64748b',  // Slate
      '21': '#ec4899',  // Pink/Magenta
      'unknown': '#9ca3af' // Gray
    };
    
    // Build color map from categories
    if (categories && categories.length > 0) {
      categories.forEach(cat => {
        const id = cat.transactionCategoryID || cat.id || cat.categoryId;
        if (id) {
          let color = cat.color || cat.backgroundColor || '#9ca3af';
          if (Array.isArray(color)) {
            color = color[0] || '#9ca3af';
          }
          colorMap[id] = color;
        }
      });
    }
    
    // Return fast lookup function
    return (categoryId) => {
      return colorMap[categoryId] || '#9ca3af';
    };
  }, [categories]);
  
  
  // OPTIMIZED: Pre-compute day key generator
  const getDayKey = useMemo(() => {
    const baseKey = `${year}-${month}-${viewMode}-${categoryRefreshTrigger || ''}`;
    return (weekIndex, dayIndex, day) => `${baseKey}-${weekIndex}-${dayIndex}-${day || 'empty'}`;
  }, [year, month, viewMode, categoryRefreshTrigger]);
  
  // isSelected: removed - no manual selection allowed
  
  const handlePress = () => {
    if (onPress) {
      onPress(year, month);
    }
  };

  // OPTIMIZED: Memoized card style
  const cardStyle = useMemo(() => {
    const baseStyle = [styles.monthCard, style];
    return viewMode === 'summary' 
      ? [...baseStyle, styles.monthCardExpanded]
      : [...baseStyle, styles.monthCardCompact];
  }, [style, viewMode]);

  // Removed heatmap overlay from card level - will be implemented at day cell level

  return (
    <TouchableOpacity 
      style={cardStyle} 
      onPress={handlePress}
      activeOpacity={0.8}
    >
      {/* Summary Plotting Overlay - positioned absolutely over entire card */}
      {getOverlayStyle && (
        <View style={getOverlayStyle} />
      )}
      
      {/* Month Header */}
      <View style={styles.monthHeader}>
        <Text style={styles.monthTitle}>
          {monthNames[locale][month]} {year}
        </Text>
        {/* Show statistics area when summary mode is enabled - even for empty months */}
        {viewMode === 'summary' && (
          <View style={styles.monthStats}>
            {/* Show balance only if there are transactions, otherwise empty space */}
            {monthStats.count > 0 ? (
              <Text style={[
                styles.monthStatsAmount, 
                monthStats.balance >= 0 ? styles.incomeAmount : styles.expenseAmount
              ]}>
                {monthStats.balance >= 0 ? '+' : '-'}{formatCurrency(Math.abs(monthStats.balance))}
              </Text>
            ) : (
              <View style={styles.monthStatsEmpty} />
            )}
          </View>
        )}
      </View>
      
      {/* Calendar Grid - always show, with enhanced transaction indicators */}
      <View style={styles.calendarGrid}>
        {/* Week day labels */}
        <View style={styles.weekDayRow}>
          {weekDayNames[locale].map((day, index) => (
            <Text key={index} style={styles.weekDayLabel}>{day}</Text>
          ))}
        </View>
        
        {/* Calendar weeks */}
        {calendarWeeks.map((week, weekIndex) => (
          <View 
            key={weekIndex} 
            style={weekIndex === calendarWeeks.length - 1 ? styles.lastDayRow : styles.dayRow}
          >
            {week.map((day, dayIndex) => (
              <DayCell
                key={getDayKey(weekIndex, dayIndex, day)}
                day={day}
                dayProps={dayProps}
                viewMode={viewMode}
                getCategoryColor={getCategoryColor}
                nuclearForceRender={componentKey}
              />
            ))}
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );
}, (prevProps, nextProps) => {
  // Custom comparison for better memoization
  return (
    prevProps.year === nextProps.year &&
    prevProps.month === nextProps.month &&
    prevProps.viewMode === nextProps.viewMode &&
    prevProps.thresholdValue === nextProps.thresholdValue &&
    prevProps.heatmapMinValue === nextProps.heatmapMinValue &&
    prevProps.heatmapMaxValue === nextProps.heatmapMaxValue &&
    prevProps.heatmapCurrentValue === nextProps.heatmapCurrentValue &&
    prevProps.categoryRefreshTrigger === nextProps.categoryRefreshTrigger &&
    prevProps.transactions === nextProps.transactions &&
    prevProps.categories === nextProps.categories
  );
});

// Export additional utilities
export { monthNames, weekDayNames, formatCurrency, getDaysInMonth, getFirstDayOfMonth };