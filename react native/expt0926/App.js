import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
// StatusBar import removed to prevent edge-to-edge warnings
import { StyleSheet, Text, View, Dimensions, ActivityIndicator, PanResponder, ScrollView, Animated } from 'react-native';
// Import our mock LogBox to prevent LogBoxData errors
import './LogBox';
import { BackHeaderStage0 } from './backheader-stage0';
import { BackHeaderStage1 } from './backheader-stage1';
import { BackHeaderStage2 } from './backheader-stage2';
import { BottomNav } from './bottomnav';
import { FAB } from './fab';
import { TransactionPills } from './transactionpills';
import { SearchPill } from './searchpill';
import { SummaryPill } from './summarypill';
import { AddNewTransactionMenu } from './addnewtransactionmenu';
import { AddNewCategoryMenu } from './addnewcategorymenu';
import { ModifyCategoryMenu } from './modifycategorymenu';
import { IconPickerMenu } from './IconPickerMenu';
import { SlotManager } from './SlotManager';
import { CategoryMenu } from './categorymenu';
import { CalendarPanel, CalendarMenu } from './calendarmenu';
import { OptionsMenu } from './options';
import { FastInfoOptionsMenu } from './fastinfooptions';
import { ParsedAppOptionsMenu } from './parsedappoptions';
import { CurrencyOptionsMenu } from './currencyoptions';
import { LanguageOptionsMenu } from './languageoptions';
import { ThemeOptionsMenu } from './themeoptions';
import { AboutOptionsMenu } from './aboutoptions';
import { HelpOptionsMenu } from './helpoptions';
import { ContactOptionsMenu } from './contactoptions';
import { BackupOptionsMenu } from './backupoptions';
import { ExportOptionsMenu } from './exportoptions';
import { ImportOptionsMenu } from './importoptions';
import { RepeatableOptionsMenu } from './repeatableoptions';
import { Statistics as StatisticsMenu } from './statistics';
import { NotificationPill } from './notifications';
import { NotificationManager } from './notificationmanager';
import { TransactionLogBox } from './transactionlogbox';
import { TransactionManager } from './transactionmanager';
import NewApiService from './newApiService';
import { componentCache, createStaticComponent } from './componentCache';

