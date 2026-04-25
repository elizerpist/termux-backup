import React, { useState, useEffect, useRef, useMemo } from 'react';
import { View, Text, TouchableOpacity, Dimensions, Animated, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SHADOWS } from './shadows';
import { BellIcon } from './BellIcon';
import NewApiService from './newApiService';
import { Oszlopdiagram } from './oszlopdiagram';
import { Kordiagram } from './kordiagram'; 
import { WaffleChart } from './wafflechart';
import { ChartBoxCategory } from './chartboxcategory';
import { BackHeaderStage1 } from './backheader-stage1';
import BudgetPicker from './budgetpicker';
import { getThemeColor } from './themeutils';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Stage 2 specific theme and design constants (extended from Stage1)
export const stage2Theme = {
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
    // Header card dimensions - FIXED position in Stage 2
    headerCardHeight: 120, // Same height as Stage0 header card
    headerTranslateY: 0, // Stage2 should be visible at normal position
    
    // Gray zone dimensions - EXTENDED BY 200px for Stage 2
    grayZoneHeight: 404, // Stage1: 204px + 200px = 404px
    grayZoneTop: 120, // Position below header
    
    // Return button position - FIXED in Stage 2
    returnButtonBottom: 40,
    returnButtonSize: 40,
  },
  animations: {
    // NO animations in Stage 2 - everything is FIXED
    transitionDuration: 0, // No animations
  }
};

