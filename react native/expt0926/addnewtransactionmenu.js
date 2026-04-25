import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  PanResponder,
  Easing,
} from 'react-native';
// StatusBar import removed to prevent edge-to-edge warnings
import { Ionicons } from '@expo/vector-icons';
import { AddNewTransactionMenuContent } from './addnewtransactionmenucontent';
import { slideUpAnimation, slideDownAnimation, createSlideInterpolation } from './animations';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray500: '#64748b',        // Secondary text
    gray800: '#1e293b',        // Primary text
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
  },
  typography: {
    base: {
      fontSize: 14,
      lineHeight: 20,
    },
  },
  borderRadius: {
    button: 25,              // Pill-shaped border radius
  },
};

// Custom button component with white overlay highlight
const CustomButton = ({ onPress, style, textStyle, children }) => {
  const [isPressed, setIsPressed] = useState(false);

  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      activeOpacity={1}
      style={style}
    >
      <Text style={textStyle}>{children}</Text>
      {/* Semi-transparent white overlay for press state */}
      {isPressed && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: theme.borderRadius.button,
          backgroundColor: 'rgba(255, 255, 255, 0.3)',
        }} />
      )}
    </TouchableOpacity>
  );
};

/**
 * AddNewTransactionMenu component
 * Blank menu that appears when FAB is pressed
 */
