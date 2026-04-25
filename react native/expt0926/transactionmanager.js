/**
 * TransactionManager Component
 * Reads backend data and manages transaction logboxes
 * Integrates with backend API for full CRUD operations
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  RefreshControl,
  Alert,
  Dimensions,
  PanResponder,
  Animated,
} from 'react-native';
import { TransactionLogBox } from './transactionlogbox';
import NewApiService from './newApiService';
import { HapticFeedback } from './haptics';

const { width: screenWidth } = Dimensions.get('window');

// Theme colors
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray800: '#1e293b',
    success: '#22c55e',
    error: '#ef4444',
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
  },
};

export const TransactionManager = React.memo(({ 
  style, 
  activeTransactionTab, 
  onTransactionTabChange, 
  selectedMonth, 
  onMonthChange,
  onCategoryIconPress, // Callback to open external CategoryMenu
  themeSettings = { cardColor: 'white' }, // Theme settings from App.js
  onCategoryChange, // Callback to handle category changes (App.js backend integration)
  categories: externalCategories = [], // Categories from App.js
  refreshTrigger = 0, // Trigger value to reload data
  // Cache optimization props
  cachedTransactions = [],
  cachedCategories = {},
  loadAppData,
  dataLoading = false,
  // New props for filtering
  categoryFilter = null, // Selected category ID for filtering
  searchQuery = '', // Search query from SearchPill
  merchantFilter = null, // Selected merchant name for filtering
  filteredTransactions = null, // Pre-filtered transactions from App.js
  onMerchantFilter, // Callback to set merchant filter
  onTransactionChange, // Callback to trigger App.js data refresh when transactions change
}) => {
  
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(selectedMonth || { year: new Date().getFullYear(), month: new Date().getMonth() });

  // Get background color based on theme settings - TRANSPARENT for floating mode
  const getBackgroundColor = () => {
    // Always return transparent for floating managers
    return 'transparent';
  };
  
  // Sync local currentMonth with selectedMonth prop
  useEffect(() => {
    if (selectedMonth && 
        (selectedMonth.year !== currentMonth.year || selectedMonth.month !== currentMonth.month)) {
      console.log('🔄 TransactionManager: Syncing currentMonth with selectedMonth prop:', selectedMonth);
      setCurrentMonth(selectedMonth);
    }
  }, [selectedMonth]);
  const [swipeAnimation] = useState(new Animated.Value(0));
  
  
  // Use activeTransactionTab from parent App.js instead of local state
  const currentFilter = activeTransactionTab || 'expense';

  // Determine transaction type from amount
  const getTransactionType = (amount) => {
    if (!amount) return 'expense';
    return amount > 0 ? 'income' : 'expense';
  };

  // Enhanced filtering: Use App.js pre-filtered data if filters are active, otherwise local filtering
  const finalFilteredTransactions = useMemo(() => {
    // If filters are active and we have pre-filtered data from App.js, use that
    const hasActiveFilters = !!(categoryFilter || merchantFilter || (searchQuery && searchQuery.trim()));
    
    if (hasActiveFilters && filteredTransactions && Array.isArray(filteredTransactions)) {
      return filteredTransactions.filter(transaction => {
        const transactionType = getTransactionType(transaction.amount);
        return transactionType === currentFilter;
      });
    }
    
    // Fallback: Local filtering (when no filters active or no pre-filtered data)
    
    let filtered = transactions.filter(transaction => {
      const transactionType = getTransactionType(transaction.amount);
      return transactionType === currentFilter;
    });
    
    // Apply category filter if active (legacy support)
    if (categoryFilter) {
      filtered = filtered.filter(transaction => 
        transaction.transactionCategoryID === categoryFilter
      );
    }
    
    // Apply merchant filter if active (legacy support)
    if (merchantFilter) {
      
      filtered = filtered.filter(transaction => {
        const merchantName = (transaction.userAssignedName || transaction.merchant || '').trim();
        const filterName = (merchantFilter || '').trim();
        return merchantName === filterName;
      });
    }
    
    // Apply search filter if active
    if (searchQuery && searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(transaction => {
        const merchantName = (transaction.userAssignedName || transaction.merchant || '').toLowerCase();
        return merchantName.includes(query);
      });
    }
    
    return filtered;
  }, [transactions, currentFilter, categoryFilter, merchantFilter, searchQuery, filteredTransactions]);

  // Format current month for display
  const formatMonth = (monthData) => {
    const date = new Date(monthData.year, monthData.month);
    return date.toLocaleDateString('hu-HU', { 
      year: 'numeric', 
      month: 'long' 
    });
  };

  // Format month for API calls (YYMM format)
  const formatMonthForAPI = (monthData) => {
    const yearStr = String(monthData.year).slice(-2); // Last 2 digits of year
    const monthStr = String(monthData.month + 1).padStart(2, '0'); // Month is 0-indexed
    return `${yearStr}${monthStr}`;
  };

  // Load transactions for current month
  const loadMonthTransactions = async (monthData = currentMonth) => {
    try {
      setLoading(true);
      const monthStr = formatMonthForAPI(monthData);
      console.log('📅 Loading transactions for month:', monthStr, monthData);
      
      // Load transactions from API
      const monthTransactions = await NewApiService.getTransactionLogsByMonth(monthStr);
      console.log('📊 Loaded transactions:', monthTransactions.length);
      
      setTransactions(monthTransactions);
      setLoading(false);
    } catch (error) {
      console.error('❌ Failed to load month transactions:', error);
      setTransactions([]);
      setLoading(false);
    }
  };

  // Handle month navigation
  const navigateMonth = (direction) => {
    // Add haptic feedback for month navigation
    HapticFeedback.monthNavigation();
    
    const newMonth = {
      year: currentMonth.year,
      month: currentMonth.month + direction
    };
    
    // Handle year transitions
    if (newMonth.month > 11) {
      newMonth.year++;
      newMonth.month = 0;
    } else if (newMonth.month < 0) {
      newMonth.year--;
      newMonth.month = 11;
    }
    
    setCurrentMonth(newMonth);
    
    if (onMonthChange) {
      onMonthChange(newMonth);
    }
    
    console.log('📅 Month changed to:', formatMonth(newMonth));
    
    // CRITICAL: Reset swipe animation to prevent margin offset bug
    swipeAnimation.setValue(0);
    console.log('🔄 Swipe animation reset to prevent margin offset');
    
    // Transactions will be loaded automatically via useEffect
  };

  // PanResponder for background month swipe (SMART PRIORITY - coexist with logboxes)
  const backgroundPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => false, // Let logboxes have first chance
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      const absDx = Math.abs(gestureState.dx);
      const absDy = Math.abs(gestureState.dy);
      
      // EXPANDED ACTIVATION: Work everywhere except where logboxes claim gestures
      // The logbox PanResponder will claim its gestures with higher priority
      
      // Basic horizontal swipe detection
      const isHorizontalSwipe = absDx > absDy && absDx > 60;
      const isNotTooVertical = absDy < 50; // More lenient vertical tolerance
      const isReasonableSwipe = absDx > 60; // Minimum swipe distance
      
      const shouldActivate = isHorizontalSwipe && isNotTooVertical && isReasonableSwipe;
      
      if (shouldActivate) {
        console.log('📅 Background month swipe ACTIVATED (anywhere):', { 
          dx: gestureState.dx, 
          dy: gestureState.dy,
          touchX: evt.nativeEvent.pageX,
          touchY: evt.nativeEvent.pageY,
        });
      }
      
      return shouldActivate;
    },
    onPanResponderTerminationRequest: () => true, // Allow logboxes to steal if needed
    onPanResponderGrant: () => {
      console.log('📅 Background swipe claimed');
      swipeAnimation.setValue(0);
    },
    onPanResponderMove: (evt, gestureState) => {
      // Visual feedback for month swipe
      swipeAnimation.setValue(gestureState.dx * 0.1);
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Navigate on reasonable swipes (lower threshold than before)
      if (Math.abs(gestureState.dx) > 80) {
        const direction = gestureState.dx > 0 ? -1 : 1; // Swipe right = previous month, left = next month
        console.log('📅 Month navigation triggered:', direction === -1 ? 'Previous' : 'Next');
        navigateMonth(direction);
      }
      
      // Reset animation
      Animated.spring(swipeAnimation, {
        toValue: 0,
        useNativeDriver: true,
      }).start();
    },
    onPanResponderTerminate: () => {
      // Reset if gesture was stolen by logbox
      console.log('📅 Background swipe terminated by logbox');
      swipeAnimation.setValue(0);
    },
  });

  // Load transactions when component mounts or month changes
  useEffect(() => {
    console.log('🔄 TransactionManager: Loading month transactions on mount/month change');
    console.log('🔄 TransactionManager: currentMonth:', currentMonth);
    console.log('🔄 TransactionManager: selectedMonth prop:', selectedMonth);
    
    // CRITICAL FIX: Only load if no cached transactions available
    if (!cachedTransactions || cachedTransactions.length === 0) {
      console.log('🔄 TransactionManager: No cached transactions, loading from API...');
      // Use selectedMonth prop if provided, otherwise use local currentMonth
      const monthToLoad = selectedMonth || currentMonth;
      loadMonthTransactions(monthToLoad);
    } else {
      console.log('🔄 TransactionManager: Using cached transactions instead of API loading');
      setLoading(false); // Ensure loading state is cleared
    }
  }, [currentMonth, selectedMonth, cachedTransactions]);

  // Load categories from cache - CRITICAL FIX: Always update categories when cache changes
  useEffect(() => {
    if (Array.isArray(cachedCategories) && cachedCategories.length > 0) {
      console.log('📦 TransactionManager: Updating categories from cache:', cachedCategories.length);
      setCategories(cachedCategories);
    } else if (Object.keys(cachedCategories).length > 0) {
      console.log('📦 TransactionManager: Using cached categories (object):', Object.keys(cachedCategories).length);
      setCategories(cachedCategories);
    }
  }, [cachedCategories]);

  // Handle manual refresh trigger  
  useEffect(() => {
    if (refreshTrigger > 0) {
      console.log('🔄 TransactionManager: Manual refresh trigger detected, reloading month data AND categories...');
      loadMonthTransactions(currentMonth);
      
      // CRITICAL FIX: Also reload categories to get updated icons/colors
      if (loadAppData) {
        console.log('🔄 TransactionManager: Reloading categories via loadAppData...');
        loadAppData(true).then((freshData) => {
          if (freshData && freshData.categoriesFormatted) {
            console.log('✅ TransactionManager: Categories refreshed from loadAppData');
            setCategories(freshData.categoriesFormatted);
          }
        }).catch((error) => {
          console.error('❌ TransactionManager: Failed to reload categories:', error);
        });
      }
    }
  }, [refreshTrigger]);

  // Sync with external cached transactions - CRITICAL for real-time updates
  useEffect(() => {
    if (cachedTransactions && cachedTransactions.length > 0) {
      // Filter cached transactions for current month
      const targetMonthStr = formatMonthForAPI(currentMonth);
      console.log('🔄 TransactionManager: Filtering cached transactions for month:', targetMonthStr, 'from', cachedTransactions.length, 'total transactions');
      
      const currentMonthTransactions = cachedTransactions.filter(transaction => {
        // Handle both date formats: "2025.09.14" and "2025-09-14"
        let transactionDate = '';
        if (transaction.date) {
          transactionDate = transaction.date.replace(/\./g, '-'); // Convert "2025.09.14" to "2025-09-14"
        } else if (transaction.time) {
          transactionDate = transaction.time.split(' ')[0]; // Extract date from "2025-09-14 14:30:00"
        }
        
        if (transactionDate) {
          const date = new Date(transactionDate);
          const yearStr = String(date.getFullYear()).slice(-2);
          const monthNum = String(date.getMonth() + 1).padStart(2, '0'); // Fixed variable name collision
          const transactionMonth = `${yearStr}${monthNum}`;
          const matches = transactionMonth === targetMonthStr;
          
          // Debug logging for first few transactions
          if (cachedTransactions.indexOf(transaction) < 3) {
            console.log('🔄 Transaction filter debug:', {
              transactionDate,
              yearStr,
              monthNum,
              transactionMonth,
              targetMonthStr,
              matches
            });
          }
          
          return matches;
        }
        
        return false;
      });
      
      console.log('🔄 TransactionManager: Filtered to', currentMonthTransactions.length, 'transactions for current month');
      
      // SMART SYNC: Only sync if transactions are truly empty or significantly different
      // This prevents overwriting optimistic updates too aggressively
      const shouldSync = (
        transactions.length === 0 || // Always sync if local state is empty
        Math.abs(currentMonthTransactions.length - transactions.length) > 0 || // Sync if count changed
        !transactions.every(t => currentMonthTransactions.some(ct => ct.id === t.id)) // Sync if transaction IDs don't match
      );
      
      if (shouldSync && JSON.stringify(currentMonthTransactions) !== JSON.stringify(transactions)) {
        console.log('🔄 TransactionManager: Syncing with external cached transactions:', currentMonthTransactions.length, 'reasons: empty =', transactions.length === 0, 'count diff =', Math.abs(currentMonthTransactions.length - transactions.length));
        setTransactions(currentMonthTransactions);
      } else {
        console.log('🔄 TransactionManager: Skipping sync - preserving local state with', transactions.length, 'transactions');
      }
    }
  }, [cachedTransactions, currentMonth]);


  // Handle pull-to-refresh
  const handleRefresh = async () => {
    setRefreshing(true);
    await loadMonthTransactions(currentMonth);
    setRefreshing(false);
  };

  // Handle transaction deletion
  const handleDeleteTransaction = async (transactionId) => {
    try {
      console.log('🗑️ Deleting transaction:', transactionId);
      
      // Remove from local state immediately for better UX
      setTransactions(prev => prev.filter(t => t.id !== transactionId));
      
      // The API call is already handled in TransactionLogBox component
      console.log('✅ Transaction removed from UI:', transactionId);
      
      // CRITICAL: Refresh App.js data to update balance calculations
      if (loadAppData) {
        console.log('🔄 Refreshing App.js data after deletion...');
        loadAppData(true);
      }
      
      // CRITICAL: Trigger budget bar update in App.js
      if (onTransactionChange) {
        console.log('💰 Triggering budget bar update after deletion');
        onTransactionChange();
      }
      
    } catch (error) {
      console.error('❌ Failed to handle transaction deletion:', error);
      // Request fresh data from App.js cache
      if (loadAppData) {
        loadAppData(true);
      }
    }
  };

  // Handle merchant name change
  const handleMerchantNameChange = async (originalName, newName) => {
    try {
      console.log('📝 Updating merchant name:', originalName, '→', newName);
      
      // OPTIMISTIC UPDATE: Update UI immediately for better UX
      setTransactions(prevTransactions => 
        prevTransactions.map(transaction => {
          const currentDisplayName = transaction.userAssignedName || transaction.merchant;
          if (currentDisplayName === originalName) {
            return { ...transaction, userAssignedName: newName };
          }
          return transaction;
        })
      );
      
      // Call backend API to rename merchant
      await NewApiService.renameMerchant({ originalMerchant: originalName, newName });
      
      // Request fresh data from App.js cache
      if (loadAppData) {
        await loadAppData(true);
      }
      
      // CRITICAL: Trigger budget bar update in App.js
      if (onTransactionChange) {
        console.log('💰 Triggering budget bar update after merchant rename');
        onTransactionChange();
      }
      
      console.log('✅ Merchant renamed successfully');
      
    } catch (error) {
      console.error('❌ Failed to rename merchant:', error);
      // Revert optimistic update on error - request fresh data
      if (loadAppData) {
        await loadAppData(true);
      }
      Alert.alert(
        'Átnevezési hiba',
        'A bolt nevének megváltoztatása sikertelen volt.',
        [{ text: 'OK' }]
      );
    }
  };


  // Handle fast filter (filter by merchant) - Activate merchant filter
  const handleFastFilter = (merchantName) => {
    if (onMerchantFilter) {
      onMerchantFilter(merchantName);
    } else {
      // Fallback: Show info alert if no callback provided
      const merchantFiltered = filteredTransactions.filter(t => 
        (t.userAssignedName || t.merchant) === merchantName
      );
      
      Alert.alert(
        'Gyorsszűrő',
        `${merchantName} kereskedőtől ${merchantFiltered.length} tranzakció található.`,
        [
          { text: 'OK', style: 'default' }
        ]
      );
    }
  };

  // Handle category change for merchant (COLLECTIVE - affects all same-merchant transactions)
  const handleCategoryChange = async (merchantName, selectedCategory) => {
    try {
      console.log('🔄 TransactionManager: Handling COLLECTIVE category change for merchant:', merchantName);
      console.log('🔄 Selected category:', selectedCategory);
      
      // DIRECT BACKEND CALL: Use the collective auto-categorize endpoint
      console.log('🔄 TransactionManager: Calling backend auto-categorize API for COLLECTIVE update...');
      
      // Use either transactionCategoryID or id from selectedCategory
      const categoryId = selectedCategory.transactionCategoryID || selectedCategory.id;
      
      if (!categoryId) {
        console.error('❌ TransactionManager: No valid category ID found in selectedCategory:', selectedCategory);
        Alert.alert('Hiba', 'Érvénytelen kategória azonosító.');
        return;
      }
      
      // Call backend API for collective category update
      const result = await NewApiService.autoCategorize(merchantName, categoryId);
      console.log(`✅ TransactionManager: Successfully updated ${result.updatedLogs?.length || 0} transactions for merchant "${merchantName}" to category "${selectedCategory.name}"`);
      
      // OPTIMISTIC UPDATE: Immediately update UI for better UX
      setTransactions(prevTransactions => {
        const updatedTransactions = prevTransactions.map(transaction => {
          const currentDisplayName = transaction.userAssignedName || transaction.merchant;
          if (currentDisplayName === merchantName) {
            return { 
              ...transaction, 
              transactionCategoryID: categoryId
            };
          }
          return transaction;
        });
        
        const updatedCount = updatedTransactions.filter(t => 
          (t.userAssignedName || t.merchant) === merchantName
        ).length;
        console.log(`✅ TransactionManager: Optimistically updated ${updatedCount} local transactions for merchant "${merchantName}"`);
        
        return updatedTransactions;
      });
      
      // DELAYED App.js refresh to sync with backend changes
      setTimeout(async () => {
        if (loadAppData) {
          console.log('🔄 TransactionManager: Requesting delayed App.js data refresh after category change...');
          await loadAppData(true);
        }
        
        // CRITICAL: Trigger budget bar update in App.js
        if (onTransactionChange) {
          console.log('💰 Triggering budget bar update after category change');
          onTransactionChange();
        }
      }, 500); // Delay to allow optimistic update to take effect
      
    } catch (error) {
      console.error('❌ TransactionManager: Failed to handle category change:', error);
      Alert.alert('Hiba', 'A kategória frissítése sikertelen volt.');
      // Revert optimistic updates on error - request fresh data
      if (loadAppData) {
        await loadAppData(true);
      }
    }
  };

  // Handle amount change for transaction (INDIVIDUAL - only this specific transaction)
  const handleAmountChange = async (transactionId, newAmount) => {
    try {
      console.log('💰 TransactionManager: Handling INDIVIDUAL amount change');
      console.log('💰 Transaction ID:', transactionId, 'New Amount:', newAmount);
      console.log('💰 This is an INDIVIDUAL modification - ONLY this transaction will be updated');
      
      // OPTIMISTIC UPDATE: Immediately update ONLY the specific transaction
      setTransactions(prevTransactions => {
        let changedCount = 0;
        const merchantName = prevTransactions.find(t => t.id === transactionId)?.merchant;
        
        const updatedTransactions = prevTransactions.map(transaction => {
          if (transaction.id === transactionId) {
            changedCount++;
            console.log(`💰 INDIVIDUAL UPDATE: Transaction ${transactionId} amount: ${transaction.amount} → ${newAmount}`);
            return { 
              ...transaction, 
              amount: newAmount
            };
          }
          // Log other same-merchant transactions to confirm they're NOT changed
          else if (transaction.merchant === merchantName || transaction.userAssignedName === merchantName) {
            console.log(`💰 NOT CHANGING: Transaction ${transaction.id} (same merchant) keeps amount: ${transaction.amount}`);
          }
          return transaction;
        });
        
        console.log(`✅ TransactionManager: Updated ${changedCount} transaction (should be 1 for INDIVIDUAL change)`);
        return updatedTransactions;
      });
      
      // IMMEDIATE App.js refresh to sync with backend changes
      if (loadAppData) {
        console.log('🔄 TransactionManager: Requesting immediate App.js data refresh...');
        await loadAppData(true);
      }
      
      // CRITICAL: Trigger budget bar update in App.js
      if (onTransactionChange) {
        console.log('💰 Triggering budget bar update after amount change');
        onTransactionChange();
      }
      
    } catch (error) {
      console.error('❌ TransactionManager: Failed to handle amount change:', error);
      // Revert optimistic update on error - request fresh data
      if (loadAppData) {
        await loadAppData(true);
      }
    }
  };

  // Get category info for transaction
  const getCategoryInfo = (transactionCategoryID) => {
    // Handle both array and object formats - USE EXTERNAL CATEGORIES FROM PROP
    let category = null;
    
    if (Array.isArray(externalCategories)) {
      // Categories is an array, find by transactionCategoryID
      category = externalCategories.find(cat => cat.transactionCategoryID === transactionCategoryID);
    } else if (externalCategories && typeof externalCategories === 'object') {
      // Categories is an object, use as key-value pairs
      category = externalCategories[transactionCategoryID];
    }

    if (!category) {
      return {
        name: 'Ismeretlen kategória',
        icon: 'help-outline',
        color: theme.colors.gray500,
      };
    }

    // Ensure icon has proper format (add -outline if missing, except for custom file:// paths, assets paths, and logo icons)
    let iconName = category.icon;
    if (iconName && typeof iconName === 'string' && !iconName.includes('-outline') && !iconName.includes('-sharp') && !iconName.includes('-solid') && !iconName.startsWith('file://') && !iconName.startsWith('./assets/') && !iconName.startsWith('logo-')) {
      iconName = iconName + '-outline';
    }


    // Extract color from different possible formats
    let categoryColor = category.backgroundColor || category.color;
    
    // If color is an array, take the first element
    if (Array.isArray(categoryColor)) {
      categoryColor = categoryColor[0];
    }
    

    return {
      name: category.name,
      icon: iconName,
      color: categoryColor,
    };
  };

  // Format amount for display
  const formatAmount = (amount, type) => {
    if (!amount) return '0 Ft';
    
    const absAmount = Math.abs(amount);
    const formattedAmount = absAmount.toLocaleString('hu-HU');
    return `${formattedAmount} Ft`;
  };

  // Get display merchant name (userAssignedName OR merchant)
  const getDisplayMerchantName = (transaction) => {
    return (transaction.userAssignedName || transaction.merchant || 'Ismeretlen eladó').trim();
  };

  // Format time without seconds (e.g., "08:15:00" -> "08:15")
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    
    // If time contains seconds, remove them
    if (timeStr.includes(':')) {
      const parts = timeStr.split(':');
      if (parts.length >= 2) {
        return `${parts[0]}:${parts[1]}`; // Return only hours:minutes
      }
    }
    
    return timeStr; // Return as-is if format is unexpected
  };

  // Group transactions by date
  const groupTransactionsByDate = (transactionList) => {
    const grouped = {};
    transactionList.forEach(transaction => {
      // Try to get date from transaction.date first, then fallback to transaction.time
      let dateStr = 'Ismeretlen dátum';
      
      if (transaction.date) {
        // Use date field directly if available
        dateStr = transaction.date;
      } else if (transaction.time && transaction.time.includes(' ')) {
        // Extract date from time field if format is "2025-09-13 14:30:00"
        dateStr = transaction.time.split(' ')[0];
      } else if (transaction.time) {
        // If time field doesn't contain date, use current date
        const today = new Date();
        dateStr = today.toISOString().split('T')[0];
      }
      
      if (!grouped[dateStr]) {
        grouped[dateStr] = [];
      }
      grouped[dateStr].push(transaction);
    });
    return grouped;
  };

  // Format date for display (Hungarian)
  const formatDateForDisplay = (dateStr) => {
    if (dateStr === 'Ismeretlen dátum') return dateStr;
    
    try {
      // Handle different date formats
      let date;
      
      if (dateStr.includes('.')) {
        // Handle "2025.09.14" format
        const parts = dateStr.split('.');
        if (parts.length === 3) {
          date = new Date(parts[0], parts[1] - 1, parts[2]); // Year, Month (0-indexed), Day
        } else {
          date = new Date(dateStr);
        }
      } else {
        // Handle standard formats like "2025-09-14"
        date = new Date(dateStr);
      }
      
      // Check if date is valid
      if (isNaN(date.getTime())) {
        console.warn('📅 Invalid date format:', dateStr);
        return dateStr;
      }
      
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      
      // Check if today
      if (date.toDateString() === today.toDateString()) {
        return 'Ma';
      }
      // Check if yesterday
      if (date.toDateString() === yesterday.toDateString()) {
        return 'Tegnap';
      }
      
      // Format as MM.dd
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return `${month}.${day}.`;
    } catch (error) {
      console.warn('📅 Date formatting error:', dateStr, error.message);
      return dateStr;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Tranzakciók betöltése...</Text>
      </View>
    );
  }

  if (finalFilteredTransactions.length === 0) {
    return (
      <View style={[styles.container, { backgroundColor: getBackgroundColor() }, style]}>
        {/* Background swipe area - behind everything */}
        <Animated.View 
          style={[
            styles.backgroundSwipeArea,
            { backgroundColor: getBackgroundColor() },
            {
              transform: [{ translateX: swipeAnimation }]
            }
          ]}
        >
          {/* Month Display Header with swipe gesture - ALWAYS SHOWN */}
          <View style={[styles.monthHeader, { backgroundColor: getBackgroundColor() }]} {...backgroundPanResponder.panHandlers}>
            <Text style={styles.monthText}>{formatMonth(currentMonth)}</Text>
          </View>
          
          {/* ScrollView with background gesture handling */}
          <View style={styles.scrollViewContainer} {...backgroundPanResponder.panHandlers}>
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={handleRefresh}
                  colors={[theme.colors.primary]}
                />
              }
            >
              {/* Empty state message with swipeable background */}
              <View style={[styles.emptyContainer, { backgroundColor: getBackgroundColor() }]}>
                <Text style={styles.emptyText}>Nincs megjeleníthető tranzakció</Text>
                <Text style={styles.emptySubtext}>
                  {formatMonth(currentMonth)} hónapban nem található tranzakció
                </Text>
              </View>
              
              <View style={styles.bottomSpacer} />
            </ScrollView>
          </View>
        </Animated.View>
      </View>
    );
  }

  // Group filtered transactions by date
  const groupedTransactions = groupTransactionsByDate(finalFilteredTransactions);
  
  // Helper function to parse different date formats safely
  const parseDate = (dateStr) => {
    if (dateStr === 'Ismeretlen dátum') return new Date(0); // Very old date
    
    try {
      if (dateStr.includes('.')) {
        // Handle "2025.09.14" format
        const parts = dateStr.split('.');
        if (parts.length === 3) {
          return new Date(parts[0], parts[1] - 1, parts[2]);
        }
      }
      // Handle standard formats like "2025-09-14"
      return new Date(dateStr);
    } catch (error) {
      return new Date(0); // Fallback to very old date
    }
  };
  
  // Sort dates with newest first (Ma, Tegnap, older dates...)
  const sortedDates = Object.keys(groupedTransactions).sort((a, b) => {
    const dateA = parseDate(a);
    const dateB = parseDate(b);
    return dateB.getTime() - dateA.getTime(); // Newest first - Ma at top
  });

  return (
    <View style={[styles.container, { backgroundColor: getBackgroundColor() }, style]}>
      {/* Background swipe area - behind everything */}
      <Animated.View 
        style={[
          styles.backgroundSwipeArea,
          { backgroundColor: getBackgroundColor() },
          {
            transform: [{ translateX: swipeAnimation }]
          }
        ]}
      >
        {/* Month Display Header with swipe gesture */}
        <View style={[styles.monthHeader, { backgroundColor: getBackgroundColor() }]} {...backgroundPanResponder.panHandlers}>
          <Text style={styles.monthText}>{formatMonth(currentMonth)}</Text>
        </View>
        
        {/* ScrollView with background gesture handling */}
        <View style={styles.scrollViewContainer} {...backgroundPanResponder.panHandlers}>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={[theme.colors.primary]}
              />
            }
          >
        
        {/* Grouped Transactions by Date */}
        {sortedDates.length > 0 ? (
          sortedDates.map((dateStr, dateIndex) => {
            const dayTransactions = groupedTransactions[dateStr];
            return (
              <View key={dateStr} style={styles.dateGroup}>
                {/* Date Header */}
                <Text style={styles.dateHeader}>
                  {formatDateForDisplay(dateStr)}
                </Text>
                
                {/* Transactions for this date - sorted by time descending (newest first) */}
                {dayTransactions
                  .sort((a, b) => {
                    // Parse time to compare (handle both "HH:MM" and "HH:MM:SS" formats)
                    const parseTime = (timeStr) => {
                      if (!timeStr) return new Date(0);
                      
                      // Extract time part if it's in "YYYY-MM-DD HH:MM:SS" format
                      let timePart = timeStr;
                      if (timeStr.includes(' ') && timeStr.includes('-')) {
                        timePart = timeStr.split(' ')[1]; // Get "HH:MM:SS" part
                      }
                      
                      const [hours, minutes, seconds = 0] = timePart.split(':').map(Number);
                      const date = new Date();
                      date.setHours(hours, minutes, seconds, 0);
                      return date;
                    };
                    
                    const timeA = parseTime(a.time);
                    const timeB = parseTime(b.time);
                    return timeB.getTime() - timeA.getTime(); // Descending order (newest first)
                  })
                  .map((transaction, index) => {
                  const categoryInfo = getCategoryInfo(transaction.transactionCategoryID);
                  const transactionType = getTransactionType(transaction.amount);
                  const displayName = getDisplayMerchantName(transaction);
                  
                  
                  return (
                    <TransactionLogBox
                      key={`${dateStr}-${transaction.id}-${displayName}-${transaction.transactionCategoryID}-${index}`} // Unique key with date and index
                      visible={true}
                      merchantName={displayName}
                      categoryName={categoryInfo.name}
                      categoryIcon={categoryInfo.icon}
                      categoryColor={categoryInfo.color}
                      transactionType={transactionType}
                      amount={formatAmount(transaction.amount, transactionType)}
                      timestamp={formatTime(transaction.time) || ''}
                      transactionId={transaction.id}
                      position={index}
                      totalLogs={dayTransactions.length}
                      onDelete={handleDeleteTransaction}
                      onMerchantNameChange={handleMerchantNameChange}
                      onFastFilter={handleFastFilter}
                      onCategoryIconPress={(merchantName) => onCategoryIconPress(merchantName, transactionType)} // Pass callback with transaction type
                      onCategoryChange={handleCategoryChange} // NEW: Pass optimistic update callback
                      onAmountChange={handleAmountChange} // NEW: Pass amount change callback
                      categories={Array.isArray(externalCategories) && externalCategories.length > 0 ? externalCategories : (Array.isArray(cachedCategories) ? cachedCategories : Object.values(cachedCategories || {}))} // Use external categories if available, fallback to cached
                      currentCategoryId={transaction.transactionCategoryID} // Current category ID
                      themeSettings={themeSettings} // Pass theme settings for background color
                      style={styles.logBoxMargin}
                    />
                  );
                })}
              </View>
            );
          })
        ) : (
          /* Empty state message with swipeable background */
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyText}>
              Nincs megjeleníthető tranzakció
            </Text>
            <Text style={styles.emptySubtext}>
              {formatMonth(currentMonth)} hónapban nem található tranzakció
            </Text>
          </View>
        )}
        
          <View style={styles.bottomSpacer} />
          </ScrollView>
        </View>
      </Animated.View>
    </View>
  );
}, (prevProps, nextProps) => {
  // Optimized comparison - only re-render when actually necessary
  const shouldSkipRender = (
    prevProps.activeTransactionTab === nextProps.activeTransactionTab &&
    prevProps.selectedMonth?.year === nextProps.selectedMonth?.year &&
    prevProps.selectedMonth?.month === nextProps.selectedMonth?.month &&
    prevProps.refreshTrigger === nextProps.refreshTrigger &&
    prevProps.dataLoading === nextProps.dataLoading &&
    // Filter props - critical for functionality
    prevProps.categoryFilter?.id === nextProps.categoryFilter?.id &&
    prevProps.merchantFilter === nextProps.merchantFilter &&
    prevProps.searchQuery === nextProps.searchQuery &&
    // CRITICAL: Always re-render when cached data changes - this includes category updates
    JSON.stringify(prevProps.cachedTransactions) === JSON.stringify(nextProps.cachedTransactions) &&
    JSON.stringify(prevProps.cachedCategories) === JSON.stringify(nextProps.cachedCategories) &&
    JSON.stringify(prevProps.categories) === JSON.stringify(nextProps.categories) &&
    JSON.stringify(prevProps.filteredTransactions) === JSON.stringify(nextProps.filteredTransactions) &&
    // Theme settings comparison
    JSON.stringify(prevProps.themeSettings) === JSON.stringify(nextProps.themeSettings)
  );

  // Only log when there's an actual re-render (performance optimization)
  if (!shouldSkipRender) {
    console.log('🔄 TransactionManager re-rendering due to prop changes:', {
      prevMerchantFilter: prevProps.merchantFilter,
      nextMerchantFilter: nextProps.merchantFilter,
      prevCategoryFilter: prevProps.categoryFilter?.name,
      nextCategoryFilter: nextProps.categoryFilter?.name,
      prevSearchQuery: prevProps.searchQuery,
      nextSearchQuery: nextProps.searchQuery,
      transactionChanges: prevProps.cachedTransactions.length !== nextProps.cachedTransactions.length,
      categoryChanges: Object.keys(prevProps.cachedCategories).length !== Object.keys(nextProps.cachedCategories).length
    });
  }

  return shouldSkipRender;
});

