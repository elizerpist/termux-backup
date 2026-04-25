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

export const WaffleChart = ({ categoryData = [], categorySpending = {}, selectedMonth }) => {
  // Debug logging
  console.log('📊 WaffleChart received:', {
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
        indicatorColor: cat.color || cat.backgroundColor || '#64748b',
        shortName: cat.name.substring(0, 4),
        transactionCategoryID: cat.transactionCategoryID
      };
    })
    // Show ALL categories - both with and without spending
    .sort((a, b) => b.amount - a.amount) // Sort by amount, highest first
    .slice(0, 10); // Limit to 10 categories for better display
  
  console.log('📊 WaffleChart all categories data:', liveCategoryData);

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

  // Get month name in Hungarian
  const getMonthName = (month) => {
    const monthNames = [
      'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
      'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
    ];
    return monthNames[month];
  };

  // Find max amount for turquoise intensity calculation
  const maxAmount = Math.max(...liveCategoryData.map(cat => cat.amount));
  
  // Menu turquoise color
  const menuTurquoise = '#06b6d4'; // Same as theme.colors.primary

  // Generate turquoise intensity based on spending amount
  const getTurquoiseIntensity = (amount) => {
    if (amount === 0) {
      return '#ffffff'; // White for no spending
    }
    
    // Calculate intensity (0 to 1)
    const intensity = amount / maxAmount;
    
    // Menu turquoise RGB values
    const r = 6;   // #06
    const g = 182; // #b6  
    const b = 212; // #d4
    
    // Blend with white based on intensity
    // Low intensity = more white (pale turquoise)
    // High intensity = pure turquoise
    const newR = Math.round(r * intensity + 255 * (1 - intensity));
    const newG = Math.round(g * intensity + 255 * (1 - intensity));
    const newB = Math.round(b * intensity + 255 * (1 - intensity));
    
    return `rgb(${newR}, ${newG}, ${newB})`;
  };

  return (
    <View style={styles.container}>
      {/* Chart Title */}
      <Text style={styles.chartTitle}>
        {selectedMonth 
          ? `${selectedMonth.year} ${getMonthName(selectedMonth.month)}`
          : 'Aktuális hónap'} - {liveCategoryData.length} kategória
      </Text>
      
      {/* Column Chart Container */}
      <View style={styles.columnContainer}>
        {liveCategoryData.map((category, index) => (
          <View key={index} style={styles.columnWrapper}>
            {/* Column - Turquoise intensity based on amount */}
            <View style={[
              styles.column,
              { backgroundColor: getTurquoiseIntensity(category.amount) }
            ]} />
            
            {/* Category Label */}
            <Text style={styles.columnLabel}>
              {category.shortName}
            </Text>
            
            {/* Color Indicator Circle */}
            <View style={[
              styles.colorIndicator,
              { backgroundColor: category.indicatorColor }
            ]} />
            
            {/* Amount Label */}
            <Text style={styles.amountLabel}>
              {category.amount === 0 ? '0' : Math.round(category.amount/1000) + 'k'}
            </Text>
          </View>
        ))}
      </View>
      
      {/* Legend */}
      <View style={styles.legendContainer}>
        <Text style={styles.legendTitle}>Türkiz árnyalat = költés mértéke</Text>
        <View style={styles.intensityBar}>
          <View style={styles.intensityItem}>
            <View style={[styles.intensitySquare, { backgroundColor: '#ffffff', borderWidth: 1, borderColor: theme.colors.gray300 }]} />
            <Text style={styles.intensityLabel}>Nincs</Text>
          </View>
          <View style={styles.intensityItem}>
            <View style={[styles.intensitySquare, { backgroundColor: getTurquoiseIntensity(maxAmount * 0.3) }]} />
            <Text style={styles.intensityLabel}>Kevés</Text>
          </View>
          <View style={styles.intensityItem}>
            <View style={[styles.intensitySquare, { backgroundColor: getTurquoiseIntensity(maxAmount * 0.7) }]} />
            <Text style={styles.intensityLabel}>Közepes</Text>
          </View>
          <View style={styles.intensityItem}>
            <View style={[styles.intensitySquare, { backgroundColor: getTurquoiseIntensity(maxAmount) }]} />
            <Text style={styles.intensityLabel}>Sok</Text>
          </View>
        </View>
      </View>
      
      <Text style={styles.chartSummary}>
        Összesen: {liveCategoryData.reduce((sum, cat) => sum + cat.amount, 0).toLocaleString()} Ft
      </Text>
      
      <Text style={styles.chartFooter}>
        Swipe left/right to switch • 3/3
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
    height: 80, // All columns same height (increased by 20px: 60 + 20)
    borderRadius: 2,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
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
  
  legendContainer: {
    marginBottom: 8,
    alignItems: 'center',
  },
  
  legendTitle: {
    fontSize: 8,
    fontWeight: '500',
    color: theme.colors.gray600,
    marginBottom: 4,
    textAlign: 'center',
  },
  
  intensityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  intensityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 6,
  },
  
  intensitySquare: {
    width: 8,
    height: 8,
    marginRight: 2,
    borderRadius: 1,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
  },
  
  intensityLabel: {
    fontSize: 7,
    color: theme.colors.gray500,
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
    paddingHorizontal: 20,
  },
  
  emptyStateText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray600,
    textAlign: 'center',
    marginBottom: 8,
  },
  
  emptyStateSubtext: {
    fontSize: 12,
    color: theme.colors.gray500,
    textAlign: 'center',
  },
});

export default WaffleChart;