export const BackHeaderStage2 = (props = {}) => {
  const {
    onStageTransition = () => {},
    onStage2Open = () => {},
    onCloseToStage0 = () => {}, // New callback for closing both stages
    onMenuClose = () => {}, // Callback for closing to Stage1
    stage2Visible = true, // Always true for Stage2
    stage2SwipeValue = 0,
    resetAnimations = false, // New prop to trigger animation reset
    style = {},
    children = null,
    currentTab = 'main',
    switchTab = () => {},
    floatingContentIndex = 0,
    setFloatingContentIndex = () => {},
    onDownwardSwipe = () => {},
    balanceHidden = false,
    setBalanceHidden = () => {},
    onCategoryPress = () => {},
    toggleCalendarPanel = () => {},
    selectedMonth = { year: new Date().getFullYear(), month: new Date().getMonth() }, // Add selectedMonth prop
    transactions = [], // Add transactions prop
    categorySpending = {}, // Add categorySpending prop for charts
    themeSettings = { theme: 'Türkiz' } // Theme settings for dynamic color
  } = props;
  
  // Dynamic theme color calculation
  const themeColor = getThemeColor(themeSettings);
  
  // Stage2 local swipe animation state for mini-stretch effect
  const [stage2StretchAnimation] = useState(new Animated.Value(0));
  
  // Floating diagram swipe animation
  const [diagramSwipeAnimation] = useState(new Animated.Value(0));
  
  // Use ref to track stage2Visible for PanResponder
  const stage2VisibleRef = useRef(true); // Always true for Stage2
  useEffect(() => {
    stage2VisibleRef.current = true;
  }, []);
  
  // Reset animations when component unmounts or stage2 changes
  useEffect(() => {
    console.log('🔄 Stage2 mounted - resetting animations');
    stage2StretchAnimation.setValue(0);
  }, []);
  
  // Cleanup animations when component unmounts
  useEffect(() => {
    return () => {
      // Reset all animations on unmount to prevent errors
      stage2StretchAnimation.setValue(0);
      // Note: greyAreaStretch and swipeAnimation are defined in PanResponder scope
      // and will be cleaned up automatically when component unmounts
    };
  }, []);
  
  // Utility function for formatting currency
  const formatCurrency = (amount) => {
    if (amount === undefined || amount === null) return '0 Ft';
    const numericAmount = Number(amount);
    if (isNaN(numericAmount)) return '0 Ft';
    return numericAmount.toLocaleString('hu-HU') + ' Ft';
  };

  // Floating budget bar state
  const [budgetAnimation] = useState(new Animated.Value(0));
  
  // Swipe down gesture and animation states
  const [swipeAnimation] = useState(new Animated.Value(0));
  const [greyAreaStretch] = useState(new Animated.Value(0));
  
  // Stage2 animation states
  const [stage2Animation] = useState(new Animated.Value(0));
  const [stage2SwipeAnimation] = useState(new Animated.Value(0));
  const [currentBudgetIndex, setCurrentBudgetIndex] = useState(0);
  const [backendCategories, setBackendCategories] = useState([]);
  const [customBudgetLimits, setCustomBudgetLimits] = useState({}); // Store custom budget limits by ID
  const [transactionData, setTransactionData] = useState([]); // Store transaction data for calculations
  const [localCategorySpending, setLocalCategorySpending] = useState({}); // Store calculated spending per category
  
  // BudgetPicker state
  const [showBudgetPicker, setShowBudgetPicker] = useState(false);
  const [selectedBudgetForEdit, setSelectedBudgetForEdit] = useState(null);
  
  // Alert states for notification toggle
  const [alertStates, setAlertStates] = useState({});
  
  // Local category alert states for instant visual feedback
  const [categoryAlertStates, setCategoryAlertStates] = useState({});
  
  // Stage2 close animation - add animation value for close gesture
  const [stage2CloseAnimation] = useState(new Animated.Value(0));
  
  // Force refresh timestamp for budget data updates
  const [refreshTimestamp, setRefreshTimestamp] = useState(Date.now());
  
  // Decor regeneration key - changes each time Stage2 is opened/mounted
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
            categoryColor: themeColor, // Dynamic theme color for overview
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

  // Load categories and overview budget from backend
  useEffect(() => {
    const loadData = async () => {
      try {
        // Use transactions from props instead of API call
        const transactionsData = transactions || [];
        console.log('📊 Stage2: Using transactions from props:', transactionsData.length);
        setTransactionData(transactionsData);
        
        // Load categories and overview budget in parallel
        const [categoriesData, overviewBudgetData] = await Promise.all([
          NewApiService.getAllCategories(),
          fetch('http://localhost:3001/budget/overview').then(res => res.json()).catch(() => ({ limit: 0, hasLimit: false, alertActive: false }))
        ]);
        
        // Filter transactions by selected month
        const monthTransactions = transactionsData.filter(transaction => {
          const transactionDate = new Date(transaction.date);
          return transactionDate.getFullYear() === selectedMonth.year &&
                 transactionDate.getMonth() === selectedMonth.month;
        });
        
        console.log(`📅 Stage2: Filtered ${monthTransactions.length} transactions for ${selectedMonth.year}-${selectedMonth.month + 1}`);
        
        // Calculate spending per category from MONTHLY transactions only
        const spendingByCategory = {};
        monthTransactions.forEach(transaction => {
          // Only count expenses (negative amounts)
          if (transaction.amount < 0) {
            const categoryId = transaction.transactionCategoryID;
            const amount = Math.abs(transaction.amount); // Use absolute value for spending amount
            
            if (spendingByCategory[categoryId]) {
              spendingByCategory[categoryId] += amount;
            } else {
              spendingByCategory[categoryId] = amount;
            }
          }
        });
        
        console.log(`📊 Stage2: Monthly spending for ${selectedMonth.year}-${selectedMonth.month + 1}:`, spendingByCategory);
        setLocalCategorySpending(spendingByCategory);
        
        // Check if data is grouped or flat
        let allCategories;
        if (categoriesData.expense && categoriesData.income) {
          // Grouped format from NewApiService.getAllCategories()
          allCategories = [...categoriesData.expense, ...categoriesData.income];
          console.log('📊 Stage2: Grouped categories data:', categoriesData);
          console.log('📊 Stage2: All categories:', allCategories);
          console.log('📊 Stage2: Expense categories for diagrams:', categoriesData.expense);
        } else {
          // Flat array format 
          allCategories = categoriesData;
          console.log('📊 Stage2: Flat categories data:', categoriesData);
        }
        setBackendCategories(allCategories);
        
        // Initialize category alert states from backend
        const alertStatesFromBackend = {};
        allCategories.forEach(cat => {
          if (cat.transactionCategoryID) {
            alertStatesFromBackend[cat.transactionCategoryID] = cat.alertActive || false;
          }
        });
        setCategoryAlertStates(alertStatesFromBackend);
        console.log('🔔 Initialized category alert states:', alertStatesFromBackend);
        
        // Set overview budget limit and alert state
        if (overviewBudgetData) {
          if (overviewBudgetData.hasLimit) {
            setCustomBudgetLimits(prev => ({
              ...prev,
              'budget': overviewBudgetData.limit
            }));
          }
          // Always update alert state from backend (for BudgetPicker instant updates)
          setOverviewBudgetAlert(overviewBudgetData.alertActive || false);
          console.log('💰 Stage2: Loaded overview budget from backend:', {
            ...overviewBudgetData,
            alertState: overviewBudgetData.alertActive || false
          });
        }
        
        console.log('📊 Stage2: Loaded categories for budget bars:', allCategories.length);
        console.log('🎨 Loaded category colors:', allCategories.map(cat => ({ 
          name: cat.name, 
          color: cat.color, 
          backgroundColor: cat.backgroundColor,
          type: cat.type 
        })));

        // Check budget limit notifications for ALL categories with limits (regardless of bell state)
        for (const category of allCategories) {
          if (category.hasLimit && category.transactionCategoryID) {
            const spent = spendingByCategory[category.transactionCategoryID] || 0;
            await checkBudgetLimitNotifications({
              ...category,
              spent: spent
            });
          }
        }

        // Also check overview budget limit (regardless of bell state)
        if (overviewBudgetData.hasLimit && overviewBudgetData.limit) {
          // Calculate total spent from all expense categories
          const totalSpent = allCategories
            .filter(cat => cat.type === 'expense')
            .reduce((sum, cat) => sum + (spendingByCategory[cat.transactionCategoryID] || 0), 0);
          
          await checkOverviewBudgetLimitNotifications({
            hasLimit: overviewBudgetData.hasLimit,
            limit: overviewBudgetData.limit,
            alertActive: overviewBudgetData.alertActive
          }, totalSpent);
        }
      } catch (error) {
        console.error('❌ Failed to load data for Stage2:', error);
      }
    };
    
    loadData();
  }, [refreshTimestamp, selectedMonth, transactions]); // Add transactions prop dependency
  
  // Dynamic budget data based on expense categories from backend
  const budgetData = React.useMemo(() => {
    // First item is always budget overview
    const budgetOverview = {
      id: 'budget',
      category: 'Költségvetés',
      spent: 0, // TODO: Calculate from actual transactions
      budget: customBudgetLimits['budget'] || 0, // Use custom limit or 0
      color: stage2Theme.colors.primary,
      icon: 'wallet-outline',
      hasCustomBudget: !!customBudgetLimits['budget'],
      hasLimit: !!customBudgetLimits['budget'], // Show limit format if budget is set
      limitAmount: customBudgetLimits['budget'] || 0, // Budget limit amount
      alertActive: overviewBudgetAlert // Use backend alert state
    };
    
    // If no categories loaded yet, return default data with just the overview
    if (!backendCategories || backendCategories.length === 0) {
      console.log('📊 Stage2: Using default budget data (categories not loaded yet)');
      return [budgetOverview];
    }
    
    // Filter expense categories from backend data
    const expenseCategories = backendCategories.filter(cat => cat.type === 'expense');
    const categoryBars = expenseCategories.map(cat => {
      const customBudget = customBudgetLimits[cat.id];
      
      // Direct backend values - trust what backend says
      const backendHasLimit = cat.hasLimit === true;
      const backendLimitAmount = cat.limitAmount || 0;
      
      // If backend says there's a limit, use it. Otherwise check custom budget
      const hasLimit = backendHasLimit || (backendLimitAmount > 0);
      const limitAmount = backendLimitAmount || customBudget || 0;
      
      return {
        id: cat.id,
        transactionCategoryID: cat.transactionCategoryID,
        category: cat.name,
        spent: cat.spent || 0, // Use actual spent from backend or 0
        budget: limitAmount || 0, // Use backend limit or 0, never random
        color: cat.color || cat.backgroundColor || '#64748b',
        icon: cat.icon || 'help-outline',
        hasCustomBudget: !!customBudget,
        // Use backend data directly for display
        hasLimit: hasLimit,
        limitAmount: limitAmount,
        alertActive: cat.alertActive || false
      };
    });
    
    console.log(`📊 Stage2: Generated ${categoryBars.length + 1} budget bars (1 overview + ${categoryBars.length} categories)`);
    console.log('🎨 Budget bar colors:', categoryBars.map(bar => ({ 
      category: bar.category, 
      color: bar.color, 
      hasCustomBudget: bar.hasCustomBudget 
    })));
    console.log('💰 Budget bar limits:', categoryBars.map((bar, index) => ({ 
      category: bar.category, 
      hasLimit: bar.hasLimit, 
      limitAmount: bar.limitAmount,
      spent: bar.spent,
      backendLimit: expenseCategories[index]?.limitAmount,
      backendHasLimit: expenseCategories[index]?.hasLimit
    })));
    return [budgetOverview, ...categoryBars];
  }, [backendCategories, customBudgetLimits, refreshTimestamp, overviewBudgetAlert]);
  
  // Budget picker handlers
  const handleBudgetTap = async (budgetItem) => {
    console.log('🎯 Budget bar tapped:', budgetItem);
    
    // Fetch fresh data from backend before opening picker
    let freshBudgetItem = { ...budgetItem };
    
    try {
      if (budgetItem.id === 'budget') {
        // Fetch overview budget data from backend
        const overviewData = await fetch('http://localhost:3001/budget/overview')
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
    console.log('💾 Saving budget:', updatedBudget);
    
    // Update custom budget limits state
    setCustomBudgetLimits(prev => ({
      ...prev,
      [updatedBudget.id]: updatedBudget.budget
    }));
    
    // Add delay to ensure backend save completes
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Reload categories to get updated backend data (including limit changes)
    try {
      const categoriesData = await NewApiService.getAllCategories();
      const allCategories = [...categoriesData.expense, ...categoriesData.income];
      setBackendCategories(allCategories);
      console.log('🔄 Categories reloaded after budget save');
      console.log('🔍 Reloaded category limits:', allCategories
        .filter(cat => cat.type === 'expense')
        .map(cat => ({ 
          name: cat.name, 
          hasLimit: cat.hasLimit, 
          limitAmount: cat.limitAmount 
        }))
      );
      
      // Force refresh budget data calculation
      setRefreshTimestamp(Date.now());
      console.log('🔄 Forced budget data refresh triggered');
    } catch (error) {
      console.error('❌ Failed to reload categories after budget save:', error);
    }
    
    console.log('📊 Budget limit updated:', {
      categoryId: updatedBudget.id,
      categoryName: updatedBudget.category,
      newLimit: updatedBudget.budget,
      hasLimit: updatedBudget.hasLimit,
      alertActive: updatedBudget.alertActive
    });
    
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
        // Add Stage2 stretch animation for background expansion
        stage2StretchAnimation.setValue(clampedDy);
        // Add Stage2 close animation movement
        stage2CloseAnimation.setValue(clampedDy);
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
        console.log('🔽 Swipe down detected in Stage2, dy:', gestureState.dy);
        // In Stage2: swipe down closes both Stage2 and Stage1 (return to Stage0)
        console.log('🔽 Stage2 arrow swipe down - closing to Stage0');
        console.log('🔽 onCloseToStage0 exists?', !!onCloseToStage0);
        if (onCloseToStage0) {
          onCloseToStage0(); // Use dedicated callback for full closure
        } else {
          console.error('🔽 onCloseToStage0 is not defined!');
        }
      } else if (Math.abs(gestureState.dy) < 5 && Math.abs(gestureState.dx) < 5) {
        // If minimal movement, treat as tap
        console.log('🔵 Tap detected - closing Stage2 to Stage1');
        // In Stage2, arrow tap closes Stage2 only (return to Stage1)
        if (onMenuClose) {
          onMenuClose();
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
          }),
          // Add Stage2 stretch animation reset for background
          Animated.spring(stage2StretchAnimation, {
            toValue: 0,
            tension: 300,
            friction: 8,
            useNativeDriver: false,
          }),
          // Add Stage2 close animation reset
          Animated.spring(stage2CloseAnimation, {
            toValue: 0,
            tension: 300,
            friction: 8,
            useNativeDriver: false,
          })
        ]).start();
      }
    },
  }), [onCloseToStage0, onMenuClose, stage2CloseAnimation, stage2StretchAnimation]); // Recreate when callbacks change

  // Stage2 stretch gesture handler - similar to Stage1 but for Stage2 state
  // Use useMemo to recreate the responder when stage2Visible changes
  const stage2StretchResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // DISABLED: Don't respond to any gestures in Stage2 - only turquoise button should work
      console.log('📊 Stage2 stretch onStart - DISABLED');
      return false;
    },
    
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // DISABLED: Don't respond to any movement in Stage2 - only turquoise button should work
      console.log('📊 Stage2 stretch onMove - DISABLED');
      return false;
    },
    
    onPanResponderGrant: (evt, gestureState) => {
      console.log('📊 Stage2 stretch gesture started, current value:', stage2StretchAnimation._value);
      // Ensure animation starts from 0
      stage2StretchAnimation.setValue(0);
    },
    
    onPanResponderMove: (evt, gestureState) => {
      // Only respond to downward movement, ignore upward
      if (gestureState.dy > 0) {
        // Limit movement to 30px down
        const clampedDy = Math.max(0, Math.min(30, gestureState.dy));
        stage2StretchAnimation.setValue(clampedDy);
        console.log('📊 Stage2 stretch:', clampedDy);
      }
    },
    
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dy > 20) {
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
  }), []); // No dependency on stage2Visible since it's always true

  // Budget bar swipe handler - infinite swipe right, swipe left always returns to budget
  const budgetPanResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => Math.abs(gestureState.dx) > 10,
    onPanResponderMove: (evt, gestureState) => {
      budgetAnimation.setValue(gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dx < -50) {
        // Swipe left - infinite loop forward through categories (next with wraparound)
        setCurrentBudgetIndex(prev => {
          const newIndex = prev === budgetData.length - 1 ? 0 : prev + 1;
          console.log(`📊 Swipe left (forward): ${prev} → ${newIndex} (${budgetData[newIndex]?.category})`);
          return newIndex;
        });
      } else if (gestureState.dx > 50) {
        // Swipe right from any position - always jump back to budget (index 0)
        console.log(`📊 Swipe right (back to budget): ${currentBudgetIndex} → 0 (Költségvetés)`);
        setCurrentBudgetIndex(0);
      }
      // Reset animation
      Animated.spring(budgetAnimation, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    },
  });

  // Floating diagram swipe handler
  const diagramPanResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => Math.abs(gestureState.dx) > 10,
    onPanResponderMove: (evt, gestureState) => {
      diagramSwipeAnimation.setValue(gestureState.dx);
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dx < -50) {
        // Swipe left - next diagram (with wraparound)
        setFloatingContentIndex(prev => (prev + 1) % 3);
      } else if (gestureState.dx > 50) {
        // Swipe right - previous diagram (with wraparound)  
        setFloatingContentIndex(prev => (prev - 1 + 3) % 3);
      }
      
      // Reset animation
      Animated.spring(diagramSwipeAnimation, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    },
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

  // Optimized expense categories filter - only categories with spending in current month
  const expenseCategories = useMemo(() => {
    const allExpenseCategories = backendCategories.filter(cat => cat.type === 'expense' || cat.type === 'kiadás');
    
    // Filter to only show categories that have spending in the current month
    const categoriesWithSpending = allExpenseCategories.filter(cat => {
      const spending = localCategorySpending[cat.transactionCategoryID] || 0;
      return spending > 0; // Only show categories with actual spending
    });
    
    console.log(`📊 Stage2: Filtered ${categoriesWithSpending.length} categories with spending from ${allExpenseCategories.length} total expense categories`);
    console.log('📊 Categories with spending:', categoriesWithSpending.map(cat => ({ 
      name: cat.name, 
      id: cat.transactionCategoryID, 
      spending: localCategorySpending[cat.transactionCategoryID] 
    })));
    
    return categoriesWithSpending;
  }, [backendCategories, localCategorySpending]);


  return (
    <View style={{ flex: 1 }}>
      {/* Children content - rendered BEFORE Stage2 container so it's below */}
      {children}

      {/* Use Stage1 component for floating budget bar - same functionality */}
      <BackHeaderStage1 
        transactions={transactions}
        selectedMonth={selectedMonth}
        currentTab={currentTab}
        floatingContentIndex={floatingContentIndex}
        setFloatingContentIndex={setFloatingContentIndex}
        balanceHidden={false}
        setBalanceHidden={() => {}}
        onCategoryPress={() => {}}
        toggleCalendarPanel={() => {}}
        onMenuClose={() => {}}
        onDownwardSwipe={() => {}}
        onStageTransition={() => {}}
        stage1Visible={true}
        zIndex={150}
      />

      {/* Main animated container - EXTENDED HEIGHT BY 200px */}
      <View style={{
        position: 'absolute',
        top: -600, // Moved up 600px total
        left: 0,
        right: 0,
        height: 404, // EXTENDED: 204px + 200px = 404px
        zIndex: 200,
        pointerEvents: 'box-none',
      }}>
        
        {/* Stage2 Stretch Gesture Area - DISABLED to prevent grey zone swipe */}
        <View
          style={{
            position: 'absolute',
            top: 0, // Keep relative to parent container
            left: 0,
            right: 0,
            height: 500, // Extended to cover the larger area
            zIndex: 150, // Below arrow button but above background
            backgroundColor: 'transparent',
            pointerEvents: 'none', // DISABLED - don't capture any gestures
          }}
        />
        
        {/* Unified Background - stretchable on swipe down - EXTENDED HEIGHT */}
        <Animated.View 
          style={{
            position: 'absolute',
            top: 0, // Keep relative to parent container
            left: 0,
            right: 0,
            height: stage2StretchAnimation.interpolate({
              inputRange: [0, 30],
              outputRange: [424, 454], // Gray background ends at button center: 409+15=424, 439+15=454
              extrapolate: 'clamp'
            }),
            backgroundColor: stage2Theme.colors.gray200,
            borderBottomLeftRadius: stage2Theme.borderRadius.xl,
            borderBottomRightRadius: stage2Theme.borderRadius.xl,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.08,
            shadowRadius: 8,
            elevation: 4,
            pointerEvents: 'box-none', // Allow touches to pass through to child elements
          }}>
          
          {/* Stage2 Title Text */}
          <Text style={{
            fontSize: 14,
            color: stage2Theme.colors.gray800,
            fontWeight: '600',
            position: 'absolute',
            top: 45,
            left: 30,
            zIndex: 20, // Above everything
          }}>
            Stage 2 Menu
          </Text>
          
          {/* Budget Bar - inside background, swipeable */}
          {budgetData && budgetData.length > 0 && (
          <Animated.View 
            {...budgetPanResponder.panHandlers}
              style={{
                position: 'absolute',
                top: 85, // Back to original position (85 - 0 = 85)
                left: 20,
                right: 20,
                height: 70,
                backgroundColor: budgetData[currentBudgetIndex]?.color || stage2Theme.colors.primary,
                borderRadius: 25,
                flexDirection: 'row',
                alignItems: 'center',
                paddingLeft: 15, // Left padding unchanged
                paddingRight: 8, // Reduced right padding for bell icon space
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
                elevation: 3, // Much lower elevation to stay below settings menus
                zIndex: 5, // Much lower z-index to stay below settings menus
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
                onPress={() => handleBudgetTap(budgetData[currentBudgetIndex])}
                activeOpacity={0.7}
              >
                <Ionicons 
                  name={budgetData[currentBudgetIndex]?.icon || 'wallet-outline'} 
                  size={35} 
                  color="white" 
                  style={{ marginRight: 10 }}
                />
                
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
                      {budgetData[currentBudgetIndex]?.category || 'Költségvetés'}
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
                      {budgetData[currentBudgetIndex]?.hasLimit
                        ? `${formatCurrency(budgetData[currentBudgetIndex]?.spent || 0)} / ${formatCurrency(budgetData[currentBudgetIndex]?.limitAmount || 0)}`
                        : formatCurrency(budgetData[currentBudgetIndex]?.spent || 0)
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
          )}
          
          {/* Budget Bar Navigation Indicators */}
          {budgetData && budgetData.length > 1 && (
            <View style={{
              position: 'absolute',
              top: 165, // Below the budget bar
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
          
          {/* Floating Diagram Content - Original Implementation */}
          <Animated.View 
            {...diagramPanResponder.panHandlers}
            style={{
            position: 'absolute',
            top: 190,
            left: 20,
            right: 20,
            height: 190,
            backgroundColor: stage2Theme.colors.white,
            borderRadius: 20,
            borderWidth: 2,
            borderColor: stage2Theme.colors.primary,
            justifyContent: 'center',
            alignItems: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 8,
            elevation: 8,
            zIndex: 10, // Same as budget bar
            transform: [{ translateX: diagramSwipeAnimation }],
          }}>
            {/* Diagram container */}
            <View style={{
              flex: 1,
              height: 130,
              marginHorizontal: 10,
              borderRadius: 15,
              backgroundColor: stage2Theme.colors.white,
              justifyContent: 'center',
              alignItems: 'center',
              overflow: 'hidden',
              marginTop: 5,
            }}>
              <ChartBoxCategory
                activeChart={floatingContentIndex}
                setActiveChart={setFloatingContentIndex}
                expandStage={2}
                categoryData={expenseCategories}
                categorySpending={localCategorySpending}
                selectedMonth={selectedMonth}
                embedded={true}
              />
            </View>
            
            {/* Diagram type indicator icon */}
            <View style={{
              position: 'absolute',
              top: 8,
              right: 12,
              width: 28,
              height: 20,
              borderRadius: 10,
              backgroundColor: stage2Theme.colors.primary,
              justifyContent: 'center',
              alignItems: 'center',
            }}>
              <Ionicons 
                name={floatingContentIndex === 0 ? 'bar-chart-outline' : 
                      floatingContentIndex === 1 ? 'pie-chart-outline' : 'grid-outline'}
                size={14} 
                color={stage2Theme.colors.white}
              />
            </View>
            
          </Animated.View>
          
          {/* Swipe indicators - Outside diagram box */}
          <View style={{
            position: 'absolute',
            top: 390, // Below the diagram box
            left: 0,
            right: 0,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            zIndex: 10,
          }}>
              {[0, 1, 2].map((index) => (
                <TouchableOpacity
                  key={index}
                  onPress={() => setFloatingContentIndex(index)}
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: floatingContentIndex === index 
                      ? stage2Theme.colors.primary 
                      : stage2Theme.colors.gray500,
                    opacity: floatingContentIndex === index ? 1 : 0.3,
                  }}
                />
              ))}
          </View>
          
        </Animated.View>
        
        {/* Arrow Button - CENTERED - supports swipe down close - follows stretch and close animation */}
        <Animated.View
          style={{
            position: 'absolute',
            top: stage2StretchAnimation.interpolate({
              inputRange: [0, 30],
              outputRange: [409, 439], // Button follows same movement as gray background
              extrapolate: 'clamp'
            }),
            left: '50%',
            marginLeft: -15,
            width: 30,
            height: 30,
            backgroundColor: stage2Theme.colors.primary,
            borderRadius: 15,
            justifyContent: 'center',
            alignItems: 'center',
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 4,
            elevation: 1000,
            zIndex: 1000,
          }}
        >
          <View
            {...closePanResponder.panHandlers}
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {/* Double up arrows for Stage2 - matching stage1 style but pointing up */}
            <View style={{
              flexDirection: 'column',
              alignItems: 'center',
              gap: -7,
            }}>
              <Ionicons 
                name="chevron-up"
                size={12} 
                color={stage2Theme.colors.white}
              />
              <Ionicons 
                name="chevron-up"
                size={12} 
                color={stage2Theme.colors.white}
                style={{ marginTop: -7 }}
              />
            </View>
          </View>
        </Animated.View>


        {/* Hidden Decorative Icons - revealed by grey zone bottom stretch - ADJUSTED FOR EXTENDED HEIGHT */}
        <Animated.View style={{
          position: 'absolute',
          top: 404, // Start right below the extended grey area
          left: 0,
          right: 0,
          height: 30, // Fixed height instead of interpolation
          overflow: 'hidden', // Only show revealed portion
          zIndex: 190, // Below grey area but above background
        }}>
          {/* Stage1HiddenDecor removed - deprecated component that returns null */}
        </Animated.View>
      </View>
      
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
          onBellToggleUpdate={() => {
            // Force instant refresh when BudgetPicker bell is toggled
            console.log('🔔 BudgetPicker bell toggled - forcing instant refresh');
            setRefreshTimestamp(Date.now());
          }}
        />
      )}
    </View>
  );
};

export default BackHeaderStage2;