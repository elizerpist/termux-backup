import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SvgUri } from 'react-native-svg';
// import BudgetPopup from './budgetpopup'; // Temporarily disabled
import { Stage2IconBackground } from './stagingbackground';
import NewApiService from './newApiService_original';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    // Semantic Colors
    success: '#16a34a',          // Green for income
    error: '#dc2626',            // Red for expense
    
    // Neutral Colors
    white: '#ffffff',
    gray100: '#f1f5f9',          
    gray200: '#e2e8f0',          
    gray500: '#64748b',          
    gray800: '#1e293b',          
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
  },
  borderRadius: {
    base: 12,
    full: 999,
  },
};

/**
 * SummaryBar component - Monthly budget planner summary
 * Shows category limits with progress bars and monthly income vs expense
 */
export const SummaryBar = ({
  monthlyIncome = 485340,
  monthlyExpense = 320220,
  style = {},
  onPopupStateChange = () => {},
  floatingContentIndex = 0,
  onFloatingContentChange = () => {}
}) => {
  const [popupVisible, setPopupVisible] = useState(false);
  const [categories, setCategories] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failedIcons, setFailedIcons] = useState(new Set());
  
  const handlePopupOpen = () => {
    setPopupVisible(true);
    onPopupStateChange(true);
  };
  
  const handlePopupClose = () => {
    setPopupVisible(false);
    onPopupStateChange(false);
  };

  // Load categories and transactions
  useEffect(() => {
    const loadData = async () => {
      try {
        console.log('Loading budget data...');
        const [categoriesData, transactionsData] = await Promise.all([
          NewApiService.getAllTransactionCategories(),
          NewApiService.getAllTransactionLogs()
        ]);
        
        // Filter categories with limits
        const categoriesWithLimits = categoriesData.filter(cat => cat.hasLimit && cat.limitAmount > 0);
        setCategories(categoriesWithLimits);
        setTransactions(transactionsData);
        setLoading(false);
        console.log('Budget data loaded:', categoriesWithLimits.length, 'categories with limits');
      } catch (error) {
        console.error('Error loading budget data:', error);
        setLoading(false);
      }
    };
    
    loadData();
  }, []);

  // Calculate spending for each category this month
  const calculateCategorySpending = (categoryId) => {
    const currentMonth = new Date().getMonth() + 1;
    const currentYear = new Date().getFullYear();
    
    return transactions
      .filter(transaction => {
        const transactionDate = new Date(transaction.date);
        return transaction.transactionCategoryID === categoryId &&
               transactionDate.getMonth() + 1 === currentMonth &&
               transactionDate.getFullYear() === currentYear;
      })
      .reduce((total, transaction) => total + Math.abs(transaction.amount), 0);
  };

  // Function to show testbox 1 - moved from backheader
  const showTestBox1 = () => {
    console.log('showTestBox1 called! Current index:', floatingContentIndex);
    onFloatingContentChange(0); // Set to first testbox (index 0)
    console.log('showTestBox1 finished! New index should be 0');
  };
  // Calculate the ratio for the progress bar
  const total = monthlyIncome + monthlyExpense;
  const incomePercentage = total > 0 ? (monthlyIncome / total) * 100 : 50;
  const expensePercentage = total > 0 ? (monthlyExpense / total) * 100 : 50;

  // Format numbers with Hungarian formatting
  const formatAmount = (amount) => {
    return new Intl.NumberFormat('hu-HU').format(amount) + ' Ft';
  };

  if (loading) {
    return (
      <View style={[styles.container, style]}>
        <Text style={styles.loadingText}>Betöltés...</Text>
      </View>
    );
  }

  return (
    <>
      <View style={[styles.container, style]}>
        {/* Header with total monthly summary */}
        <TouchableOpacity 
          style={styles.summaryHeader}
          onPress={handlePopupOpen}
          activeOpacity={0.7}
        >
          <View style={styles.contentContainer}>
            <View style={styles.amountItem}>
              <Text style={[styles.amountText, { color: theme.colors.success }]}>
                {formatAmount(monthlyIncome)}
              </Text>
              <Text style={styles.amountLabel}>Bevétel</Text>
            </View>
            
            <Stage2IconBackground 
              iconName="cash-outline" 
              backgroundColor={theme.colors.success}
            />
            
            <View style={styles.amountItem}>
              <Text style={[styles.amountText, { color: theme.colors.error }]}>
                {formatAmount(monthlyExpense)}
              </Text>
              <Text style={styles.amountLabel}>Kiadás</Text>
            </View>
          </View>

          <View style={styles.progressBarContainer}>
            <View style={styles.progressBar}>
              <View 
                style={[
                  styles.progressSegment,
                  styles.incomeSegment,
                  { flex: incomePercentage }
                ]} 
              />
              <View 
                style={[
                  styles.progressSegment,
                  styles.expenseSegment,
                  { flex: expensePercentage }
                ]} 
              />
            </View>
          </View>
        </TouchableOpacity>

        {/* Category Budget Bars */}
        {categories.length > 0 && (
          <View style={styles.categorySection}>
            <Text style={styles.sectionTitle}>Kategória limitek</Text>
            <ScrollView 
              style={styles.categoryScrollView}
              showsVerticalScrollIndicator={false}
            >
              {categories.map((category) => {
                const spent = calculateCategorySpending(category.transactionCategoryID);
                const limit = category.limitAmount;
                const percentage = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
                const isOverLimit = spent > limit;
                
                return (
                  <View key={category.transactionCategoryID} style={styles.categoryItem}>
                    <View style={styles.categoryHeader}>
                      <View style={styles.categoryInfo}>
                        <View 
                          style={[
                            styles.categoryIcon, 
                            { backgroundColor: category.backgroundColor }
                          ]}
                        >
                          {category.icon.startsWith('file://') ? (
                            // Custom icon: check if failed first, then SVG or PNG
                            failedIcons.has(category.icon) ? (
                              // Fallback to original icon or default
                              category.originalIcon ? (
                                <Ionicons 
                                  name={category.originalIcon} 
                                  size={16} 
                                  color="white" 
                                />
                              ) : (
                                <Ionicons 
                                  name="image-outline" 
                                  size={16} 
                                  color="white" 
                                />
                              )
                            ) : category.icon.toLowerCase().includes('.svg') ? (
                              <SvgUri
                                uri={category.icon}
                                width={16}
                                height={16}
                                style={styles.customIconImage}
                                onError={() => {
                                  console.log('SVG icon failed to load:', category.icon);
                                  setFailedIcons(prev => new Set([...prev, category.icon]));
                                }}
                              />
                            ) : (
                              <Image 
                                source={{ uri: category.icon }}
                                style={styles.customIconImage}
                                resizeMode="contain"
                                onError={() => {
                                  console.log('Custom icon failed to load:', category.icon);
                                  setFailedIcons(prev => new Set([...prev, category.icon]));
                                }}
                              />
                            )
                          ) : (
                            <Ionicons 
                              name={category.icon} 
                              size={16} 
                              color="white" 
                            />
                          )}
                        </View>
                        <Text style={styles.categoryName}>{category.name}</Text>
                      </View>
                      <View style={styles.amountInfo}>
                        <Text style={[
                          styles.spentAmount,
                          { color: isOverLimit ? theme.colors.error : theme.colors.gray800 }
                        ]}>
                          {formatAmount(spent)}
                        </Text>
                        <Text style={styles.limitAmount}>/ {formatAmount(limit)}</Text>
                      </View>
                    </View>
                    
                    <View style={styles.categoryProgressContainer}>
                      <View style={styles.categoryProgressBar}>
                        <View 
                          style={[
                            styles.categoryProgressFill,
                            { 
                              width: `${percentage}%`,
                              backgroundColor: isOverLimit ? theme.colors.error : category.backgroundColor
                            }
                          ]}
                        />
                      </View>
                      <Text style={[
                        styles.percentageText,
                        { color: isOverLimit ? theme.colors.error : theme.colors.gray500 }
                      ]}>
                        {percentage.toFixed(0)}%
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}
      </View>

      {/* <BudgetPopup 
        visible={popupVisible}
        onClose={handlePopupClose}
      /> */}
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.white,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 90,
    shadowColor: '#000',
    shadowOffset: { width: 4, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 25,
    elevation: 8,
  },

  loadingText: {
    textAlign: 'center',
    color: theme.colors.gray500,
    fontSize: 14,
    fontWeight: '500',
  },

  summaryHeader: {
    marginBottom: 16,
  },

  contentContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  amountItem: {
    alignItems: 'center',
  },

  amountText: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 2,
  },

  amountLabel: {
    fontSize: 13,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  progressBarContainer: {
    marginTop: 2,
  },

  progressBar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },

  progressSegment: {
    height: '100%',
  },

  incomeSegment: {
    backgroundColor: theme.colors.success,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },

  expenseSegment: {
    backgroundColor: theme.colors.error,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },

  categorySection: {
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray200,
    paddingTop: 12,
  },

  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 12,
  },

  categoryScrollView: {
    maxHeight: 200,
  },

  categoryItem: {
    marginBottom: 12,
  },

  categoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },

  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  categoryIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },

  customIconImage: {
    width: 16,
    height: 16,
  },

  categoryName: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.gray800,
    flex: 1,
  },

  amountInfo: {
    alignItems: 'flex-end',
  },

  spentAmount: {
    fontSize: 14,
    fontWeight: '600',
  },

  limitAmount: {
    fontSize: 12,
    color: theme.colors.gray500,
  },

  categoryProgressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  categoryProgressBar: {
    flex: 1,
    height: 6,
    backgroundColor: theme.colors.gray200,
    borderRadius: 3,
    marginRight: 8,
    overflow: 'hidden',
  },

  categoryProgressFill: {
    height: '100%',
    borderRadius: 3,
  },

  percentageText: {
    fontSize: 12,
    fontWeight: '500',
    minWidth: 35,
    textAlign: 'right',
  },
});

export default SummaryBar;