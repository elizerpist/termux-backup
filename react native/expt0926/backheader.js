import React, { useState, useImperativeHandle, forwardRef } from 'react';
import { View, Text, TouchableOpacity, Animated, Dimensions, ScrollView, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getThemeColor } from './themeutils';
import { FastInfo } from './fastinfo';
import { SHADOWS } from './shadows';
import { ChartBoxCategory } from './chartboxcategory';
import { ChartBoxMonthly } from './chartboxmonthly';
import { ChartBars } from './chartbars';
import { SummaryBar } from './summarybar';
import { DecorativeIcons } from './decorativeicons';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Import theme from original header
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
  },
};

export const BackHeader = forwardRef(({ 
  balanceHidden, 
  setBalanceHidden, 
  onCategoryPress,
  toggleCalendarPanel,
  onMenuClose,
  style,
  children,
  currentTab,
  switchTab,
  fastInfoConfig,
  themeSettings
}, ref) => {
  // Dynamic theme color
  const themeColor = getThemeColor(themeSettings);
  
  const [expandStage, setExpandStage] = useState(0); // 0: collapsed, 1: stage1, 2: stage2 (extended)
  const [headerAnimation] = useState(new Animated.Value(0));
  const [pinkAnimation] = useState(new Animated.Value(0));
  const [pinkSwipeAnimation] = useState(new Animated.Value(0)); // For stage 3 pink menu swipe
  const [pinkPullAnimation] = useState(new Animated.Value(0)); // For stage 1 pink menu pull-down (0-30px)
  const [isArrowPressed, setIsArrowPressed] = useState(false);
  const [manualPullAnimation] = useState(new Animated.Value(0)); // For manual pull down
  const [activeChart, setActiveChart] = useState(0); // 0 = bar chart, 1 = pie chart, 2 = waffle chart
  const [stage1SwipeAnimation] = useState(new Animated.Value(0)); // For stage 1 swipe to close
  const [floatingContentIndex, setFloatingContentIndex] = useState(0); // 0, 1, 2 for 3 test boxes
  const [isCategoryPressed, setIsCategoryPressed] = useState(false);
  const [isCalendarPressed, setIsCalendarPressed] = useState(false);

  // Function to show testbox 1
  const showTestBox1 = () => {
    console.log('showTestBox1 called! Current index:', floatingContentIndex);
    setFloatingContentIndex(0); // Set to first testbox (index 0)
    console.log('showTestBox1 finished! New index should be 0');
  };

  // Debug log for floating content index changes
  console.log('BackHeader floatingContentIndex:', floatingContentIndex);

  // Handler for left swipe - cycle to next screen
  const handleNextScreen = () => {
    if (switchTab) {
      // Get available tabs in order: stats, notifications, main(home)
      const navItems = ['stats', 'notifications', 'main'];
      const currentIndex = navItems.findIndex(item => 
        item === currentTab || (item === 'main' && currentTab === 'home')
      );
      const nextIndex = (currentIndex + 1) % navItems.length; // Infinite loop
      const nextTab = navItems[nextIndex];
      
      console.log(`Cycling from ${currentTab} to ${nextTab}`);
      switchTab(nextTab === 'main' ? 'home' : nextTab);
    }
  };

  // Handler for right swipe - jump to summary bar
  const handleJumpToSummaryBar = () => {
    console.log('Jumping to summary bar (floating content index 0)');
    setFloatingContentIndex(0); // Set to summary bar content
  };

  // Expose methods to parent component
  useImperativeHandle(ref, () => ({
    getCurrentStage: () => expandStage,
    collapseToStage0: () => {
      if (expandStage !== 0) {
        // Collapse with spring animation for bouncy effect
        Animated.parallel([
          Animated.spring(headerAnimation, {
            toValue: 0,
            useNativeDriver: false,
            tension: 120, // Spring tension for bouncy feel
            friction: 8,  // Higher friction for controlled bounce
          }),
          Animated.timing(pinkAnimation, {
            toValue: 0,
            duration: 192, // Another 20% faster (was 240ms, now 192ms)
            useNativeDriver: false,
          }),
          Animated.timing(pinkSwipeAnimation, {
            toValue: 0,
            duration: 192,
            useNativeDriver: false,
          })
        ]).start();
        setExpandStage(0);
      }
    },
    collapseToStage1: () => {
      if (expandStage !== 1) {
        // Set to stage 1: Header up, pink area collapsed
        Animated.timing(headerAnimation, {
          toValue: 1,
          duration: 192,
          useNativeDriver: false,
        }).start();
        Animated.timing(pinkAnimation, {
          toValue: 0,
          duration: 192,
          useNativeDriver: false,
        }).start();
        Animated.timing(pinkSwipeAnimation, {
          toValue: 0,
          duration: 192,
          useNativeDriver: false,
        }).start();
        setExpandStage(1);
      }
    }
  }), [expandStage, headerAnimation, pinkAnimation, pinkSwipeAnimation, pinkPullAnimation]);

  const toggleExpanded = () => {
    const nextStage = expandStage === 2 ? 0 : expandStage + 1;
    
    if (nextStage === 0) {
      // Collapse both - use spring for header when coming from stage 2
      Animated.parallel([
        expandStage === 2 ? 
          Animated.spring(headerAnimation, {
            toValue: 0,
            useNativeDriver: false,
            tension: 120, // Spring tension for bouncy feel
            friction: 8,  // Higher friction for controlled bounce
          }) :
          Animated.timing(headerAnimation, {
            toValue: 0,
            duration: 192,
            useNativeDriver: false,
          }),
        Animated.timing(pinkAnimation, {
          toValue: 0,
          duration: 192,
          useNativeDriver: false,
        }),
        Animated.timing(pinkSwipeAnimation, {
          toValue: 0,
          duration: 192,
          useNativeDriver: false,
        })
      ]).start();
    } else if (nextStage === 1) {
      // Stage 1: Header up + small pink area
      Animated.timing(headerAnimation, {
        toValue: 1,
        duration: 192, // Another 20% faster (was 240ms, now 192ms)
        useNativeDriver: false,
      }).start();
      Animated.timing(pinkAnimation, {
        toValue: 0, // No animated pink height in stage 1 (will use fixed 0px)
        duration: 192, // Another 20% faster (was 240ms, now 192ms)
        useNativeDriver: false,
      }).start();
    } else if (nextStage === 2) {
      // Stage 2: Pink area down with full extension (was stage 3 position)
      if (onMenuClose) {
        onMenuClose(); // Close AddNewTransactionMenu
      }
      Animated.timing(pinkAnimation, {
        toValue: 1,
        duration: 96, // 50% faster (was 192ms, now 96ms)
        useNativeDriver: false,
      }).start();
      Animated.timing(pinkSwipeAnimation, {
        toValue: 1, // Full swipe extension for stage 2 (was stage 3 range)
        duration: 192,
        useNativeDriver: false,
      }).start();
    }
    
    setExpandStage(nextStage);
  };

  // Header moves up to status bar when in stage 1 or 2
  const headerTranslateY = headerAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -160], // Move up by 160px to reach status bar
  });

  // Pink area extends down to search pill bottom (366px + ~60px = ~426px from App.js)
  const pinkHeight = pinkAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [204, 426], // Extend from header height to search pill bottom
  });

  // Pink menu swipe down transform for stage 2 full extension
  const pinkSwipeTranslateY = pinkSwipeAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 350], // Swipe down additional 350px for stage 2 full extension
  });

  // Stage 1 pink pull down transform - 30px pull for pink menu expansion
  const pinkPullTranslateY = pinkPullAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 30], // Move down 30px max
  });

  // Stage 1 swipe transform - pink area follows swipe
  const stage1SwipeTranslateX = stage1SwipeAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300], // Move 300px to the side during swipe
  });

  // Stage 1 specific button position - at pink menu bottom, follows pull
  const stage1ButtonTop = Animated.add(
    Animated.add(204, -15), // Pink menu bottom (204px) - button offset (15px)
    pinkPullTranslateY // Follow the pink pull down animation
  );

  // Dynamic button position that follows the pink area bottom + stage 2 swipe + stage 1 pull
  const dynamicButtonTop = Animated.add(
    Animated.add(
      pinkAnimation.interpolate({
        inputRange: [0, 1],
        outputRange: [189, 411], // From static position to pink area bottom - 15px
      }),
      pinkSwipeTranslateY // Add the stage 2 swipe offset
    ),
    pinkPullTranslateY // Add stage 1 pink pull (will be 0 when not in stage 1)
  );

  // Manual pull down transform - moves entire header down to reveal grey area above
  const manualPullTranslateY = manualPullAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 300], // Pull down 300px (reduced by 100px) to reveal grey area above
  });


  // Dynamic top border radius - disappears when pulled
  const topBorderRadius = manualPullAnimation.interpolate({
    inputRange: [0, 0.1, 1],
    outputRange: [20, 5, 0], // From 20px to 0px radius when pulled
  });

  // Keep normal shadow for the header (lower section needs shadow)
  // Only the top border radius changes to merge with extended area

  // Arrow rotation and icon based on expand stage
  const getArrowRotation = () => {
    if (expandStage === 0) return '0deg';   // Down arrow (collapsed - default)
    if (expandStage === 1) return '0deg';   // Double down arrow (stage 1)
    if (expandStage === 2) return '0deg';   // Up arrow for stage 2
    return '0deg'; // Default rotation
  };

  const getArrowIcon = () => {
    if (expandStage === 2) return 'chevron-up'; // Up arrow for stage 2
    return 'chevron-down'; // Down arrow for stages 0 and 1
  };

  // NO PanResponders - gesture handling moved to stage-specific components

  // NO PanResponders - all gesture handling moved to individual stage components



  return (
    <Animated.View 
      style={[{
      position: 'relative',
      overflow: 'visible',
      zIndex: 300,
      // Remove border, try background shadow simulation
      marginBottom: 15, // Space for shadow simulation
      transform: [{ translateY: manualPullTranslateY }],
    }, style]}>
      
      
      {/* Floating Chart Square */}
      <ChartBoxCategory 
        activeChart={activeChart} 
        setActiveChart={setActiveChart} 
        expandStage={expandStage} 
        onDownwardSwipe={showTestBox1}
      />

      {/* Monthly Chart Box */}
      <ChartBoxMonthly 
        expandStage={expandStage}
        onDownwardSwipe={showTestBox1}
      />
      

      {/* Shadow Mask - Covers shadow above header top section */}
      <Animated.View style={{
        position: 'absolute',
        top: -10, // Cover shadow area above
        left: 0,
        right: 0,
        height: 15, // Same as shadow height + buffer
        backgroundColor: theme.colors.gray100, // Match transaction pills color
        zIndex: 1, // Lower z-index so FastInfo content can cover it
        transform: [{ translateY: headerTranslateY }],
      }} />

      {/* Header Top Section - Separate Container, No Shadow */}
      <Animated.View style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 120, // Upper part height
        backgroundColor: theme.colors.gray100,
        borderTopLeftRadius: topBorderRadius,
        borderTopRightRadius: topBorderRadius,
        zIndex: 10, // Higher than bottom section and hidden box (covers hidden box)
        overflow: 'visible', // Changed from hidden to allow proper layering
        transform: [{ translateY: headerTranslateY }],
        // NO shadow properties - completely removed
        ...SHADOWS.none,
      }}>
        
        
        {/* Header Controls */}
        <View style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingHorizontal: theme.spacing.containerPadding,
          paddingTop: 0,
          marginBottom: 0,
          zIndex: 3,
        }}>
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
          
        </View>

        {/* Card top section */}
        <View style={{
          backgroundColor: theme.colors.gray100,
          paddingTop: theme.spacing.lg,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: 0,
          height: 120,
          zIndex: 1,
        }}>
          {children}
          
          {/* Card Chip - hidden when header is moved up (stage 1+) */}
          {expandStage === 0 && (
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
          )}
          
          {/* Card Numbers - hidden when header is moved up (stage 1+) */}
          {expandStage === 0 && (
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
          )}
        </View>
        
        {/* Magnetic Strip */}
        <View style={{
          position: 'absolute',
          top: 119,
          left: 0,
          right: 0,
          height: 35,
          backgroundColor: '#2c2c2c',
          opacity: 0.3,
          zIndex: 100,
        }} />
        
        {/* Balance Display - hidden when header is moved up (stage 1+) */}
        {expandStage === 0 && (
          <View style={{
            position: 'absolute',
            top: 129,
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
                {balanceHidden ? '••••••• Ft' : '485,340 Ft'}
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
        )}
        
        
      </Animated.View>
      
      {/* Header Bottom Section - With integrated shadow */}
      <Animated.View style={{
        position: 'absolute',
        top: 120, // Start where top section ends
        height: 84, // Bottom part height (204 - 120)
        left: 0,
        right: 0,
        backgroundColor: theme.colors.gray100,
        borderBottomLeftRadius: theme.borderRadius.xl,
        borderBottomRightRadius: theme.borderRadius.xl,
        zIndex: 2, // Lower than top section
        overflow: 'visible', // Allow extension above and shadow below
        transform: [{ translateY: headerTranslateY }],
        // Apply native shadow
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 4,
      }}>
        {/* Plain gray extension that hangs above when moved up */}
        {(expandStage === 1 || expandStage === 2) && (
          <View style={{
            position: 'absolute',
            top: -160, // Extend 160px above to cover the area when moved up
            left: 0,
            right: 0,
            height: 160,
            backgroundColor: theme.colors.gray100, // Same gray as header
          }} />
        )}
        
        {/* Content that should be in bottom section */}
        {/* Magnetic Strip */}
        <View style={{
          position: 'absolute',
          top: -1, // Overlap slightly with top section
          left: 0,
          right: 0,
          height: 35,
          backgroundColor: '#2c2c2c',
          opacity: 0.3,
          zIndex: 100,
        }} />
        
        {/* Balance Display - hidden when header is moved up (stage 1+) */}
        {expandStage === 0 && (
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
                {balanceHidden ? '••••••• Ft' : '485,340 Ft'}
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
        )}
        
        
        
      </Animated.View>
      
      {/* Pink background content - animated height with extended top */}
      <Animated.View style={{
        position: 'absolute',
        top: expandStage === 1 ? -4 : Animated.multiply(pinkSwipeTranslateY, -1), // Stage 1: start at -4px (above status bar), Stage 2/3: Move top up by swipe amount
        left: 0,
        right: 0,
        height: expandStage === 1 ? 
          Animated.add(208, pinkPullAnimation.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 30] // Stage 1: base height 208px + stretches down 30px max
          })) : 
          Animated.add(pinkHeight, pinkSwipeTranslateY), // Stage 2: Extend height by swipe amount
        backgroundColor: '#dde4ea', // Noticeably darker
        borderTopLeftRadius: theme.borderRadius.lg,
        borderTopRightRadius: theme.borderRadius.lg,
        borderBottomLeftRadius: theme.borderRadius.xl,
        borderBottomRightRadius: theme.borderRadius.xl,
        zIndex: 1,
        // Shadow matching header bottom section
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 16,
        elevation: 8,
        transform: expandStage === 2 ? [
          { translateY: pinkSwipeTranslateY } // Stage 2: vertical swipe
        ] : [],
      }}>
        
        {/* Decorative Icons - Random pattern on pink background */}
        <DecorativeIcons 
          expandStage={expandStage}
          pinkHeight={expandStage === 1 ? 
            Animated.add(208, pinkPullAnimation.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 30]
            })) : 
            Animated.add(pinkHeight, pinkSwipeTranslateY)
          }
        />
        
      </Animated.View>
      
      
      {/* Floating Container with Colored Cards */}
      <ChartBars 
        expandStage={expandStage} 
        pinkPullTranslateY={pinkPullTranslateY}
        floatingContentIndex={floatingContentIndex}
        onFloatingContentChange={setFloatingContentIndex}
        onDownwardSwipe={showTestBox1}
      />

      
      
      {/* Animated Arrow Button for expand/collapse */}
      <Animated.View style={{
        position: 'absolute',
        top: expandStage === 1 ? stage1ButtonTop : dynamicButtonTop, // Use stage1ButtonTop in stage 1
        left: '50%',
        marginLeft: -15, // Back to original position
        width: 30,
        height: 30,
        zIndex: 9999999,
      }}>
        <View 
          style={{
            width: 50, // Larger touch area (10px more on each side)
            height: 50, // Larger touch area (10px more on each side)
            justifyContent: 'center',
            alignItems: 'center',
            marginLeft: -10, // Center the larger touch area over the button
            marginTop: -10,  // Center the larger touch area over the button
          }}
          // NO panHandlers - gestures handled by stage components
        >
          <View 
            style={{
              width: 30, // Visual button size stays the same
              height: 30, // Visual button size stays the same
              backgroundColor: theme.colors.primary, // Always turquoise
              borderRadius: 15,
              justifyContent: 'center',
              alignItems: 'center',
              ...SHADOWS.none,
            }}
          >
        <View style={{
          transform: [{ rotate: getArrowRotation() }],
        }}>
          {expandStage === 1 ? (
            // Double down arrow for stage 1
            <View style={{ alignItems: 'center' }}>
              <Ionicons 
                name="chevron-down" 
                size={16} 
                color="white" 
              />
              <Ionicons 
                name="chevron-down" 
                size={16} 
                color="white" 
                style={{ marginTop: -10 }}
              />
            </View>
          ) : expandStage === 2 ? (
            // Single up arrow for stage 2
            <Ionicons 
              name="chevron-up" 
              size={20} 
              color="white" 
            />
          ) : (
            // Single arrow for stage 0 only
            <Ionicons 
              name={getArrowIcon()} 
              size={20} 
              color="white" 
            />
          )}
        </View>
        
        {/* Semi-transparent white overlay for press state */}
        {isArrowPressed && (
          <View style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            borderRadius: 15,
            backgroundColor: 'rgba(255, 255, 255, 0.3)',
          }} />
        )}
        </View>
        </View>
      </Animated.View>
      
      
      {/* Calendar Button - same structure as category button */}
      {expandStage === 0 && (
        <Animated.View
          style={{
            position: 'absolute',
            top: 37, // Position for calendar button (moved 10px up)
            right: 27, // Moved 3px to the right
            width: 43,
            height: 43,
            zIndex: 100000002, // Higher than category button
            transform: [{ translateY: headerTranslateY }], // Follow header animation
          }}
        >
          <TouchableOpacity 
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: theme.colors.gray100, // Same as header background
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
            <Ionicons name="calendar-outline" size={21} color={theme.colors.gray500} />
          </TouchableOpacity>
        </Animated.View>
      )}
      
      {/* Category Button - animated to follow header movement */}
      {expandStage === 0 && (
        <Animated.View
          style={{
            position: 'absolute',
            top: 140, // Absolute position from top
            right: 25,
            width: 48,
            height: 48,
            zIndex: 100000001, // Higher than pull-down overlay
            transform: [{ translateY: headerTranslateY }], // Follow header animation
          }}
        >
          <TouchableOpacity 
            style={{
              width: '100%',
              height: '100%',
              backgroundColor: themeColor, // Dynamic theme color
              borderRadius: 24,
              justifyContent: 'center',
              alignItems: 'center',
              elevation: 10, // High elevation for Android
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
            onPressIn={() => setIsCategoryPressed(true)}
            onPressOut={() => setIsCategoryPressed(false)}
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
          {/* Semi-transparent white overlay for press state */}
          {isCategoryPressed && (
            <View style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderRadius: 24,
              backgroundColor: 'rgba(255, 255, 255, 0.3)',
            }} />
          )}
          </TouchableOpacity>
        </Animated.View>
      )}
      
      {/* Pull-down gesture overlay - positioned AFTER buttons so they work */}
      <View
        // NO panHandlers - gestures handled by stage components
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 200, // Cover the header area
          zIndex: 999, // Below buttons (calendar=1000, category=100000001) but above other elements
          backgroundColor: 'transparent',
        }}
      />
      
      {/* Extended header area revealed when pulled down */}
      <Animated.View style={{
        position: 'absolute',
        top: -400, // Above header (400px to accommodate extended pull)
        left: 0,
        right: 0,
        height: 400,
        backgroundColor: theme.colors.gray100, // Same as header card
        opacity: 1, // Always full opacity, no animation
        zIndex: 5, // Higher z-index to show FastInfo blocks above header card
        // No shadow - main container already provides shadow
        ...SHADOWS.none,
      }}>
        <FastInfo fastInfoConfig={fastInfoConfig} />
        <DecorativeIcons 
          expandStage={expandStage}
          pinkHeight={null}
        />
      </Animated.View>
      
    </Animated.View>
  );
});

export default BackHeader;