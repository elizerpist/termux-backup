import React, { useState, useImperativeHandle, forwardRef } from 'react';
import { View, Text, TouchableOpacity, Animated, Dimensions, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FastInfo } from './fastinfo';
import { SHADOWS } from './shadows';
import { ChartBoxCategory } from './chartboxcategory';
import { ChartBoxMonthly } from './chartboxmonthly';
import { ChartBars } from './chartbars';
import { DecorativeIcons } from './decorativeicons';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Stage 0 theme - matching original design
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
  children,
  currentTab,
  switchTab,
  floatingContentIndex,
  setFloatingContentIndex,
  fastInfoConfig,
  onDownwardSwipe
}, ref) => {
  // Animation states
  const [manualPullAnimation] = useState(new Animated.Value(0));
  const [isArrowPressed, setIsArrowPressed] = useState(false);

  // Stage 0 is always expandStage === 0
  const expandStage = 0;

  // Manual pull down transform - moves entire header down to reveal FastInfo above
  const manualPullTranslateY = manualPullAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300], // Pull down 300px to reveal FastInfo area above
  });

  // Dynamic top border radius - disappears when pulled
  const topBorderRadius = manualPullAnimation.interpolate({
    inputRange: [0, 0.1, 1],
    outputRange: [20, 5, 0], // From 20px to 0px radius when pulled
  });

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

  // Create PanResponder for header pull down (FastInfo reveal)
  const headerPullResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt) => {
      // Check if touch is on calendar button area (top-right corner)
      const touchX = evt.nativeEvent.locationX;
      const touchY = evt.nativeEvent.locationY;
      
      // Calendar button area: precise coordinates with hitSlop
      const buttonLeft = screenWidth - 15 - 48 - 10; // right - width - hitSlop
      const buttonRight = screenWidth - 15 + 10; // right + hitSlop  
      const buttonTop = 32 - 10; // top - hitSlop
      const buttonBottom = 32 + 48 + 10; // top + height + hitSlop
      
      const isOnCalendarButton = touchX >= buttonLeft && touchX <= buttonRight && 
                                touchY >= buttonTop && touchY <= buttonBottom;
      
      console.log('Stage0 headerPullResponder onStartShouldSet:', { 
        touchX, 
        touchY, 
        isOnCalendarButton,
        screenWidth 
      });
      
      // Don't handle gestures on calendar button
      return !isOnCalendarButton;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Check if touch is on calendar button area
      const touchX = evt.nativeEvent.locationX;
      const touchY = evt.nativeEvent.locationY;
      
      // Calendar button area: precise coordinates with hitSlop (same as above)
      const buttonLeft = screenWidth - 15 - 48 - 10;
      const buttonRight = screenWidth - 15 + 10;
      const buttonTop = 32 - 10;
      const buttonBottom = 32 + 48 + 10;
      
      const isOnCalendarButton = touchX >= buttonLeft && touchX <= buttonRight && 
                                touchY >= buttonTop && touchY <= buttonBottom;
      
      // Respond to vertical pull down, but not on calendar button
      const shouldRespond = gestureState.dy > 10 && !isOnCalendarButton;
      console.log('Stage0 headerPullResponder onMoveShouldSet:', { 
        expandStage, 
        dy: gestureState.dy, 
        touchX, 
        touchY, 
        isOnCalendarButton,
        shouldRespond 
      });
      return shouldRespond;
    },
    onPanResponderMove: (evt, gestureState) => {
      console.log('Stage0 headerPullResponder onMove:', { dy: gestureState.dy });
      if (gestureState.dy > 0) {
        const pullProgress = Math.min(gestureState.dy / 300, 1);
        manualPullAnimation.setValue(pullProgress);
      }
    },
    onPanResponderRelease: () => {
      console.log('Stage0 headerPullResponder onRelease');
      Animated.spring(manualPullAnimation, {
        toValue: 0,
        useNativeDriver: true,
        tension: 120,
        friction: 8,
      }).start();
    },
  });

  // Expose methods via ref
  useImperativeHandle(ref, () => ({
    getFloatingContentIndex: () => floatingContentIndex || 0,
    setFloatingContentIndex: (index) => {
      console.log('BackHeaderStage0 floatingContentIndex:', index);
      if (setFloatingContentIndex) {
        setFloatingContentIndex(index);
      }
    }
  }));

  return (
    <View style={{ flex: 1 }}>
      
      {/* FastInfo component - revealed when pulled down */}
      <FastInfo 
        hidden={!balanceHidden}
        fastInfoConfig={fastInfoConfig}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 300,
          zIndex: 0,
        }}
      />
      
      {/* Main animated container that moves down to reveal FastInfo */}
      <Animated.View style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        transform: [{ translateY: manualPullTranslateY }],
      }}>
        
        {/* Header Card Container - contains both top and bottom sections */}
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 204,
          ...SHADOWS.large,
        }}>
          
          {/* Header top section - DARK GRAY */}
          <View style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 120,
            backgroundColor: theme.colors.gray800,
            borderBottomLeftRadius: theme.borderRadius.xl,
            borderBottomRightRadius: theme.borderRadius.xl,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            zIndex: 3,
          }}>
            
            {/* ExpenseTracker Text */}
            <Text style={{
              fontSize: 14,
              color: theme.colors.white, 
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
              zIndex: 2,
              borderTopWidth: 1,
              borderTopColor: '#fcd34d',
              borderBottomWidth: 2,
              borderBottomColor: '#d97706',
              justifyContent: 'center',
              alignItems: 'center',
            }}>
              <View style={{
                position: 'absolute',
                top: 5,
                left: 5,
                bottom: .5,
                right: 5,
                borderWidth: 1,
                borderColor: '#fef3c7',
                borderRadius: 2,
                opacity: 0.8,
              }} />
              <Ionicons 
                name="bag-outline" 
                size={18} 
                color="#fcd34d" 
                style={{ zIndex: 3 }}
              />
            </View>
            
            {/* Card Numbers */}
            <View style={{
              position: 'absolute',
              top: 82,
              left: 90,
              right: 30,
              zIndex: 2,
            }}>
              <View style={{
                height: 3,
                backgroundColor: '#fbbf24',
                borderRadius: 2,
                marginBottom: 4,
                opacity: 0.8,
                width: '100%',
              }} />
              <View style={{
                height: 3,
                backgroundColor: '#fbbf24',
                borderRadius: 2,
                marginBottom: 4,
                opacity: 0.8,
                width: '70%',
              }} />
            </View>
            
            {/* Calendar Button */}
            <TouchableOpacity 
              style={{
                position: 'absolute',
                top: 37,
                right: 27,
                width: 43,
                height: 43,
                backgroundColor: theme.colors.gray800,
                borderRadius: theme.borderRadius.chip,
                justifyContent: 'center',
                alignItems: 'center',
              }}
              onPress={() => {
                console.log('🗓️ Calendar icon pressed!');
                if (toggleCalendarPanel) {
                  toggleCalendarPanel();
                } else {
                  console.log('❌ toggleCalendarPanel is not defined!');
                }
              }}
              activeOpacity={1}
            >
              <Ionicons name="calendar-outline" size={21} color={theme.colors.gray200} />
            </TouchableOpacity>
          </View>
          
          {/* Header bottom section - LIGHT GRAY */}
          <View style={{
            position: 'absolute',
            top: 120,
            height: 84,
            left: 0,
            right: 0,
            backgroundColor: theme.colors.gray100,
            borderBottomLeftRadius: theme.borderRadius.xl,
            borderBottomRightRadius: theme.borderRadius.xl,
            zIndex: 2,
          }}>
            {/* Magnetic Strip */}
            <View style={{
              position: 'absolute',
              top: -1,
              left: 0,
              right: 0,
              height: 35,
              backgroundColor: '#2c2c2c',
              opacity: 0.3,
              zIndex: 100,
            }} />
            
            {/* Balance Display */}
            <View style={{
              position: 'absolute',
              top: 9,
              left: 30,
              right: 90,
              zIndex: 2,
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
                  {balanceHidden ? '••••••• Ft' : formatCurrency(getDynamicBalance())}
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
            </View>
            
            {/* Category Button - TURQUOISE */}
            <TouchableOpacity 
              style={{
                position: 'absolute',
                top: 20,
                right: 25,
                width: 48,
                height: 48,
                backgroundColor: '#06b6d4',
                borderRadius: 24,
                justifyContent: 'center',
                alignItems: 'center',
                elevation: 10,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 6,
              }}
              onPress={() => {
                console.log('🏷️ Category button pressed!');
                if (onCategoryPress) {
                  onCategoryPress();
                } else {
                  console.log('❌ onCategoryPress is not defined!');
                }
              }}
              activeOpacity={1}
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
            
            {/* Arrow Button - positioned at bottom right of gray card */}
            <TouchableOpacity
              onPress={onMenuClose}
              style={{
                position: 'absolute',
                bottom: -15,
                right: 20,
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
                elevation: 4,
              }}
            >
              <Ionicons 
                name="chevron-down"
                size={14} 
                color={theme.colors.white}
                style={{
                  transform: [{ rotate: '0deg' }],
                  marginTop: 1,
                }}
              />
            </TouchableOpacity>
          </View>
        </View>
        
        {/* ChartBars - Below header */}
        <ChartBars 
          expandStage={0}
          floatingContentIndex={floatingContentIndex || 0}
          onFloatingContentChange={setFloatingContentIndex}
          onDownwardSwipe={onDownwardSwipe}
          style={{
            position: 'absolute',
            top: 204,
          }}
        />
        
        {/* Pull-down gesture overlay */}
        <View
          {...headerPullResponder.panHandlers}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 204,
            zIndex: 999,
            backgroundColor: 'transparent',
          }}
        />
      </Animated.View>
      
      {/* Children content */}
      {children}
    </View>
  );
});

export default BackHeaderStage0;