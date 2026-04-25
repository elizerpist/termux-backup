import React, { useState } from 'react';
import { View, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getFABColor } from './themeutils';

import { fabRotationInterpolate, fabRotationInterpolate2, fabScale, playFabAnimation1, playFabAnimation2, playFabAnimationToCheckmark, playFabAnimationBackToPlus, fabRotation } from './animations';

// Theme and styling
const theme = {
  colors: {
    primary: '#06b6d4',
    primaryDark: '#0891b2',
    white: '#ffffff',
  },
  shadows: {
    lg: {
      shadowColor: '#000',
      shadowOffset: {
        width: 0,
        height: 10,
      },
      shadowOpacity: 0.25,
      shadowRadius: 4,
      elevation: 5,
    },
  },
};

// FloatingActionButton component - custom highlight overlay
const FloatingActionButton = ({ onPress, size, icon, style, themeSettings }) => {
  const [isPressed, setIsPressed] = useState(false);
  const fabColor = getFABColor(themeSettings);

  return (
    <TouchableOpacity
      onPress={onPress}
      onPressIn={() => setIsPressed(true)}
      onPressOut={() => setIsPressed(false)}
      activeOpacity={1}
      style={[{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fabColor,
        alignItems: 'center',
        justifyContent: 'center',
        ...theme.shadows.lg,
      }, style]}
    >
      <Ionicons name={icon} size={size * 0.4} color={theme.colors.white} />
      {/* Semi-transparent white overlay for press state */}
      {isPressed && (
        <View style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: size / 2,
          backgroundColor: 'rgba(255, 255, 255, 0.3)',
        }} />
      )}
    </TouchableOpacity>
  );
};

