import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { View, Text, TouchableOpacity, Dimensions, Animated, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BellIcon } from './BellIcon';
import NewApiService from './newApiService';
import BudgetPicker from './budgetpicker';
import HapticFeedback from './haptics';
import SlotManager from './SlotManager';
import { HardcodedIcons } from './HardcodedIcons';

const { height: screenHeight, width: screenWidth } = Dimensions.get('window');

// Stage 1 specific theme and design constants
export const stage1Theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray50: '#f8fafc',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
    pink: '#f472b6',
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
    containerPadding: 20,
  },
  borderRadius: {
    sm: 8,
    lg: 20,
    xl: 24,
    chip: 20,
    headerCard: 30,
  },
  dimensions: {
    // Header card dimensions - FIXED position in Stage 1
    headerCardHeight: 120, // Same height as Stage0 header card
    headerTranslateY: 0, // Stage1 should be visible at normal position
    
    // Gray zone dimensions - FIXED in Stage 1
    grayZoneHeight: 120, // Same height as header card
    grayZoneTop: 120, // Position below header
    
    // Return button position - FIXED in Stage 1
    returnButtonBottom: 40,
    returnButtonSize: 40,
  },
  animations: {
    // NO animations in Stage 1 - everything is FIXED
    transitionDuration: 0, // No animations
  }
};

