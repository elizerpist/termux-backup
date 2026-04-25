import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * MagnetStrip Component
 * 
 * Displays income/expense ratio visualization without decorative icons.
 * Shows only the colored strip representing financial balance.
 * 
 * Features:
 * - Linear gradient from income color to expense color
 * - Responsive width based on container
 * - Height-adaptive border radius
 * - Clean, minimal design without decorations
 */
export const MagnetStrip = ({ 
  totalIncome = 0,
  totalExpense = 0,
  height = 6,
  containerWidth = 320,
  incomeColor = '#10b981',
  expenseColor = '#ef4444',
  magnetType = 'fade',
  showBalance = true
}) => {
  // Don't show strip if no balance or very narrow
  if (!showBalance || containerWidth < 60 || height < 4) {
    return null;
  }

  // Calculate the center point for adaptive type
  const fadeCenterPx = useMemo(() => {
    if (magnetType === 'adaptive') {
      // For adaptive type, calculate pill width based on income/expense ratio
      const totalAmount = totalIncome + Math.abs(totalExpense);
      if (totalAmount === 0) return containerWidth / 2; // Center if no data
      
      const incomeRatio = totalIncome / totalAmount;
      return Math.max(20, Math.min(containerWidth - 20, incomeRatio * containerWidth));
    }
    return containerWidth; // Full width for other types
  }, [totalIncome, totalExpense, containerWidth, magnetType]);

  // Generate gradient stops based on magnet type
  const gradientProps = useMemo(() => {
    switch (magnetType) {
      case 'adaptive':
        // Türkiz pill that ends at calculated position
        return {
          colors: [incomeColor, incomeColor],
          start: { x: 0, y: 0 },
          end: { x: 1, y: 0 },
          style: {
            width: fadeCenterPx,
            borderRadius: height / 2, // Pill shape
          }
        };
        
      case 'budget':
        // Red-green gradient across full width
        return {
          colors: [expenseColor, incomeColor],
          start: { x: 0, y: 0 },
          end: { x: 1, y: 0 },
          style: {
            width: containerWidth,
            borderRadius: 3,
          }
        };
        
      case 'nofade':
        // Sharp transition at calculated point
        return {
          colors: [incomeColor, incomeColor, expenseColor, expenseColor],
          locations: [0, 0.5, 0.5, 1],
          start: { x: 0, y: 0 },
          end: { x: 1, y: 0 },
          style: {
            width: containerWidth,
            borderRadius: 3,
          }
        };
        
      case 'magnetcard':
        // Gray frame type
        return {
          colors: ['#64748b', '#64748b'],
          start: { x: 0, y: 0 },
          end: { x: 1, y: 0 },
          style: {
            width: containerWidth,
            borderRadius: 3,
          }
        };
        
      case 'fade':
      default:
        // Gradual transition across full width
        return {
          colors: [incomeColor, expenseColor],
          start: { x: 0, y: 0 },
          end: { x: 1, y: 0 },
          style: {
            width: containerWidth,
            borderRadius: 3,
          }
        };
    }
  }, [magnetType, incomeColor, expenseColor, containerWidth, height, fadeCenterPx]);

  return (
    <View style={[
      styles.stripContainer,
      {
        width: containerWidth,
        height: height,
      }
    ]}>
      <LinearGradient
        {...gradientProps}
        style={[
          styles.strip,
          {
            height: height,
          },
          gradientProps.style
        ]}
      />
    </View>
  );
};

/**
 * MagnetStripContainer Component
 * 
 * Container wrapper for MagnetStrip with transaction processing.
 * Filters transactions and calculates totals for the strip.
 */
export const MagnetStripContainer = ({
  transactions = [],
  selectedMonth = null,
  activeTransactionTab = 'all',
  height = 6,
  containerWidth = 320,
  incomeColor = '#10b981',
  expenseColor = '#ef4444',
  magnetType = 'fade'
}) => {
  // Process transactions to calculate totals
  const { totalIncome, totalExpense, showBalance } = useMemo(() => {
    if (!transactions || transactions.length === 0) {
      return { totalIncome: 0, totalExpense: 0, showBalance: false };
    }

    // Filter transactions based on selectedMonth and activeTransactionTab
    let filteredTransactions = transactions;
    
    // Filter by month if selectedMonth is provided (not null)
    if (selectedMonth) {
      filteredTransactions = transactions.filter(transaction => {
        const transactionDate = new Date(transaction.date);
        return transactionDate.getFullYear() === selectedMonth.year &&
               transactionDate.getMonth() === selectedMonth.month;
      });
    }
    
    // Filter by transaction type
    if (activeTransactionTab === 'income') {
      filteredTransactions = filteredTransactions.filter(t => t.amount > 0);
    } else if (activeTransactionTab === 'expense') {
      filteredTransactions = filteredTransactions.filter(t => t.amount < 0);
    }
    
    // Calculate totals
    const income = filteredTransactions
      .filter(t => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);
      
    const expense = filteredTransactions
      .filter(t => t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
    
    return {
      totalIncome: income || 100, // Demo érték ha nincs adat
      totalExpense: expense || 50, // Demo érték ha nincs adat  
      showBalance: true // Mindig megjelenítjük
    };
  }, [transactions, selectedMonth, activeTransactionTab]);

  return (
    <MagnetStrip
      totalIncome={totalIncome}
      totalExpense={totalExpense}
      height={height}
      containerWidth={containerWidth}
      incomeColor={incomeColor}
      expenseColor={expenseColor}
      magnetType={magnetType}
      showBalance={showBalance}
    />
  );
};

const styles = StyleSheet.create({
  stripContainer: {
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  
  strip: {
    // No additional styles needed - handled by gradient props
  },
});

export default { MagnetStrip, MagnetStripContainer };