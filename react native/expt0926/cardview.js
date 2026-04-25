import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SlotManager from './SlotManager';

// Theme colors
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

// Get screen dimensions
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Mock expense data using SlotManager slot numbers
const mockMonthlyData = {
  totalExpenses: 341000,
  categories: [
    { id: 1, name: 'Étel', amount: 85000, percentage: 24.9, slotNumber: 6 },
    { id: 2, name: 'Lakás', amount: 120000, percentage: 35.2, slotNumber: 1 },
    { id: 3, name: 'Közlekedés', amount: 45000, percentage: 13.2, slotNumber: 2 },
    { id: 4, name: 'Oktatás', amount: 40000, percentage: 11.7, slotNumber: 4 },
    { id: 5, name: 'Szórakozás', amount: 35000, percentage: 10.3, slotNumber: 10 },
    { id: 6, name: 'Egyéb', amount: 16000, percentage: 4.7, slotNumber: 18 },
  ],
  month: 'Szeptember 2024',
  period: 'month'
};

const mockYearlyData = {
  totalExpenses: 4092000,
  categories: [
    { id: 1, name: 'Lakás', amount: 1440000, percentage: 35.2, slotNumber: 1 },
    { id: 2, name: 'Étel', amount: 1020000, percentage: 24.9, slotNumber: 6 },
    { id: 3, name: 'Közlekedés', amount: 540000, percentage: 13.2, slotNumber: 2 },
    { id: 4, name: 'Oktatás', amount: 480000, percentage: 11.7, slotNumber: 4 },
    { id: 5, name: 'Szórakozás', amount: 420000, percentage: 10.3, slotNumber: 10 },
    { id: 6, name: 'Egyéb', amount: 192000, percentage: 4.7, slotNumber: 18 },
  ],
  month: '2024',
  period: 'year'
};


export const CardView = ({ timePeriod = 'month' }) => {
  const [cardAnimation] = useState(new Animated.Value(0));
  const [currentData, setCurrentData] = useState(mockMonthlyData);

  useEffect(() => {
    // Update data based on time period
    setCurrentData(timePeriod === 'year' ? mockYearlyData : mockMonthlyData);
    
    // Animate card in
    Animated.spring(cardAnimation, {
      toValue: 1,
      useNativeDriver: true,
      tension: 100,
      friction: 8,
    }).start();
  }, [timePeriod]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('hu-HU', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const BankCard = () => (
    <Animated.View
      style={[
        styles.bankCard,
        {
          transform: [{ scale: cardAnimation }],
        },
      ]}
    >
      {/* Card Header */}
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <Text style={styles.cardTitle}>Kiadási összefoglaló</Text>
          <Text style={styles.cardPeriod}>{currentData.month}</Text>
        </View>
        <View style={styles.cardLogo}>
          <Ionicons name="card" size={32} color={theme.colors.white} />
        </View>
      </View>

      {/* Total Amount */}
      <View style={styles.cardAmount}>
        <Text style={styles.amountLabel}>Összes kiadás</Text>
        <Text style={styles.amountValue}>
          {formatCurrency(currentData.totalExpenses)} Ft
        </Text>
      </View>

      {/* Card Number (decorative) */}
      <View style={styles.cardNumber}>
        <Text style={styles.cardNumberText}>**** **** **** 2024</Text>
      </View>

      {/* Card Footer */}
      <View style={styles.cardFooter}>
        <View style={styles.cardFooterLeft}>
          <Text style={styles.cardHolderLabel}>IDŐSZAK</Text>
          <Text style={styles.cardHolderName}>
            {timePeriod === 'year' ? 'ÉVES' : 'HAVI'}
          </Text>
        </View>
        <View style={styles.cardFooterRight}>
          <Text style={styles.cardValidLabel}>KATEGÓRIÁK</Text>
          <Text style={styles.cardValidDate}>{currentData.categories.length} db</Text>
        </View>
      </View>
    </Animated.View>
  );

  const CategoryList = () => (
    <View style={styles.categoryList}>
      <Text style={styles.categoryListTitle}>Kategóriák részletesen</Text>
      <ScrollView style={styles.categoriesContainer} showsVerticalScrollIndicator={false}>
        {currentData.categories.map((category, index) => (
          <Animated.View
            key={category.id}
            style={[
              styles.categoryItem,
              {
                transform: [{ scale: cardAnimation }],
              },
            ]}
          >
            <View style={styles.categoryItemLeft}>
              <View 
                style={[
                  styles.categoryColorDot, 
                  { backgroundColor: SlotManager.getColorForSlot(category.slotNumber) }
                ]} 
              />
              <Text style={styles.categoryName}>{category.name}</Text>
            </View>
            <View style={styles.categoryItemRight}>
              <Text style={styles.categoryAmount}>
                {formatCurrency(category.amount)} Ft
              </Text>
              <Text style={styles.categoryPercentage}>
                {category.percentage}%
              </Text>
            </View>
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Bank Card */}
      <BankCard />

      {/* Category List */}
      <CategoryList />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
    padding: 20,
  },

  // Bank Card Styles
  bankCard: {
    width: '100%',
    height: 200,
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    padding: 24,
    marginBottom: 20,
    // Gradient-like shadow effect
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
  },

  cardHeaderLeft: {
    flex: 1,
  },

  cardTitle: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },

  cardPeriod: {
    color: '#a0a0b3',
    fontSize: 14,
    fontWeight: '400',
  },

  cardLogo: {
    width: 40,
    height: 40,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },

  cardAmount: {
    marginBottom: 20,
  },

  amountLabel: {
    color: '#a0a0b3',
    fontSize: 12,
    fontWeight: '400',
    marginBottom: 4,
  },

  amountValue: {
    color: theme.colors.white,
    fontSize: 24,
    fontWeight: '700',
  },

  cardNumber: {
    marginBottom: 20,
  },

  cardNumberText: {
    color: '#a0a0b3',
    fontSize: 18,
    fontWeight: '400',
    letterSpacing: 2,
  },

  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },

  cardFooterLeft: {
    flex: 1,
  },

  cardFooterRight: {
    flex: 1,
    alignItems: 'flex-end',
  },

  cardHolderLabel: {
    color: '#a0a0b3',
    fontSize: 10,
    fontWeight: '400',
    marginBottom: 4,
  },

  cardHolderName: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '600',
  },

  cardValidLabel: {
    color: '#a0a0b3',
    fontSize: 10,
    fontWeight: '400',
    marginBottom: 4,
  },

  cardValidDate: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '600',
  },

  // Category List Styles
  categoryList: {
    flex: 1,
  },

  categoryListTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 16,
  },

  categoriesContainer: {
    flex: 1,
  },

  categoryItem: {
    backgroundColor: theme.colors.white,
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    // Shadow
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },

  categoryItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  categoryColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },

  categoryName: {
    fontSize: 16,
    fontWeight: '500',
    color: theme.colors.gray800,
    flex: 1,
  },

  categoryItemRight: {
    alignItems: 'flex-end',
  },

  categoryAmount: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 2,
  },

  categoryPercentage: {
    fontSize: 12,
    fontWeight: '400',
    color: theme.colors.gray500,
  },
});