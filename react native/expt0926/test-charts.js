import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ChartBoxCategory } from './chartboxcategory';

// Test data based on the logs
const mockCategoryData = [
  { transactionCategoryID: 1, name: 'Élelmiszer3', color: '#f59e0b' },
  { transactionCategoryID: 6, name: 'Bg', color: '#84cc16' },
  { transactionCategoryID: 22, name: 'Exp', color: '#64748b' },
  { transactionCategoryID: 23, name: 'Új kategória', color: '#ef4444' },
  { transactionCategoryID: 24, name: 'Nnn', color: '#8b5cf6' },
  { transactionCategoryID: 25, name: 'Tre', color: '#06b6d4' },
];

const mockCategorySpending = {
  1: 100,
  6: 665,
  22: 4444,
  23: 5555,
};

const mockSelectedMonth = {
  month: 8, // September (0-indexed)
  year: 2025
};

export const TestCharts = () => {
  const [activeChart, setActiveChart] = useState(0);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Chart Test</Text>
      <ChartBoxCategory
        activeChart={activeChart}
        setActiveChart={setActiveChart}
        expandStage={2} // Force charts to display
        categoryData={mockCategoryData}
        categorySpending={mockCategorySpending}
        selectedMonth={mockSelectedMonth}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    backgroundColor: '#f8fafc',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
  },
});

export default TestCharts;