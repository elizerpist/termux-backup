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

export const Kordiagram = ({ categoryData = [], categorySpending = {}, selectedMonth }) => {
  // Debug logging
  console.log('📊 Kordiagram received:', {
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
  
  console.log('📊 Kordiagram all categories data:', liveCategoryData);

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

  // Calculate total and percentages
  const totalAmount = liveCategoryData.reduce((sum, cat) => sum + cat.amount, 0);
  
  // Calculate angles for donut segments
  const getSegmentData = () => {
    let currentAngle = 0;
    return liveCategoryData.map(category => {
      const percentage = (category.amount / totalAmount) * 100;
      const angle = (category.amount / totalAmount) * 360;
      const data = {
        ...category,
        percentage: percentage,
        startAngle: currentAngle,
        endAngle: currentAngle + angle
      };
      currentAngle += angle;
      return data;
    });
  };

  const segments = getSegmentData();

  // Generate simple donut chart representation using positioned circles
  const renderDonutSegments = () => {
    const centerX = 50; // Updated center: 40 + 10
    const centerY = 50; // Updated center: 40 + 10
    const radius = 37; // Updated radius: 30 + 7
    
    return segments.map((segment, index) => {
      // Calculate position around the circle based on segment middle angle
      const middleAngle = (segment.startAngle + segment.endAngle) / 2;
      const angleRad = (middleAngle - 90) * Math.PI / 180;
      
      // Position segments around the circle
      const x = centerX + radius * Math.cos(angleRad) - 8;
      const y = centerY + radius * Math.sin(angleRad) - 8;
      
      // Size based on percentage
      const size = Math.max(6, Math.min(16, (segment.percentage / 25) * 16));
      
      return (
        <View
          key={index}
          style={[
            styles.segmentIndicator,
            {
              left: x,
              top: y,
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: segment.color,
            }
          ]}
        />
      );
    });
  };

  return (
    <View style={styles.container}>
      {/* Chart Title */}
      <Text style={styles.chartTitle}>
        {selectedMonth 
          ? `${selectedMonth.year} ${getMonthName(selectedMonth.month)}`
          : 'Aktuális hónap'} - {liveCategoryData.length} kategória
      </Text>
      
      {/* Main content container with chart and legend side by side */}
      <View style={styles.mainContentContainer}>
        {/* Donut Chart Container */}
        <View style={styles.pieContainer}>
          {/* Donut Chart with positioned segments */}
          <View style={styles.donutChart}>
            {renderDonutSegments()}
            {/* Center Label */}
            <View style={styles.pieCenter}>
              <Text style={styles.pieCenterText}>
                {totalAmount.toLocaleString().slice(0, -3)}k
              </Text>
              <Text style={styles.pieCenterSubtext}>Összesen</Text>
            </View>
          </View>
        </View>
        
        {/* Compact Legend - single column next to circle */}
        <View style={styles.legendContainer}>
          {segments.map((segment, index) => (
            <View key={index} style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: segment.color }]} />
              <Text style={styles.legendText}>
                {segment.shortName} {Math.round(segment.percentage)}%
              </Text>
            </View>
          ))}
        </View>
      </View>
      
      <Text style={styles.chartFooter}>
        Swipe left/right to switch • 2/3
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
    marginBottom: 8,
    textAlign: 'center',
    marginTop: -30, // Move title 30px up total
  },
  
  mainContentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    paddingHorizontal: 10,
  },
  
  pieContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  
  donutChart: {
    width: 100, // Increased by 20px: 80 + 20
    height: 100, // Increased by 20px: 80 + 20
    position: 'relative',
    backgroundColor: theme.colors.gray200,
    borderRadius: 50, // Updated border radius: 40 + 10
  },
  
  segmentIndicator: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: theme.colors.white,
  },
  
  pieCenter: {
    position: 'absolute',
    width: 42, // Increased for larger donut center: 35 + 7
    height: 42, // Increased for larger donut center: 35 + 7
    borderRadius: 21, // Updated border radius: 17.5 -> 21
    backgroundColor: theme.colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    top: '50%',
    left: '50%',
    marginTop: -21, // Updated margin: -17.5 -> -21
    marginLeft: -21, // Updated margin: -17.5 -> -21
    zIndex: 10, // Above SVG segments
  },
  
  pieCenterText: {
    fontSize: 8,
    fontWeight: '700',
    color: theme.colors.gray800,
    textAlign: 'center',
  },
  
  pieCenterSubtext: {
    fontSize: 5,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginTop: -1,
  },
  
  legendContainer: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
    flex: 1,
    marginLeft: 15,
    marginBottom: 6,
  },
  
  legendColumn: {
    flex: 1,
    paddingHorizontal: 4,
  },
  
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  
  legendColor: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 4,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
  },
  
  legendText: {
    fontSize: 7,
    color: theme.colors.gray600,
    flex: 1,
  },
  
  chartFooter: {
    fontSize: 8,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginTop: 4,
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

export default Kordiagram;