const styles = StyleSheet.create({
  container: {
    flex: 1,
    // backgroundColor dynamically set via prop
  },

  backgroundSwipeArea: {
    flex: 1,
    // backgroundColor dynamically set via prop
  },

  scrollViewContainer: {
    flex: 1,
    backgroundColor: 'transparent', // Don't block background color
  },

  monthHeader: {
    paddingHorizontal: 20,
    paddingTop: 18, // Increased by 6px total (was 12 in paddingVertical)
    paddingBottom: 10, // Reduced bottom padding by 3px (13 - 3)
    backgroundColor: 'transparent',
    borderBottomWidth: 0,
    alignItems: 'center',
  },

  monthText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray500,
    textTransform: 'capitalize',
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 20, // Match SummaryPill margin (20px)
    paddingTop: theme.spacing.sm, // Reduced top padding since month header takes space
  },

  headerText: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.gray800,
    marginBottom: theme.spacing.base,
    textAlign: 'center',
  },

  logBoxMargin: {
    marginBottom: theme.spacing.sm,
  },

  bottomSpacer: {
    height: 100, // Extra space at bottom
  },

  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },

  loadingText: {
    fontSize: 16,
    color: theme.colors.gray500,
    textAlign: 'center',
  },

  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    // backgroundColor dynamically set via prop
    paddingHorizontal: theme.spacing.lg,
    minHeight: 200, // Minimum magasság a swipe area biztosításához
  },

  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray600,
    textAlign: 'center',
    marginBottom: theme.spacing.sm,
  },

  emptySubtext: {
    fontSize: 14,
    color: theme.colors.gray500,
    textAlign: 'center',
  },


  // Date Group Styles
  dateGroup: {
    marginBottom: theme.spacing.base,
  },

  dateHeader: {
    fontSize: 10.5,
    fontWeight: '700',
    color: theme.colors.gray500,
    marginTop: -10, // Move date header 10px up
    marginBottom: theme.spacing.sm,
    marginLeft: 4,
    textTransform: 'capitalize',
    letterSpacing: 0.5,
  },

  // LogBox container margin - ensures logboxes stay within parent boundaries
  logBoxMargin: {
    marginHorizontal: 0, // No additional margin - parent's paddingHorizontal: 20 provides spacing
    marginVertical: 4, // Vertical spacing between logboxes
    // No width constraints - let logbox manage its own dimensions within parent boundaries
  },

  // Additional margin constraints for animations
  bottomSpacer: {
    height: 60,
    backgroundColor: 'transparent',
  },
});

export default TransactionManager;