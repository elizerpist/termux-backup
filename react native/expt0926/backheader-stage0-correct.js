import React, { useState, useImperativeHandle, forwardRef } from 'react';
import { View, Text, TouchableOpacity, Animated, Dimensions, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FastInfo } from './fastinfo';
import { SHADOWS } from './shadows';
import { ChartBars } from './chartbars';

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

  // Manual pull down transform
  const manualPullTranslateY = manualPullAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300],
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

  // PanResponder for header pull down
  const headerPullResponder = PanResponder.create({
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      return gestureState.dy > 10;
    },
    onPanResponderMove: (evt, gestureState) => {
      if (gestureState.dy > 0) {
        const pullProgress = Math.min(gestureState.dy / 300, 1);
        manualPullAnimation.setValue(pullProgress);
      }
    },
    onPanResponderRelease: () => {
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
      if (setFloatingContentIndex) {
        setFloatingContentIndex(index);
      }
    }
  }));

  return (
    <View style={{ flex: 1 }}>
      
      {/* Main animated container */}
      <Animated.View style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: screenHeight,
        transform: [{ translateY: manualPullTranslateY }],
        zIndex: 10, // Higher than children content
      }}>
        
        {/* FastInfo area - hidden above the header */}
        <View style={{
          position: 'absolute',
          top: -300,
          left: 0,
          right: 0,
          height: 300,
          backgroundColor: theme.colors.gray800, // Dark gray like header top
        }}>
          <FastInfo 
            hidden={false}
            fastInfoConfig={fastInfoConfig}
          />
        </View>
        
        {/* Header Card - Two sections */}
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
        }}>
          
          {/* Top Section - DARK GRAY */}
          <View style={{
            height: 120,
            backgroundColor: theme.colors.gray800, // Dark gray (NOT blue)
            borderTopLeftRadius: 0, // No top radius in stage 0
            borderTopRightRadius: 0,
            borderBottomLeftRadius: theme.borderRadius.xl,
            borderBottomRightRadius: theme.borderRadius.xl,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 4,
            elevation: 3,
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
              borderTopWidth: 1,
              borderTopColor: '#fcd34d',
              borderBottomWidth: 2,
              borderBottomColor: '#d97706',
              justifyContent: 'center',
              alignItems: 'center',
            }}>
              <Ionicons 
                name="bag-outline" 
                size={18} 
                color="#fcd34d"
              />
            </View>
            
            {/* Card Numbers */}
            <View style={{
              position: 'absolute',
              top: 82,
              left: 90,
              right: 30,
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
                if (toggleCalendarPanel) {
                  toggleCalendarPanel();
                }
              }}
              activeOpacity={0.7}
            >
              <Ionicons name="calendar-outline" size={21} color={theme.colors.gray200} />
            </TouchableOpacity>
          </View>
          
          {/* Bottom Section - LIGHT GRAY */}
          <View style={{
            height: 84,
            backgroundColor: theme.colors.gray100, // Light gray
            borderBottomLeftRadius: theme.borderRadius.xl,
            borderBottomRightRadius: theme.borderRadius.xl,
            marginTop: -1, // Slight overlap to avoid gap
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.15,
            shadowRadius: 8,
            elevation: 5,
          }}>
            
            {/* Magnetic Strip */}
            <View style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 35,
              backgroundColor: '#2c2c2c',
              opacity: 0.3,
            }} />
            
            {/* Balance Display */}
            <View style={{
              position: 'absolute',
              top: 9,
              left: 30,
              right: 90,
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
            
            {/* Category Button - SOLID TURQUOISE, TAPPABLE */}
            <TouchableOpacity 
              style={{
                position: 'absolute',
                top: 20,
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
                console.log('🎯 BackHeader onCategoryPress prop:', typeof onCategoryPress, onCategoryPress ? 'exists' : 'missing');
                if (onCategoryPress) {
                  console.log('🎯 BackHeader calling onCategoryPress');
                  onCategoryPress();
                } else {
                  console.log('❌ BackHeader onCategoryPress prop is missing!');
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
          </View>
          
          {/* Arrow Button - OVERLAPPING between sections */}
          <TouchableOpacity
            onPress={onMenuClose}
            style={{
              position: 'absolute',
              top: 189, // Positioned to overlap bottom of card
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
              elevation: 8, // Higher than card sections
              zIndex: 100, // Above everything
            }}
            activeOpacity={0.7}
          >
            <Ionicons 
              name="chevron-down"
              size={14} 
              color={theme.colors.white}
            />
          </TouchableOpacity>
        </View>
        
        {/* Content below header that should be covered when pulled */}
        <View style={{
          position: 'absolute',
          top: 204,
          left: 0,
          right: 0,
          height: screenHeight - 204,
          backgroundColor: theme.colors.white, // White background to cover pills
        }}>
          {/* ChartBars */}
          <ChartBars 
            expandStage={0}
            floatingContentIndex={floatingContentIndex || 0}
            onFloatingContentChange={setFloatingContentIndex}
            onDownwardSwipe={onDownwardSwipe}
          />
        </View>
        
        {/* Pull gesture overlay */}
        <View
          {...headerPullResponder.panHandlers}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 204,
            backgroundColor: 'transparent',
          }}
        />
      </Animated.View>
      
      {/* Children content (pills, etc.) - rendered BELOW the animated header */}
      <View style={{ marginTop: 204 }}>
        {children}
      </View>
    </View>
  );
});

export default BackHeaderStage0;