export default function App() {

  const [activeNavItem, setActiveNavItem] = useState('main');
  const [activeTransactionTab, setActiveTransactionTab] = useState('expense');
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [fabMenuVisible, setFabMenuVisible] = useState(false);
  const [transactionFormSave, setTransactionFormSave] = useState(null);
  const [transactionFormResetTrigger, setTransactionFormResetTrigger] = useState(false);
  const [formData, setFormData] = useState({
    transactionName: '',
    amount: '',
    selectedDate: '',
    selectedTime: ''
  });
  const [categoryMenuVisible, setCategoryMenuVisible] = useState(false);
  const [addNewCategoryMenuVisible, setAddNewCategoryMenuVisible] = useState(false);
  const [iconManagementMenuVisible, setIconManagementMenuVisible] = useState(false);
  const [selectedIconSlot, setSelectedIconSlot] = useState(null);
  const [slotRefreshTrigger, setSlotRefreshTrigger] = useState(0);
  const [calendarMenuVisible, setCalendarMenuVisible] = useState(false);
  const [optionsMenuVisible, setOptionsMenuVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState(null); // For main screen filtering
  const [merchantFilter, setMerchantFilter] = useState(null); // For merchant fast filtering
  const [categoryMenuContext, setCategoryMenuContext] = useState('main'); // 'main' or 'fab'
  const [selectedMonth, setSelectedMonth] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() });
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [slotManagerReady, setSlotManagerReady] = useState(false);
  const [preRenderComplete, setPreRenderComplete] = useState(false);
  const [notificationVisible, setNotificationVisible] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [notificationType, setNotificationType] = useState('success'); // 'success', 'error'
  const [editingCategory, setEditingCategory] = useState(null); // For category editing
  const [modifyCategoryMenuVisible, setModifyCategoryMenuVisible] = useState(false);
  const [fastInfoOptionsVisible, setFastInfoOptionsVisible] = useState(false);
  const [parsedAppOptionsVisible, setParsedAppOptionsVisible] = useState(false);
  const [currencyOptionsVisible, setCurrencyOptionsVisible] = useState(false);
  const [languageOptionsVisible, setLanguageOptionsVisible] = useState(false);
  const [themeOptionsVisible, setThemeOptionsVisible] = useState(false);
  const [aboutOptionsVisible, setAboutOptionsVisible] = useState(false);
  const [helpOptionsVisible, setHelpOptionsVisible] = useState(false);
  const [contactOptionsVisible, setContactOptionsVisible] = useState(false);
  const [backupOptionsVisible, setBackupOptionsVisible] = useState(false);
  const [exportOptionsVisible, setExportOptionsVisible] = useState(false);
  const [importOptionsVisible, setImportOptionsVisible] = useState(false);
  const [repeatativeOptionsVisible, setRepeatativeOptionsVisible] = useState(false);
  const [statisticsMenuVisible, setStatisticsMenuVisible] = useState(false);
  const [categoryRefreshTrigger, setCategoryRefreshTrigger] = useState(0);
  const [stage1Visible, setStage1Visible] = useState(false);
  const [floatingContentIndex, setFloatingContentIndex] = useState(0);
  const [stage2Visible, setStage2Visible] = useState(false);
  const [stage2SwipeAnimation] = useState(new Animated.Value(0));
  const [fastInfoConfig, setFastInfoConfig] = useState({
    pills: [null, null, null],
    boxes: [null, null, null]
  });
  const [notifications, setNotifications] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const backHeaderRef = useRef(null);
  
  // Refs for category menus to trigger save functions via FAB
  const addNewCategoryMenuRef = useRef(null);
  const modifyCategoryMenuRef = useRef(null);
  
  // Current month transactions filter
  const currentMonthTransactions = useMemo(() => {
    if (!transactions) {
      console.log('📊 No transactions available for calculation');
      return [];
    }
    
    console.log('📊 Filtering transactions:', transactions.length, 'total transactions for month:', selectedMonth);
    
    const filtered = transactions.filter(transaction => {
      // Handle backend date format: "2025.09.14" -> convert to proper date
      let transactionDate;
      
      if (transaction.datetime) {
        transactionDate = new Date(transaction.datetime);
      } else if (transaction.date) {
        // Convert "2025.09.14" format to proper date
        const dateStr = transaction.date.replace(/\./g, '-'); // "2025-09-14"
        transactionDate = new Date(dateStr);
      } else {
        console.warn('📊 Transaction has no date:', transaction);
        return false;
      }
      
      const matchesMonth = transactionDate.getFullYear() === selectedMonth.year &&
                          transactionDate.getMonth() === selectedMonth.month;
      
      if (matchesMonth) {
        console.log('📊 Match found:', transaction.merchant, transaction.amount, 'date:', transaction.date);
      }
      
      return matchesMonth;
    });
    
    console.log('📊 Filtered transactions:', filtered.length, 'transactions match current month', selectedMonth.year + '-' + (selectedMonth.month + 1).toString().padStart(2, '0'));
    return filtered;
  }, [transactions, selectedMonth]);

  // SummaryPill calculations - Real transaction data for 3-window swipeable mode
  const calculateSummary = (transactionList) => {
    if (!transactionList || transactionList.length === 0) {
      return {
        expenses: 0,
        income: 0,
        balance: 0,
        expensesFormatted: '0 Ft',
        incomeFormatted: '0 Ft',
        balanceFormatted: '0 Ft'
      };
    }
    
    const expenses = transactionList
      .filter(t => t.amount < 0)
      .reduce((sum, t) => sum + Math.abs(t.amount), 0);
    
    const income = transactionList
      .filter(t => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);
      
    const balance = income - expenses;
    
    return {
      expenses,
      income,
      balance,
      expensesFormatted: `-${expenses.toLocaleString('hu-HU')} Ft`,
      incomeFormatted: `+${income.toLocaleString('hu-HU')} Ft`,
      balanceFormatted: `${balance >= 0 ? '+' : ''}${balance.toLocaleString('hu-HU')} Ft`
    };
  };

  // Filter transactions based on category/merchant filters
  const getFilteredTransactions = (baseTransactions) => {
    if (!baseTransactions) return [];
    
    let filtered = baseTransactions;
    
    // Apply category filter if active
    if (categoryFilter && categoryFilter.id) {
      filtered = filtered.filter(t => 
        t.transactionCategoryID === categoryFilter.id || 
        t.transactionCategoryID === categoryFilter.transactionCategoryID
      );
    }
    
    // Apply merchant filter if active  
    if (merchantFilter) {
      filtered = filtered.filter(t => {
        const merchantName = (t.userAssignedName || t.merchant || '').toLowerCase().trim();
        const filterName = (merchantFilter || '').toLowerCase().trim();
        return merchantName === filterName;
      });
    }
    
    return filtered;
  };

  // 1. HAVI összegzés (current month)
  const currentMonthSummary = useMemo(() => {
    const filtered = getFilteredTransactions(currentMonthTransactions);
    return calculateSummary(filtered);
  }, [currentMonthTransactions, categoryFilter, merchantFilter]);

  // 2. AKTUÁLIS ÉVES összegzés (current year)
  const currentYearSummary = useMemo(() => {
    if (!transactions) return calculateSummary([]);
    
    const currentYearTransactions = transactions.filter(t => {
      if (!t.date) return false;
      const dateStr = t.date.replace(/\./g, '-');
      const transactionDate = new Date(dateStr);
      return transactionDate.getFullYear() === selectedMonth.year;
    });
    
    const filtered = getFilteredTransactions(currentYearTransactions);
    return calculateSummary(filtered);
  }, [transactions, selectedMonth.year, categoryFilter, merchantFilter]);

  // 3. ÖSSZES összegzés (all time)
  const allTimeSummary = useMemo(() => {
    const filtered = getFilteredTransactions(transactions || []);
    return calculateSummary(filtered);
  }, [transactions, categoryFilter, merchantFilter]);

  // Display names for different time periods with filter context
  const timeLabels = useMemo(() => {
    const currentMonthName = new Date(selectedMonth.year, selectedMonth.month)
      .toLocaleDateString('hu-HU', { month: 'long' }); // Only month name: "szeptember"
    const currentYearName = selectedMonth.year.toString();
    
    // Determine filter prefix for titles
    const getFilterPrefix = () => {
      if (categoryFilter && categoryFilter.name) {
        return categoryFilter.name; // e.g., "Élelmiszer"
      }
      if (merchantFilter) {
        return merchantFilter; // e.g., "Tesco" 
      }
      return null;
    };
    
    const filterPrefix = getFilterPrefix();
    
    // Create single-line format: "Bevételek (Szeptember)", "Élelmiszer (2025)", etc.
    const baseType = activeTransactionTab === 'income' ? 'Bevételek' : 'Kiadások';
    const displayType = filterPrefix || baseType;
    
    return {
      monthly: `${displayType} (${currentMonthName.charAt(0).toUpperCase() + currentMonthName.slice(1)})`, // "Bevételek (Szeptember)"
      yearly: `${displayType} (${currentYearName})`, // "Bevételek (2025)"
      allTime: `${displayType} (Összesen)` // "Bevételek (Összesen)"
    };
  }, [selectedMonth, categoryFilter, merchantFilter, activeTransactionTab]);

  
  // TransactionLogBox states
  const [transactionLogVisible, setTransactionLogVisible] = useState(true);
  const [currentTransactionIndex, setCurrentTransactionIndex] = useState(0);
  const [editingTransactionCategory, setEditingTransactionCategory] = useState(null); // For category editing from logbox
  const [logboxTransactionType, setLogboxTransactionType] = useState(null); // Override transaction type for logbox context
  const [sampleTransactions, setSampleTransactions] = useState([
    {
      id: 1,
      merchantName: 'Tesco',
      categoryName: 'Élelmiszer',
      categoryIcon: 'restaurant-outline',
      categoryColor: '#22c55e',
      transactionType: 'expense',
      amount: '2,500 Ft',
      timestamp: '14:23'
    },
    {
      id: 2,
      merchantName: 'MOL',
      categoryName: 'Közlekedés',
      categoryIcon: 'car-outline',
      categoryColor: '#3b82f6',
      transactionType: 'expense',
      amount: '1,200 Ft',
      timestamp: '13:45'
    },
    {
      id: 3,
      merchantName: 'Munkáltató',
      categoryName: 'Fizetés',
      categoryIcon: 'cash-outline',
      categoryColor: '#16a34a',
      transactionType: 'income',
      amount: '45,000 Ft',
      timestamp: '09:00'
    },
    {
      id: 4,
      merchantName: 'Cinema City',
      categoryName: 'Szórakozás',
      categoryIcon: 'game-controller-outline',
      categoryColor: '#a855f7',
      transactionType: 'expense',
      amount: '4,800 Ft',
      timestamp: '20:15'
    },
    {
      id: 5,
      merchantName: 'CBA',
      categoryName: 'Élelmiszer',
      categoryIcon: 'restaurant-outline',
      categoryColor: '#22c55e',
      transactionType: 'expense',
      amount: '3,200 Ft',
      timestamp: '18:30'
    },
    {
      id: 6,
      merchantName: 'eMag',
      categoryName: 'Elektronika',
      categoryIcon: 'phone-portrait-outline',
      categoryColor: '#f59e0b',
      transactionType: 'expense',
      amount: '12,500 Ft',
      timestamp: '11:15'
    },
    {
      id: 7,
      merchantName: 'DM',
      categoryName: 'Egészség',
      categoryIcon: 'medical-outline',
      categoryColor: '#ef4444',
      transactionType: 'expense',
      amount: '2,800 Ft',
      timestamp: '16:45'
    }
  ]);

  // Filter sample transactions based on active transaction tab for logbox display
  const logboxTransactions = useMemo(() => {
    return sampleTransactions.filter(transaction => 
      transaction.transactionType === activeTransactionTab
    );
  }, [sampleTransactions, activeTransactionTab]);

  // Reset transaction index when filter changes to prevent index out of bounds
  useEffect(() => {
    if (currentTransactionIndex >= logboxTransactions.length) {
      setCurrentTransactionIndex(0);
    }
  }, [logboxTransactions.length, currentTransactionIndex]);
  
  // Pre-rendered component cache refs
  const preRenderedComponents = useRef({
    categoryMenu: null,
    calendarMenu: null,
    addNewTransactionMenu: null,
    addNewCategoryMenu: null,
    optionsMenu: null,
    transactionPills: null,
    searchPill: null,
    summaryPill: null
  });

  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

  // Helper function to get month name
  const getMonthName = (monthIndex) => {
    const months = [
      'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
      'Július', 'Augusztus', 'Szeptember', 'Október', 'November', 'December'
    ];
    return months[monthIndex];
  };

  // Pre-render all components on app startup using component cache
  const preRenderAllComponents = useCallback(async () => {
    console.log('🔄 Pre-rendering all components with cache...');
    
    // Initialize component cache with pre-rendered components
    const staticComponents = {
      transactionPills: createStaticComponent(TransactionPills, {
        currentTab: 'main',
        switchTab: () => {},
        style: {
          position: 'absolute',
          top: 205,
          left: 0,
          right: 0,
          zIndex: 25, // Higher than CategoryMenu container (20) to ensure pill interactivity but still below Stage1 background (130)
        }
      }, 'static_transaction_pills'),
      
      searchPill: createStaticComponent(SearchPill, {
        searchQuery: '',
        setSearchQuery: () => {},
        clearFilter: () => {},
        activeFilter: false,
        placeholder: 'Keresés tranzakciók között...',
        style: {
          position: 'absolute',
          top: 366,
          left: 0,
          right: 0,
          zIndex: 25, // Higher than CategoryMenu container (20) to ensure pill interactivity but still below Stage1 background (130)
        }
      }, 'static_search_pill'),
      
      summaryPill: createStaticComponent(SummaryPill, {
        title: 'Egyenleg',
        value: '+0 Ft',
        variant: 'income',
        style: {
          position: 'absolute',
          top: 286,
          left: 0,
          right: 0,
          zIndex: 25, // Higher than CategoryMenu container (20) to ensure pill interactivity but still below Stage1 background (130)
        }
      }, 'static_summary_pill'),
      
      bottomNav: createStaticComponent(BottomNav, {
        activeNavItem: 'home',
        onNavPress: () => {}
      }, 'static_bottom_nav'),
      
      fab: createStaticComponent(FAB, {
        onFabClick: () => {},
        isMenuVisible: false
      }, 'static_fab'),
      
      // Pre-cache all menu components for instant opening
      categoryMenuTemplate: createStaticComponent(CategoryMenu, {
        visible: false,
        line2Position: 286,
        line5Position: screenHeight - 80,
        onCancel: () => {},
        onSelectCategory: () => {},
        onAddNewCategory: () => {},
        categories: [],
        transactions: [],
        onDeleteCategory: () => {}
      }, 'template_category_menu'),
      
      calendarMenuTemplate: createStaticComponent(CalendarMenu, {
        visible: false,
        line2Position: 286,
        line5Position: screenHeight - 80,
        onClose: () => {},
        onCancel: () => {},
        transactions: [],
        selectedDate: '',
        onSelectDate: () => {},
        onMonthSelect: () => {}
      }, 'template_calendar_menu'),
      
      addNewTransactionMenuTemplate: createStaticComponent(AddNewTransactionMenu, {
        visible: false,
        line2Position: 286,
        line5Position: screenHeight - 80,
        currentTab: 'main',
        onCancel: () => {},
        onAdd: () => {},
        selectedCategory: null,
        onCategoryPress: () => {}
      }, 'template_add_transaction_menu')
    };
    
    componentCache.initialize(staticComponents);
    console.log('✅ Component cache initialized:', componentCache.getStats());
    setPreRenderComplete(true);
  }, [screenHeight]);
  
  // Load data on component mount
  useEffect(() => {
    const initializeApp = async () => {
      try {
        setLoading(true);
        setError(null);
        
        console.log('🔄 Loading fresh data from backend...');
        
        // Load transactions and categories from backend with individual error handling
        let transactionsData = [];
        let categoriesData = [];
        
        try {
          console.log('📡 Fetching transactions...');
          transactionsData = await NewApiService.getAllTransactionLogs();
          console.log('✅ Transactions loaded:', transactionsData ? transactionsData.length : 0);
        } catch (error) {
          console.error('❌ Failed to load transactions:', error);
        }
        
        try {
          console.log('📡 Fetching categories...');
          categoriesData = await NewApiService.getAllTransactionCategories();
          console.log('✅ Categories loaded:', categoriesData ? categoriesData.length : 0);
        } catch (error) {
          console.error('❌ Failed to load categories:', error);
        }
        
        // Load notifications from backend
        try {
          console.log('📡 Fetching notifications...');
          const notificationsData = await NewApiService.getAllNotifications(50);
          console.log('🔔 Notifications loaded:', notificationsData ? notificationsData.length : 0);
          setNotifications(notificationsData || []);
          
          // Count unread notifications
          const unreadCount = (notificationsData || []).filter(n => !n.isRead).length;
          setUnreadNotificationCount(unreadCount);
          console.log('🔔 Unread notifications:', unreadCount);
        } catch (error) {
          console.error('❌ Failed to load notifications:', error);
          setNotifications([]);
          setUnreadNotificationCount(0);
        }
        
        console.log('✅ Data loaded and cached:', transactionsData.length, 'transactions,', categoriesData.length, 'categories');
        
        // Set transactions
        setTransactions(transactionsData || []);
        
        // Transform categories to consistent format
        const formattedCategories = (categoriesData || []).map(cat => {
          // Helper function to normalize category type
          const normalizeType = (type) => {
            if (type === 'kiadás' || type === 'expense') return 'expense';
            if (type === 'bevétel' || type === 'income') return 'income';
            return 'expense'; // default fallback
          };

          // Simple format normalization - use data from newApiService (already processed)
          return {
            id: cat.transactionCategoryID || cat.id,
            transactionCategoryID: cat.transactionCategoryID || cat.id,
            name: cat.name,
            type: normalizeType(cat.type),
            colorSlot: cat.colorSlot,
            iconSlot: cat.iconSlot,
            backgroundColor: cat.backgroundColor, // Use processed color from newApiService
            color: cat.color, // Use processed color from newApiService
            icon: cat.icon,
            transactions: cat.transactions || 0
          };
        });
        setCategories(formattedCategories);
        console.log('🏷️ Categories formatted and set:', formattedCategories.length, 'categories');
        
        // Load fast info separately (not cached yet)
        try {
          const fastInfoData = await fetch('http://localhost:3001/fastinfo').then(res => res.json());
          setFastInfoConfig(fastInfoData || { pills: [null, null, null], boxes: [null, null, null] });
          console.log('📊 FastInfo config loaded from backend:', fastInfoData);
        } catch (error) {
          console.warn('⚠️ FastInfo not available, using defaults');
          setFastInfoConfig({ pills: [null, null, null], boxes: [null, null, null] });
        }
        
        // Initialize SlotManager with backend data
        try {
          console.log('🎨 Initializing SlotManager from backend...');
          const slotInitialized = await SlotManager.loadSlotConfigFromBackend();
          if (slotInitialized) {
            console.log('✅ SlotManager initialized successfully');
            setSlotManagerReady(true);
          } else {
            console.warn('⚠️ SlotManager initialization failed, using empty config');
            setSlotManagerReady(false);
          }
        } catch (error) {
          console.error('❌ Failed to initialize SlotManager:', error);
          setSlotManagerReady(false);
        }
        
        console.log('📊 Data loaded successfully:', {
          transactions: transactionsData.length,
          categories: formattedCategories.length,
          fastInfoConfig: fastInfoConfig
        });

      } catch (error) {
        console.error('❌ Failed to load initial data:', error);
        setError('Failed to load data');
      } finally {
        setLoading(false);
        setPreRenderComplete(true);
        
        // Pre-render components after data loads
        setTimeout(preRenderAllComponents, 100);
      }
    };

    initializeApp();
  }, [preRenderAllComponents]);

  // Update legacy state when cache changes

  // Compute filtered transactions for UI display
  const filteredTransactions = useMemo(() => {
    if (!transactions || transactions.length === 0) {
      return [];
    }

    let filtered = transactions.filter(transaction => {
      const transactionType = transaction.amount > 0 ? 'income' : 'expense';
      return transactionType === activeTransactionTab;
    });

    // Apply category filter if active
    if (categoryFilter) {
      filtered = filtered.filter(transaction => {
        // Handle both categoryFilter.id and categoryFilter.transactionCategoryID
        const filterCategoryId = categoryFilter.transactionCategoryID || categoryFilter.id;
        return transaction.transactionCategoryID == filterCategoryId; // Use == for type coercion
      });
    }

    // Apply merchant filter if active (fast filter)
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
  }, [transactions, activeTransactionTab, categoryFilter, merchantFilter, searchQuery]);

  // Get merchant filter category for display (returns full category object for color access)
  const getMerchantFilterCategory = useMemo(() => {
    if (!merchantFilter || !transactions.length) return null;
    
    const merchantTransaction = transactions.find(t => 
      (t.userAssignedName || t.merchant || '').trim() === merchantFilter.trim()
    );
    
    if (!merchantTransaction) return null;
    
    // Return full category object for color access in SearchPill
    const category = categories.find(c => 
      c.id === merchantTransaction.transactionCategoryID || 
      c.transactionCategoryID === merchantTransaction.transactionCategoryID
    );
    return category || null;
  }, [merchantFilter, transactions, categories]);

  // Handler functions for UI interactions

  // Filter clear handlers
  const handleClearFilter = () => {
    setCategoryFilter(null);
    setMerchantFilter(null);
    setSearchQuery('');
  };

  const handleClearCategoryFilter = () => {
    setCategoryFilter(null);
  };

  const handleClearMerchantFilter = () => {
    setMerchantFilter(null);
  };

  // Search query handler
  const handleSearchQueryChange = (query) => {
    setSearchQuery(query);
  };
  
  // Options Menu handlers
  const handleOptionsMenuClose = () => {
    setOptionsMenuVisible(false);
    console.log('⚙️ Options menu closed');
  };
  
  const handleOptionsMenuOpen = () => {
    setOptionsMenuVisible(true);
    console.log('⚙️ Options menu opened');
  };
  
  // FastInfo Options handlers
  const handleFastInfoOptionsOpen = () => {
    // Don't close options menu - FastInfo will display on top
    setFastInfoOptionsVisible(true);
    console.log('⚡ FastInfo options opened');
  };
  
  const handleFastInfoOptionsClose = () => {
    setFastInfoOptionsVisible(false);
    // Keep options menu visible after closing FastInfo
    setOptionsMenuVisible(true);
    console.log('⚡ FastInfo options closed, returning to options menu');
  };
  
  // ParsedApp Options handlers
  const handleParsedAppOptionsOpen = () => {
    // Don't close options menu - ParsedApp will display on top
    setParsedAppOptionsVisible(true);
    console.log('📊 ParsedApp options opened');
  };
  
  const handleParsedAppOptionsClose = () => {
    setParsedAppOptionsVisible(false);
    // Keep options menu visible after closing ParsedApp
    setOptionsMenuVisible(true);
    console.log('📊 ParsedApp options closed, returning to options menu');
  };
  
  // Currency Options handlers
  const handleCurrencyOptionsOpen = () => {
    setCurrencyOptionsVisible(true);
    console.log('💰 Currency options opened');
  };
  
  const handleCurrencyOptionsClose = () => {
    setCurrencyOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('💰 Currency options closed, returning to options menu');
  };
  
  // Language Options handlers
  const handleLanguageOptionsOpen = () => {
    setLanguageOptionsVisible(true);
    console.log('🌐 Language options opened');
  };
  
  const handleLanguageOptionsClose = () => {
    setLanguageOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('🌐 Language options closed, returning to options menu');
  };
  
  // Theme Options handlers
  const handleThemeOptionsOpen = () => {
    setThemeOptionsVisible(true);
    console.log('🎨 Theme options opened');
  };
  
  const handleThemeOptionsClose = () => {
    setThemeOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('🎨 Theme options closed, returning to options menu');
  };
  
  // About Options handlers
  const handleAboutOptionsOpen = () => {
    setAboutOptionsVisible(true);
    console.log('ℹ️ About options opened');
  };
  
  const handleAboutOptionsClose = () => {
    setAboutOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('ℹ️ About options closed, returning to options menu');
  };
  
  // Help Options handlers
  const handleHelpOptionsOpen = () => {
    setHelpOptionsVisible(true);
    console.log('❓ Help options opened');
  };
  
  const handleHelpOptionsClose = () => {
    setHelpOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('❓ Help options closed, returning to options menu');
  };
  
  // Contact Options handlers
  const handleContactOptionsOpen = () => {
    setContactOptionsVisible(true);
    console.log('📞 Contact options opened');
  };
  
  const handleContactOptionsClose = () => {
    setContactOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('📞 Contact options closed, returning to options menu');
  };
  
  const handleBackupOptionsOpen = () => {
    setBackupOptionsVisible(true);
    console.log('💾 Backup options opened');
  };
  
  const handleBackupOptionsClose = () => {
    setBackupOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('💾 Backup options closed, returning to options menu');
  };
  
  const handleExportOptionsOpen = () => {
    setExportOptionsVisible(true);
    console.log('📤 Export options opened');
  };
  
  const handleExportOptionsClose = () => {
    setExportOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('📤 Export options closed, returning to options menu');
  };
  
  const handleImportOptionsOpen = () => {
    setImportOptionsVisible(true);
    console.log('📥 Import options opened');
  };
  
  const handleImportOptionsClose = () => {
    setImportOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('📥 Import options closed, returning to options menu');
  };

  // Repeatable Options handlers
  const handleRepeatativeOptionsOpen = () => {
    setRepeatativeOptionsVisible(true);
    console.log('🔄 Repeatable options opened');
  };
  
  const handleRepeatativeOptionsClose = () => {
    setRepeatativeOptionsVisible(false);
    setOptionsMenuVisible(true);
    console.log('🔄 Repeatable options closed, returning to options menu');
  };

  // Monthly Overview Options handlers
  const handleStatisticsMenuOpen = () => {
    setStatisticsMenuVisible(true);
    console.log('📊 Monthly overview options opened');
  };
  
  const handleStatisticsMenuClose = () => {
    setStatisticsMenuVisible(false);
    setOptionsMenuVisible(true);
    console.log('📊 Monthly overview options closed, returning to options menu');
  };
  
  
  // Bottom navigation handler
  const handleNavPress = (navItem) => {
    console.log('🏠 Navigation item pressed:', navItem);
    
    if (navItem === 'options' || navItem === 'more' || navItem === 'settings') {
      // Toggle options menu
      if (optionsMenuVisible) {
        setOptionsMenuVisible(false);
        setActiveNavItem('main');
      } else {
        setActiveNavItem('settings');
        setOptionsMenuVisible(true);
      }
      setStage2Visible(false); // Close Stage2 when navigating
    } else if (navItem === 'home') {
      setActiveNavItem('main');
      setOptionsMenuVisible(false);
      setFastInfoOptionsVisible(false);
      setStage2Visible(false); // Close Stage2 when navigating
    } else if (navItem === 'income' || navItem === 'expense') {
      setActiveNavItem(navItem);
      setOptionsMenuVisible(false);
      setFastInfoOptionsVisible(false);
      setStage2Visible(false); // Close Stage2 when navigating
    } else if (navItem === 'notifications') {
      setActiveNavItem('notifications'); // Set main area to notifications
      setOptionsMenuVisible(false);
      setFastInfoOptionsVisible(false);
      setStage2Visible(false); // Close Stage2 when navigating
      console.log('📬 Notification area activated');
    }
  };
  
  const handleFabClick = () => {
    const menuWillBeVisible = !fabMenuVisible;
    
    // If opening FAB menu, close other menus for coordinated menu switching
    if (menuWillBeVisible) {
      const wasOtherMenuOpen = categoryMenuVisible || calendarMenuVisible;
      
      // Close CategoryMenu if it's open
      if (categoryMenuVisible) {
        console.log('🔄 FAB opening - closing CategoryMenu for coordinated switching');
        setCategoryMenuVisible(false);
      }
      // Close CalendarMenu if it's open
      if (calendarMenuVisible) {
        console.log('🔄 FAB opening - closing CalendarMenu for coordinated switching');
        setCalendarMenuVisible(false);
      }
      
      // Only reset selected category if it's null (fresh session), preserve it if category was already selected
      if (selectedCategory === null) {
        // This is a fresh transaction form opening
        console.log('🔄 Fresh transaction form opening - selectedCategory remains null');
      } else {
        // Category was already selected, preserve it
        console.log('🔄 Reopening transaction form with existing selectedCategory:', selectedCategory?.name);
      }
      
      // If another menu was open, delay FAB menu opening slightly for proper animation timing
      if (wasOtherMenuOpen) {
        console.log('🎭 Another menu was open - delaying FAB menu opening for proper animation');
        setTimeout(() => {
          setFabMenuVisible(true);
          console.log('🎭 FAB menu opened with delay for animation');
        }, 50); // Small delay for coordinated animation
      } else {
        setFabMenuVisible(true);
        console.log('FAB clicked! Menu visible:', true);
      }
      
      // Note: getCurrentStage() and collapseToStage1() methods not implemented in BackHeaderStage0
      // TODO: Add these methods to BackHeaderStage0 if stage management is needed
      console.log('FAB opened: Header stage management skipped (methods not implemented)');
    } else {
      // Closing FAB menu - no delay needed
      setFabMenuVisible(false);
      console.log('FAB clicked! Menu visible:', false);
    }
  };
  
  // Handler for FAB category selection
  const handleFabCategoryPress = () => {
    console.log('🎯 FAB category pressed - opening CategoryMenu');
    
    // Set context based on which menu is currently visible
    if (repeatativeOptionsVisible) {
      console.log('🔄 Called from Repeatable Options Menu - setting context to repeatable');
      setCategoryMenuContext('repeatable');
    } else {
      console.log('🔄 Called from FAB Menu - setting context to fab');
      setCategoryMenuContext('fab');
      // Don't hide FAB menu to preserve form state
      // setFabMenuVisible(false); // REMOVED: This caused form reset
    }
    
    setCategoryMenuVisible(true);
  };
  
  const handleAddNewCategoryPress = () => {
    // Don't close category menu - keep it underneath
    setAddNewCategoryMenuVisible(true);
  };
  
  // Stage management handlers
  const handleArrowTap = () => {
    console.log('🎯 SummaryPill arrow tapped - opening Stage1');
    setStage1Visible(true);
  };
  
  const handleStageTransition = () => {
    console.log('🎯 Stage transition requested');
    if (stage2Visible) {
      // Close Stage2, return to Stage1
      setStage2Visible(false);
    } else {
      // Close Stage1, return to Stage0
      setStage1Visible(false);
    }
  };
  
  const handleStage2Open = () => {
    console.log('🎯 Opening Stage2');
    setStage2Visible(true);
  };
  
  const handleCloseToStage0 = () => {
    console.log('🎯 Closing both stages to Stage0');
    setStage1Visible(false);
    setStage2Visible(false);
  };
  
  
  // handleDeleteCategory has full implementation below - removed stub
  
  // handleEditCategory has full implementation below - removed stub
  
  // handleCategoryCardPress has full implementation below - removed stub
  
  const handleAddNewCategoryClose = () => {
    setAddNewCategoryMenuVisible(false);
    setEditingCategory(null); // Clear editing state
    // Return to category menu when cancel is pressed
    setCategoryMenuVisible(true);
  };

  // FAB confirm handler for category menus
  const handleCategoryConfirm = () => {
    console.log('✅ FAB category confirm clicked');
    if (addNewCategoryMenuVisible) {
      console.log('✅ Triggering AddNewCategory save via FAB');
      console.log('🔍 AddNewCategoryMenu ref current:', addNewCategoryMenuRef.current);
      console.log('🔍 Save method available:', addNewCategoryMenuRef.current?.save);
      // Trigger the save function of AddNewCategoryMenu via ref
      if (addNewCategoryMenuRef.current && addNewCategoryMenuRef.current.save) {
        console.log('💾 Calling save method via ref...');
        addNewCategoryMenuRef.current.save();
      } else {
        console.error('❌ AddNewCategoryMenu ref or save method not available');
        setAddNewCategoryMenuVisible(false); // Fallback - just close menu
      }
    } else if (modifyCategoryMenuVisible) {
      console.log('✅ Triggering ModifyCategory save via FAB');
      // Trigger the save function of ModifyCategoryMenu via ref
      if (modifyCategoryMenuRef.current && modifyCategoryMenuRef.current.save) {
        modifyCategoryMenuRef.current.save();
      } else {
        console.error('❌ ModifyCategoryMenu ref or save method not available');
        setModifyCategoryMenuVisible(false); // Fallback - just close menu
      }
    }
  };

  const handleIconLongPress = (slotNumber, iconId) => {
    console.log('🖱️ Icon long press - Slot:', slotNumber, 'IconId:', iconId);
    setSelectedIconSlot(slotNumber);
    setIconManagementMenuVisible(true);
  };

  const handleIconManagementMenuClose = () => {
    setIconManagementMenuVisible(false);
    setSelectedIconSlot(null);
  };

  const handleIconSelectForSlot = (iconId, slotNumber) => {
    console.log('✅ Icon selected for slot - IconId:', iconId, 'Slot:', slotNumber);
    
    // Update the slot configuration using SlotManager
    const defaultColorSlot = 4; // Default green color (same as default in SlotManager)
    const success = SlotManager.updateSlot(slotNumber, iconId, defaultColorSlot);
    
    if (success) {
      console.log('🎯 Slot updated successfully:', slotNumber, 'icon:', iconId, 'colorSlot:', defaultColorSlot);
      // Trigger re-render of components that use slots
      setSlotRefreshTrigger(prev => prev + 1);
    } else {
      console.error('❌ Failed to update slot:', slotNumber);
    }
    
    // Close the icon picker menu
    setIconManagementMenuVisible(false);
    setSelectedIconSlot(null);
    console.log('🎯 Icon assignment completed for slot', slotNumber, 'with icon', iconId);
  };
  
  // These handlers have full implementations below - removed simple stubs

  const handleCategoryPress = () => {
    console.log('🎯 handleCategoryPress called - current categoryMenuVisible:', categoryMenuVisible);
    console.log('🎯 addNewCategoryMenuVisible:', addNewCategoryMenuVisible, 'modifyCategoryMenuVisible:', modifyCategoryMenuVisible);
    
    // Don't allow toggling off if addNew or modify menus are open
    if (categoryMenuVisible && (addNewCategoryMenuVisible || modifyCategoryMenuVisible)) {
      console.log('🎯 Blocking category menu toggle - edit menus are open');
      return; // Block closing the category menu
    }
    
    const menuWillBeVisible = !categoryMenuVisible;
    
    // If opening CategoryMenu, close other menus for coordinated switching
    if (menuWillBeVisible) {
      if (fabMenuVisible) {
        console.log('🔄 CategoryMenu opening - closing FAB menu for coordinated switching');
        setFabMenuVisible(false);
      }
      if (calendarMenuVisible) {
        console.log('🔄 CategoryMenu opening - closing CalendarMenu for coordinated switching');
        setCalendarMenuVisible(false);
      }
    }
    
    setCategoryMenuContext('main'); // Context: main screen filtering
    console.log('🎯 Setting categoryMenuVisible to:', menuWillBeVisible);
    setCategoryMenuVisible(menuWillBeVisible);
  };

  const toggleCalendarPanel = () => {
    console.log('🗓️ toggleCalendarPanel called! Current state:', calendarMenuVisible);
    const newState = !calendarMenuVisible;
    
    // If opening CalendarMenu, close other menus for coordinated switching
    if (newState) {
      if (fabMenuVisible) {
        console.log('🔄 CalendarMenu opening - closing FAB menu for coordinated switching');
        setFabMenuVisible(false);
      }
      if (categoryMenuVisible) {
        console.log('🔄 CalendarMenu opening - closing CategoryMenu for coordinated switching');
        setCategoryMenuVisible(false);
      }
    }
    
    setCalendarMenuVisible(newState);
    console.log('🗓️ Calendar menu toggled to:', newState);
    console.log('🗓️ State should be:', newState ? 'VISIBLE' : 'HIDDEN');
  };


  const handleFabSave = () => {
    console.log('🎭 FAB save clicked, form save function:', transactionFormSave);
    console.log('🎭 FAB save - transactionFormSave type:', typeof transactionFormSave);
    console.log('🎭 FAB save - fabMenuVisible:', fabMenuVisible);
    if (transactionFormSave) {
      console.log('🎭 Calling transactionFormSave...');
      transactionFormSave();
      console.log('🎭 transactionFormSave called successfully');
    } else {
      console.warn('⚠️ Transaction form save function not available');
    }
  };


  // AddNewTransaction Menu handlers



  const handleTransactionFormResetComplete = () => {
    console.log('✅ Transaction form reset completed');
    setTransactionFormResetTrigger(false);
  };

  // Duplicate handlers removed - already defined above

  const handleAddNewCategorySave = async (categoryData) => {
    try {
      // Convert to slot-based format before saving
      const slotBasedData = {
        name: categoryData.name,
        type: categoryData.type,
        colorSlot: categoryData.colorSlot !== null && categoryData.colorSlot !== undefined ? categoryData.colorSlot : 4, // default green
        iconSlot: categoryData.iconSlot !== null && categoryData.iconSlot !== undefined ? categoryData.iconSlot : 0 // default icon slot 0
      };
      
      if (editingCategory) {
        // UPDATE existing category
        console.log('💾 Updating category:', editingCategory.id, slotBasedData);
        
        // Update category on backend using transactionCategoryID
        const updatedCategory = await NewApiService.updateTransactionCategory(editingCategory.transactionCategoryID || editingCategory.id, slotBasedData);
        
        // Update local categories state
        setCategories(prevCategories => 
          prevCategories.map(cat => 
            cat.id === editingCategory.id ? { ...cat, ...slotBasedData, id: cat.id, transactionCategoryID: cat.transactionCategoryID } : cat
          )
        );
        
        showNotification('Kategória sikeresen módosítva', 'success');
      } else {
        // CREATE new category
        console.log('💾 Saving new category:', slotBasedData);
        
        // Save category to backend using NewApiService
        const newCategory = await NewApiService.addTransactionCategory(slotBasedData);
        
        // Format for local state
        const formattedCategory = {
          id: newCategory.transactionCategoryID,
          name: newCategory.name,
          type: newCategory.type === 'kiadás' ? 'expense' : 'income',
          colorSlot: newCategory.colorSlot || slotBasedData.colorSlot,
          iconSlot: newCategory.iconSlot || slotBasedData.iconSlot,
          transactionCategoryID: newCategory.transactionCategoryID
        };
        
        // Update local categories state
        setCategories(prevCategories => {
          const updatedCategories = [...prevCategories, formattedCategory];
          console.log('✅ Category added to local state:', formattedCategory.name);
          return updatedCategories;
        });
        
        showNotification('Kategória sikeresen létrehozva', 'success');
      }
      
      // Close add new category menu and FAB menu
      setAddNewCategoryMenuVisible(false);
      setFabMenuVisible(false); // Close FAB menu to allow FAB animation back to plus
      setEditingCategory(null); // Clear editing state
      
      // Return to category menu to show the updated/new category
      setCategoryMenuVisible(true);
      
      console.log('✅ Category saved successfully');
    } catch (error) {
      console.error('❌ Failed to save category:', error);
      showNotification('Hiba a kategória mentésekor', 'error');
    }
  };

  // Category editing handler
  const handleEditCategory = (category) => {
    console.log('✏️ Editing category:', category.name);
    setEditingCategory(category);
    // Don't close category menu - keep it open in background
    // setCategoryMenuVisible(false); // Hide category menu
    setModifyCategoryMenuVisible(true); // Show modify menu
  };

  // Handle closing modify category menu
  const handleModifyCategoryClose = () => {
    setModifyCategoryMenuVisible(false);
    setEditingCategory(null); // Clear editing state
    // Don't re-open category menu - it's already open in background
    // setCategoryMenuVisible(true);
  };

  // Handle saving modified category
  const handleSaveEditCategory = async (categoryData) => {
    try {
      console.log('💾 Updating category:', editingCategory.id, categoryData);
      
      // Convert to slot-based format
      const slotBasedData = {
        name: categoryData.name,
        colorSlot: categoryData.colorSlot !== null && categoryData.colorSlot !== undefined ? categoryData.colorSlot : 4, // default green
        iconSlot: categoryData.iconSlot !== null && categoryData.iconSlot !== undefined ? categoryData.iconSlot : null // no icon by default
      };
      
      console.log('📤 Sending slot-based category update:', slotBasedData);
      
      const updatedCategory = await NewApiService.updateTransactionCategory(editingCategory.transactionCategoryID || editingCategory.id, slotBasedData);
      
      console.log('📥 Received updated category:', updatedCategory);
      
      // Update local categories state
      setCategories(prevCategories => 
        prevCategories.map(cat => 
          cat.id === editingCategory.id 
            ? { 
                ...cat, 
                name: updatedCategory.name || slotBasedData.name,
                colorSlot: updatedCategory.colorSlot || slotBasedData.colorSlot, 
                iconSlot: updatedCategory.iconSlot || slotBasedData.iconSlot,
                // Clear old icon path when iconSlot is updated
                icon: (updatedCategory.iconSlot !== null && updatedCategory.iconSlot !== undefined) ? null : cat.icon
              }
            : cat
        )
      );
      
      showNotification('Kategória sikeresen módosítva', 'success');
      
      // Force category refresh trigger
      setCategoryRefreshTrigger(prev => prev + 1);
      
      // Close modify menu and clear editing state
      setModifyCategoryMenuVisible(false);
      setEditingCategory(null);
      
      // Don't re-open category menu - it's already open in background
      // setCategoryMenuVisible(true);
      
      console.log('✅ Category updated successfully');
    } catch (error) {
      console.error('❌ Failed to update category:', error);
      showNotification('Hiba a kategória mentésekor', 'error');
    }
  };

  // Handle deleting category
  const handleDeleteCategory = async (categoryId) => {
    try {
      console.log('🗑️ Deleting category:', categoryId);
      
      // Delete category on backend
      await NewApiService.deleteTransactionCategory(categoryId);
      
      // Update local categories state
      setCategories(prevCategories => 
        prevCategories.filter(cat => cat.id !== categoryId)
      );
      
      showNotification('Kategória sikeresen törölve', 'success');
      console.log('✅ Category deleted successfully');
    } catch (error) {
      console.error('❌ Failed to delete category:', error);
      showNotification('Hiba a kategória törlésekor', 'error');
    }
  };

  // Handle category card press (for filtering or FAB selection)
  const handleCategoryCardPress = (category) => {
    if (categoryMenuContext === 'main') {
      setCategoryFilter(category);
      setCategoryMenuVisible(false);
    } else if (categoryMenuContext === 'fab') {
      setSelectedCategory(category);
      setCategoryMenuVisible(false);
      // Keep FAB menu visible and bring it to front
      setFabMenuVisible(true);
    }
  };


  // Handle category menu close (consolidated function)
  const handleCategoryMenuClose = () => {
    console.log('🏷️ Closing category menu, current context:', categoryMenuContext);
    
    // Don't allow closing if addNew or modify menus are open
    if (addNewCategoryMenuVisible || modifyCategoryMenuVisible) {
      return; // Block closing the category menu
    }
    
    setCategoryMenuVisible(false);
    // Only reset context after a delay to ensure proper z-index behavior
    setTimeout(() => {
      setCategoryMenuContext('main');
    }, 100);
  };

  // Handle category selection (consolidated function)
  const handleCategorySelection = (category) => {
    console.log('🏷️ Category selected:', category.name, 'Context:', categoryMenuContext);
    
    if (categoryMenuContext === 'main') {
      setCategoryFilter(category);
      setCategoryMenuVisible(false);
      setCategoryMenuContext('main');
    } else if (categoryMenuContext === 'fab') {
      setSelectedCategory(category);
      setCategoryMenuVisible(false);
      // Keep FAB menu visible and bring it to front
      setFabMenuVisible(true);
      setCategoryMenuContext('main');
    } else if (categoryMenuContext === 'repeatable') {
      setSelectedCategory(category);
      setCategoryMenuVisible(false);
      // Keep repeatable options menu visible
      setRepeatativeOptionsVisible(true);
      // Delay context reset to maintain z-index during transition
      setTimeout(() => {
        setCategoryMenuContext('main');
      }, 100);
    }
  };





  const clearFilter = () => {
    setSearchQuery('');
    setCategoryFilter(null);
  };

  const handleCalendarMenuClose = () => {
    setCalendarMenuVisible(false);
  };

  const handleCalendarDateSelect = (date) => {
    setSelectedDate(date);
    setCalendarMenuVisible(false);
  };

  const handleMonthSelect = (year, month) => {
    setSelectedMonth({ year, month });
    setCalendarMenuVisible(false);
  };


  // Swipe gesture handlers for month navigation
  const handleSwipeLeft = () => {
    // Jump one month forward
    const currentYear = selectedMonth.year;
    const currentMonth = selectedMonth.month;
    
    if (currentMonth === 11) { // December
      setSelectedMonth({ year: currentYear + 1, month: 0 }); // January next year
    } else {
      setSelectedMonth({ year: currentYear, month: currentMonth + 1 });
    }
    console.log('📅 Swipe left: Next month');
  };

  const handleSwipeRight = () => {
    // Jump one month back
    const currentYear = selectedMonth.year;
    const currentMonth = selectedMonth.month;
    
    if (currentMonth === 0) { // January
      setSelectedMonth({ year: currentYear - 1, month: 11 }); // December previous year
    } else {
      setSelectedMonth({ year: currentYear, month: currentMonth - 1 });
    }
    console.log('📅 Swipe right: Previous month');
  };

  // PanResponder for swipe gestures (horizontal for months only)
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => false, // Don't capture initial touch
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only capture horizontal swipes for month navigation
      return Math.abs(gestureState.dx) > 40 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
    },
    
    onPanResponderGrant: () => {
      // Gesture started
    },
    
    onPanResponderMove: (event, gestureState) => {
      // Track movement
    },
    
    onPanResponderRelease: (event, gestureState) => {
      const { dx, vx } = gestureState;
      
      // Handle horizontal swipe - month navigation only
      if (Math.abs(dx) > 50 && Math.abs(vx) > 0.5) {
        if (dx > 0) {
          handleSwipeRight(); // Previous month
        } else {
          handleSwipeLeft(); // Next month
        }
      }
    },
  });

  // PanResponder specifically for Stage2 swipe-down detection
  // IMPORTANT: Lower priority than backheader-stage1.js stretch handler (zIndex: 150)
  const stage2PanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => false, // Let stretch handler take priority
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only capture if it's a strong downward swipe for closing (> 30px)
      // Let smaller movements be handled by stretch animation in backheader-stage1.js
      const isStrongDownSwipe = gestureState.dy > 30;
      console.log('📊 Stage2 movement detected:', { dy: gestureState.dy, dx: gestureState.dx, isStrongDownSwipe, willCapture: isStrongDownSwipe });
      return isStrongDownSwipe;
    },
    
    onPanResponderGrant: () => {
      console.log('📊 Stage2 gesture started');
    },
    
    onPanResponderMove: (event, gestureState) => {
      // Update animation to follow finger movement (only downward)
      if (gestureState.dy > 0) {
        // Limit movement to reasonable range (0-100px)
        const clampedDy = Math.max(0, Math.min(100, gestureState.dy));
        stage2SwipeAnimation.setValue(clampedDy);
      }
    },
    
    onPanResponderRelease: (event, gestureState) => {
      const { dy } = gestureState;
      
      if (dy > 50) {
        // Strong downward swipe - close entire stage system (Stage2 → Stage0)
        console.log('📊 Stage2 strong swipe down - closing to Stage0');
        // Animate out before closing
        Animated.timing(stage2SwipeAnimation, {
          toValue: 200,
          duration: 200,
          useNativeDriver: false,
        }).start(() => {
          // Reset animation and close both stages
          stage2SwipeAnimation.setValue(0);
          handleStage2Close();
          setTimeout(() => {
            handleStage1Close();
          }, 50);
        });
      } else if (Math.abs(dy) < 5 && Math.abs(gestureState.dx) < 5) {
        // Minimal movement - treat as tap, do nothing (let arrow button handle taps)
        console.log('📊 Stage2 tap detected - letting arrow button handle');
        // Reset animation
        Animated.spring(stage2SwipeAnimation, {
          toValue: 0,
          useNativeDriver: false,
        }).start();
      } else {
        // Not enough movement to close - spring back
        console.log('📊 Stage2 insufficient swipe - returning to position');
        Animated.spring(stage2SwipeAnimation, {
          toValue: 0,
          useNativeDriver: false,
        }).start();
      }
    },
  });

  // Function to show notification
  const showNotification = (message, type = 'success') => {
    setNotificationMessage(message);
    setNotificationType(type);
    setNotificationVisible(true);
    
    // Auto-hide notification after 3 seconds
    setTimeout(() => {
      setNotificationVisible(false);
    }, 3000);
  };

  const handleAddTransaction = async (transactionData) => {
    try {
      console.log('💾 Saving new transaction:', transactionData);
      
      // Save transaction to backend (with proper field transformation)
      await NewApiService.addTransaction(transactionData);
      
      // Refresh transactions list to include the new transaction
      const updatedTransactions = await NewApiService.getAllTransactionLogs();
      setTransactions(updatedTransactions);
      
      // CRITICAL FIX: Also update the transactionsCache that TransactionManager uses
      const sortedTransactions = updatedTransactions.sort((a, b) => b.id - a.id);
      setTransactionsCache(sortedTransactions);
      console.log('🔄 Updated both transactions and transactionsCache:', sortedTransactions.length, 'transactions');
      
      // CRITICAL FIX: Trigger TransactionManager refresh to show new transaction immediately
      setRefreshTransactionsTrigger(prev => prev + 1);
      console.log('🔄 Triggered TransactionManager refresh');
      
      // Close the menu and clear selected category
      setFabMenuVisible(false);
      setSelectedCategory(null);
      
      // Show success notification
      showNotification('Sikeres mentés', 'success');
      
      console.log('✅ Transaction saved successfully');
    } catch (error) {
      console.error('❌ Failed to save transaction:', error);
      
      // Show error notification
      showNotification('Hiba a mentés során', 'error');
    }
  };

  const handleMenuCancel = () => {
    setFabMenuVisible(false);
    setSelectedCategory(null);
    // Show cancelled notification
    showNotification('Cancelled', 'cancelled');
  };


  // Stage handlers
  const handleStage1Close = () => {
    console.log('🔼 Stage1 close - Returning to Stage0');
    // Reset all animations before closing
    stage2SwipeAnimation.setValue(0);
    // Close stages
    setStage2Visible(false); // Ensure Stage2 is also closed
    setStage1Visible(false);
  };

  const handleStage2Close = () => {
    console.log('🔽 Stage2 close - Returning to Stage1');
    setStage2Visible(false);
  };





  const handleUpdateFastInfo = async (newConfig) => {
    console.log('Updating FastInfo config:', newConfig);
    setFastInfoConfig(newConfig);
    
    try {
      // Save to backend
      const response = await fetch('http://localhost:3001/fastinfo', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ config: newConfig }),
      });
      
      if (response.ok) {
        console.log('✅ FastInfo config saved to backend successfully');
        showNotification('FastInfo beállítások mentve', 'success');
      } else {
        console.error('❌ Failed to save FastInfo config to backend');
        showNotification('Hiba a FastInfo beállítások mentése során', 'error');
      }
    } catch (error) {
      console.error('❌ Error saving FastInfo config to backend:', error);
      showNotification('Hiba a FastInfo beállítások mentése során', 'error');
    }
  };

  // Arrow button handlers
  const handleArrowPullDown = () => {
    console.log('🔽 Arrow pull down - Opening FastInfo options menu');
    setFastInfoOptionsVisible(true);
  };




  const handleToggleBalance = () => {
    setBalanceHidden(!balanceHidden);
    console.log('💰 Balance visibility toggled');
  };

  // TransactionLogBox navigation handlers
  const handleTransactionLogNext = () => {
    if (currentTransactionIndex < logboxTransactions.length - 1) {
      setCurrentTransactionIndex(currentTransactionIndex + 1);
      console.log('💰 TransactionLog: Next transaction ->', currentTransactionIndex + 1);
    }
  };

  const handleTransactionLogPrevious = () => {
    if (currentTransactionIndex > 0) {
      setCurrentTransactionIndex(currentTransactionIndex - 1);
      console.log('💰 TransactionLog: Previous transaction ->', currentTransactionIndex - 1);
    }
  };

  const handleTransactionLogClose = () => {
    setTransactionLogVisible(false);
    console.log('💰 TransactionLog: Closed');
  };

  // Global category name update handler
  const handleCategoryNameChange = (oldName, newName) => {
    setSampleTransactions(prevTransactions => 
      prevTransactions.map(transaction => 
        transaction.categoryName === oldName 
          ? { ...transaction, categoryName: newName }
          : transaction
      )
    );
    console.log('💰 Global category update:', oldName, '->', newName);
  };

  // Global merchant name update handler
  const handleMerchantNameChange = (oldMerchantName, newMerchantName) => {
    setSampleTransactions(prevTransactions => 
      prevTransactions.map(transaction => 
        transaction.merchantName === oldMerchantName 
          ? { ...transaction, merchantName: newMerchantName }
          : transaction
      )
    );
    console.log('💰 Global merchant update:', oldMerchantName, '->', newMerchantName);
  };

  // Handle category icon press from TransactionLogBox
  const handleTransactionCategoryIconPress = (merchantName) => {
    console.log('💰 TransactionLogBox category icon pressed for merchant:', merchantName);
    setEditingTransactionCategory(merchantName);
    setCategoryMenuContext('logbox'); // New context for logbox category editing
    setCategoryMenuVisible(true);
  };

  // TransactionManager refresh callback
  const [refreshTransactionsTrigger, setRefreshTransactionsTrigger] = useState(0);
  
  // Cache management states
  const [transactionsCache, setTransactionsCache] = useState([]);
  const [categoriesCache, setCategoriesCache] = useState({});
  const [lastDataLoad, setLastDataLoad] = useState(null);
  const [dataLoading, setDataLoading] = useState(false);
  
  // Smart data loading with cache
  const loadAppData = async (forceReload = false) => {
    const now = new Date().getTime();
    const cacheAge = lastDataLoad ? now - lastDataLoad : Infinity;
    const CACHE_DURATION = 30000; // 30 seconds cache
    
    // Skip reload if cache is fresh and not forcing reload
    if (!forceReload && cacheAge < CACHE_DURATION && transactionsCache.length > 0) {
      console.log('📦 Using cached data (age: ' + Math.round(cacheAge/1000) + 's)');
      return { 
        transactions: transactionsCache, 
        categories: categoriesCache 
      };
    }
    
    if (dataLoading) {
      console.log('⏳ Data loading already in progress, skipping...');
      return { 
        transactions: transactionsCache, 
        categories: categoriesCache 
      };
    }
    
    try {
      setDataLoading(true);
      console.log('🔄 Loading fresh data from backend...');

      // Load categories first
      const categoriesData = await NewApiService.getAllTransactionCategories();
      const categoriesMap = {};
      categoriesData.forEach(cat => {
        categoriesMap[cat.transactionCategoryID] = cat;
      });
      
      // Load transactions
      const transactionsData = await NewApiService.getAllTransactionLogs();
      const sortedTransactions = transactionsData.sort((a, b) => b.id - a.id);
      
      // Update cache
      setTransactionsCache(sortedTransactions);
      setCategoriesCache(categoriesMap);
      setLastDataLoad(now);
      
      console.log('✅ Data loaded and cached:', sortedTransactions.length, 'transactions,', Object.keys(categoriesMap).length, 'categories');
      
      return { 
        transactions: sortedTransactions, 
        categories: categoriesMap 
      };
      
    } catch (error) {
      console.error('❌ Failed to load app data:', error);
      // Return cached data on error
      return { 
        transactions: transactionsCache, 
        categories: categoriesCache 
      };
    } finally {
      setDataLoading(false);
    }
  };

  const refreshTransactions = async () => {
    console.log('💰 Triggering transaction refresh');
    const freshData = await loadAppData(true); // Force reload
    
    // CRITICAL FIX: Update main transactions state for filteredTransactions
    if (freshData && freshData.transactions) {
      console.log('🔄 Updating main transactions state:', freshData.transactions.length);
      setTransactions(freshData.transactions);
    }
    
    setRefreshTransactionsTrigger(prev => prev + 1);
  };

  // Handle full category change (icon, color, name) from category selection
  const handleTransactionCategoryChange = async (merchantName, newCategory) => {
    console.log('💰 Starting category change for merchant:', merchantName, '->', newCategory);
    
    try {
      // SAME MERCHANT RULE: Get all transactions to update all with same merchant name
      const allTransactions = await NewApiService.getAllTransactionLogs();
      const transactionsToUpdate = allTransactions.filter(transaction => {
        const displayName = transaction.userAssignedName || transaction.merchant;
        return displayName === merchantName;
      });
      
      console.log(`💰 Found ${transactionsToUpdate.length} transactions for merchant "${merchantName}" to update`);
      if (transactionsToUpdate.length > 0) {
        console.log('💰 Sample transaction object:', transactionsToUpdate[0]);
        console.log('💰 Transaction keys:', Object.keys(transactionsToUpdate[0]));
      }
      
      // Update each transaction with the new category
      const updatePromises = transactionsToUpdate.map(async (transaction) => {
        try {
          const updatedData = {
            ...transaction,
            transactionCategoryID: newCategory.transactionCategoryID || newCategory.id
          };
          await NewApiService.updateTransactionLog(transaction.id, updatedData);
          console.log(`💰 Updated transaction ID:${transaction.id} to category:${newCategory.name}`);
        } catch (error) {
          console.error(`💰 Failed to update transaction ID:${transaction.id}:`, error);
        }
      });
      
      // Wait for all updates to complete
      await Promise.all(updatePromises);
      
      // Update sample transactions for immediate UI feedback (if used)
      setSampleTransactions(prevTransactions => {
        const updatedTransactions = prevTransactions.map(transaction => 
          transaction.merchantName === merchantName 
            ? { 
                ...transaction, 
                categoryName: newCategory.name,
                categoryIcon: newCategory.icon,
                categoryColor: newCategory.backgroundColor || newCategory.color // Handle both property names
              }
            : transaction
        );
        console.log('💰 Updated sample transactions for merchant:', merchantName, updatedTransactions);
        return updatedTransactions;
      });
      
      // CRITICAL FIX: Refresh categories to update colors and icons in UI
      try {
        console.log('🔄 Refreshing categories after category change...');
        const categoriesData = await NewApiService.getAllTransactionCategories();
        const formattedCategories = categoriesData.map(cat => {
          // Check if category already has slot-based format
          if (cat.colorSlot !== undefined || cat.iconSlot !== undefined) {
            return {
              id: cat.transactionCategoryID,
              name: cat.name,
              type: cat.type === 'kiadás' ? 'expense' : 'income',
              colorSlot: cat.colorSlot || 4, // default green
              iconSlot: cat.iconSlot || null, // no icon by default
              transactionCategoryID: cat.transactionCategoryID
            };
          } else {
            // Convert old format to slot-based with simple logic
            return {
              id: cat.transactionCategoryID,
              name: cat.name,
              type: cat.type === 'kiadás' ? 'expense' : 'income',
              colorSlot: 4, // default green slot
              iconSlot: null, // no icon by default
              transactionCategoryID: cat.transactionCategoryID,
              transactions: cat.transactions || 0
            };
          }
        });
        setCategories(formattedCategories);
        console.log('✅ Categories refreshed:', formattedCategories.length);
      } catch (error) {
        console.error('❌ Failed to refresh categories:', error);
      }

      // Trigger TransactionManager to reload data from backend
      refreshTransactions();
      
      console.log(`💰 Global category update completed for all ${transactionsToUpdate.length} "${merchantName}" transactions`);
      showNotification(`${transactionsToUpdate.length} tranzakció kategóriája frissítve`, 'success');
    } catch (error) {
      console.error('💰 Error updating category:', error);
      showNotification('Hiba a kategória frissítésekor', 'error');
    }
    
    // Close category menu and reset editing state
    setCategoryMenuVisible(false);
    setEditingTransactionCategory(null);
    setCategoryMenuContext('main');
    setLogboxTransactionType(null); // Clear the transaction type override
  };

  // Handle category icon press from TransactionLogBox
  const handleLogBoxCategoryIconPress = (merchantName, transactionType) => {
    console.log('🏷️ LogBox category icon pressed for merchant:', merchantName, 'type:', transactionType);
    setEditingTransactionCategory(merchantName);
    setCategoryMenuContext('logbox');
    
    // Set the transaction type override for CategoryMenu filtering
    if (transactionType === 'income' || transactionType === 'expense') {
      setLogboxTransactionType(transactionType);
    }
    
    setCategoryMenuVisible(true);
  };


  // Guidelines configuration
  const STATUS_BAR_HEIGHT = 0;
  const Z_INDEX_GUIDELINE = 9999999;
  const LINE_THICKNESS = 1;
  const LINE_COLOR = 'transparent';

  const HORIZONTAL_GUIDES = {
    statusBarEnd: STATUS_BAR_HEIGHT,
    line1: 204, // Absolute position from top: 204px
    line5: screenHeight - 80, // Absolute position from top: screenHeight - 80
    screenBottom: screenHeight,
    leftMargin: 20,
    rightMargin: screenWidth - 20,
    fabLine: screenHeight - 100, // Absolute position from top: screenHeight - 100
  };

  // Line component
  const Line = ({ top, left, right, height, width, name, bottom }) => (
    <>
      <View style={{
        position: 'absolute',
        top: top,
        left: left,
        right: right,
        height: height,
        width: width,
        backgroundColor: LINE_COLOR,
        zIndex: Z_INDEX_GUIDELINE,
        bottom: bottom,
      }} />
      <Text style={{
        position: 'absolute',
        top: top + 2,
        left: (left !== undefined ? left : 0) + 5,
        color: LINE_COLOR,
        fontSize: 10,
        zIndex: Z_INDEX_GUIDELINE + 1,
      }}>{name}</Text>
    </>
  );

  // Individual line components
  const Line1 = () => <Line top={HORIZONTAL_GUIDES.line1} left={0} right={0} height={LINE_THICKNESS} name="LINE1" />;
  const Line5 = () => <Line top={HORIZONTAL_GUIDES.line5} left={0} right={0} height={1} name="LINE5" />;
  const FabLine = () => <Line top={HORIZONTAL_GUIDES.fabLine} left={0} right={0} height={LINE_THICKNESS} name="FABLINE" />;
  const LeftMargin = () => <Line top={0} bottom={0} left={HORIZONTAL_GUIDES.leftMargin} width={LINE_THICKNESS} name="LEFT MARGIN" />;
  const RightMargin = () => <Line top={0} bottom={0} left={HORIZONTAL_GUIDES.rightMargin} width={LINE_THICKNESS} name="RIGHT MARGIN" />;

  // OLD filteredTransactions removed - using the one from line 378

  // Get components from cache - these never re-render after initialization
  // IMPORTANT: All hooks must be called before any conditional returns
  // Memoize callback functions to prevent recreation on every render
  const handleTransactionPillSwitch = useCallback((tab) => {
    console.log('🏷️ Transaction pill pressed:', tab);
    setActiveTransactionTab(tab);
    handleNavPress(tab === 'expense' ? 'main' : tab);
  }, []);

  // handleSearchQueryChange already defined at line 451 - removed duplicate

  // Duplicate filter handlers removed - already defined at lines 433-448

  // Duplicate getMerchantFilterCategory removed - already defined at line 417
  
  

  // Show loading screen while data is being fetched or components are pre-rendering
  if (loading || !preRenderComplete) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator size="large" color="#3b82f6" />
        <Text style={styles.loadingText}>
          {loading ? 'Loading data...' : 'Pre-rendering components...'}
        </Text>
      </View>
    );
  }

  // Show error screen if data loading failed
  if (error) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.errorText}>❌ {error}</Text>
        <Text style={styles.errorSubtext}>Please check if the backend server is running.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* StatusBar removed to prevent edge-to-edge warnings */}
      
      {/* Pills - LOWEST z-index, rendered FIRST */}
      <TransactionPills
        currentTab={activeTransactionTab}
        switchTab={handleTransactionPillSwitch}
        style={{
          position: 'absolute',
          top: 205,
          left: 0,
          right: 0,
          zIndex: 6500, // Above CategoryMenu (6000/9000) to remain interactive but below Stage0
        }}
      />
      
      <SearchPill
        searchQuery={searchQuery}
        setSearchQuery={handleSearchQueryChange}
        clearFilter={handleClearFilter}
        activeFilter={categoryFilter !== null || merchantFilter !== null || searchQuery !== ''}
        categoryFilter={categoryFilter}
        onClearCategoryFilter={handleClearCategoryFilter}
        merchantFilter={merchantFilter}
        merchantFilterCategory={getMerchantFilterCategory}
        onClearMerchantFilter={handleClearMerchantFilter}
        filteredTransactionsCount={filteredTransactions.length}
        categories={categories} // CRITICAL: Pass categories for real-time color updates
        placeholder="Keresés tranzakciók között..."
        style={{
          position: 'absolute',
          top: 366,
          left: 0,
          right: 0,
          zIndex: 1, // LOWEST z-index - below everything
        }}
      />

      <SummaryPill
        // Function A: Current month data
        title={timeLabels.monthly} // "Bevételek (Szeptember)" or "Élelmiszer (Szeptember)"
        value={
          activeTransactionTab === 'income' ? currentMonthSummary.incomeFormatted : 
          currentMonthSummary.expensesFormatted
        }
        subtitle={""} // Empty subtitle - all info is in title
        
        // Function B: Current year data
        titleYearly={timeLabels.yearly} // "Bevételek (2025)" or "Élelmiszer (2025)"
        valueYearly={
          activeTransactionTab === 'income' ? currentYearSummary.incomeFormatted : 
          currentYearSummary.expensesFormatted
        }
        subtitleYearly={""} // Empty subtitle - all info is in title
        
        // Function C: All-time data
        titleAllTime={timeLabels.allTime} // "Bevételek (Összesen)" or "Élelmiszer (Összesen)"
        valueAllTime={
          activeTransactionTab === 'income' ? allTimeSummary.incomeFormatted : 
          allTimeSummary.expensesFormatted
        }
        subtitleAllTime={""} // Empty subtitle - all info is in title
        
        monthName={timeLabels.monthly}
        variant={
          activeTransactionTab === 'income' ? 'income' : 'expense'
        }
        onPress={handleArrowTap}  // 🎯 3-WINDOW MODE: Open Stage1 with transaction logs
        style={{
          position: 'absolute',
          top: 286,
          left: 0,
          right: 0,
          zIndex: 1, // LOWEST z-index - below everything
        }}
      />
      



      
      <View style={styles.content}>
        {activeNavItem === 'stats' ? (
          <View style={styles.statsContainer}>
            {/* Stats content */}
          </View>
        ) : null}
      </View>

      {/* INDEPENDENT FLOATING TRANSACTION MANAGER - Always visible in main tab */}
      {activeNavItem !== 'stats' && activeNavItem !== 'notifications' && (
        <View style={{
          position: 'absolute',
          top: stage1Visible ? 415 : 414, // Stage1: 205+210, Stage0: 204+210
          left: 0,
          right: 0,
          bottom: 80, // Above bottom navigation
          zIndex: 1, // Low z-index, below header and menus
          backgroundColor: 'transparent',
        }}>
          <TransactionManager 
            activeTransactionTab={activeTransactionTab}
            onTransactionTabChange={setActiveTransactionTab}
            selectedMonth={selectedMonth}
            onMonthChange={(monthData) => {
              console.log('📅 Month changed:', monthData);
              setSelectedMonth(monthData);
            }}
            onCategoryIconPress={handleLogBoxCategoryIconPress}
            categories={categories}
            refreshTrigger={refreshTransactionsTrigger}
            // CRITICAL: Add transaction change callback to trigger budget bar updates
            onTransactionChange={refreshTransactions}
            // Pass cached data to avoid redundant API calls
            cachedTransactions={transactionsCache}
            cachedCategories={categoriesCache}
            loadAppData={loadAppData}
            dataLoading={dataLoading}
            // Filter support for fast filter functionality
            categoryFilter={categoryFilter}
            searchQuery={searchQuery}
            merchantFilter={merchantFilter}
            filteredTransactions={filteredTransactions} // CRITICAL: Pass pre-filtered transactions
            onMerchantFilter={(merchantName) => {
              setMerchantFilter(merchantName);
            }}
          />
        </View>
      )}

      {/* INDEPENDENT FLOATING NOTIFICATION MANAGER - Always visible in notifications tab */}
      {activeNavItem === 'notifications' && (
        <View style={{
          position: 'absolute',
          top: stage1Visible ? 415 : 414, // Stage1: 205+210, Stage0: 204+210 - Same as TransactionManager
          left: 0,
          right: 0,
          bottom: 80, // Above bottom navigation
          zIndex: 1, // Low z-index, below header and menus
          backgroundColor: 'transparent',
        }}>
          <NotificationManager 
            notifications={notifications}
            unreadCount={unreadNotificationCount}
            onMarkAsRead={async (notificationId) => {
              try {
                await NewApiService.markNotificationAsRead(notificationId);
                console.log('✅ Notification marked as read:', notificationId);
                
                // Update local state
                setNotifications(prevNotifications => 
                  prevNotifications.map(n => 
                    n.id === notificationId ? { ...n, isRead: true } : n
                  )
                );
                
                // Update unread count
                setUnreadNotificationCount(prev => Math.max(0, prev - 1));
              } catch (error) {
                console.error('❌ Failed to mark notification as read:', error);
              }
            }}
            onDeleteNotification={async (notificationId) => {
              try {
                await NewApiService.deleteNotification(notificationId);
                console.log('✅ Notification deleted:', notificationId);
                
                // Remove from local state
                setNotifications(prevNotifications => 
                  prevNotifications.filter(n => n.id !== notificationId)
                );
                
                // Update unread count if it was unread
                const notification = notifications.find(n => n.id === notificationId);
                if (notification && !notification.isRead) {
                  setUnreadNotificationCount(prev => Math.max(0, prev - 1));
                }
              } catch (error) {
                console.error('❌ Failed to delete notification:', error);
              }
            }}
            onClearAll={async () => {
              try {
                await NewApiService.clearAllNotifications();
                console.log('✅ All notifications cleared');
                
                // Clear local state
                setNotifications([]);
                setUnreadNotificationCount(0);
              } catch (error) {
                console.error('❌ Failed to clear all notifications:', error);
              }
            }}
            selectedMonth={selectedMonth}
            onMonthChange={(monthData) => {
              console.log('📅 Month changed in notifications:', monthData);
              setSelectedMonth(monthData);
            }}
            categories={categories}
            dataLoading={notificationLoading}
            themeSettings={{ cardColor: 'white' }} // Add theme settings
          />
        </View>
      )}
      
      {/* COMPONENT RENDERING ORDER (as requested by user):
          1. Calendar Menu (lowest z-index)
          2. Category Menu
          3. AddNewTransaction Menu
          4. Header Card
          5. Options Menus
          6. Bottom Navigation
          7. FAB (highest z-index)
      */}

      {/* MENUS - Render in correct order: LOW z-index menus FIRST */}


      {/* Calendar Menu - LAST so BottomNav and FAB can override it */}
      <CalendarMenu 
        visible={calendarMenuVisible}
        line2Position={286} // Same as SummaryPill top position
        line5Position={screenHeight - 80} // Same as line5 guideline
        onClose={handleCalendarMenuClose}
        onCancel={handleCalendarMenuClose}
        transactions={transactions}
        selectedDate={selectedDate}
        onSelectDate={handleCalendarDateSelect}
        onMonthSelect={handleMonthSelect}
      />


      {/* Options Menu and sub-menus - Higher z-index than header */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8000, pointerEvents: optionsMenuVisible ? 'auto' : 'none' }}>
        <OptionsMenu 
          visible={optionsMenuVisible}
          line5Position={screenHeight - 80}
          onClose={handleOptionsMenuClose}
          onFastInfoPress={handleFastInfoOptionsOpen}
          onParsedAppPress={handleParsedAppOptionsOpen}
          onCurrencyPress={handleCurrencyOptionsOpen}
          onLanguagePress={handleLanguageOptionsOpen}
          onThemePress={handleThemeOptionsOpen}
          onAboutPress={handleAboutOptionsOpen}
          onHelpPress={handleHelpOptionsOpen}
          onContactPress={handleContactOptionsOpen}
          onBackupPress={handleBackupOptionsOpen}
          onExportPress={handleExportOptionsOpen}
          onImportPress={handleImportOptionsOpen}
          onRepeatativePress={handleRepeatativeOptionsOpen}
          onStatisticsPress={handleStatisticsMenuOpen}
        />
      </View>

      {/* FastInfo Options Menu - HIGHER Z-INDEX than Options Menu */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: fastInfoOptionsVisible ? 'auto' : 'none' }}>
        <FastInfoOptionsMenu 
          visible={fastInfoOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleFastInfoOptionsClose}
          fastInfoConfig={fastInfoConfig}
          onUpdateFastInfo={handleUpdateFastInfo}
          transactions={transactions}
        />
      </View>

      {/* ParsedApp Options Menu - SAME Z-INDEX as FastInfo Options Menu */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: parsedAppOptionsVisible ? 'auto' : 'none' }}>
        <ParsedAppOptionsMenu 
          visible={parsedAppOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleParsedAppOptionsClose}
        />
      </View>

      {/* Currency Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: currencyOptionsVisible ? 'auto' : 'none' }}>
        <CurrencyOptionsMenu 
          visible={currencyOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleCurrencyOptionsClose}
        />
      </View>

      {/* Language Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: languageOptionsVisible ? 'auto' : 'none' }}>
        <LanguageOptionsMenu 
          visible={languageOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleLanguageOptionsClose}
        />
      </View>

      {/* Theme Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: themeOptionsVisible ? 'auto' : 'none' }}>
        <ThemeOptionsMenu 
          visible={themeOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleThemeOptionsClose}
        />
      </View>

      {/* About Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: aboutOptionsVisible ? 'auto' : 'none' }}>
        <AboutOptionsMenu 
          visible={aboutOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleAboutOptionsClose}
        />
      </View>

      {/* Help Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: helpOptionsVisible ? 'auto' : 'none' }}>
        <HelpOptionsMenu 
          visible={helpOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleHelpOptionsClose}
        />
      </View>

      {/* Contact Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: contactOptionsVisible ? 'auto' : 'none' }}>
        <ContactOptionsMenu 
          visible={contactOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleContactOptionsClose}
        />
      </View>

      {/* Backup Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: backupOptionsVisible ? 'auto' : 'none' }}>
        <BackupOptionsMenu 
          visible={backupOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleBackupOptionsClose}
        />
      </View>

      {/* Export Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: exportOptionsVisible ? 'auto' : 'none' }}>
        <ExportOptionsMenu 
          visible={exportOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleExportOptionsClose}
        />
      </View>

      {/* Import Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: importOptionsVisible ? 'auto' : 'none' }}>
        <ImportOptionsMenu 
          visible={importOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleImportOptionsClose}
        />
      </View>


      {/* Repeatable Options Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: repeatativeOptionsVisible ? 'auto' : 'none' }}>
        <RepeatableOptionsMenu 
          visible={repeatativeOptionsVisible}
          line5Position={screenHeight - 80}
          onClose={handleRepeatativeOptionsClose}
          onCategoryPress={handleFabCategoryPress}
          selectedCategory={selectedCategory}
          categories={categories}
          categoryRefreshTrigger={categoryRefreshTrigger}
        />
      </View>

      {/* Statistics Menu - SAME Z-INDEX as other options menus */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: screenHeight - 80, zIndex: 8500, pointerEvents: statisticsMenuVisible ? 'auto' : 'none' }}>
        <StatisticsMenu 
          visible={statisticsMenuVisible}
          line5Position={screenHeight - 80}
          onClose={handleStatisticsMenuClose}
          // Live backend data for bubble visualization
          categories={categories}
          currentMonthTransactions={currentMonthTransactions}
          selectedMonth={selectedMonth}
          refreshTrigger={refreshTransactionsTrigger}
        />
      </View>


      {/* BackHeaderStage0 - moved AFTER settings menus to render UNDER them */}
      <BackHeaderStage0
        ref={backHeaderRef}
        balanceHidden={balanceHidden}
        setBalanceHidden={setBalanceHidden}
        onCategoryPress={handleCategoryPress}
        toggleCalendarPanel={toggleCalendarPanel}
        onMenuClose={handleMenuCancel}
        currentTab={activeNavItem}
        switchTab={handleNavPress}
        fastInfoConfig={fastInfoConfig}
        floatingContentIndex={0}
        setFloatingContentIndex={() => {}}
        onDownwardSwipe={handleArrowPullDown}
        onStageTransition={handleArrowTap}
        optionsMenuVisible={optionsMenuVisible}
        transactions={transactions}
        selectedMonth={selectedMonth}
        stage1Visible={stage1Visible}
        zIndex={7000} // Lower z-index to render below settings menus (8000-8500)
      />
      
      {/* Conditional rendering of Stage2 - moved AFTER settings menus */}
      {stage2Visible ? (
        <BackHeaderStage2
          balanceHidden={balanceHidden}
          setBalanceHidden={setBalanceHidden}
          onCategoryPress={handleCategoryPress}
          toggleCalendarPanel={toggleCalendarPanel}
          onMenuClose={handleStageTransition}
          onDownwardSwipe={handleArrowPullDown}
          onCloseToStage0={handleCloseToStage0}
          currentTab={activeNavItem}
          switchTab={handleNavPress}
          floatingContentIndex={0}
          setFloatingContentIndex={() => {}}
        />
      ) : null}

      {/* Stage1 background - moved AFTER settings menus */}
      {stage1Visible && (
        <BackHeaderStage1
          onStageTransition={handleStageTransition}
          onStage2Open={handleStage2Open}
          onCloseToStage0={handleCloseToStage0}
          stage2Visible={stage2Visible}
          stage2SwipeValue={stage2SwipeAnimation}
          currentTab={activeNavItem}
          switchTab={handleNavPress}
          floatingContentIndex={floatingContentIndex}
          setFloatingContentIndex={setFloatingContentIndex}
          selectedMonth={selectedMonth}
          categoryRefreshTrigger={categoryRefreshTrigger}
          onCategoryUpdate={() => console.log('🔄 App.js: Category update callback triggered from notification swipe')}
          currentMonthTransactions={currentMonthTransactions}
          style={{position: 'absolute', top: 0, left: 0, right: 0, zIndex: 7500}}
        />
      )}


      {/* Bottom Navigation - Fixed position with high z-index */}
      <View style={{ 
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 9999
      }}>
        <BottomNav
          activeNavItem={activeNavItem === 'main' ? 'home' : activeNavItem}
          onNavPress={(navItem) => {
            console.log('🏠 Bottom nav pressed:', navItem);
            handleNavPress(navItem);
          }}
        />
      </View>

      {/* FAB - HIGHEST Z-INDEX */}
      <View style={{ 
        position: 'absolute',
        top: screenHeight - 100, // FAB top aligned with fabLine (screenHeight - 100)
        left: 0,
        right: 0, // Full width
        alignItems: 'center', // Center the FAB horizontally
        zIndex: 999999
      }}>
        <FAB 
          onFabClick={() => {
            console.log('🔵 FAB clicked! Current menu state:', fabMenuVisible);
            handleFabClick();
          }}
          onCategoryConfirm={handleCategoryConfirm}
          onTransactionSave={handleFabSave}
          isMenuVisible={fabMenuVisible}
          fabMenuVisible={fabMenuVisible}
          categoryMenuVisible={categoryMenuVisible}
          calendarMenuVisible={calendarMenuVisible}
          addNewCategoryMenuVisible={addNewCategoryMenuVisible}
          modifyCategoryMenuVisible={modifyCategoryMenuVisible}
          themeSettings={{}} 
        />
      </View>

      {/* Add New Transaction Menu */}
      <AddNewTransactionMenu 
        visible={fabMenuVisible}
        line2Position={286}
        line5Position={screenHeight - 80}
        currentTab={activeTransactionTab}
        onCancel={handleMenuCancel}
        onAdd={handleAddTransaction}
        selectedCategory={selectedCategory}
        onCategoryPress={handleFabCategoryPress}
        resetForm={transactionFormResetTrigger}
        onResetComplete={handleTransactionFormResetComplete}
        onFabSave={(saveFunction) => setTransactionFormSave(() => saveFunction)}
      />

      {/* Icon Picker Menu */}
      <IconPickerMenu 
        visible={iconManagementMenuVisible}
        line2Position={286}
        line5Position={screenHeight - 80}
        currentSlot={selectedIconSlot}
        currentIconId={null}
        onSelectIcon={handleIconSelectForSlot}
        onCancel={handleIconManagementMenuClose}
      />

      {/* Category Menu - with conditional z-index and positioning */}
      <View style={{ 
        position: 'absolute', 
        top: 0, // Always from screen top
        left: 0, 
        right: 0, 
        bottom: 0, 
        zIndex: categoryMenuContext === 'repeatable' ? 9000 : 6000, // Higher z-index when called from repeatable menu
        pointerEvents: categoryMenuVisible ? 'box-none' : 'none', // 'box-none' allows child interaction but not wrapper
      }}>
        <CategoryMenu 
            visible={categoryMenuVisible}
            line2Position={categoryMenuContext === 'repeatable' ? 0 : 286} // Repeatable mode: absolute screen top, normal: align with SummaryPill
            line5Position={screenHeight - 80} // Same as line5 guideline
            onCancel={handleCategoryMenuClose}
            onSelectCategory={handleCategorySelection}
            onAddNewCategory={handleAddNewCategoryPress}
            categories={categories}
            transactions={transactions}
            onDeleteCategory={handleDeleteCategory}
            onEditCategory={handleEditCategory}
            onCardPress={handleCategorySelection}
            activeTransactionTab={activeTransactionTab}
            onSwitchTab={setActiveTransactionTab}
            categoryMenuContext={categoryMenuContext} // Pass the context to CategoryMenu
          />
      </View>

      {/* Repeatable Options Menu */}
      <RepeatableOptionsMenu 
        visible={repeatativeOptionsVisible}
        line5Position={screenHeight - 80}
        onClose={handleRepeatativeOptionsClose}
        onCategoryPress={handleFabCategoryPress}
        selectedCategory={selectedCategory}
        categories={categories}
        categoryRefreshTrigger={categoryRefreshTrigger}
      />

      {/* Add New Category Menu - rendered AFTER CategoryMenu to be on top */}
      <View style={{ 
        position: 'absolute', 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0, 
        zIndex: 13000, // Higher z-index than Stage0 (12000)
        pointerEvents: addNewCategoryMenuVisible && !editingCategory ? 'auto' : 'none' 
      }}>
        <AddNewCategoryMenu 
          ref={addNewCategoryMenuRef}
          visible={addNewCategoryMenuVisible && !editingCategory}
          line2Position={286}
          line5Position={screenHeight - 80}
          onCancel={handleAddNewCategoryClose}
          onSave={handleAddNewCategorySave}
          title={activeTransactionTab === 'income' ? 'Új bevételi kategória' : 'Új kiadási kategória'}
          activeTransactionTab={activeTransactionTab}
          categoryMenuContext={categoryMenuContext}
          onIconLongPress={handleIconLongPress}
          slotRefreshTrigger={slotRefreshTrigger}
        />
      </View>

      {/* Modify Category Menu - rendered AFTER CategoryMenu to be on top */}
      <View style={{ 
        position: 'absolute', 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0, 
        zIndex: 13000, // Higher z-index than Stage0 (12000)
        pointerEvents: modifyCategoryMenuVisible ? 'auto' : 'none' 
      }}>
        <ModifyCategoryMenu 
          ref={modifyCategoryMenuRef}
          visible={modifyCategoryMenuVisible}
          line2Position={286}
          line5Position={screenHeight - 80}
          onCancel={handleModifyCategoryClose}
          onSave={handleSaveEditCategory}
          editingCategory={editingCategory}
          categoryMenuContext={categoryMenuContext}
          onIconLongPress={handleIconLongPress}
          slotRefreshTrigger={slotRefreshTrigger}
        />
      </View>

      {/* Guidelines - rendered with very high z-index for development */}
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none', zIndex: 99999999 }}>
        <Line5 />
        <FabLine />
      </View>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9', // Szürke háttér egységesen
  },
  content: {
    flex: 1,
    paddingBottom: 80, // Account for bottom navigation
    backgroundColor: 'transparent', // Transparent to allow header shadow
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#64748b',
  },
  statsContainer: {
    flex: 1,
    width: '100%',
    backgroundColor: '#ffffff', // Changed to white
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#64748b',
  },
  errorText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#ef4444',
    textAlign: 'center',
    marginBottom: 8,
  },
  errorSubtext: {
    fontSize: 14,
    color: '#64748b',
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  monthInfo: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3b82f6',
    marginTop: 20,
  },
  transactionCount: {
    fontSize: 14,
    color: '#64748b',
    marginTop: 8,
  },
  transactionsList: {
    marginTop: 16,
    padding: 16,
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    maxWidth: '90%',
  },
  transactionsHeader: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    color: '#1e293b',
  },
  transactionItem: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 4,
  },
  moreTransactions: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#64748b',
    marginTop: 4,
  },
});
