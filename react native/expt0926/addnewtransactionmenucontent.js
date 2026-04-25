import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  PanResponder,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
// import { TimePickerMenu } from './timepickermenu';
import { DatePickerMenu } from './datepickermenu';
import TimePickerTest from './timepicker-test';
import { TimePickerModal } from './timepicker-modal';
import { TimePickerInline } from './timepicker-inline';
import { TimePickerOverlay } from './timepicker-overlay';
import SlotManager from './SlotManager';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray400: '#94a3b8',        // Placeholder text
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

const { width: screenWidth } = Dimensions.get('window');

// Category data (same as in CategoryCard)
const categories = [
  { id: 1, name: 'Élelmiszer', icon: 'cart-outline', color: '#22c55e' },
  { id: 2, name: 'Közlekedés', icon: 'car-outline', color: '#3b82f6' },
  { id: 3, name: 'Szórakozás', icon: 'game-controller-outline', color: '#a855f7' },
  { id: 4, name: 'Számlák', icon: 'document-text-outline', color: '#ef4444' },
  { id: 5, name: 'Vásárlás', icon: 'bag-outline', color: '#f59e0b' },
  { id: 6, name: 'Egészség', icon: 'medical-outline', color: '#ec4899' },
  { id: 7, name: 'Oktatás', icon: 'school-outline', color: '#8b5cf6' },
  { id: 8, name: 'Egyéb', icon: 'ellipsis-horizontal-outline', color: '#64748b' },
];

/**
 * SwipeDatePill component
 * Date picker with swipe functionality for the FAB menu
 */
