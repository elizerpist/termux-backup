import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BubbleView } from './bubbleview';
import { CardView } from './cardview';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

export const Statistics = ({
  visible,
  line5Position,
  onClose,
  style = {},
  // Real backend data props for live visualization
  categories = [],
  currentMonthTransactions = [],
  selectedMonth,
  refreshTrigger = 0,
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [currentView, setCurrentView] = useState('bubble'); // 'bubble', 'card'
  const [timePeriod, setTimePeriod] = useState('month'); // 'month', 'year'
  const [currentDate, setCurrentDate] = useState({
    year: selectedMonth?.year || new Date().getFullYear(),
    month: selectedMonth?.month || new Date().getMonth()
  })
  
  // Sync currentDate with selectedMonth prop changes
  useEffect(() => {
    if (selectedMonth) {
      setCurrentDate({
        year: selectedMonth.year,
        month: selectedMonth.month
      });
    }
  }, [selectedMonth]);
  
  useEffect(() => {
    console.log('📊 Statistics visibility changed:', visible);
    if (visible) {
      console.log('📊 Statistics showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('📊 Statistics hiding');
      // No animation - instant hide
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as CategoryMenu and OptionsMenu
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine5Position = line5Position || defaultLine5Position;
  const menuHeight = actualLine5Position; // From top (0) to line5
  const headerBottomHeight = 50; // Same as categorymenu.js

  const slideTranslateY = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0], // No movement - always at top of screen
  });

  const menuOpacity = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1], // Fade in/out
  });

  const ViewToggleButton = ({ iconName, isActive, onPress }) => (
    <TouchableOpacity 
      style={[styles.viewButton, isActive && styles.viewButtonActive]} 
      onPress={onPress}
    >
      <Ionicons 
        name={iconName} 
        size={18} 
        color={isActive ? theme.colors.white : theme.colors.gray500} 
      />
    </TouchableOpacity>
  );

  const BackButton = ({ onPress }) => (
    <TouchableOpacity 
      style={styles.backButton} 
      onPress={onPress}
    >
      <Ionicons 
        name="arrow-back" 
        size={24} 
        color={theme.colors.gray800} 
      />
    </TouchableOpacity>
  );

  const TimePeriodToggle = ({ onPress }) => (
    <TouchableOpacity 
      style={styles.timePeriodToggle} 
      onPress={onPress}
      activeOpacity={0.7}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    >
      <Ionicons 
        name="calendar-outline" 
        size={24} 
        color={theme.colors.gray500} 
      />
    </TouchableOpacity>
  );
  
  // Format date display based on time period
  const formatDateDisplay = () => {
    if (timePeriod === 'month') {
      const date = new Date(currentDate.year, currentDate.month);
      return date.toLocaleDateString('hu-HU', { 
        year: 'numeric', 
        month: 'long' 
      });
    } else {
      return currentDate.year.toString();
    }
  };
  
  // Navigate to previous month/year
  const navigatePrevious = () => {
    if (timePeriod === 'month') {
      if (currentDate.month === 0) {
        setCurrentDate({ year: currentDate.year - 1, month: 11 });
      } else {
        setCurrentDate({ ...currentDate, month: currentDate.month - 1 });
      }
    } else {
      setCurrentDate({ ...currentDate, year: currentDate.year - 1 });
    }
  };
  
  // Navigate to next month/year
  const navigateNext = () => {
    if (timePeriod === 'month') {
      if (currentDate.month === 11) {
        setCurrentDate({ year: currentDate.year + 1, month: 0 });
      } else {
        setCurrentDate({ ...currentDate, month: currentDate.month + 1 });
      }
    } else {
      setCurrentDate({ ...currentDate, year: currentDate.year + 1 });
    }
  };

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: 34, // Start 10px lower (24px status bar + 10px extra)
          height: actualLine5Position - 34, // Adjust height to compensate for top offset
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity, // Add opacity animation
        },
        style
      ]}>
        {/* Menu Header - with back button and view toggle buttons */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
          <View style={styles.headerInner}>
            {/* Back Button */}
            <BackButton onPress={onClose} />
            
            <Text style={styles.menuHeaderText}>Statisztikák</Text>
            
            {/* View Toggle Buttons */}
            <View style={styles.viewToggleContainer}>
              <ViewToggleButton 
                iconName="radio-button-on" 
                isActive={currentView === 'bubble'} 
                onPress={() => setCurrentView('bubble')}
              />
              <ViewToggleButton 
                iconName="card" 
                isActive={currentView === 'card'} 
                onPress={() => setCurrentView('card')}
              />
            </View>
          </View>
        </View>
        
        {/* Secondary Header - Month/Year Selector */}
        <View style={styles.secondaryHeader}>
          <View style={styles.dateNavigator}>
            <TouchableOpacity 
              style={styles.navButton} 
              onPress={navigatePrevious}
              activeOpacity={0.7}
            >
              <Ionicons 
                name="chevron-back" 
                size={20} 
                color={theme.colors.gray800} 
              />
            </TouchableOpacity>
            
            <Text style={styles.dateText}>{formatDateDisplay()}</Text>
            
            <TouchableOpacity 
              style={styles.navButton} 
              onPress={navigateNext}
              activeOpacity={0.7}
            >
              <Ionicons 
                name="chevron-forward" 
                size={20} 
                color={theme.colors.gray800} 
              />
            </TouchableOpacity>
          </View>
          
          {/* Calendar Toggle Button - positioned at right edge */}
          <TimePeriodToggle 
            onPress={() => setTimePeriod(timePeriod === 'month' ? 'year' : 'month')}
          />
        </View>

      
      {/* Menu Content - Extended to bottom */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        {currentView === 'bubble' && (
          <BubbleView 
            timePeriod={timePeriod} 
            categories={categories}
            currentMonthTransactions={currentMonthTransactions}
            selectedMonth={currentDate}
            refreshTrigger={refreshTrigger}
          />
        )}
        {currentView === 'card' && (
          <CardView 
            timePeriod={timePeriod}
            categories={categories}
            currentMonthTransactions={currentMonthTransactions}
            selectedMonth={currentDate}
            refreshTrigger={refreshTrigger}
          />
        )}
      </View>
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like header card
    // No internal z-index - controlled by parent wrapper
    // No border radius - covers full screen
    // No shadow or elevation - completely shadow-free
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.gray100,
    // No border radius - covers full width
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0, // Remove padding since it's applied to parent
  },

  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  
  viewToggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  
  viewButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: theme.colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  viewButtonActive: {
    backgroundColor: theme.colors.primary,
  },

  timePeriodToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4, // Small gap from view buttons
  },
  
  // Secondary Header Styles
  secondaryHeader: {
    height: 50,
    backgroundColor: 'transparent',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  
  dateNavigator: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    textTransform: 'capitalize',
  },
  
  menuContent: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
  },
});