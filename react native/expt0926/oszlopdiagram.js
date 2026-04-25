import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
  },
};

export const Oszlopdiagram = ({ categoryData = [], categorySpending = {}, selectedMonth }) => {
  // Debug logging
  console.log('📊 Oszlopdiagram received:', {
    categoryDataLength: categoryData.length,
    categorySpending,
    selectedMonth,
    categories: categoryData.map(c => ({ name: c.name, id: c.transactionCategoryID }))
  });
  
  // Transform backend data to chart format - SHOW ALL CATEGORIES
  const liveCategoryData = categoryData
    .map(cat => {
      const realSpent = categorySpending[cat.transactionCategoryID] || 0; // Use real transaction data
      return {
        name: cat.name,
        amount: realSpent, // Use actual spending from transactions (can be 0)
        color: cat.color || cat.backgroundColor || '#64748b',
        shortName: cat.name.substring(0, 4),
        transactionCategoryID: cat.transactionCategoryID
      };
    })
    // Show ALL categories - both with and without spending
    .sort((a, b) => b.amount - a.amount); // Sort by amount, highest first
  
  console.log('📊 Oszlopdiagram all categories data:', liveCategoryData);

  // Handle empty state - no categories at all (different from no spending)
  if (liveCategoryData.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.emptyState}>
          <Text style={styles.emptyStateText}>
            Nincsenek kategóriák
          </Text>
          <Text style={styles.emptyStateSubtext}>
            A kategóriák itt jelennek meg, ha vannak kiadások
          </Text>
        </View>
      </View>
    );
  }

  // Find max amount for height calculation
  const maxAmount = Math.max(...liveCategoryData.map(cat => cat.amount));
  
  // Calculate column height based on amount (max 80px)
  const getColumnHeight = (amount) => {
    if (amount === 0) return 2; // Minimum height for visibility
    return Math.max(8, (amount / maxAmount) * 80); // Scale to 80px max height (increased by 20px)
  };

  // Limit to 8 categories for better visibility
  const displayCategories = liveCategoryData.slice(0, 8);
  
  // Get month name in Hungarian
  const getMonthName = (month) => {
    const monthNames = [
      'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
      'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
    ];
    return monthNames[month];
  };
  
  const monthTitle = selectedMonth 
    ? `${selectedMonth.year} ${getMonthName(selectedMonth.month)}`
    : 'Aktuális hónap';

  return (
    <View style={styles.container}>
      {/* Chart Title */}
      <Text style={styles.chartTitle}>
        {monthTitle} - {liveCategoryData.length} kategória
      </Text>
      
      {/* Column Chart Container */}
      <View style={styles.columnContainer}>
        {displayCategories.map((category, index) => (
          <View key={category.transactionCategoryID || index} style={styles.columnWrapper}>
            {/* Column - Height based on amount, color based on category */}
            <View style={[
              styles.column,
              { 
                height: getColumnHeight(category.amount),
                backgroundColor: category.color 
              }
            ]} />
            
            {/* Category Label */}
            <Text style={styles.columnLabel}>
              {category.shortName}
            </Text>
            
            {/* Color Indicator Circle */}
            <View style={[
              styles.colorIndicator,
              { backgroundColor: category.color }
            ]} />
            
            {/* Amount Label */}
            <Text style={styles.amountLabel}>
              {Math.round(category.amount/1000) + 'k'}
            </Text>
          </View>
        ))}
      </View>
      
      <Text style={styles.chartSummary}>
        Össz: {Math.round(liveCategoryData.reduce((sum, cat) => sum + cat.amount, 0)/1000)}k Ft
      </Text>
      
      <Text style={styles.chartFooter}>
        Húzd oldalra a váltáshoz • 1/3
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    paddingTop: 32, // Account for navigation
    alignItems: 'center',
  },
  
  chartTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.gray600,
    marginBottom: 12,
    textAlign: 'center',
    marginTop: -30, // Move title 30px up total
  },
  
  columnContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    width: '100%',
    height: 100, // Increased by 20px: 80 + 20
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  
  columnWrapper: {
    flex: 1,
    alignItems: 'center',
    marginHorizontal: 1,
  },
  
  column: {
    width: '90%',
    borderRadius: 2,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
    minHeight: 8, // Minimum height for small values
  },
  
  columnLabel: {
    fontSize: 7,
    color: theme.colors.gray600,
    textAlign: 'center',
    marginTop: 2,
    fontWeight: '500',
  },
  
  colorIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 1,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
  },
  
  amountLabel: {
    fontSize: 6,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginTop: 1,
  },
  
  chartSummary: {
    fontSize: 9,
    fontWeight: '600',
    color: theme.colors.gray800,
    textAlign: 'center',
    marginTop: 4,
  },
  
  chartFooter: {
    fontSize: 8,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginTop: 6,
  },
  
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  emptyStateText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.gray600,
    marginBottom: 4,
  },
  
  emptyStateSubtext: {
    fontSize: 10,
    color: theme.colors.gray500,
    fontStyle: 'italic',
  },
});

export default Oszlopdiagram;