const SwipeDatePill = ({ selectedDate, onDateChange, pressedElement, setPressedElement }) => {
  // Parse the selectedDate string (format: "YYYY/MM/DD") into a Date object
  const parseSelectedDate = (dateStr) => {
    if (typeof dateStr === 'string' && dateStr.includes('/')) {
      const [year, month, day] = dateStr.split('/').map(Number);
      return new Date(year, month - 1, day); // month is 0-indexed in Date constructor
    }
    return new Date(); // fallback to current date
  };
  
  const [currentDate, setCurrentDate] = useState(parseSelectedDate(selectedDate));
  const [hasMoved, setHasMoved] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  
  console.log('🔄 SwipeDatePill rendering! Selected date:', selectedDate, 'Current date:', currentDate);
  
  // Update currentDate when selectedDate prop changes
  React.useEffect(() => {
    const newDate = parseSelectedDate(selectedDate);
    setCurrentDate(newDate);
    console.log('📅 SwipeDatePill selectedDate changed to:', selectedDate, 'parsed as:', newDate);
  }, [selectedDate]);
  
  // Animated values
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
  };

  const changeDate = (days) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + days);
    setCurrentDate(newDate);
    const formattedDate = formatDate(newDate);
    onDateChange(formattedDate);
    console.log('📅 SwipeDatePill date changed by', days, 'days to:', formattedDate);
  };

  const animateButton = (pressed) => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: pressed ? 0.95 : 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: pressed ? 0.8 : 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Simple PanResponder: swipe up = +1 day, swipe down = -1 day
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true, // Capture immediately for swipes
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Respond to any vertical movement, even tiny ones
      return Math.abs(gestureState.dy) > 0.1;
    },
    onMoveShouldSetPanResponderCapture: (evt, gestureState) => {
      // Don't capture, let other components handle their touches
      return false;
    },
    onPanResponderTerminationRequest: () => true, // Allow termination for other touches

    onPanResponderGrant: (evt, gestureState) => {
      setHasMoved(false);
      animateButton(true);
      console.log('👆 SwipeDatePill touch started');
    },

    onPanResponderMove: (evt, gestureState) => {
      const { dy, vy } = gestureState; // vy is velocity in Y direction
      
      // Make swipe UP much more sensitive than swipe DOWN
      const upThreshold = 0.05;    // Extremely sensitive for up
      const downThreshold = 1.5;   // Normal sensitivity for down  
      const upVelocity = 0.001;    // Any tiny upward velocity
      const downVelocity = 0.05;   // Velocity threshold for down
      
      if (!hasMoved) {
        // Check for swipe UP (negative dy means moving up) - ULTRA SENSITIVE
        if (dy < -upThreshold || vy < -upVelocity) {
          setHasMoved(true);
          changeDate(1); // Swipe UP = next day (+1)
          console.log('📅 SwipeDatePill Swipe UP: +1 day (dy:', dy, 'vy:', vy, ')');
        } 
        // Check for swipe DOWN (positive dy means moving down) - LESS SENSITIVE
        else if (dy > downThreshold || vy > downVelocity) {
          setHasMoved(true);
          changeDate(-1); // Swipe DOWN = previous day (-1)
          console.log('📅 SwipeDatePill Swipe DOWN: -1 day (dy:', dy, 'vy:', vy, ')');
        }
      }
    },

    onPanResponderRelease: (evt, gestureState) => {
      setHasMoved(false);
      animateButton(false);
    },
  });

  const handleCalendarPress = () => {
    console.log('📅 Calendar icon pressed - OPENING DATE PICKER!');
    setDatePickerVisible(true);
    console.log('📅 Calendar icon pressed - datePickerVisible set to true');
  };

  const handleDatePickerClose = () => {
    setDatePickerVisible(false);
  };

  const handleDateChange = (year, month, day) => {
    const newDate = new Date(year, month, day);
    setCurrentDate(newDate);
    const formattedDate = formatDate(newDate);
    onDateChange(formattedDate);
    console.log('Date picker date changed to:', formattedDate);
  };

  return (
    <>
      {/* Larger gesture area around the date pill */}
      <View
        style={styles.datePickerGestureArea}
        {...panResponder.panHandlers}
      >
        <Animated.View
          style={[
            styles.datePickerPill,
            {
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
        <TouchableOpacity 
          style={styles.datePickerTouchable}
          activeOpacity={1}
          onPressIn={() => {
            console.log('📅 Date picker PRESS IN');
            setPressedElement('date');
          }}
          onPressOut={() => {
            console.log('📅 Date picker PRESS OUT');
            setPressedElement(null);
          }}
        >
          <Text style={styles.datePickerText}>{selectedDate}</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          onPress={handleCalendarPress}
          activeOpacity={0.7}
          style={[styles.calendarIconButton, { zIndex: 1000 }]}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="calendar-outline" size={20} color={theme.colors.gray500} />
        </TouchableOpacity>
        
          {pressedElement === 'date' && (
            <View style={styles.pressOverlay} />
          )}
        </Animated.View>
      </View>

      {/* Date Picker Modal */}
      <DatePickerMenu
        visible={datePickerVisible}
        onClose={handleDatePickerClose}
        onDateChange={handleDateChange}
        initialYear={currentDate.getFullYear()}
        initialMonth={currentDate.getMonth()}
        initialDay={currentDate.getDate()}
      />
    </>
  );
};

/**
 * AddNewTransactionMenuContent component
 * Form content for adding new transactions
 */
export const AddNewTransactionMenuContent = forwardRef(({ visible, selectedCategory, onCategoryPress, currentTab = 'expense', onAdd, resetForm = false, onResetComplete }, ref) => {
  // Get category color - unified with CategoryCard using SlotManager
  const getCategoryColor = (category) => {
    if (!category) return theme.colors.gray400;
    
    // Primary: Use SlotManager colorSlot system (same as CategoryCard)
    if (category.colorSlot !== null && category.colorSlot !== undefined) {
      return SlotManager.colorConfig[category.colorSlot] || '#64748b';
    }
    
    // Fallback: Handle direct color properties from backend
    if (category.color) {
      if (Array.isArray(category.color)) {
        return category.color[0];
      }
      return category.color;
    }
    
    // Fallback: backgroundColor property
    if (category.backgroundColor) {
      return category.backgroundColor;
    }
    
    // Final fallback: default gray
    return '#64748b';
  };
  const [transactionName, setTransactionName] = useState('');
  const [amount, setAmount] = useState('');
  const currentDate = new Date();
  const [selectedDate, setSelectedDate] = useState(
    `${currentDate.getFullYear()}/${(currentDate.getMonth() + 1).toString().padStart(2, '0')}/${currentDate.getDate().toString().padStart(2, '0')}`
  );
  const [selectedTime, setSelectedTime] = useState(new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}));
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [pressedElement, setPressedElement] = useState(null);

  // Reset form fields only when resetForm prop is true
  useEffect(() => {
    if (resetForm) {
      console.log('🔄 Form reset requested - resetting AddNewTransactionMenu form fields');
      setTransactionName('');
      setAmount('');
      
      // Reset to current date and time
      const currentDate = new Date();
      const newDate = `${currentDate.getFullYear()}/${(currentDate.getMonth() + 1).toString().padStart(2, '0')}/${currentDate.getDate().toString().padStart(2, '0')}`;
      const newTime = currentDate.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'});
      
      setSelectedDate(newDate);
      setSelectedTime(newTime);
      
      // Notify parent that reset is complete
      if (onResetComplete) {
        onResetComplete();
      }
    }
  }, [resetForm, onResetComplete]); // Only reset when resetForm changes to true

  // Handle transaction save
  const handleSave = () => {
    if (!transactionName.trim()) {
      console.log('⚠️ Transaction name is required');
      return;
    }
    if (!amount.trim()) {
      console.log('⚠️ Amount is required');
      return;
    }
    if (!selectedCategory) {
      console.log('⚠️ Category selection is required');
      return;
    }

    // Determine transaction type based on currentTab (which contains activeTransactionTab from App.js)
    let transactionType;
    switch (currentTab) {
      case 'income':
        transactionType = 'income';
        break;
      case 'expense':
        transactionType = 'expense';
        break;
      case 'main':
      default:
        // This should not happen anymore since currentTab is now activeTransactionTab
        transactionType = 'expense';
        break;
    }

    const transactionData = {
      name: transactionName.trim(),
      amount: parseFloat(amount),
      type: transactionType,
      categoryId: selectedCategory.id,
      date: selectedDate,
      time: selectedTime,
      notes: '', // Could be added later if needed
    };

    console.log('🔍 DEBUG: currentTab value:', currentTab);
    console.log('🔍 DEBUG: transactionType determined:', transactionType);
    console.log('💾 Saving transaction:', transactionData);
    if (onAdd) {
      onAdd(transactionData);
    }
  };

  // Expose handleSave function via ref
  useImperativeHandle(ref, () => ({
    handleSave
  }));

  const handleCategoryPress = () => {
    if (onCategoryPress) {
      onCategoryPress();
    }
    console.log('Category selector pressed - delegating to parent');
  };

  const handleDatePress = () => {
    console.log('🗓️ DATE PICKER PRESSED!');
    setDatePickerVisible(true);
    console.log('Date picker pressed - opening date picker menu');
  };

  const handleTimePress = () => {
    console.log('⏰ TIME PICKER PRESSED!');
    setTimePickerVisible(true);
    console.log('Time picker pressed - opening OVERLAY time picker');
  };

  const handleTimeChange = (hour, minute) => {
    const timeString = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    setSelectedTime(timeString);
    console.log('Time changed to:', timeString);
  };

  const handleTimePickerClose = () => {
    setTimePickerVisible(false);
  };

  const handleDateChange = (year, month, day) => {
    const dateString = new Date(year, month, day).toLocaleDateString();
    setSelectedDate(dateString);
    console.log('Date changed to:', dateString);
  };

  const handleDatePickerClose = () => {
    setDatePickerVisible(false);
  };

  return (
    <View style={styles.contentContainer}>
      {/* Transaction Name Input */}
      {/* Perfect alignment with SearchPill at 366px */}
      <View style={[styles.inputGroup, { marginTop: 27 }]}>
        <Text style={styles.label}>Tranzakció neve</Text>
        <TextInput
          style={[styles.input, { width: '100%' }]}
          placeholder="Írja be a tranzakció nevét..."
          placeholderTextColor={theme.colors.gray400}
          value={transactionName}
          onChangeText={setTransactionName}
          autoFocus={false}
          blurOnSubmit={false}
        />
      </View>

      {/* Amount Input */}
      <View style={[styles.inputGroup, { marginTop: 5 }]}>
        <Text style={styles.label}>Összeg</Text>
        <View style={styles.amountInputContainer}>
          <TextInput
            style={styles.amountInput}
            placeholder="0"
            placeholderTextColor={theme.colors.gray400}
            value={amount}
            onChangeText={setAmount}
            keyboardType="numeric"
            autoFocus={false}
            blurOnSubmit={false}
          />
          <Text style={styles.currencySuffix}>Ft</Text>
        </View>
      </View>

      {/* Category Selector Pill */}
      <View style={[styles.inputGroup, { marginTop: 5 }]}>
        <Text style={styles.label}>Kategória</Text>
        <TouchableOpacity 
          style={[
            styles.categorySelector, 
            { 
              width: '100%',
              backgroundColor: selectedCategory ? getCategoryColor(selectedCategory) : '#f8f9fa',
              borderColor: selectedCategory ? getCategoryColor(selectedCategory) : theme.colors.gray200,
              zIndex: 1000, // Ensure category button is always clickable
            }
          ]}
          onPress={handleCategoryPress}
          onPressIn={() => setPressedElement('category')}
          onPressOut={() => setPressedElement(null)}
          activeOpacity={1}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
            <Text style={[
              styles.categorySelectorText, 
              { color: selectedCategory ? theme.colors.white : theme.colors.gray400, flex: 1 }
            ]}>
              {selectedCategory ? selectedCategory.name : 'Válasszon kategóriát'}
            </Text>
            <Text style={[
              styles.categorySelectorText,
              { color: selectedCategory ? theme.colors.white : theme.colors.gray400, marginLeft: 8 }
            ]}>
              >
            </Text>
          </View>
          {pressedElement === 'category' && (
            <View style={styles.pressOverlay} />
          )}
        </TouchableOpacity>
      </View>

      {/* Date and Time Picker Pills - Editable with Picker Button */}
      <View style={[styles.inputGroup, styles.dateTimeRow, { marginTop: 15 }]}>
        <View style={styles.dateGroup}>
          <Text style={styles.label}>Dátum</Text>
          <SwipeDatePill 
            selectedDate={selectedDate}
            onDateChange={(newDate) => {
              setSelectedDate(newDate);
              console.log('Date changed to:', newDate);
            }}
            pressedElement={pressedElement}
            setPressedElement={setPressedElement}
          />
        </View>
        
        <View style={styles.timeGroup}>
          <Text style={styles.label}>Idő</Text>
          <TouchableOpacity 
            style={styles.timePickerPill}
            onPress={handleTimePress}
            onPressIn={() => {
              console.log('⏰ Time picker PRESS IN');
              setPressedElement('time');
            }}
            onPressOut={() => {
              console.log('⏰ Time picker PRESS OUT');
              setPressedElement(null);
            }}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Text style={styles.timePickerText}>{selectedTime}</Text>
            <Ionicons name="time-outline" size={20} color={theme.colors.gray500} />
            {pressedElement === 'time' && (
              <View style={styles.pressOverlay} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Inline Time Picker - commented out, using Overlay instead */}
      {/* {timePickerVisible && (
        <TimePickerInline 
          onTimeChange={(hour, minute) => {
            const timeString = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
            setSelectedTime(timeString);
            console.log('Inline time changed:', timeString);
          }}
          initialHour={parseInt(selectedTime.split(':')[0]) || new Date().getHours()}
          initialMinute={parseInt(selectedTime.split(':')[1]) || new Date().getMinutes()}
        />
      )} */}

      {/* Date Picker Modal */}
      <DatePickerMenu
        visible={datePickerVisible}
        onClose={handleDatePickerClose}
        onDateChange={handleDateChange}
        initialYear={new Date(selectedDate).getFullYear() || new Date().getFullYear()}
        initialMonth={new Date(selectedDate).getMonth() || new Date().getMonth()}
        initialDay={new Date(selectedDate).getDate() || new Date().getDate()}
      />

      {/* Save Button */}
      {/* Save button moved to AddNewTransactionMenu bottom */}

      {/* Overlay Time Picker - New implementation with working ScrollView in Modal */}
      <TimePickerOverlay
        visible={timePickerVisible}
        onClose={handleTimePickerClose}
        onTimeChange={handleTimeChange}
        initialHour={parseInt(selectedTime.split(':')[0]) || new Date().getHours()}
        initialMinute={parseInt(selectedTime.split(':')[1]) || new Date().getMinutes()}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  contentContainer: {
    paddingHorizontal: 0, // No padding - full screen width
    paddingVertical: theme.spacing.lg,
    gap: theme.spacing.base,
  },
  
  inputGroup: {
    marginBottom: theme.spacing.base,
    paddingHorizontal: 20, // Add padding back to inputGroup level
  },
  
  label: {
    fontSize: theme.typography.base.fontSize,
    fontWeight: '600',
    color: theme.colors.gray500,
    marginBottom: theme.spacing.sm,
  },
  
  input: {
    backgroundColor: '#f8f9fa',          // Lighter grey to match SearchPill
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 12,
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray800,
    minHeight: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  // Amount Input Container with Ft suffix
  amountInputContainer: {
    backgroundColor: '#f8f9fa',          // Lighter grey to match SearchPill
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 4, // Slightly more padding to match original height
    minHeight: 40, // Same as original input
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  // Amount Input Field (without container styling)
  amountInput: {
    flex: 1,
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray800,
    paddingRight: theme.spacing.sm, // Small gap before "Ft"
    paddingVertical: 10, // Reduced to account for container padding
    includeFontPadding: false, // Android specific - removes extra padding
  },
  
  // Currency Suffix "Ft"
  currencySuffix: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray500,
    fontWeight: '500',
  },
  
  // Category Selector Pill
  categorySelector: {
    backgroundColor: '#f8f9fa',          // Lighter grey to match SearchPill
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 12,
    minHeight: 40,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  categorySelectorText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray400,    // Same as placeholder text
  },
  
  // Date Time Row Layout (exactly matching TransactionPills)
  dateTimeRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,                      // Same as transaction pills
    justifyContent: 'center',                   // Center pills like transaction pills  
    gap: 5,                                     // Reduced gap to give date pill more space
  },
  
  dateTimeGroup: {
    flex: 1, // Each takes equal width like TransactionPills
    marginBottom: theme.spacing.base,
  },
  
  // Date and time groups - time pill 5px smaller
  dateGroup: {
    flex: 1.05, // Slightly larger to compensate for smaller time pill
    marginHorizontal: 0, // No horizontal margin like transaction pills
    marginBottom: theme.spacing.base,
  },
  
  timeGroup: {
    flex: 0.95, // Smaller to reduce width by approximately 5px
    marginHorizontal: 0, // No horizontal margin like transaction pills  
    marginBottom: theme.spacing.base,
  },
  
  // Date Picker Gesture Area - 10px bigger around the pill, positioned 10px higher and 10px left
  datePickerGestureArea: {
    flex: 1,               // Take full width like timePickerPill
    paddingHorizontal: 10, // 10px extra touch area on left/right
    paddingVertical: 10,   // 10px extra touch area on top/bottom
    marginTop: -10,        // Move 10px higher
    marginLeft: -10,       // Move 10px to the left
  },

  // Date Picker Pill - Container (same as input)
  datePickerPill: {
    backgroundColor: '#f8f9fa',          // Lighter grey to match SearchPill
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 23.5,                 // Perfect pill shape for 47px height
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 10,                // Equal vertical padding for centered text
    height: 47,                         // Exact 47px height (45px + 2px)
    maxHeight: 47,                      // Enforce max height
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  // Time Picker Pill - Container (same as input)
  timePickerPill: {
    backgroundColor: '#f8f9fa',          // Lighter grey to match SearchPill
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 23.5,                 // Perfect pill shape for 47px height
    paddingHorizontal: theme.spacing.base,
    paddingVertical: 10,                // Equal vertical padding for centered text
    height: 47,                         // Same height as date picker
    maxHeight: 47,                      // Enforce max height
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  // Date Picker Text
  datePickerText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray400,    // Same as placeholder text
    flex: 1,
  },
  
  // Time Picker Text  
  timePickerText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray400,    // Same as placeholder text
    flex: 1,
  },
  
  // White overlay for press state
  pressOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: theme.borderRadius.button,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  
  // SwipeDatePill styles
  datePickerTouchable: {
    flex: 1,
    justifyContent: 'center',
  },
  
  calendarIconButton: {
    width: 30,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  // Save Button
  saveButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  saveButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  
});

// Export default
export default AddNewTransactionMenuContent;