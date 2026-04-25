import React, { useState, useImperativeHandle, forwardRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, Dimensions, Animated, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SHADOWS } from './shadows';
import { ChartBars } from './chartbars';
import { DecorativeIcons } from './decorativeicons';
import NewApiService from './newApiService';
import { BudgetPicker } from './budgetpicker';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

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

export const BackHeaderStage1 = forwardRef(({ 
  balanceHidden, 
  setBalanceHidden, 
  onCategoryPress,
  toggleCalendarPanel,
  onMenuClose,
  onDownwardSwipe,
  onReturnToStage0,
  style,
  children,
  currentTab,
  switchTab,
  floatingContentIndex,
  setFloatingContentIndex
}, ref) => {
  // Floating budget bar state
  const [budgetAnimation] = useState(new Animated.Value(0));
  const [currentBudgetIndex, setCurrentBudgetIndex] = useState(0);
  const [backendCategories, setBackendCategories] = useState([]);
  const [customBudgetLimits, setCustomBudgetLimits] = useState({}); // Store custom budget limits by ID
  
  // BudgetPicker state
  const [showBudgetPicker, setShowBudgetPicker] = useState(false);
  const [selectedBudgetForEdit, setSelectedBudgetForEdit] = useState(null);
  
  // Alert states for notification toggle
  const [alertStates, setAlertStates] = useState({});
  
  // Force refresh timestamp for budget data updates
  const [refreshTimestamp, setRefreshTimestamp] = useState(Date.now());
  
  // Load categories from backend
  useEffect(() => {
    const loadCategories = async () => {
      try {
        const categoriesData = await NewApiService.getAllCategories();
        // Flatten the grouped categories
        const allCategories = [...categoriesData.expense, ...categoriesData.income];
        setBackendCategories(allCategories);
        console.log('📊 Stage1: Loaded categories for budget bars:', allCategories.length);
        console.log('🎨 Loaded category colors:', allCategories.map(cat => ({ 
          name: cat.name, 
          color: cat.color, 
          backgroundColor: cat.backgroundColor,
          type: cat.type 
        })));
      } catch (error) {
        console.error('❌ Failed to load categories for Stage1:', error);
      }
    };
    
    loadCategories();
  }, []);
  
  // Dynamic budget data based on expense categories from backend
  const budgetData = React.useMemo(() => {
    // First item is always budget overview
    const budgetOverview = {
      id: 'budget',
      category: 'Költségvetés',
      spent: 113000, // Sample total spent
      budget: customBudgetLimits['budget'] || 200000, // Use custom limit or default
      color: stage1Theme.colors.primary,
      icon: 'wallet-outline',
      hasCustomBudget: !!customBudgetLimits['budget'],
      hasLimit: !!customBudgetLimits['budget'], // Show limit format if budget is set
      limitAmount: customBudgetLimits['budget'] || 0, // Budget limit amount
      alertActive: false // Budget overview doesn't have alert functionality
    };
    
    // If no categories loaded yet, return default data with just the overview
    if (!backendCategories || backendCategories.length === 0) {
      console.log('📊 Stage1: Using default budget data (categories not loaded yet)');
      return [budgetOverview];
    }
    
    // Filter expense categories from backend data
    const expenseCategories = backendCategories.filter(cat => cat.type === 'expense');
    const categoryBars = expenseCategories.map(cat => {
      const customBudget = customBudgetLimits[cat.id];
      const backendHasLimit = cat.hasLimit || false;
      const backendLimitAmount = cat.limitAmount || 0;
      
      // Use backend limit if available, otherwise use customBudget
      const effectiveLimit = backendLimitAmount > 0 ? backendLimitAmount : customBudget;
      const hasEffectiveLimit = backendHasLimit && backendLimitAmount > 0;
      
      return {
        id: cat.id,
        transactionCategoryID: cat.transactionCategoryID,
        category: cat.name,
        spent: Math.floor(Math.random() * 50000) + 10000, // Sample spent amount
        budget: customBudget || Math.floor(Math.random() * 30000) + 60000, // Use custom or sample budget
        color: cat.color || cat.backgroundColor || '#64748b',
        icon: cat.icon || 'help-outline',
        hasCustomBudget: !!customBudget,
        // Use backend limit data for display logic
        hasLimit: hasEffectiveLimit,
        limitAmount: effectiveLimit || 0,
        alertActive: cat.alertActive || false
      };
    });
    
    console.log(`📊 Stage1: Generated ${categoryBars.length + 1} budget bars (1 overview + ${categoryBars.length} categories)`);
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
  }, [backendCategories, customBudgetLimits, refreshTimestamp]);
  
  // Budget picker handlers
  const handleBudgetTap = (budgetItem) => {
    console.log('🎯 Budget bar tapped:', budgetItem);
    setSelectedBudgetForEdit(budgetItem);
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

  // Ensure currentBudgetIndex is within bounds
  React.useEffect(() => {
    if (currentBudgetIndex >= budgetData.length) {
      setCurrentBudgetIndex(0);
    }
  }, [budgetData.length, currentBudgetIndex]);
  
  // Utility functions
  const formatCurrency = (amount) => {
    if (amount === undefined || amount === null) return '0 Ft';
    const numericAmount = Number(amount);
    if (isNaN(numericAmount)) return '0 Ft';
    return numericAmount.toLocaleString('hu-HU') + ' Ft';
  };

  const getDynamicBalance = () => {
    const baseAmount = 1234567;
    const variation = 50000;
    const timeOffset = Date.now() / 10000;
    const dynamicAmount = baseAmount + Math.sin(timeOffset) * variation;
    return Math.round(dynamicAmount);
  };

  // NO PanResponders - Stage 1 has NO gestures
  // Everything is FIXED position

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    getFloatingContentIndex: () => floatingContentIndex,
    setFloatingContentIndex: (index) => {
      console.log('BackHeader Stage1 floatingContentIndex:', index);
      setFloatingContentIndex(index);
    }
  }));

  return (
    <View style={{ flex: 1 }}>
      
      
      {/* Main container - FIXED position for Stage 1 */}
      <View
        style={[
          {
            flex: 1,
            backgroundColor: stage1Theme.colors.white,
            // No transform needed - Stage1 should be visible at normal position
          },
          style,
        ]}
      >

        {/* Progress indicator dots - ABOVE budget bar on gray background */}
        {budgetData && budgetData.length > 1 && (
          <View style={{
            position: 'absolute',
            top: 55, // 10px higher (was 65, now 55)
            left: 0,
            right: 0,
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 2000, // Higher z-index
            elevation: 20, // Higher elevation
          }}>
            {budgetData.map((_, index) => (
              <View
                key={index}
                style={{
                  width: 8, // Bigger dots (was 6, now 8)
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: index === currentBudgetIndex ? stage1Theme.colors.primary : '#ffffff', // Active: turquoise, inactive: white
                  marginHorizontal: 3, // More spacing (was 2, now 3)
                  borderWidth: 1, // Add border for better visibility
                  borderColor: 'rgba(0,0,0,0.2)',
                }}
              />
            ))}
          </View>
        )}

        {/* Floating Budget Bar - OUTSIDE sections, swipeable and tappable */}
        {(() => {
          console.log('🎯 Stage1 Budget Bar Render Check:', {
            budgetDataExists: !!budgetData,
            budgetDataLength: budgetData?.length,
            currentIndex: currentBudgetIndex,
            currentItem: budgetData?.[currentBudgetIndex]
          });
          return budgetData && budgetData.length > 0;
        })() && (
          <Animated.View 
            {...budgetPanResponder.panHandlers}
            style={{
              position: 'absolute',
              top: 85, // 10px lower (was 75, now 85)
              left: 20,
              right: 20,
              height: 70, // Same as SummaryPill minHeight
              backgroundColor: budgetData[currentBudgetIndex]?.color || stage1Theme.colors.primary,
              borderRadius: 25, // Pill-shaped border radius like SummaryPill
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 15,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.2,
              shadowRadius: 4,
              elevation: 15, // Higher elevation
              zIndex: 1000, // Higher z-index
              transform: [{ translateX: budgetAnimation }],
            }}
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
            {/* Budget Icon */}
            <Ionicons 
              name={budgetData[currentBudgetIndex]?.icon || 'wallet-outline'} 
              size={35} 
              color="white" 
              style={{ marginRight: 10 }}
            />
            
            {/* Budget Content - Text and Progress */}
            <View style={{ flex: 1, marginRight: 8 }}>
              {/* Budget Text and Amount - positioning depends on progress bar visibility */}
              <View style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                height: '100%', // Keep full height
              }}>
                {/* Category text with notification bell */}
                <View style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                }}>
                  <Text style={{
                    color: 'white',
                    fontSize: 15,
                    fontWeight: '600',
                    textAlign: 'left',
                    lineHeight: 18,
                  }}>
                    {budgetData[currentBudgetIndex]?.category || 'Költségvetés'}
                  </Text>
                  
                  {/* Notification Bell Toggle */}
                  <TouchableOpacity 
                    style={{
                      marginLeft: 10,
                      padding: 9,
                    }}
                  onPress={async () => {
                    // Toggle alert active state
                    const currentCategory = budgetData[currentBudgetIndex];
                    const currentAlertState = alertStates[currentCategory?.transactionCategoryID] !== undefined 
                      ? alertStates[currentCategory?.transactionCategoryID] 
                      : currentCategory?.alertActive || false;
                    const newAlertState = !currentAlertState;
                    
                    console.log('🔔 Toggle pressed:', {
                      category: currentCategory?.category,
                      tcid: currentCategory?.transactionCategoryID,
                      currentAlert: currentAlertState,
                      newAlert: newAlertState,
                      hasLimit: currentCategory?.hasLimit,
                      limitAmount: currentCategory?.limitAmount
                    });
                    
                    // Update local state immediately for instant UI feedback
                    setAlertStates(prev => ({
                      ...prev,
                      [currentCategory.transactionCategoryID]: newAlertState
                    }));
                    
                    try {
                      // Update backend
                      if (currentCategory?.transactionCategoryID) {
                        const updatedCategory = await NewApiService.updateCategoryBudgetLimit(
                          currentCategory.transactionCategoryID,
                          currentCategory.hasLimit || false,
                          currentCategory.limitAmount || 0,
                          newAlertState
                        );
                        
                        console.log('🔔 Backend response:', updatedCategory);
                        
                        // Reload categories to sync with backend
                        const categoriesData = await NewApiService.getAllCategories();
                        const allCategories = [...categoriesData.expense, ...categoriesData.income];
                        setBackendCategories(allCategories);
                        console.log('🔄 Categories reloaded after toggle');
                      } else {
                        console.log('⚠️ No transactionCategoryID found for toggle');
                      }
                    } catch (error) {
                      console.error('❌ Error toggling notification:', error);
                      // Revert local state on error
                      setAlertStates(prev => ({
                        ...prev,
                        [currentCategory.transactionCategoryID]: currentAlertState
                      }));
                    }
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons 
                    name={(() => {
                      const currentCategory = budgetData[currentBudgetIndex];
                      const localAlert = alertStates[currentCategory?.transactionCategoryID];
                      const backendAlert = currentCategory?.alertActive || false;
                      const isActive = localAlert !== undefined ? localAlert : backendAlert;
                      console.log('🔔 Icon state:', { 
                        tcid: currentCategory?.transactionCategoryID, 
                        localAlert, 
                        backendAlert, 
                        isActive,
                        category: currentCategory?.category
                      });
                      return isActive ? "notifications" : "notifications-outline";
                    })()} 
                    size={17} 
                    color="white"
                  />
                  </TouchableOpacity>
                </View>
                
                <Text style={{
                  color: 'white',
                  fontSize: 12,
                  fontWeight: '500',
                  textAlign: 'right',
                  lineHeight: 18,
                }}>
                  {(budgetData[currentBudgetIndex]?.hasLimit)
                    ? `${formatCurrency(budgetData[currentBudgetIndex]?.spent || 0)} / ${formatCurrency(budgetData[currentBudgetIndex]?.limitAmount || 0)}`
                    : formatCurrency(budgetData[currentBudgetIndex]?.spent || 0)
                  }
                </Text>
              </View>
            </View>
            </TouchableOpacity>

            {/* Progress Bar - positioned outside TouchableOpacity to avoid padding coverage */}
            {budgetData[currentBudgetIndex]?.hasLimit && (
              <View style={{
                position: 'absolute',
                bottom: 12, // 12px from bottom of the main bar (moved up 1px from 11px)
                left: 17, // 17px from left edge (moved 3px more left from 20px, extending leftward)
                right: 23, // 23px from right edge (kept same to maintain right edge position)
                height: 2, // Progress bar height (reduced from 3px to 2px)
                zIndex: 10, // Above TouchableOpacity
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
          </Animated.View>
        )}

        {/* Stage1 Menu - positioned further below budget bar */}
        <View
          style={{
            position: 'absolute',
            top: 250, // Much further below budget bar to clear it completely
            left: 0,
            right: 0,
          }}
        >
          {/* Top Section - matching Stage0 top section */}
          <View style={{
            height: 120, // Same as Stage0 top section
            backgroundColor: stage1Theme.colors.gray100, // Light gray same as Stage0
            borderTopLeftRadius: 0, // No top radius like Stage0
            borderTopRightRadius: 0,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 3,
          }}>
            
            {/* Shadow cover box - covers top shadow */}
            <View style={{
              position: 'absolute',
              top: -54, // Position to cover the shadow area (moved up 50px)
              left: 0,
              right: 0,
              height: 54, // Increased height to cover the extended area
              backgroundColor: stage1Theme.colors.gray100, // Light gray same as Stage0
              zIndex: -10, // Much lower z-index so it doesn't interfere with floating elements
              elevation: -1, // Negative elevation to stay behind
            }} />
            
            {/* Stage1 Title Text - same position as ExpenseTracker */}
            <Text style={{
              fontSize: 14,
              color: stage1Theme.colors.gray800,
              fontWeight: '600',
              position: 'absolute',
              top: 45,
              left: 30,
            }}>
              Stage 1 Menu
            </Text>
          </View>
          
          {/* Bottom Section - matching Stage0 bottom section */}
          <View style={{
            height: 84, // Same as Stage0 bottom section
            backgroundColor: stage1Theme.colors.gray100, // Light gray same as Stage0
            borderBottomLeftRadius: stage1Theme.borderRadius.xl, // Same radius as Stage0
            borderBottomRightRadius: stage1Theme.borderRadius.xl,
            marginTop: -1, // Slight overlap to avoid gap, same as Stage0
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.15,
            shadowRadius: 10,
            elevation: 7,
          }}>
            
            {/* Shadow cover box - covers top shadow area above menu */}
            <View style={{
              position: 'absolute',
              top: -80, // Position 80px above the menu (10px higher)
              left: 0,
              right: 0,
              height: 80, // Height to cover the extended area
              backgroundColor: stage1Theme.colors.gray100, // Light gray same as Stage0
              zIndex: -20, // Much lower z-index so it doesn't interfere with floating elements
              elevation: -2, // Negative elevation to stay behind
            }} />
            
            
          </View>
        </View>

        {/* Return to Stage0 Button - same size as Stage0 (30x30) */}
        <TouchableOpacity
          onPress={onMenuClose}
          style={{
            position: 'absolute',
            top: 189, // At the overlap position between menu sections (120 + 69 = 189px)
            left: '50%',
            marginLeft: -15, // Center horizontally (30/2 = 15)
            width: 30, // Same as Stage0
            height: 30, // Same as Stage0
            backgroundColor: stage1Theme.colors.primary,
            borderRadius: 15, // Half of width/height
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 100,
            elevation: 15, // Higher than bottom section elevation (7)
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.2,
            shadowRadius: 4,
          }}
        >
          {/* Down arrow icons - pointing down to show menu content */}
          <View style={{
            flexDirection: 'column',
            alignItems: 'center',
            gap: -7, // 7px closer spacing (2px closer than before)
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
        </TouchableOpacity>

        {/* Children content */}
        {children}

        {/* BudgetPicker Dialog */}
        <BudgetPicker
          visible={showBudgetPicker}
          selectedBudget={selectedBudgetForEdit}
          onClose={handleBudgetCancel}
          onSave={handleBudgetSave}
          alertStates={alertStates}
          setAlertStates={setAlertStates}
          setBudgetOverviewAlert={() => {}}
          onBellToggleUpdate={() => {}}
        />
      </View>
    </View>
  );
});

export default BackHeaderStage1;