export const BackHeaderStage1 = (props = {}) => {
  const {
    stage1Visible = true, // Stage1 visibility state for animation
    onStageTransition = () => {},
    onStage2Open = () => {},
    onCloseToStage0 = () => {}, // New callback for closing both stages
    stage2Visible = false,
    stage2SwipeValue = 0,
    resetAnimations = false, // New prop to trigger animation reset
    style = {},
    children = null,
    currentTab = 'main',
    switchTab = () => {},
    floatingContentIndex = 0,
    setFloatingContentIndex = () => {},
    selectedMonth = { year: 2025, month: 8 }, // Default to September 2025
    categoryRefreshTrigger = 0, // Trigger to refresh categories from backend
    onCategoryUpdate = () => {}, // Callback when categories need to be refreshed
    turquoiseButtonAnimation = new Animated.Value(0), // Animation value from turquoise button swipe
    currentMonthTransactions = [] // Current month transactions for budget calculations
  } = props;
  
  // Debug logging for selectedMonth prop changes
  console.log('🔍 Stage1: Component props:', {
    selectedMonth: selectedMonth,
    monthString: selectedMonth ? `${selectedMonth.year}-${selectedMonth.month + 1}` : 'undefined'
  });
  
  // Stage2 local swipe animation state for mini-stretch effect
  const [stage2StretchAnimation] = useState(new Animated.Value(0));
  
  // Animated values for Stage1 interactions
  const [swipeAnimation] = useState(new Animated.Value(0));
  const [greyAreaStretch] = useState(new Animated.Value(0));
  const [budgetAnimation] = useState(new Animated.Value(0));
  
  // Use ref to track stage2Visible for PanResponder
  const stage2VisibleRef = useRef(stage2Visible);
  useEffect(() => {
    stage2VisibleRef.current = stage2Visible;
  }, [stage2Visible]);
  
  // Debug useEffect for selectedMonth changes
  useEffect(() => {
    console.log('🔄 Stage1: selectedMonth prop changed!', {
      newMonth: selectedMonth,
      monthString: `${selectedMonth.year}-${selectedMonth.month + 1}`,
      timestamp: new Date().toISOString()
    });
  }, [selectedMonth]);

  // Debug useEffect for categoryRefreshTrigger changes
  useEffect(() => {
    console.log('🔄 Stage1: categoryRefreshTrigger changed!', {
      trigger: categoryRefreshTrigger,
      timestamp: new Date().toISOString()
    });
  }, [categoryRefreshTrigger]);

  // Create a function to manually refresh categories that can be called externally
  const refreshCategories = useCallback(() => {
    console.log('🔄 Stage1: Manual category refresh triggered');
    setRefreshTimestamp(Date.now());
  }, []);

  // Create enhanced callback that includes refresh logic
  const enhancedCategoryUpdate = useCallback(() => {
    if (typeof onCategoryUpdate === 'function') {
      onCategoryUpdate();
    }
    refreshCategories();
  }, [onCategoryUpdate, refreshCategories]);
  
  // Animate header when Stage1 mounts (component becomes visible)
  useEffect(() => {
    console.log('🎬 Stage1 header animation trigger on mount');
    // Animate header up from 200 to 40 (160px movement) when component mounts
    Animated.timing(headerAnimation, {
      toValue: 40,
      duration: 300,
      useNativeDriver: false,
    }).start();
    
    // Cleanup: animate back on unmount
    return () => {
      console.log('🎬 Stage1 header animation cleanup on unmount');
      Animated.timing(headerAnimation, {
        toValue: 200,
        duration: 300,
        useNativeDriver: false,
      }).start();
    };
  }, []); // Empty dependency array - runs only on mount/unmount

  // Reset animations when component unmounts or stage2 changes
  useEffect(() => {
    console.log('🔄 Stage2 visibility changed to:', stage2Visible);
    if (!stage2Visible) {
      // Reset Stage2 stretch animation when Stage2 is not visible
      console.log('🔄 Resetting stage2StretchAnimation to 0 (stage2 hidden)');
      stage2StretchAnimation.setValue(0);
    } else {
      // Also reset when Stage2 becomes visible to ensure clean state
      console.log('🔄 Resetting stage2StretchAnimation to 0 (stage2 visible)');
      stage2StretchAnimation.setValue(0);
    }
  }, [stage2Visible]);
  
  // Cleanup animations when component unmounts
  useEffect(() => {
    return () => {
      // Reset all animations on unmount to prevent errors
      stage2StretchAnimation.setValue(0);
      greyAreaStretch.setValue(0);
      swipeAnimation.setValue(0);
    };
  }, []);
  
  // Utility function for formatting currency
  const formatCurrency = (amount) => {
    if (amount === undefined || amount === null) return '0 Ft';
    const numericAmount = Number(amount);
    if (isNaN(numericAmount)) return '0 Ft';
    return numericAmount.toLocaleString('hu-HU') + ' Ft';
  };

  // Floating budget bar state (budgetAnimation defined above)
  
  // Swipe down gesture and animation states (defined above)
  
  // Stage1 header animation state
  const [headerAnimation] = useState(new Animated.Value(200)); // Start at 200, animate to 40
  
  // Stage2 animation states
  const [stage2Animation] = useState(new Animated.Value(0));
  const [stage2SwipeAnimation] = useState(new Animated.Value(0));
  const [currentBudgetIndex, setCurrentBudgetIndex] = useState(0);
  const [backendCategories, setBackendCategories] = useState([]);
  const [customBudgetLimits, setCustomBudgetLimits] = useState({}); // Store custom budget limits by ID
  
  // BudgetPicker state
  const [showBudgetPicker, setShowBudgetPicker] = useState(false);
  const [selectedBudgetForEdit, setSelectedBudgetForEdit] = useState(null);
  
  // Alert states for notification toggle
  const [alertStates, setAlertStates] = useState({});
  
  // Local category alert states for instant visual feedback
  const [categoryAlertStates, setCategoryAlertStates] = useState({});
  
  // Force refresh timestamp for budget data updates
  const [refreshTimestamp, setRefreshTimestamp] = useState(Date.now());
  
  // Decor regeneration key - changes each time Stage1 is opened/mounted
  const [decorRegenerateKey] = useState(Date.now());
  
  // Periodic refresh to sync with backend changes (e.g., from BudgetPicker instant updates)
  useEffect(() => {
    const refreshInterval = setInterval(() => {
      console.log('🔄 Periodic backend sync - refreshing data...');
      setRefreshTimestamp(Date.now());
    }, 2000); // Refresh every 2 seconds to catch BudgetPicker instant updates
    
    return () => clearInterval(refreshInterval);
  }, []);
  
  // Store overview budget alert state
  const [overviewBudgetAlert, setOverviewBudgetAlert] = useState(false);
  
  // Store overview budget backend data
  const [overviewBudgetBackendData, setOverviewBudgetBackendData] = useState({ hasLimit: false, limit: 0, alertActive: false });

  // Slot change monitoring - force refresh when slots change
  const [slotRefreshTrigger, setSlotRefreshTrigger] = useState(0);
  
  // Monitor SlotManager for changes
  React.useEffect(() => {
    const checkSlotChanges = setInterval(() => {
      // Force refresh of slot data from backend
      SlotManager.loadSlotConfigFromBackend().then(() => {
        setSlotRefreshTrigger(prev => prev + 1);
      }).catch(error => {
        console.log('📊 Slot refresh check (normal if offline):', error.message);
      });
    }, 3000); // Check every 3 seconds for slot changes
    
    return () => clearInterval(checkSlotChanges);
  }, []);

  // Function to check budget limits and trigger notifications - ALWAYS LOGS REGARDLESS OF BELL STATE
  const checkBudgetLimitNotifications = async (categoryData) => {
    try {
      if (!categoryData.hasLimit || !categoryData.limitAmount || !categoryData.transactionCategoryID) {
        return; // No limit set or no category ID
      }

      const spent = categoryData.spent || 0;
      const limit = categoryData.limitAmount;
      const percentage = (spent / limit) * 100;

      // ALWAYS trigger if spending is at 100% or above, regardless of bell state
      if (percentage >= 100) {
        console.log(`🚨 AUTOMATIC BUDGET LIMIT EXCEEDED - ${categoryData.name}: ${Math.round(percentage)}% (${spent}/${limit})`);
        console.log(`🔔 Bell state: ${categoryData.alertActive ? 'ACTIVE' : 'INACTIVE'} - LOGGING ANYWAY`);
        
        const response = await fetch('http://localhost:3001/budget-limit-notifications/log', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: categoryData.transactionCategoryID,
            categoryName: categoryData.name,
            categoryColor: categoryData.color || categoryData.backgroundColor || '#64748b',
            spent: spent,
            limit: limit,
            percentage: Math.round(percentage),
            bellActive: categoryData.alertActive || false,
            timestamp: new Date().toISOString(),
            message: `Budget limit exceeded: ${categoryData.name} - ${Math.round(percentage)}% used (${spent}/${limit})`
          }),
        });

        if (response.ok) {
          const result = await response.json();
          console.log('📊 Budget limit notification logged successfully:', result);
        } else {
          console.error('❌ Failed to log budget limit notification:', response.status);
        }
      } else if (percentage < 80) {
        // Clear notification if spending is now below 80%
        console.log(`✅ Budget spending back to safe level - ${categoryData.name}: ${Math.round(percentage)}%`);
        
        await fetch('http://localhost:3001/budget-limit-notifications/clear', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: categoryData.transactionCategoryID,
            categoryName: categoryData.name,
            percentage: Math.round(percentage)
          }),
        });
      }
    } catch (error) {
      console.error('❌ Error checking budget limit notifications:', error);
    }
  };

  // Function to check overview budget limits - ALWAYS LOGS REGARDLESS OF BELL STATE
  const checkOverviewBudgetLimitNotifications = async (overviewData, totalSpent = 0) => {
    try {
      if (!overviewData.hasLimit || !overviewData.limit) {
        return; // No limit set
      }

      const spent = totalSpent;
      const limit = overviewData.limit;
      const percentage = (spent / limit) * 100;

      // ALWAYS trigger if spending is at 100% or above, regardless of bell state
      if (percentage >= 100) {
        console.log(`🚨 AUTOMATIC OVERVIEW BUDGET LIMIT EXCEEDED: ${Math.round(percentage)}% (${spent}/${limit})`);
        console.log(`🔔 Bell state: ${overviewData.alertActive ? 'ACTIVE' : 'INACTIVE'} - LOGGING ANYWAY`);
        
        const response = await fetch('http://localhost:3001/budget-limit-notifications/log', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: 'budget-overview',
            categoryName: 'Költségvetés',
            categoryColor: '#06b6d4', // Turquoise color for overview
            spent: spent,
            limit: limit,
            percentage: Math.round(percentage),
            bellActive: overviewData.alertActive || false,
            timestamp: new Date().toISOString(),
            message: `Overall budget limit exceeded: ${Math.round(percentage)}% used (${spent}/${limit})`
          }),
        });

        if (response.ok) {
          const result = await response.json();
          console.log('📊 Overview budget limit notification logged successfully:', result);
        } else {
          console.error('❌ Failed to log overview budget limit notification:', response.status);
        }
      } else if (percentage < 80) {
        // Clear notification if spending is now below 80%
        console.log(`✅ Overview budget spending back to safe level: ${Math.round(percentage)}%`);
        
        await fetch('http://localhost:3001/budget-limit-notifications/clear', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryId: 'budget-overview',
            categoryName: 'Költségvetés',
            percentage: Math.round(percentage)
          }),
        });
      }
    } catch (error) {
      console.error('❌ Error checking overview budget limit notifications:', error);
    }
  };

  // Load categories and monthly budget data from backend
  useEffect(() => {
    const loadData = async () => {
      try {
        const year = selectedMonth.year;
        const month = selectedMonth.month + 1; // Convert 0-based month to 1-based
        console.log('🌐 Stage1: Loading data from backend for month:', `${year}-${month}`);
        
        const [categoriesData, overviewBudgetData] = await Promise.all([
          NewApiService.getAllCategories(),
          // Get monthly overview budget from new API
          fetch(`http://localhost:3001/monthly-budgets/${year}/${month}/overview`)
            .then(res => res.json())
            .catch(() => ({ hasLimit: false, limitAmount: 0, alertActive: false }))
        ]);
        
        console.log('📅 Stage1: Loading monthly budget data for:', `${year}-${month}`);
        console.log('🔄 Stage1: Month changed - reloading floating budget bars from backend');
        
        // Flatten the grouped categories
        const allCategories = [...categoriesData.expense, ...categoriesData.income];
        console.log('🔄 Stage1: Setting backend categories with', allCategories.length, 'categories due to categoryRefreshTrigger:', categoryRefreshTrigger);
        setBackendCategories(allCategories);
        
        // Load monthly budget limits for all categories
        const categoryBudgetPromises = allCategories.map(async (cat) => {
          if (cat.transactionCategoryID) {
            try {
              const response = await fetch(
                `http://localhost:3001/monthly-budgets/${year}/${month}/category/${cat.transactionCategoryID}?categoryType=category`
              );
              if (response.ok) {
                const budgetData = await response.json();
                return {
                  categoryId: cat.transactionCategoryID,
                  ...budgetData
                };
              }
            } catch (error) {
              console.warn('❌ Failed to load budget for category:', cat.transactionCategoryID, error);
            }
          }
          return {
            categoryId: cat.transactionCategoryID,
            hasLimit: false,
            limitAmount: 0,
            alertActive: false
          };
        });
        
        const categoryBudgets = await Promise.all(categoryBudgetPromises);
        
        // Update custom budget limits with backend data
        const newCustomBudgetLimits = {};
        const monthKey = `${year}-${String(month).padStart(2, '0')}`;
        
        // Set overview budget
        if (overviewBudgetData.hasLimit) {
          newCustomBudgetLimits[`budget-${monthKey}`] = overviewBudgetData.limitAmount;
        }
        
        // Set category budgets
        categoryBudgets.forEach(budget => {
          if (budget.hasLimit && budget.categoryId) {
            newCustomBudgetLimits[`category-${budget.categoryId}-${monthKey}`] = budget.limitAmount;
          }
        });
        
        setCustomBudgetLimits(newCustomBudgetLimits);
        
        // Initialize category alert states from backend monthly data
        const alertStatesFromBackend = {};
        categoryBudgets.forEach(budget => {
          if (budget.categoryId) {
            alertStatesFromBackend[budget.categoryId] = budget.alertActive || false;
          }
        });
        setCategoryAlertStates(alertStatesFromBackend);
        console.log('🔔 Initialized category alert states from backend:', alertStatesFromBackend);
        
        // Set overview budget alert state from monthly backend data
        setOverviewBudgetBackendData({
          hasLimit: overviewBudgetData.hasLimit || false,
          limit: overviewBudgetData.limitAmount || 0,
          alertActive: overviewBudgetData.alertActive || false
        });
        setOverviewBudgetAlert(overviewBudgetData.alertActive || false);
        
        console.log('💰 Stage1: Loaded monthly budget data from backend:', {
          year,
          month,
          overviewBudget: overviewBudgetData,
          categoryBudgets: categoryBudgets.filter(b => b.hasLimit),
          customBudgetLimits: newCustomBudgetLimits
        });
        
        console.log('📊 Stage1: Loaded categories for budget bars:', allCategories.length);
        
        // Check budget limit notifications for ALL categories with limits (regardless of bell state)
        for (const budget of categoryBudgets) {
          if (budget.hasLimit && budget.categoryId) {
            const category = allCategories.find(cat => cat.transactionCategoryID === budget.categoryId);
            if (category) {
              await checkBudgetLimitNotifications({
                ...category,
                hasLimit: budget.hasLimit,
                limitAmount: budget.limitAmount,
                alertActive: budget.alertActive
              });
            }
          }
        }

        // Also check overview budget limit (regardless of bell state)
        if (overviewBudgetData.hasLimit && overviewBudgetData.limitAmount) {
          // Calculate total spent from all expense categories
          const totalSpent = allCategories
            .filter(cat => cat.type === 'expense')
            .reduce((sum, cat) => sum + (cat.spent || 0), 0);
          
          await checkOverviewBudgetLimitNotifications({
            hasLimit: overviewBudgetData.hasLimit,
            limit: overviewBudgetData.limitAmount,
            alertActive: overviewBudgetData.alertActive
          }, totalSpent);
        }
      } catch (error) {
        console.error('❌ Failed to load monthly budget data from backend:', error);
        console.error('❌ Error details:', error.message, error.stack);
      }
    };
    
    loadData();
  }, [refreshTimestamp, selectedMonth, categoryRefreshTrigger]); // Add categoryRefreshTrigger to reload when categories change
  
  // Calculate category spending from current month transactions
  const categorySpending = React.useMemo(() => {
    console.log('💰 Stage1: Calculating category spending from transactions:', currentMonthTransactions.length);
    console.log('💰 Stage1: Transaction refresh trigger:', refreshTimestamp);
    const spending = {};
    
    currentMonthTransactions.forEach(transaction => {
      // Only count expenses (negative amounts)
      if (transaction.amount < 0) {
        const categoryId = transaction.transactionCategoryID;
        const amount = Math.abs(transaction.amount);
        spending[categoryId] = (spending[categoryId] || 0) + amount;
      }
    });
    
    console.log('💰 Stage1: Category spending calculated:', spending);
    return spending;
  }, [currentMonthTransactions, refreshTimestamp]); // Add refreshTimestamp to trigger recalculation
  
  // Calculate total monthly spending for overview budget
  const totalMonthlySpending = React.useMemo(() => {
    const total = currentMonthTransactions
      .filter(t => t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
    console.log('💰 Stage1: Total monthly spending:', total);
    return total;
  }, [currentMonthTransactions, refreshTimestamp]);


  // Budget data with categories for swipe navigation
  const budgetData = React.useMemo(() => {
    console.log('🔄 Stage1: budgetData useMemo recalculating due to categoryRefreshTrigger:', categoryRefreshTrigger);
    // Generate monthly key for current selected month
    const monthKey = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, '0')}`;
    const budgetKey = `budget-${monthKey}`;
    
    // Start with budget overview - monthly limits are local
    const monthlyLimit = customBudgetLimits[budgetKey] || 0;
    const budgetOverview = {
      id: 'budget',
      category: 'Költségvetés',
      spent: totalMonthlySpending, // Use calculated total spending from transactions
      budget: monthlyLimit, // Use monthly local limit
      color: stage1Theme.colors.primary,
      icon: 'wallet-outline',
      hasCustomBudget: !!monthlyLimit,
      hasLimit: !!monthlyLimit, // hasLimit based on local monthly limit
      limitAmount: overviewBudgetBackendData.limit || monthlyLimit, // Use backend limit like BudgetPicker
      alertActive: overviewBudgetAlert // Use backend alert state
    };
    
    // Add expense categories for swipe navigation - with monthly local limits
    const expenseCategories = backendCategories
      .filter(cat => cat.type === 'expense')
      .map(cat => {
        // Check for monthly local limit for this category
        const categoryMonthlyKey = `category-${cat.transactionCategoryID}-${monthKey}`;
        const monthlyLimit = customBudgetLimits[categoryMonthlyKey] || 0;
        
        console.log('📊 Category monthly limit check:', { 
          name: cat.name, 
          categoryId: cat.transactionCategoryID,
          monthKey: monthKey,
          categoryMonthlyKey: categoryMonthlyKey,
          monthlyLimit: monthlyLimit,
          backendLimit: cat.limitAmount,
          iconName: cat.iconName || cat.icon || 'list-outline'
        });
        
        return {
          id: cat.transactionCategoryID,
          category: cat.name,
          spent: categorySpending[cat.transactionCategoryID] || 0, // Use calculated spending from transactions
          budget: monthlyLimit, // Use monthly local limit instead of backend
          color: SlotManager.getCategoryColorBySlot(cat.colorSlot) || stage1Theme.colors.primary, // Use SlotManager method
          backgroundColor: cat.backgroundColor,
          icon: cat.iconName || cat.icon || 'list-outline', // Fallback icon name
          iconId: SlotManager.getIconIdForSlot(cat.iconSlot), // Get actual iconId from slot system
          iconSlot: cat.iconSlot, // Keep slot reference for monitoring
          hasCustomBudget: !!monthlyLimit,
          hasLimit: !!monthlyLimit, // hasLimit based on monthly local limit
          limitAmount: cat.limitAmount, // Use backend category limit to mirror BudgetPicker
          alertActive: categoryAlertStates[cat.transactionCategoryID] ?? cat.alertActive,
          transactionCategoryID: cat.transactionCategoryID
        };
      });
    
    const finalBudgetData = [budgetOverview, ...expenseCategories];
    console.log('📊 Stage1: Budget data recalculated for month:', monthKey);
    console.log('📊 Stage1: Budget data items:', finalBudgetData.length, 'items');
    console.log('📊 Budget Overview final data:', {
      id: budgetOverview.id,
      category: budgetOverview.category,
      hasLimit: budgetOverview.hasLimit,
      limitAmount: budgetOverview.limitAmount,
      monthKey: monthKey,
      budgetKey: budgetKey,
      customBudgetLimit: customBudgetLimits[budgetKey],
      backendHasLimit: overviewBudgetBackendData.hasLimit,
      backendLimit: overviewBudgetBackendData.limit,
      overviewBudgetAlert: overviewBudgetAlert,
      selectedMonth: selectedMonth
    });
    console.log('📊 All custom budget limits:', customBudgetLimits);
    return finalBudgetData;
  }, [customBudgetLimits, overviewBudgetAlert, backendCategories, categoryAlertStates, overviewBudgetBackendData, selectedMonth, categoryRefreshTrigger, categorySpending, totalMonthlySpending, currentMonthTransactions, slotRefreshTrigger])

  // Real-time budget monitoring - check limits whenever spending changes
  React.useEffect(() => {
    if (!budgetData || budgetData.length === 0) return;
    
    // Check each category for limit violations
    budgetData.forEach(async (item) => {
      if (item.id === 'budget') {
        // Check overview budget
        if (item.hasLimit && item.alertActive) {
          await checkOverviewBudgetLimitNotifications(
            { hasLimit: item.hasLimit, limit: item.limitAmount, alertActive: item.alertActive },
            item.spent
          );
        }
      } else {
        // Check category budget
        if (item.hasLimit && item.alertActive && item.transactionCategoryID) {
          await checkBudgetLimitNotifications({
            ...item,
            transactionCategoryID: item.id,
            name: item.category
          });
        }
      }
    });
  }, [categorySpending, totalMonthlySpending, budgetData, currentMonthTransactions])
  
  // Budget picker handlers
  const handleBudgetTap = async (budgetItem) => {
    console.log('🎯 Budget bar tapped:', budgetItem);
    
    // Fetch fresh data from backend before opening picker
    let freshBudgetItem = { ...budgetItem };
    
    try {
      const monthParam = `${selectedMonth.year}-${String(selectedMonth.month + 1).padStart(2, '0')}`;
      
      if (budgetItem.id === 'budget') {
        // Fetch overview budget data from backend with month parameter
        const overviewData = await fetch(`http://localhost:3001/budget/overview?month=${monthParam}`)
          .then(res => res.json())
          .catch(() => ({ limit: 0, hasLimit: false, alertActive: false }));
        
        freshBudgetItem.alertActive = overviewData.alertActive || false;
        freshBudgetItem.hasLimit = overviewData.hasLimit || false;
        freshBudgetItem.limitAmount = overviewData.limit || 0;
        
        console.log('📊 Fetched fresh overview budget data:', {
          alertActive: freshBudgetItem.alertActive,
          hasLimit: freshBudgetItem.hasLimit,
          limitAmount: freshBudgetItem.limitAmount
        });
      } else if (budgetItem.transactionCategoryID) {
        // Fetch category data from backend
        const categoryData = await NewApiService.getTransactionCategoryByTCID(budgetItem.transactionCategoryID);
        
        if (categoryData) {
          freshBudgetItem.alertActive = categoryData.alertActive || false;
          freshBudgetItem.hasLimit = categoryData.hasLimit || false;
          freshBudgetItem.limitAmount = categoryData.limitAmount || 0;
          
          console.log('📊 Fetched fresh category data:', {
            category: categoryData.name,
            alertActive: freshBudgetItem.alertActive,
            hasLimit: freshBudgetItem.hasLimit,
            limitAmount: freshBudgetItem.limitAmount
          });
        }
      }
    } catch (error) {
      console.error('❌ Failed to fetch fresh budget data:', error);
      // Continue with existing data if fetch fails
    }
    
    setSelectedBudgetForEdit(freshBudgetItem);
    setShowBudgetPicker(true);
  };

  const handleBudgetSave = async (updatedBudget) => {
    console.log('💾 Saving monthly budget to backend:', updatedBudget);
    
    const year = selectedMonth.year;
    const month = selectedMonth.month + 1; // Convert 0-based month to 1-based
    
    try {
      let response;
      
      if (updatedBudget.id === 'budget') {
        // Budget overview - save to monthly overview API
        response = await fetch(`http://localhost:3001/monthly-budgets/${year}/${month}/overview`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            hasLimit: updatedBudget.hasLimit,
            limitAmount: updatedBudget.budget,
            alertActive: updatedBudget.alertActive
          }),
        });
      } else {
        // Category - save to monthly category API
        response = await fetch(`http://localhost:3001/monthly-budgets/${year}/${month}/category/${updatedBudget.id}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            categoryType: 'category',
            hasLimit: updatedBudget.hasLimit,
            limitAmount: updatedBudget.budget,
            alertActive: updatedBudget.alertActive
          }),
        });
      }
      
      if (!response.ok) {
        throw new Error(`Backend save failed: ${response.status}`);
      }
      
      const savedBudget = await response.json();
      console.log('💾 Successfully saved monthly budget to backend:', savedBudget);
      
      // Update local state with saved data
      const monthKey = `${year}-${String(month).padStart(2, '0')}`;
      let saveKey;
      
      if (updatedBudget.id === 'budget') {
        saveKey = `budget-${monthKey}`;
      } else {
        saveKey = `category-${updatedBudget.id}-${monthKey}`;
      }
      
      setCustomBudgetLimits(prev => ({
        ...prev,
        [saveKey]: savedBudget.limitAmount
      }));
      
      // Update alert states
      if (updatedBudget.id === 'budget') {
        setOverviewBudgetAlert(savedBudget.alertActive);
      } else {
        setCategoryAlertStates(prev => ({
          ...prev,
          [updatedBudget.id]: savedBudget.alertActive
        }));
      }
      
      // Force refresh to ensure UI consistency
      setRefreshTimestamp(Date.now());
      
      console.log('📊 Monthly budget updated successfully:', {
        categoryId: updatedBudget.id,
        categoryName: updatedBudget.category,
        year,
        month,
        newLimit: savedBudget.limitAmount,
        hasLimit: savedBudget.hasLimit,
        alertActive: savedBudget.alertActive
      });
      
    } catch (error) {
      console.error('❌ Failed to save monthly budget to backend:', error);
      // TODO: Show error message to user
    }
    
    setShowBudgetPicker(false);
    setSelectedBudgetForEdit(null);
  };

  const handleBudgetCancel = () => {
    console.log('❌ Budget picker cancelled');
    setShowBudgetPicker(false);
    setSelectedBudgetForEdit(null);
  };

  // Add touch timeout state for fallback tap detection
  const [touchTimeout, setTouchTimeout] = useState(null);
  
  // Swipe down close gesture handler with improved tap detection
  // Use useMemo to recreate when stage2Visible changes
  const closePanResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // Always capture touch to detect both taps and swipes
      console.log('🔵 Touch detected on close button');
      return true;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Respond to any significant movement
      const hasMovement = Math.abs(gestureState.dy) > 5 || Math.abs(gestureState.dx) > 5;
      console.log('🔵 Movement detected:', { dy: gestureState.dy, dx: gestureState.dx, hasMovement });
      return hasMovement;
    },
    onPanResponderGrant: (evt, gestureState) => {
      console.log('🔵 PanResponder granted - touch accepted');
    },
    onPanResponderMove: (evt, gestureState) => {
      // Only respond to downward movement, ignore upward or horizontal
      if (gestureState.dy > 0) {
        // Limit movement to 30px down
        const clampedDy = Math.max(0, Math.min(30, gestureState.dy));
        swipeAnimation.setValue(clampedDy);
        greyAreaStretch.setValue(clampedDy);
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Clear any pending tap timeout
      if (touchTimeout) {
        clearTimeout(touchTimeout);
        setTouchTimeout(null);
      }
      
      if (gestureState.dy > 15) {
        // If swiped down more than 15px
        console.log('🔽 Swipe down detected, stage2Visible:', stage2VisibleRef.current, 'dy:', gestureState.dy);
        if (stage2VisibleRef.current) {
          // In Stage2: swipe down closes both Stage2 and Stage1 (return to Stage0)
          console.log('🔽 Stage2 arrow swipe down - closing to Stage0');
          console.log('🔽 onCloseToStage0 exists?', !!onCloseToStage0);
          if (onCloseToStage0) {
            onCloseToStage0(); // Use dedicated callback for full closure
          } else {
            console.error('🔽 onCloseToStage0 is not defined!');
          }
        } else {
          // In Stage1: swipe down closes Stage1 only
          console.log('🔽 Stage1 arrow swipe down - closing Stage1');
          console.log('🔽 onStageTransition exists?', !!onStageTransition);
          if (onStageTransition) {
            onStageTransition();
          } else {
            console.error('🔽 onStageTransition is not defined!');
          }
        }
      } else if (Math.abs(gestureState.dy) < 5 && Math.abs(gestureState.dx) < 5) {
        // If minimal movement, treat as tap
        console.log('🔵 Tap detected - triggering button action, stage2Visible:', stage2VisibleRef.current);
        if (stage2VisibleRef.current) {
          // In Stage2, arrow tap closes Stage2 only (return to Stage1)
          console.log('🔵 Closing Stage2 to Stage1...');
          if (onStageTransition) {
            onStageTransition();
          }
        } else {
          // In Stage1, arrow tap opens Stage2
          console.log('🔵 Opening Stage2...');
          if (onStage2Open) {
            onStage2Open();
          }
        }
      } else {
        // If not swiped far enough, spring back to original position
        Animated.parallel([
          Animated.spring(swipeAnimation, {
            toValue: 0,
            tension: 300,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(greyAreaStretch, {
            toValue: 0,
            tension: 300,
            friction: 8,
            useNativeDriver: false,
          })
        ]).start();
      }
    },
  }), [stage2Visible, onCloseToStage0, onStageTransition, onStage2Open]); // Recreate when callbacks or stage2Visible changes

  // Stage2 stretch gesture handler - similar to Stage1 but for Stage2 state
  // Use useMemo to recreate the responder when stage2Visible changes
  const stage2StretchResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // Only respond when in Stage2 mode and not on arrow button area
      console.log('📊 Stage2 stretch onStart - stage2Visible:', stage2VisibleRef.current);
      if (!stage2VisibleRef.current) {
        console.log('📊 Stage2 stretch onStart - returning false (not visible)');
        return false;
      }
      
      // Get touch coordinates relative to container
      const touchY = evt.nativeEvent.locationY;
      const arrowButtonY = 739; // Arrow button position in Stage2
      
      // Don't capture if touching near arrow button (let arrow button handle it)
      const isNearArrowButton = touchY >= arrowButtonY - 50 && touchY <= arrowButtonY + 50;
      console.log('📊 Stage2 stretch start check:', { touchY, arrowButtonY, isNearArrowButton, willCapture: !isNearArrowButton });
      
      return !isNearArrowButton;
    },
    
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Respond to downward movement when in Stage2, but not on arrow button
      console.log('📊 Stage2 stretch onMove - stage2Visible:', stage2VisibleRef.current, 'dy:', gestureState.dy);
      if (!stage2VisibleRef.current) {
        console.log('📊 Stage2 stretch onMove - returning false (not visible)');
        return false;
      }
      
      const hasDownwardMovement = gestureState.dy > 5;
      console.log('📊 Stage2 stretch movement:', { dy: gestureState.dy, hasDownwardMovement, willCapture: hasDownwardMovement });
      return hasDownwardMovement;
    },
    
    onPanResponderGrant: (evt, gestureState) => {
      console.log('📊 Stage2 stretch gesture started, current value:', stage2StretchAnimation._value);
      // Ensure animation starts from 0
      stage2StretchAnimation.setValue(0);
    },
    
    onPanResponderMove: (evt, gestureState) => {
      // Only respond to downward movement, ignore upward
      if (gestureState.dy > 0 && stage2VisibleRef.current) {
        // Limit movement to 30px down
        const clampedDy = Math.max(0, Math.min(30, gestureState.dy));
        stage2StretchAnimation.setValue(clampedDy);
        console.log('📊 Stage2 stretch:', clampedDy);
      }
    },
    
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dy > 20 && stage2VisibleRef.current) {
        // If swiped down more than 20px in Stage2, close entirely to Stage0
        console.log('📊 Stage2 stretch swipe - closing to Stage0');
        // First, spring back the animation
        Animated.spring(stage2StretchAnimation, {
          toValue: 0,
          tension: 300,
          friction: 8,
          useNativeDriver: false,
        }).start(() => {
          // Then trigger the close after animation completes
          if (onCloseToStage0) {
            onCloseToStage0();
          }
        });
      } else {
        // Not swiped far enough - spring back to original position
        console.log('📊 Stage2 stretch - returning to position');
        Animated.spring(stage2StretchAnimation, {
          toValue: 0,
          tension: 300,
          friction: 8,
          useNativeDriver: false,
        }).start();
      }
    },
  }), [stage2Visible]); // Recreate when stage2Visible changes

  // Budget bar swipe handler - ENABLED for Stage1 interaction
  const budgetPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // Always capture touch start to handle both tap and swipe
      console.log('🎯 Budget bar onStartShouldSetPanResponder: YES');
      return true;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Enable horizontal swipe gestures with very low threshold
      const hasHorizontalMovement = Math.abs(gestureState.dx) > 3;
      console.log('🎯 Budget bar movement check:', { 
        dx: gestureState.dx, 
        dy: gestureState.dy, 
        absDx: Math.abs(gestureState.dx),
        threshold: 3,
        hasHorizontalMovement 
      });
      return hasHorizontalMovement;
    },
    onPanResponderGrant: (evt, gestureState) => {
      console.log('🎯 Budget bar PanResponder GRANTED - touch accepted');
    },
    onPanResponderMove: (evt, gestureState) => {
      // Handle horizontal budget bar movement - always update animation
      const progress = gestureState.dx / screenWidth;
      budgetAnimation.setValue(gestureState.dx);
      console.log('🎯 Budget bar swipe progress:', progress, 'dx:', gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      console.log('🎯 Budget bar release:', { 
        dx: gestureState.dx, 
        dy: gestureState.dy, 
        absDx: Math.abs(gestureState.dx),
        absDy: Math.abs(gestureState.dy),
        budgetDataLength: budgetData?.length 
      });
      
      // Check if it's a tap (minimal movement)
      if (Math.abs(gestureState.dx) < 5 && Math.abs(gestureState.dy) < 5) {
        console.log('🎯 Budget bar tap detected - calling handleBudgetTap');
        handleBudgetTap(budgetData[currentBudgetIndex]);
      } else {
        // Always try to handle swipe, even with single budget item for testing
        const threshold = screenWidth / 4;
        console.log('🎯 Swipe threshold:', threshold, 'Current dx:', gestureState.dx);
        
        let swipeDirection = 'none';
        if (gestureState.dx > threshold) {
          // Swipe right - always go back to budget (index 0)
          swipeDirection = 'right';
          if (budgetData && budgetData.length > 1) {
            setCurrentBudgetIndex(0); // Always return to budget
            console.log('🎯 Swipe right - returning to budget (index 0)');
          } else {
            console.log('🎯 Swipe right detected but only 1 budget item');
          }
        } else if (gestureState.dx < -threshold) {
          // Swipe left - infinite loop navigation through categories
          swipeDirection = 'left';
          if (budgetData && budgetData.length > 1) {
            const newIndex = currentBudgetIndex < budgetData.length - 1 ? currentBudgetIndex + 1 : 0; // Loop back to start
            setCurrentBudgetIndex(newIndex);
            console.log('🎯 Swipe left - infinite loop to:', newIndex, budgetData[newIndex]?.category);
          } else {
            console.log('🎯 Swipe left detected but only 1 budget item');
          }
        } else {
          console.log('🎯 Swipe too small, threshold not reached');
        }
        
        // Reset animation with different settings based on swipe direction
        if (swipeDirection === 'left') {
          // Left swipe - gentler spring animation
          Animated.spring(budgetAnimation, {
            toValue: 0,
            tension: 150, // Reduced tension for gentler spring
            friction: 12, // Increased friction for less bouncing
            useNativeDriver: true,
          }).start();
        } else {
          // Right swipe or tap - keep original spring settings
          Animated.spring(budgetAnimation, {
            toValue: 0,
            tension: 300,
            friction: 8,
            useNativeDriver: true,
          }).start();
        }
      }
    }
  });

  // Ensure currentBudgetIndex is within bounds
  React.useEffect(() => {
    if (currentBudgetIndex >= budgetData.length) {
      setCurrentBudgetIndex(0);
    }
  }, [budgetData.length, currentBudgetIndex]);
  
  // Utility functions
  const getDynamicBalance = () => {
    const baseAmount = 1234567;
    const variation = 50000;
    const timeOffset = Date.now() / 10000;
    const dynamicAmount = baseAmount + Math.sin(timeOffset) * variation;
    return Math.round(dynamicAmount);
  };

  // PanResponder for turquoise button - multiple gesture support
  const buttonPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        // Respond to any movement > 5px
        return Math.abs(gestureState.dy) > 5 || Math.abs(gestureState.dx) > 5;
      },
      onPanResponderRelease: (evt, gestureState) => {
        console.log('🔽 Turquoise button gesture:', { dy: gestureState.dy, dx: gestureState.dx });
        
        // Check for horizontal swipe first (short left-right for budget navigation)
        if (Math.abs(gestureState.dx) > Math.abs(gestureState.dy) && Math.abs(gestureState.dx) > 20) {
          // Horizontal swipe detected - navigate budget bars
          if (gestureState.dx > 0) {
            // Swipe right - previous budget
            console.log('➡️ Swipe right - previous budget');
            const newIndex = currentBudgetIndex > 0 ? currentBudgetIndex - 1 : budgetData.length - 1;
            setCurrentBudgetIndex(newIndex);
            HapticFeedback.lightImpact();
          } else {
            // Swipe left - next budget
            console.log('⬅️ Swipe left - next budget');
            const newIndex = currentBudgetIndex < budgetData.length - 1 ? currentBudgetIndex + 1 : 0;
            setCurrentBudgetIndex(newIndex);
            HapticFeedback.lightImpact();
          }
        } else if (Math.abs(gestureState.dy) > 30 && gestureState.dy > 0) {
          // Swipe down > 30px - close to Stage0
          console.log('📱 Swipe down detected - closing to Stage0');
          if (onCloseToStage0) {
            onCloseToStage0();
          }
        } else if (Math.abs(gestureState.dy) < 5 && Math.abs(gestureState.dx) < 5) {
          // Tap detected (minimal movement) - open Stage2
          console.log('🚀 Tap detected - opening Stage2');
          if (onStage2Open) {
            onStage2Open();
          }
        }
      },
    })
  ).current;

  // Budget bar swipe handler - like Stage2 but with asymmetric animation
  const budgetBarPanResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => Math.abs(gestureState.dx) > 10,
    onPanResponderMove: (evt, gestureState) => {
      budgetAnimation.setValue(gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dx < -50) {
        // Swipe left - smooth infinite navigation (no shake)
        setCurrentBudgetIndex(prev => {
          const newIndex = prev === budgetData.length - 1 ? 0 : prev + 1;
          console.log(`💳 Swipe left (next): ${prev} → ${newIndex} (${budgetData[newIndex]?.category})`);
          HapticFeedback.lightImpact();
          return newIndex;
        });
        
        // Smooth animation back for left swipe (no shake)
        Animated.timing(budgetAnimation, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start();
      } else if (gestureState.dx > 50) {
        // Swipe right - always jump to budget (index 0)
        console.log(`💳 Swipe right - jump to budget: ${currentBudgetIndex} → 0 (Költségvetés)`);
        setCurrentBudgetIndex(0);
        
        // Heavy haptic feedback for budget jump
        HapticFeedback.heavyHaptic();
        
        // Bouncy spring animation for right swipe
        Animated.spring(budgetAnimation, {
          toValue: 0,
          tension: 180,
          friction: 12,
          useNativeDriver: true,
        }).start();
      } else {
        // Small swipe or tap - smooth return to original position
        Animated.timing(budgetAnimation, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }).start();
      }
    },
  });

  // NO REF - Stage1 is now a simple component without ref methods

  return (
    <>
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1 }} pointerEvents="box-none">
      {/* Children content - rendered BEFORE Stage1 container so it's below */}
      {children}
      
      {/* DYNAMIC Unified Background - follows turquoise button animation */}
      <Animated.View 
          style={{
            position: 'absolute',
            top: 0, // Fixed: Position at actual top of screen
            left: 0,
            right: 0,
            height: 205, // Stage1 menu height always 205px (Stage2 has its own background)
            backgroundColor: stage1Theme.colors.gray200, // Light gray background (same as Stage 2)
            borderBottomLeftRadius: stage1Theme.borderRadius.xl,
            borderBottomRightRadius: stage1Theme.borderRadius.xl,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.25,
            shadowRadius: 16,
            elevation: 5,
            zIndex: 10, // Higher zIndex to be visible above other components
            // Remove pointerEvents to make background container interactive
          }}>
          

          {/* Stage1 Title Text */}
          <Text style={{
            fontSize: 14,
            color: 'black', // Black text for better visibility
            fontWeight: '600',
            position: 'absolute',
            top: 20, // Fixed: Position 20px from container top
            left: 20, // Moved left since no back button
            zIndex: 20, // Above everything
            pointerEvents: 'none', // Text shouldn't capture touches
          }}>
            Stage 1 Menu
          </Text>
          
          {/* Budget Bar - inside background, swipeable - ALWAYS VISIBLE FOR DEBUG */}
          <Animated.View 
            {...budgetBarPanResponder.panHandlers}
              style={{
                position: 'absolute',
                top: 70, // Fixed: Position 70px from container top (moved up to fit dots in gray zone)
                left: 20,
                right: 20,
                height: 70,
                backgroundColor: (budgetData && budgetData[currentBudgetIndex])?.color || stage1Theme.colors.primary,
                borderRadius: 25,
                borderWidth: 1, // 1px white border
                borderColor: 'white', // White border color
                flexDirection: 'row',
                alignItems: 'center',
                paddingLeft: 15, // Left padding unchanged
                paddingRight: 8, // Reduced right padding for bell icon space
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 8, // Higher elevation to be visible
                zIndex: 15, // Higher z-index to be visible
                transform: [{ translateX: budgetAnimation }],
              }}
              renderToHardwareTextureAndroid={true}
              shouldRasterizeIOS={true}
            >
              <TouchableOpacity 
                style={{ 
                  flexDirection: 'row', 
                  alignItems: 'center', 
                  flex: 1, 
                  height: '100%' 
                }}
                onPress={() => handleBudgetTap((budgetData && budgetData[currentBudgetIndex]) || { category: 'Költségvetés', spent: 0 })}
                activeOpacity={0.7}
              >
                {(budgetData && budgetData[currentBudgetIndex])?.iconId ? 
                  HardcodedIcons.getIcon(budgetData[currentBudgetIndex].iconId, { 
                    size: 45, 
                    color: "white", 
                    style: { marginRight: 10 } 
                  }) :
                  <Ionicons 
                    name={(budgetData && budgetData[currentBudgetIndex])?.icon || 'wallet-outline'} 
                    size={45} 
                    color="white" 
                    style={{ marginRight: 10 }}
                  />
                }
                
                <View style={{ flex: 1, marginRight: 8 }}>
                  {/* Budget Text and Amount - positioning matches BudgetPicker exactly */}
                  <View style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    height: '100%',
                    marginTop: budgetData[currentBudgetIndex]?.hasLimit ? -3 : 0, // Move up 3px when limit exists
                  }}>
                    {/* Category text */}
                    <Text style={{
                      color: 'white',
                      fontSize: 15, // Matches BudgetPicker budgetBarTitle (15px)
                      fontWeight: 'bold',
                      textAlign: 'left',
                      lineHeight: 15, // Matches BudgetPicker lineHeight
                    }}>
                      {(budgetData && budgetData[currentBudgetIndex])?.category || 'Költségvetés'}
                    </Text>
                    
                    <Text style={{
                      color: 'white',
                      fontSize: 12, // Matches BudgetPicker budgetBarAmount
                      fontWeight: 'bold',
                      textAlign: 'right', // Matches BudgetPicker
                      lineHeight: 12, // Matches BudgetPicker lineHeight
                      marginRight: budgetData[currentBudgetIndex]?.hasLimit ? 35 : 0, // Space for bell only when limit exists
                      marginLeft: budgetData[currentBudgetIndex]?.hasLimit ? 2 : 0, // 2px left margin only when limit exists
                      marginTop: budgetData[currentBudgetIndex]?.hasLimit ? 1 : 0, // Move down 1px only when limit exists
                    }}>
                      {(budgetData && budgetData[currentBudgetIndex])?.hasLimit
                        ? `${formatCurrency((budgetData && budgetData[currentBudgetIndex])?.spent || 0)} / ${formatCurrency((budgetData && budgetData[currentBudgetIndex])?.limitAmount || 0)}`
                        : formatCurrency((budgetData && budgetData[currentBudgetIndex])?.spent || 0)
                      }
                    </Text>
                  </View>
                </View>
                
                {/* Progress Bar - positioned to the right of icon when limit exists (matches BudgetPicker exactly) */}
                {budgetData[currentBudgetIndex]?.hasLimit && (
                  <View style={{
                    position: 'absolute',
                    bottom: 22, // 22px from bottom of the main bar (matches BudgetPicker)
                    left: 45, // Extended left to start under the first letter of category text
                    right: 43, // Extended progress bar (reduced from 47)
                    height: 3, // Progress bar height (matches BudgetPicker)
                    zIndex: -1, // Below TouchableOpacity to not interfere with touch events
                    pointerEvents: 'none', // Don't capture touch events
                  }}>
                    {/* Progress bar background */}
                    <View style={{
                      width: '100%',
                      height: '100%',
                      backgroundColor: 'rgba(255, 255, 255, 0.3)', // Semi-transparent white background
                      borderRadius: 2, // Rounded corners
                    }}>
                      {/* Progress bar fill */}
                      <View style={{
                        width: `${Math.min(100, Math.max(0, 
                          ((budgetData[currentBudgetIndex]?.spent || 0) / 
                           (budgetData[currentBudgetIndex]?.limitAmount || 1)) * 100
                        ))}%`, // Progress percentage, clamped between 0-100%
                        height: '100%',
                        backgroundColor: (() => {
                          const spent = budgetData[currentBudgetIndex]?.spent || 0;
                          const limit = budgetData[currentBudgetIndex]?.limitAmount || 1;
                          const percentage = (spent / limit) * 100;
                          
                          if (percentage >= 100) return '#ff4444'; // Red when over budget
                          if (percentage >= 80) return '#ff8800'; // Orange when approaching limit
                          return 'white'; // White for normal progress
                        })(),
                        borderRadius: 2, // Rounded corners matching background
                      }} />
                    </View>
                  </View>
                )}
                
                {/* Bell Icon - only show when limit is set (both budget and categories) */}
                {budgetData[currentBudgetIndex]?.hasLimit && (
                  <TouchableOpacity 
                    style={{
                      position: 'absolute',
                      right: -5, // Moved additional 5px to the right (from 0 to -5)
                      top: '50%',
                      marginTop: -21, // Moved 1px up (from -20 to -21)
                      paddingHorizontal: 8,
                      paddingVertical: 8,
                      zIndex: 6, // Much lower z-index to stay below settings menus
                    }}
                    onPress={async () => {
                      console.log('🔔 Bell tapped on floating budget bar:', budgetData[currentBudgetIndex]?.category);
                      
                      const currentItem = budgetData[currentBudgetIndex];
                      const currentAlertState = currentItem?.alertActive || false;
                      const newAlertState = !currentAlertState;
                      
                      console.log('🔔 Bell toggle:', {
                        category: currentItem?.category,
                        tcid: currentItem?.transactionCategoryID,
                        budgetId: currentItem?.id,
                        currentAlert: currentAlertState,
                        newAlert: newAlertState
                      });
                      
                      // Update local state immediately for instant visual feedback
                      if (currentItem?.id === 'budget') {
                        setOverviewBudgetAlert(newAlertState);
                      } else if (currentItem?.transactionCategoryID) {
                        setCategoryAlertStates(prev => ({
                          ...prev,
                          [currentItem.transactionCategoryID]: newAlertState
                        }));
                      }
                      
                      // Force immediate UI refresh for instant sync
                      setRefreshTimestamp(Date.now());
                      
                      try {
                        const year = selectedMonth.year;
                        const month = selectedMonth.month + 1; // Convert 0-based month to 1-based
                        
                        if (currentItem?.transactionCategoryID) {
                          // Category alert - update monthly backend immediately
                          const response = await fetch(`http://localhost:3001/monthly-budgets/${year}/${month}/category/${currentItem.transactionCategoryID}`, {
                            method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                              categoryType: 'category',
                              hasLimit: currentItem?.hasLimit || false,
                              limitAmount: currentItem?.limitAmount || 0,
                              alertActive: newAlertState
                            }),
                          });
                          
                          if (!response.ok) {
                            // Rollback on failure
                            setCategoryAlertStates(prev => ({
                              ...prev,
                              [currentItem.transactionCategoryID]: !newAlertState
                            }));
                            setRefreshTimestamp(Date.now());
                            throw new Error('Backend update failed');
                          }
                          
                          console.log('🔔 Category monthly notification updated in backend:', {
                            tcid: currentItem.transactionCategoryID,
                            year,
                            month,
                            alertActive: newAlertState
                          });
                        } else if (currentItem?.id === 'budget') {
                          // Overall budget alert - update monthly backend immediately
                          const response = await fetch(`http://localhost:3001/monthly-budgets/${year}/${month}/overview`, {
                            method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                              hasLimit: currentItem?.hasLimit || false,
                              limitAmount: currentItem?.limitAmount || 0,
                              alertActive: newAlertState
                            }),
                          });
                          
                          if (!response.ok) {
                            // Rollback on failure
                            setOverviewBudgetAlert(!newAlertState);
                            setRefreshTimestamp(Date.now());
                            throw new Error('Backend update failed');
                          }
                          
                          console.log('🔔 Overall budget monthly notification updated in backend:', {
                            year,
                            month,
                            alertActive: newAlertState
                          });
                        }
                        
                      } catch (error) {
                        console.error('❌ Error updating notification:', error);
                        // Rollback local state on error
                        if (currentItem?.id === 'budget') {
                          setOverviewBudgetAlert(!newAlertState);
                        } else if (currentItem?.transactionCategoryID) {
                          setCategoryAlertStates(prev => ({
                            ...prev,
                            [currentItem.transactionCategoryID]: !newAlertState
                          }));
                        }
                        setRefreshTimestamp(Date.now());
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <BellIcon 
                      size={30} 
                      color="white"
                      filled={
                        // Use filled prop like in Stage2 - true when alert is active
                        budgetData[currentBudgetIndex]?.id === 'budget' 
                          ? overviewBudgetAlert
                          : budgetData[currentBudgetIndex]?.transactionCategoryID
                            ? (categoryAlertStates[budgetData[currentBudgetIndex].transactionCategoryID] ?? budgetData[currentBudgetIndex]?.alertActive)
                            : budgetData[currentBudgetIndex]?.alertActive
                      }
                    />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            </Animated.View>
          
          {/* Budget Bar Navigation Indicators */}
          {budgetData && budgetData.length > 1 && (
            <View style={{
              position: 'absolute',
              top: 150, // Below the budget bar (inside gray zone which is 205px)
              left: 0,
              right: 0,
              flexDirection: 'row',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 8,
            }}>
              {budgetData.map((_, index) => (
                <View
                  key={index}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: index === currentBudgetIndex ? 'white' : 'rgba(255, 255, 255, 0.4)',
                    marginHorizontal: 3,
                  }}
                />
              ))}
            </View>
          )}
        </Animated.View>
        
        {/* Turquoise Button - tap for Stage2, swipe down for Stage0 */}
        <View
          style={{
            position: 'absolute',
            top: 189, // Fixed: Position 189px from container top (same as Stage0 arrow button)
            left: '50%',
            marginLeft: -15, // Center horizontally (button width 30 / 2 = 15)
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: stage1Theme.colors.primary, // Turquoise color
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 17, // Higher z-index to be visible
            elevation: 8, // Higher elevation for Android
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
          }}
          {...buttonPanResponder.panHandlers}
        >
          {/* Double down arrows for Stage1 - matching Stage2 style but pointing down */}
          <View style={{
            flexDirection: 'column',
            alignItems: 'center',
            gap: -7,
          }}>
            <Ionicons 
              name="chevron-down"
              size={12} 
              color={stage1Theme.colors.white}
            />
            <Ionicons 
              name="chevron-down"
              size={12} 
              color={stage1Theme.colors.white}
              style={{ marginTop: -7 }}
            />
          </View>
        </View>
        

        {/* Hidden Decorative Icons - revealed by grey zone bottom stretch */}
        <Animated.View style={{
          position: 'absolute',
          top: 120, // Start right below the grey area - reduced from 204px
          left: 0,
          right: 0,
          height: stage2Visible ? 550 : 30, // Fixed height instead of interpolation
          overflow: 'hidden', // Only show revealed portion
          zIndex: 2, // Low z-index to not interfere
          pointerEvents: 'none', // Don't capture touches
        }}>
          {/* Stage1HiddenDecor removed - deprecated component that returns null */}
        </Animated.View>
        
        {/* BudgetPicker Dialog */}
        {selectedBudgetForEdit && (
          <BudgetPicker
            visible={showBudgetPicker}
            selectedBudget={selectedBudgetForEdit}
            onClose={handleBudgetCancel}
            onSave={handleBudgetSave}
            alertStates={alertStates}
            setAlertStates={setAlertStates}
            setBudgetOverviewAlert={setOverviewBudgetAlert}
            selectedMonth={selectedMonth}
            onBellToggleUpdate={() => {
              // Force instant refresh when BudgetPicker bell is toggled
              console.log('🔔 BudgetPicker bell toggled - forcing instant refresh');
              setRefreshTimestamp(Date.now());
            }}
          />
        )}
    </View>
    </>
  );
};

export default BackHeaderStage1;