export const FAB = ({ onFabClick, onCategoryConfirm, onTransactionSave, isMenuVisible, fabMenuVisible = false, isSettingsMode = false, isAddNewTransactionActive = false, addNewCategoryMenuVisible = false, modifyCategoryMenuVisible = false, iconManagementMenuVisible = false, categoryMenuVisible = false, calendarMenuVisible = false, categoryMenuContext = 'main', themeSettings }) => {
  // State determines what the FAB should look like
  const [fabState, setFabState] = React.useState('plus');
  
  // Debug state changes
  React.useEffect(() => {
    console.log('🔧 FAB STATE CHANGED TO:', fabState);
  }, [fabState]);
  
  // Track previous menu visibility for animation triggering
  const prevAddNewCategoryMenuVisible = React.useRef(addNewCategoryMenuVisible);
  const prevModifyCategoryMenuVisible = React.useRef(modifyCategoryMenuVisible);
  const prevCategoryMenuVisible = React.useRef(categoryMenuVisible);
  const prevCalendarMenuVisible = React.useRef(calendarMenuVisible);
  const prevFabMenuVisible = React.useRef(fabMenuVisible);

  // Update state based on props
  React.useEffect(() => {
    console.log('🎯 FAB state update - fabMenuVisible:', fabMenuVisible, 'categoryMenuVisible:', categoryMenuVisible, 'calendarMenuVisible:', calendarMenuVisible, 'isSettingsMode:', isSettingsMode, 'addNewCategoryMenuVisible:', addNewCategoryMenuVisible, 'modifyCategoryMenuVisible:', modifyCategoryMenuVisible);
    
    // Check if category editing menus are opening (trigger animation to checkmark)
    const categoryEditingMenuOpening = (
      (!prevAddNewCategoryMenuVisible.current && addNewCategoryMenuVisible) ||
      (!prevModifyCategoryMenuVisible.current && modifyCategoryMenuVisible)
    );
    
    // Check if category list menu is opening (trigger animation to plus)
    const categoryListMenuOpening = (
      (!prevCategoryMenuVisible.current && categoryMenuVisible)
    );

    // Check if calendar menu is opening (trigger animation to plus)
    const calendarMenuOpening = (
      (!prevCalendarMenuVisible.current && calendarMenuVisible)
    );

    // Check if category menus are closing (trigger animation back to plus)
    const categoryMenuClosing = (
      (prevAddNewCategoryMenuVisible.current && !addNewCategoryMenuVisible) ||
      (prevModifyCategoryMenuVisible.current && !modifyCategoryMenuVisible) ||
      (prevCategoryMenuVisible.current && !categoryMenuVisible)
    );

    // Check if calendar menu is closing (trigger animation back to plus)
    const calendarMenuClosing = (
      (prevCalendarMenuVisible.current && !calendarMenuVisible)
    );

    // Check if AddNewTransaction menu is opening (trigger animation to checkmark)
    const fabMenuOpening = (
      (!prevFabMenuVisible.current && fabMenuVisible)
    );
    
    // Debug: Log FAB menu transitions
    if (fabMenuOpening) {
      console.log('🎯 FAB MENU OPENING DETECTED: prevFabMenuVisible:', prevFabMenuVisible.current, '→ fabMenuVisible:', fabMenuVisible);
    }

    // Check if AddNewTransaction menu is closing (trigger animation back to plus)
    const fabMenuClosing = (
      (prevFabMenuVisible.current && !fabMenuVisible)
    );
    
    if (fabMenuClosing) {
      console.log('🎯 FAB MENU CLOSING DETECTED: prevFabMenuVisible:', prevFabMenuVisible.current, '→ fabMenuVisible:', fabMenuVisible);
    }

    // PRIORITY 1: FAB menu opening - highest precedence
    if (fabMenuOpening) {
      console.log('🎭 AddNewTransaction menu opening - animating FAB to checkmark (roll+pulse) - PRIORITY');
      playFabAnimationToCheckmark(() => {
        console.log('🎭 FAB animation completed - now checkmark');
        setFabState('check');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      prevFabMenuVisible.current = fabMenuVisible;
      return; // Don't set other states during opening animation
    }

    if (categoryEditingMenuOpening) {
      console.log('🎭 Category editing menu opening - animating FAB to checkmark');
      playFabAnimationToCheckmark(() => {
        console.log('🎭 FAB animation completed - now checkmark');
        setFabState('check');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      return; // Don't set other states during opening animation
    }

    if (categoryListMenuOpening) {
      console.log('🎭 Category list menu opening - animating FAB (stays plus)');
      playFabAnimation1(() => {
        console.log('🎭 FAB animation completed - stays plus');
        setFabState('plus');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      return; // Don't set other states during opening animation
    }

    if (calendarMenuOpening) {
      console.log('🎭 Calendar menu opening - animating FAB (stays plus)');
      playFabAnimation1(() => {
        console.log('🎭 FAB animation completed - stays plus');
        setFabState('plus');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      return; // Don't set other states during opening animation
    }

    if (categoryMenuClosing) {
      // If FAB menu is visible (category pill was selected), animate to checkmark
      if (fabMenuVisible) {
        console.log('🎭 Category menu closing with FAB menu visible (colored pill selected) - animating FAB to checkmark');
        playFabAnimationToCheckmark(() => {
          console.log('🎭 FAB roll animation completed - to checkmark state (save button)');
          setFabState('check');
        });
      } else {
        console.log('🎭 Category menu closing - animating FAB back to plus with roll');
        playFabAnimationBackToPlus(() => {
          console.log('🎭 FAB roll animation completed - back to plus state');
          setFabState('plus');
        });
      }
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      return; // Don't set other states during closing animation
    }

    if (calendarMenuClosing) {
      console.log('🎭 Calendar menu closing - animating FAB back to plus with roll');
      playFabAnimationBackToPlus(() => {
        console.log('🎭 FAB roll animation completed - back to plus state');
        setFabState('plus');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      prevFabMenuVisible.current = fabMenuVisible;
      return; // Don't set other states during closing animation
    }


    if (fabMenuClosing) {
      console.log('🎭 AddNewTransaction menu closing - animating FAB back to plus with roll');
      playFabAnimationBackToPlus(() => {
        console.log('🎭 FAB roll animation completed - back to plus state');
        setFabState('plus');
      });
      // Update refs immediately after triggering animation
      prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
      prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
      prevCategoryMenuVisible.current = categoryMenuVisible;
      prevCalendarMenuVisible.current = calendarMenuVisible;
      prevFabMenuVisible.current = fabMenuVisible;
      return; // Don't set other states during closing animation
    }

    // Update refs for next comparison (only if no animations triggered)
    prevAddNewCategoryMenuVisible.current = addNewCategoryMenuVisible;
    prevModifyCategoryMenuVisible.current = modifyCategoryMenuVisible;
    prevCategoryMenuVisible.current = categoryMenuVisible;
    prevCalendarMenuVisible.current = calendarMenuVisible;
    prevFabMenuVisible.current = fabMenuVisible;

    // Static states (no animation)
    if (fabMenuVisible) {
      // AddNewTransaction menu visible - FAB is save button (checkmark)
      console.log('🎯 AddNewTransaction menu visible - FAB stays at CHECK (save button)');
      setFabState('check');
      return;
    }

    if (addNewCategoryMenuVisible || modifyCategoryMenuVisible) {
      // Category editing mode - already at checkmark (from opening animation)
      console.log('🎯 Category editing menu visible - FAB stays at CHECK');
      setFabState('check');
      return;
    }
    
    if (categoryMenuVisible) {
      // Category list menu - FAB stays at plus (just viewing, not editing)
      console.log('🎯 Category list menu visible - FAB stays at PLUS');
      setFabState('plus');
      return;
    }
    
    if (isSettingsMode) {
      console.log('🎯 Settings mode - animating FAB to CHECK');
      playFabAnimationToCheckmark(() => {
        console.log('🎭 Settings animation completed - now checkmark');
        setFabState('check');
      });
      return;
    }
    
    // Default state - animate to plus if not already
    if (fabState !== 'plus') {
      console.log('🎭 Animating FAB to default PLUS state');
      playFabAnimation1(() => {
        console.log('🎭 Default animation completed - now plus');
        setFabState('plus');
      });
    } else {
      console.log('🎯 FAB already at PLUS state');
    }
  }, [isSettingsMode, isAddNewTransactionActive, isMenuVisible, fabMenuVisible, categoryMenuVisible, calendarMenuVisible, categoryMenuContext, addNewCategoryMenuVisible, modifyCategoryMenuVisible]);
  
  const handleFabClick = () => {
    console.log('🎭 FAB clicked - current state:', fabState);
    console.log('🎭 FAB clicked - fabMenuVisible:', fabMenuVisible);
    console.log('🎭 FAB clicked - onTransactionSave exists:', !!onTransactionSave);
    
    // AddNewTransaction menu mode - FAB is save button
    if (fabMenuVisible) {
      console.log('🎭 AddNewTransaction menu mode - FAB is save button');
      console.log('🎭 onTransactionSave type:', typeof onTransactionSave);
      if (onTransactionSave) {
        console.log('🎭 CALLING onTransactionSave...');
        onTransactionSave();
        console.log('🎭 onTransactionSave called successfully');
      } else {
        console.warn('🚨 onTransactionSave is not available!');
      }
      // Don't animate here - let useEffect handle the state transition
      console.log('🎭 Transaction save triggered - useEffect will handle FAB state');
      return; // Don't proceed with other animations
    }

    // Category editing mode - FAB is confirm/save button
    if (addNewCategoryMenuVisible || modifyCategoryMenuVisible) {
      console.log('🎭 Category editing mode - FAB is confirm button');
      if (onCategoryConfirm) {
        onCategoryConfirm();
      }
      // Don't animate here - let useEffect handle the state transition
      console.log('🎭 Category save triggered - useEffect will handle FAB state');
      return; // Don't proceed with other animations
    }
    
    // Only handle non-category interactions - normal FAB functionality
    if (isSettingsMode) {
      // Settings mode - no animation, just trigger click
      console.log('🎭 Settings mode - FAB clicked');
    } else {
      // Normal FAB functionality - no X state, just plus
      console.log('🎭 Normal FAB click - remaining as plus');
    }
    
    if (onFabClick) {
      onFabClick();
    }
  };

  return (
    <View style={styles.fabContainer}>
      <Animated.View style={[
        styles.fab,
        { 
          transform: [
            // Animated rotation using interpolations for smooth spinning
            { rotate: fabRotationInterpolate }, 
            { scale: fabScale }
          ],
          opacity: 1 
        }
      ]}>
        <FloatingActionButton 
          onPress={handleFabClick}
          size={66}
          icon={fabState === 'check' ? 'checkmark' : 'add'}
          style={{ shadowColor: '#000', opacity: 1 }}
          themeSettings={themeSettings}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  fabContainer: {
    // Remove absolute positioning - parent App.js container handles it
    alignSelf: 'center',
    zIndex: 9100, // Higher than BottomNav (9000) but below FastInfo (9200)
    elevation: 25, // High elevation to be on top
    opacity: 1, // Always visible
  },
  
  fab: {
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 1, // Always visible
  },
});

export default FAB;