export const AddNewTransactionMenu = ({
  visible,
  line2Position,
  line5Position,
  currentTab = 'expense',
  onCancel,
  onAdd,
  selectedCategory,
  onCategoryPress,
  resetForm = false,
  onResetComplete,
  onFabSave, // New prop to handle FAB save clicks
  style = {},
}) => {
  const slideAnimation = useRef(new Animated.Value(0)).current; // Use useRef instead of useState
  const bottomExpansionAnimation = useRef(new Animated.Value(0)).current; // Use useRef instead of useState
  const contentRef = useRef(null); // Add ref to access content component's handleSave
  const [isAnimating, setIsAnimating] = useState(false);
  
  // Handle FAB save clicks by triggering the form's handleSave method
  React.useEffect(() => {
    if (onFabSave && contentRef.current && contentRef.current.handleSave) {
      console.log('🔗 AddNewTransactionMenu: Registering form save function with App.js');
      console.log('🔗 ContentRef.current.handleSave exists:', typeof contentRef.current.handleSave);
      // Expose the content's handleSave method to parent
      onFabSave(contentRef.current.handleSave);
    } else {
      console.warn('🔗 AddNewTransactionMenu: Cannot register save function - missing refs:', {
        onFabSave: !!onFabSave,
        contentRef: !!contentRef.current,
        handleSave: !!(contentRef.current && contentRef.current.handleSave)
      });
    }
  }, [onFabSave, visible]); // Re-run when menu becomes visible

  // Additional useEffect to handle delayed ref registration
  React.useEffect(() => {
    if (visible && onFabSave && contentRef.current && contentRef.current.handleSave) {
      // Delay slightly to ensure ref is fully set
      const timer = setTimeout(() => {
        if (contentRef.current && contentRef.current.handleSave) {
          console.log('🔗 AddNewTransactionMenu: Delayed registration successful');
          onFabSave(contentRef.current.handleSave);
        } else {
          console.warn('🔗 AddNewTransactionMenu: Delayed registration failed - ref still not available');
        }
      }, 100); // 100ms delay
      
      return () => clearTimeout(timer);
    }
  }, [visible]); // Only run when visibility changes
  
  
  // Get header title based on current tab
  const getHeaderTitle = () => {
    switch (currentTab) {
      case 'income':
        return 'Új bevételi tranzakció';
      case 'expense':
        return 'Új kiadási tranzakció';
      case 'main':
      default:
        return 'Új tranzakció';
    }
  };
  
  useEffect(() => {
    if (visible) {
      setIsAnimating(true);
      // Centralized slide up animation
      slideUpAnimation(slideAnimation, 192).start(() => {
        setIsAnimating(false);
      });
    } else if (slideAnimation._value > 0) {
      setIsAnimating(true);
      // Centralized slide down animation
      slideDownAnimation(slideAnimation, 192).start(() => {
        setIsAnimating(false);
      });
    }
  }, [visible]);
  
  // Only unmount when fully closed and not animating
  if (!visible && !isAnimating && slideAnimation._value === 0) return null;

  console.log('AddNewTransactionMenu rendering:', { visible, line2Position, line5Position });

  const headerBottomHeight = 60; // Distance between line1 and line2 (264 - 204 = 60px)
  const fabDistance = 34; // Distance from FAB to screen bottom (matches fab.js bottom: 34)
  // Distance from fabline to purple bottom top should equal line1-line2 distance (60px)
  const bottomSectionHeight = headerBottomHeight + 15; // 15px taller
  
  // Centralized slide interpolation
  const menuHeight = line5Position - line2Position;
  const slideTranslateY = createSlideInterpolation(slideAnimation, menuHeight);

  // Bottom expansion animation - extends the menu bottom downward
  const bottomExpansionHeight = bottomExpansionAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 150], // Expand bottom by max 150px
  });

  // Turquoise button follows the expansion
  const buttonTranslateY = bottomExpansionAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 150], // Move button down with expansion
  });
  
  // Create PanResponder for swipe down gesture on menu bottom (like backheader stage 2)
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Allow swipe down (same logic as backheader stage 2)
      return Math.abs(gestureState.dy) > 20 && gestureState.dy > 0;
    },
    onPanResponderMove: (evt, gestureState) => {
      // Real-time tracking exactly like backheader stage 2
      if (gestureState.dy > 15) { // Start tracking from 15px movement (same as stage 2)
        const swipeProgress = Math.min(gestureState.dy / 150, 1); // Max 150px expansion
        console.log('AddNewTransactionMenu swipe progress:', swipeProgress, 'dy:', gestureState.dy);
        bottomExpansionAnimation.setValue(swipeProgress);
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      // Check if it was a tap (small movement) or a swipe (larger movement)
      if (Math.abs(gestureState.dy) < 20 && Math.abs(gestureState.dx) < 20) {
        // Tap detected - snap back
        Animated.timing(bottomExpansionAnimation, {
          toValue: 0,
          duration: 192,
          useNativeDriver: false,
        }).start();
      } else {
        // Swipe detected - similar to backheader logic
        if (gestureState.dy > 75) {
          // Commit to expanded state
          Animated.timing(bottomExpansionAnimation, {
            toValue: 1,
            duration: 192,
            useNativeDriver: false,
          }).start();
        } else {
          // Snap back to collapsed state
          Animated.timing(bottomExpansionAnimation, {
            toValue: 0,
            duration: 192,
            useNativeDriver: false,
          }).start();
        }
      }
    },
  });
  
  return (
    <>
      <Animated.View style={[
          styles.menuContainer,
          {
            top: line2Position,
            // Remove animated height to prevent native driver errors
            // height: Animated.add(menuHeight, bottomExpansionHeight), // Dynamic height with expansion
            transform: [{ translateY: slideTranslateY }],
          },
          style
        ]}>
        {/* Menu Header - under line2 */}
        <View style={[styles.menuHeader, { height: headerBottomHeight }]}>
          <View style={styles.headerInner}>
            {/* Back Arrow - Left Side */}
            <View style={[styles.backButtonWrapper, { marginLeft: 12, zIndex: 1001 }]}>
              <TouchableOpacity 
                style={[styles.backButtonContainer, { zIndex: 1001 }]} 
                onPress={onCancel}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="arrow-back" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>
            
            <Text style={styles.menuHeaderText}>{getHeaderTitle()}</Text>
            
            {/* Right spacer to center text */}
            <View style={{ width: 56 }} />
          </View>
        </View>
      
      {/* Menu Content */}
      <View style={[styles.menuContent, { marginTop: -30 }]}>
        <AddNewTransactionMenuContent 
          ref={contentRef}
          visible={visible}
          selectedCategory={selectedCategory}
          onCategoryPress={onCategoryPress}
          currentTab={currentTab}
          onAdd={onAdd}
          resetForm={resetForm}
          onResetComplete={onResetComplete}
        />
      </View>
      
      {/* Menu Bottom - above fabline with PanResponder */}
      <Animated.View 
        style={[
          styles.menuBottom, 
          { 
            // Remove animated height to prevent native driver errors
            // height: Animated.add(bottomSectionHeight + 20, bottomExpansionHeight), // Expand with animation
          }
        ]}
      >
        {/* Swipe area - covers the entire bottom section */}
        <View 
          style={{ 
            position: 'absolute', 
            top: 0, 
            left: 0, 
            right: 0, 
            bottom: 0, // Cover entire bottom area
            zIndex: 10 // Higher z-index to capture gestures
          }}
          {...panResponder.panHandlers}
        />
        
      </Animated.View>
    </Animated.View>
    </>
  );
};

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.white, // White background
    zIndex: 25, // Higher than Category Menu (20)
    borderTopLeftRadius: 30,     // Match header radius
    borderTopRightRadius: 30,    // Match header radius
    borderWidth: 1,              // Full border
    borderColor: theme.colors.gray200, // Grey border color
    borderBottomWidth: 0,        // No bottom border
    overflow: 'hidden',          // Ensure children respect border radius
    elevation: 0,                // No elevation to prevent override
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.white,
    borderTopLeftRadius: 30,     // Header card matching radius
    borderTopRightRadius: 30,    // Header card matching radius
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
    marginTop: -3,
  },
  
  // Back Button Wrapper
  backButtonWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  
  // Back Button Container
  backButtonContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  
  // Menu Content Styles
  menuContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'stretch', // Allow full width
  },
  
  menuText: {
    textAlign: 'center',
    fontSize: 18,
    color: theme.colors.gray500,
  },
  
  // Menu Bottom Styles
  menuBottom: {
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20, // Same as transaction pills
  },
  
  // Bottom Action Buttons
  bottomButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    gap: 15, // Same gap as transaction pills
  },
  
  // Cancel Button (Grey)
  cancelButton: {
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 12,
    minHeight: 40,
    flex: 1, // Take equal space like transaction pills
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Add Button (Turquoise)
  addButton: {
    backgroundColor: theme.colors.primary,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 15,
    minHeight: 52,
    flex: 1, // Take equal space like transaction pills
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3, // Higher than menu container
  },
  
  // Cancel Button Text
  cancelButtonText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray500,
    fontWeight: '600',
  },
  
  // Add Button Text
  addButtonText: {
    fontSize: 16,
    color: theme.colors.white,
    fontWeight: '600',
  },
  
});

// Export default
export default AddNewTransactionMenu;