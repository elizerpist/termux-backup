import React, { useState, useImperativeHandle, forwardRef, useEffect } from 'react';
import { View, Text, TouchableOpacity, StatusBar, Animated, Dimensions, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FastInfo } from './fastinfo';
import { SHADOWS } from './shadows';
import { ChartBars } from './chartbars';
import { MagnetStripContainer } from './magnet';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Theme matching original design
export const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray50: '#f8fafc',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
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
  }
};

export const BackHeaderStage0 = forwardRef(({ 
  balanceHidden, 
  setBalanceHidden, 
  onCategoryPress,
  toggleCalendarPanel,
  onMenuClose,
  style,
  currentTab,
  switchTab,
  floatingContentIndex,
  setFloatingContentIndex,
  fastInfoConfig,
  onDownwardSwipe,
  onStageTransition,
  onArrowTap, // Add arrow tap handler
  transactions = [], // Add transactions prop for MagnetStrip
  selectedMonth = null, // Add selectedMonth prop for MagnetStrip
  stage1Visible = false, // Stage1 visibility state
  zIndex = 500, // Higher z-index so stage0 is always above stage1
  themeSettings = { magnetType: 'fade', cardColor: 'lightgray', theme: 'Türkiz' } // Theme settings
}, ref) => {
  // Animation states
  const [manualPullAnimation] = useState(new Animated.Value(0));
  const [stage1Animation] = useState(new Animated.Value(0)); // For STARTPOSITION to ENDPOSITION animation

  // Get card background color based on settings
  const getCardBackgroundColor = () => {
    switch (themeSettings.cardColor) {
      case 'white':
        return '#ffffff';
      case 'lightgray':
        return '#f1f5f9';
      case 'darkgray':
        return '#e2e8f0';
      default:
        return '#f1f5f9'; // Default light gray
    }
  };

  // Get magnet colors based on settings
  const getMagnetColors = () => {
    switch (themeSettings.magnetType) {
      case 'fade':
        return {
          incomeColor: "rgba(44, 44, 44, 0.3)",
          expenseColor: "rgba(44, 44, 44, 0.05)"
        };
      case 'nofade':
        return {
          incomeColor: "rgba(44, 44, 44, 0.3)", // Same max opacity as fade
          expenseColor: "rgba(44, 44, 44, 0.05)" // Same minimum as fade, not transparent
        };
      case 'budget':
        return {
          incomeColor: "#16a34a", // Green
          expenseColor: "#dc2626"  // Red
        };
      default:
        return {
          incomeColor: "rgba(44, 44, 44, 0.3)",
          expenseColor: "rgba(44, 44, 44, 0.05)"
        };
    }
  };
  

  // Manual pull down transform
  const manualPullTranslateY = manualPullAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300],
  });

  // Animate Stage0 position when stage1Visible changes (STARTPOSITION → ENDPOSITION)
  useEffect(() => {
    console.log('🎬 [Stage0] Header animation triggered, stage1Visible:', stage1Visible);
    console.log('🎬 [Stage0] Animation will move to:', stage1Visible ? 'ENDPOSITION (up)' : 'STARTPOSITION (normal)');
    Animated.timing(stage1Animation, {
      toValue: stage1Visible ? 1 : 0, // 1 = ENDPOSITION, 0 = STARTPOSITION
      duration: 300, // 300ms smooth slide animation like a curtain
      useNativeDriver: true,
    }).start(() => {
      console.log('🎬 [Stage0] Animation completed to position:', stage1Visible ? 'ENDPOSITION' : 'STARTPOSITION');
    });
  }, [stage1Visible]);

  // Stage0 conditional positioning - interpolate between STARTPOSITION and ENDPOSITION
  const stage0ToStage1TranslateY = stage1Animation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -160], // From normal position (0) to moved up position (-160)
  });

  // FastInfo follows header card animation with same movement
  const fastInfoTranslateY = stage1Animation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -160], // FastInfo moves same distance as header to stay aligned
  });

  // No fade-out animation
  const fadeOutOpacity = 1;

  // Utility functions
  const formatCurrency = (amount) => {
    if (amount === undefined || amount === null) return '0 Ft';
    const numericAmount = Number(amount);
    if (isNaN(numericAmount)) return '0 Ft';
    return numericAmount.toLocaleString('hu-HU') + ' Ft';
  };

  const getRealBalance = () => {
    if (!transactions || !Array.isArray(transactions)) {
      console.log('📊 BackHeader: No transactions available for balance calculation');
      return 0;
    }
    
    // STAGE0 BALANCE: Independent of month filter - use ALL transactions
    // This provides total accumulated balance across all time periods
    const balance = transactions.reduce((balance, transaction) => {
      const amount = transaction.amount || 0;
      return balance + amount; // Positive = income, negative = expense
    }, 0);
    
    console.log('📊 BackHeader Stage0: Total balance calculated (month-independent):', formatCurrency(balance), 'from', transactions.length, 'total transactions');
    return balance;
  };

  // PanResponder for header pull down
  const headerPullResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      // Check if touch is on calendar button area (top-right corner)
      const touchX = evt.nativeEvent.locationX;
      const touchY = evt.nativeEvent.locationY;
      
      // Calendar button area: precise coordinates with hitSlop
      // Button: top=37, right=27, width=43, height=43, hitSlop=10
      const buttonLeft = screenWidth - 27 - 43 - 10; // right - width - hitSlop
      const buttonRight = screenWidth - 27 + 10; // right + hitSlop  
      const buttonTop = 37 - 10; // top - hitSlop
      const buttonBottom = 37 + 43 + 10; // top + height + hitSlop
      
      const isOnCalendarButton = touchX >= buttonLeft && touchX <= buttonRight && 
                                touchY >= buttonTop && touchY <= buttonBottom;
      
      // Check if touch is on category button area (bottom section)
      const categoryButtonLeft = screenWidth - 25 - 48 - 10; // right - width - hitSlop
      const categoryButtonRight = screenWidth - 25 + 10; // right + hitSlop
      const categoryButtonTop = 120 + 20 - 10; // section top + button top - hitSlop
      const categoryButtonBottom = 120 + 20 + 48 + 10; // section top + button top + height + hitSlop
      
      const isOnCategoryButton = touchX >= categoryButtonLeft && touchX <= categoryButtonRight && 
                                touchY >= categoryButtonTop && touchY <= categoryButtonBottom;
      
      // Don't handle gestures on buttons
      return !isOnCalendarButton && !isOnCategoryButton;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Check if touch is on button areas (same logic as above)
      const touchX = evt.nativeEvent.locationX;
      const touchY = evt.nativeEvent.locationY;
      
      // Calendar button area
      const calendarButtonLeft = screenWidth - 27 - 43 - 10;
      const calendarButtonRight = screenWidth - 27 + 10;
      const calendarButtonTop = 37 - 10;
      const calendarButtonBottom = 37 + 43 + 10;
      const isOnCalendarButton = touchX >= calendarButtonLeft && touchX <= calendarButtonRight && 
                                touchY >= calendarButtonTop && touchY <= calendarButtonBottom;
      
      // Category button area
      const categoryButtonLeft = screenWidth - 25 - 48 - 10;
      const categoryButtonRight = screenWidth - 25 + 10;
      const categoryButtonTop = 120 + 20 - 10;
      const categoryButtonBottom = 120 + 20 + 48 + 10;
      const isOnCategoryButton = touchX >= categoryButtonLeft && touchX <= categoryButtonRight && 
                                touchY >= categoryButtonTop && touchY <= categoryButtonBottom;
      
      // Respond to vertical pull down, but not on buttons
      const shouldRespond = gestureState.dy > 10 && !isOnCalendarButton && !isOnCategoryButton;
      return shouldRespond;
    },
    onPanResponderMove: (evt, gestureState) => {
      if (gestureState.dy > 0) {
        // Add resistance for smoother pull feeling
        const resistance = 1.2;
        const maxPull = 300;
        const pullDistance = Math.min(gestureState.dy / resistance, maxPull);
        const pullProgress = pullDistance / maxPull;
        
        manualPullAnimation.setValue(pullProgress);
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Spring back animation with improved physics
      Animated.spring(manualPullAnimation, {
        toValue: 0,
        useNativeDriver: true,
        tension: 150,
        friction: 10,
        restDisplacementThreshold: 0.01,
        restSpeedThreshold: 0.01
      }).start();
    },
  });

  // PanResponder for arrow button swipe down detection
  const arrowPanResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      return Math.abs(gestureState.dy) > 10; // Detect vertical swipe
    },
    onPanResponderMove: (evt, gestureState) => {
      // Optional: add visual feedback during swipe
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dy > 20) {
        // Swipe down detected - show FastInfo
        console.log('🔽 Arrow swipe down - Opening FastInfo');
        if (onDownwardSwipe) {
          onDownwardSwipe();
        }
      }
      // If not a swipe down, it will fall through to the tap handler
    },
  });


  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    getFloatingContentIndex: () => floatingContentIndex || 0,
    setFloatingContentIndex: (index) => {
      if (setFloatingContentIndex) {
        setFloatingContentIndex(index);
      }
    }
  }));

  return (
    <>
      
      {/* Animated Stage0 Header Card Container - MOVES UP to reveal Stage1 background */}
      <Animated.View style={{
        position: 'absolute',
        top: 0, // Start at screen top
        left: 0,
        right: 0,
        height: 204, // Only cover the header height, not full screen
        transform: [
          { translateY: Animated.add(manualPullTranslateY, stage0ToStage1TranslateY) }
        ],
        zIndex: zIndex, // Dynamic z-index passed from App.js
        pointerEvents: 'box-none', // Allow touches to pass through to child elements
      }}>
        


        {/* Stage0 Header Card Background - part of animated container */}
        <View 
          {...headerPullResponder.panHandlers}
          style={{
            position: 'absolute',
            top: 0, // Start from animated container top
            left: 0,
            right: 0,
            height: 204, // Only header height
            backgroundColor: getCardBackgroundColor(),
            borderBottomLeftRadius: theme.borderRadius.xl,
            borderBottomRightRadius: theme.borderRadius.xl,
            // Full shadow restored - top shadow will be covered by blocking rectangle
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 8,
            elevation: 12, // Keep elevation always
            pointerEvents: 'auto', // Enable touch events for pull down
          }}>
          
          {/* Header content area */}
          <View style={{
            position: 'absolute',
            top: 0, // Start from header background top
            left: 0,
            right: 0,
            height: 204, // Header height
            pointerEvents: 'box-none', // Allow touches to pass through to buttons
          }}>
            
            {/* ExpenseTracker Text */}
            <Text style={{
              fontSize: 14,
              color: theme.colors.gray800,
              fontWeight: '600',
              position: 'absolute',
              top: 45,
              left: 30,
            }}>
              ExpenseTracker
            </Text>
            
            {/* Card Chip */}
            <View style={{
              position: 'absolute',
              top: 75,
              left: 30,
              width: 45,
              height: 35,
              backgroundColor: '#fbbf24',
              borderRadius: theme.borderRadius.sm,
              borderTopWidth: 1,
              borderTopColor: '#fcd34d',
              borderWidth: 2,
              borderColor: '#ffffff',
              justifyContent: 'center',
              alignItems: 'center',
            }}>
              <Ionicons 
                name="camera-outline" 
                size={29} 
                color="#ffffff"
              />
            </View>
            
            
            {/* Calendar Button */}
            <TouchableOpacity 
              pointerEvents="auto"
              style={{
                position: 'absolute',
                top: 37,
                right: 27,
                width: 32,
                height: 32,
                backgroundColor: 'transparent', // Fully transparent background
                borderRadius: theme.borderRadius.chip,
                justifyContent: 'center',
                alignItems: 'center',
              }}
              onPress={() => {
                if (toggleCalendarPanel) {
                  toggleCalendarPanel();
                }
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={20} color={theme.colors.gray600} />
            </TouchableOpacity>
            
            
            {/* Magnetic Strip - Income/Expense Ratio Visualization */}
            <View style={{
              position: 'absolute',
              top: 120, // Same as original
              left: 0, // Same as original - full width
              right: 0, // Same as original - full width
              height: 35, // Same as original
              justifyContent: 'center',
            }}>
              <MagnetStripContainer
                transactions={transactions}
                selectedMonth={null} // NULL: Use ALL transactions, independent of month filter
                activeTransactionTab={currentTab}
                height={35} // Match original height exactly
                containerWidth={screenWidth} // Full screen width like original
                incomeColor={getMagnetColors().incomeColor}
                expenseColor={getMagnetColors().expenseColor}
                magnetType={themeSettings.magnetType} // Pass magnet type for custom rendering
              />
            </View>
            
            {/* Balance Display - Hidden when Stage1 is visible (endposition) */}
            <Animated.View style={{
              position: 'absolute',
              top: 129, // 120 (top section) + 9
              left: 30,
              right: 90,
              opacity: stage1Visible ? 0 : 1, // Hidden in endposition (Stage1)
            }}>
              <Text style={{
                fontSize: 14,
                color: theme.colors.gray600,
                textTransform: 'uppercase',
                letterSpacing: 1.5,
                marginBottom: 3,
              }}>
                Egyenleg
              </Text>
              <View style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <Text style={{
                  fontSize: 24,
                  color: theme.colors.gray800,
                  fontWeight: '700',
                }}>
                  {balanceHidden ? '••••••• Ft' : formatCurrency(getRealBalance())}
                </Text>
                <TouchableOpacity onPress={() => setBalanceHidden && setBalanceHidden(!balanceHidden)}>
                  <Ionicons 
                    name={balanceHidden ? "eye-off-outline" : "eye-outline"} 
                    size={20} 
                    color={theme.colors.gray800} 
                    style={{ opacity: 0.6, marginTop: 3, marginLeft: -10 }}
                  />
                </TouchableOpacity>
              </View>
            </Animated.View>
            
            {/* Category Button - SOLID TURQUOISE, TAPPABLE - Hidden when Stage1 is visible (endposition) */}
            <Animated.View style={{
              opacity: stage1Visible ? 0 : 1, // Hidden in endposition (Stage1)
            }}>
              <TouchableOpacity 
                pointerEvents="auto"
                style={{
                  position: 'absolute',
                  top: 140, // 120 (top section) + 20
                  right: 25,
                  width: 48,
                  height: 48,
                  backgroundColor: theme.colors.primary, // Solid turquoise
                  borderRadius: 24,
                  justifyContent: 'center',
                  alignItems: 'center',
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.3,
                  shadowRadius: 6,
                  elevation: 10,
                }}
              onPress={() => {
                console.log('Category button pressed');
                if (onCategoryPress) {
                  onCategoryPress();
                }
              }}
              activeOpacity={0.7}
            >
              <View style={{
                flexDirection: 'column',
                alignItems: 'center',
                gap: 3,
              }}>
                <View style={{ width: 16, height: 3, backgroundColor: '#ffffff', borderRadius: 1.5 }} />
                <View style={{ width: 16, height: 3, backgroundColor: '#ffffff', borderRadius: 1.5 }} />
                <View style={{ width: 16, height: 3, backgroundColor: '#ffffff', borderRadius: 1.5 }} />
              </View>
              </TouchableOpacity>
            </Animated.View>
          </View>
          
          {/* Arrow Button - CENTERED - supports tap and swipe */}
          <Animated.View
            {...arrowPanResponder.panHandlers}
            style={{
              position: 'absolute',
              top: 189, // Positioned to overlap bottom of header
              left: '50%',
              marginLeft: -15, // Half of width (30/2) to center
              width: 30,
              height: 30,
              backgroundColor: theme.colors.primary,
              borderRadius: 15,
              justifyContent: 'center',
              alignItems: 'center',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.2,
              shadowRadius: 4,
              elevation: 60, // Above stage0 card but below high-priority menus
              zIndex: 60, // Above stage0 card but below high-priority menus
              opacity: stage1Visible ? 0 : 1, // Hide when Stage1 is visible
            }}
          >
            <TouchableOpacity
              pointerEvents="auto"
              onPress={() => {
                console.log('🔽 [Stage0] Arrow tap - Transitioning to Stage1');
                console.log('🔽 [Stage0] onStageTransition available:', !!onStageTransition);
                if (onStageTransition) {
                  onStageTransition();
                } else {
                  console.log('❌ [Stage0] onStageTransition not available!');
                }
              }}
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                justifyContent: 'center',
                alignItems: 'center',
              }}
              activeOpacity={0.7}
            >
              <Ionicons 
                name="chevron-down"
                size={14} 
                color={theme.colors.white}
              />
            </TouchableOpacity>
          </Animated.View>
        </View>
        
      </Animated.View>
      
      {/* FastInfo - animated with stage1 transition */}
      <Animated.View style={{
        position: 'absolute',
        top: -300, // Position above screen so FastInfo area falls above screen edge
        left: 0,
        right: 0,
        height: 300,
        backgroundColor: getCardBackgroundColor(), // Same background as header card for homogeneous area
        zIndex: 200, // Same z-index as Stage0 header card for unified appearance
        opacity: stage1Visible ? 0 : 1, // Hide when Stage1 is visible
        transform: [
          { translateY: Animated.add(manualPullTranslateY, fastInfoTranslateY) } // Include both manual pull AND stage transition animation
        ],
        // No border radius on bottom to connect seamlessly with header card
      }}>
        <FastInfo 
          hidden={false}
          fastInfoConfig={fastInfoConfig}
          backgroundColor={getCardBackgroundColor()} // Pass dynamic background color
        />
      </Animated.View>
      
      
      {/* DEBUG: Red guideline for header card bottom */}
      <View style={{
        position: 'absolute',
        top: 204, // Header card bottom (204px height)
        left: 0,
        right: 0,
        height: 2,
        backgroundColor: 'transparent',
        zIndex: 1,
        pointerEvents: 'none',
      }} />
      
      {/* DEBUG: Blue guideline for status bar bottom */}
      <View style={{
        position: 'absolute',
        top: 44, // Status bar bottom (typical iOS status bar height)
        left: 0,
        right: 0,
        height: 2,
        backgroundColor: 'transparent',
        zIndex: 1,
        pointerEvents: 'none',
      }} />
      
      {/* DEBUG: Blue guideline for screen absolute top */}
      <View style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: 3,
        backgroundColor: 'transparent',
        zIndex: 1,
        pointerEvents: 'none',
      }} />

    </>
  );
});

export default BackHeaderStage0;