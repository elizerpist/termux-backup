/**
 * DatePickerMenu Component
 * Modal popup with native Android calendar-style date picker with month grid and day cards
 * Compatible with expt2 design system
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  Animated,
  Vibration,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { PanGestureHandler, GestureHandlerRootView } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';

const { width: screenWidth } = Dimensions.get('window');

// Hungarian month names - capitalized
const monthNames = [
  'Január', 'Február', 'Március', 'Április', 'Május', 'Június',
  'Július', 'Augusztus', 'Szeptember', 'Oktober', 'November', 'December'
];

// Hungarian day names
const dayNames = ['V', 'H', 'K', 'Sz', 'Cs', 'P', 'Sz'];

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray400: '#94a3b8',        // Placeholder text
    gray500: '#64748b',        // Secondary text
    gray600: '#475569',        // Day text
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

/**
 * DatePickerMenu component with native Android calendar style in Modal
 * @param {object} props - DatePicker properties
 * @param {boolean} props.visible - Modal visibility
 * @param {function} props.onClose - Close modal handler
 * @param {function} props.onDateChange - Date change handler (year, month, day)
 * @param {number} props.initialYear - Initial year value
 * @param {number} props.initialMonth - Initial month value (0-11)
 * @param {number} props.initialDay - Initial day value (1-31)
 */
export const DatePickerMenu = ({
  visible,
  onClose,
  onDateChange,
  initialYear = new Date().getFullYear(),
  initialMonth = new Date().getMonth(),
  initialDay = new Date().getDate(),
}) => {
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [selectedDay, setSelectedDay] = useState(initialDay);
  const [pressedDay, setPressedDay] = useState(null);
  const [pressedButton, setPressedButton] = useState(null);

  // Get days in month and starting day
  const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (year, month) => {
    const firstDay = new Date(year, month, 1).getDay();
    return firstDay === 0 ? 6 : firstDay - 1; // Convert Sunday=0 to Sunday=6, Monday=0
  };

  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
  const firstDay = getFirstDayOfMonth(selectedYear, selectedMonth);

  // Generate calendar grid
  const generateCalendarGrid = () => {
    const grid = [];
    const totalCells = Math.ceil((daysInMonth + firstDay) / 7) * 7;

    for (let i = 0; i < totalCells; i++) {
      const dayNumber = i - firstDay + 1;
      
      if (dayNumber <= 0 || dayNumber > daysInMonth) {
        // Empty cells
        grid.push({ 
          key: i, 
          day: null, 
          isEmpty: true 
        });
      } else {
        // Day cells
        grid.push({ 
          key: i, 
          day: dayNumber, 
          isEmpty: false,
          isSelected: dayNumber === selectedDay
        });
      }
    }

    return grid;
  };

  const calendarGrid = generateCalendarGrid();

  // Handle day selection
  const handleDayPress = (day) => {
    if (day && day !== selectedDay) {
      setSelectedDay(day);
      // No haptic feedback for day selection - only for month swipe
    }
  };

  const handleConfirm = () => {
    onDateChange(selectedYear, selectedMonth, selectedDay);
    onClose();
  };

  // Handle month navigation with haptic feedback
  const handleSwipeLeft = () => {
    // Haptic feedback for month swipe - same as time picker
    Vibration.vibrate(10); // Match time picker vibration
    
    let newMonth = selectedMonth;
    let newYear = selectedYear;
    
    if (selectedMonth < 11) {
      newMonth = selectedMonth + 1;
    } else {
      newMonth = 0;
      newYear = selectedYear + 1;
    }
    
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
    
    // Adjust day if it doesn't exist in new month
    const newDaysInMonth = getDaysInMonth(newYear, newMonth);
    const adjustedDay = selectedDay > newDaysInMonth ? newDaysInMonth : selectedDay;
    setSelectedDay(adjustedDay);
  };

  const handleSwipeRight = () => {
    // Haptic feedback for month swipe - same as time picker
    Vibration.vibrate(10); // Match time picker vibration
    
    let newMonth = selectedMonth;
    let newYear = selectedYear;
    
    if (selectedMonth > 0) {
      newMonth = selectedMonth - 1;
    } else {
      newMonth = 11;
      newYear = selectedYear - 1;
    }
    
    setSelectedMonth(newMonth);
    setSelectedYear(newYear);
    
    // Adjust day if it doesn't exist in new month
    const newDaysInMonth = getDaysInMonth(newYear, newMonth);
    const adjustedDay = selectedDay > newDaysInMonth ? newDaysInMonth : selectedDay;
    setSelectedDay(adjustedDay);
  };

  // Gesture handler for month swipe
  const onGestureEvent = ({ nativeEvent }) => {
    const { translationX, velocityX, state } = nativeEvent;
    
    if (state === 5) { // END state
      // Allow flexible swipe - short, medium, or long swipes
      if (Math.abs(translationX) > 30 || Math.abs(velocityX) > 300) {
        if (translationX > 0) {
          handleSwipeRight();
        } else {
          handleSwipeLeft();
        }
      }
    }
  };

  // Reset to initial values when modal opens
  useEffect(() => {
    if (visible) {
      setSelectedYear(initialYear);
      setSelectedMonth(initialMonth);
      setSelectedDay(initialDay);
    }
  }, [visible, initialYear, initialMonth, initialDay]);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={styles.modalContent}>
              {/* Date Picker Container */}
              <GestureHandlerRootView style={styles.datePickerContainer}>
                <PanGestureHandler
                  onGestureEvent={onGestureEvent}
                  onHandlerStateChange={onGestureEvent}
                  activeOffsetX={[-15, 15]}
                  failOffsetY={[-50, 50]}
                >
                  <View style={styles.calendarContainer} key={`${selectedYear}-${selectedMonth}`}>
                    {/* Header with month and year */}
                    <View style={styles.header}>
                      <TouchableOpacity 
                        style={styles.navButton} 
                        onPress={handleSwipeRight}
                      >
                        <Text style={styles.navButtonText}>‹</Text>
                      </TouchableOpacity>
                      
                      <View style={styles.dateHeaderContainer}>
                        <Text style={styles.yearText}>{selectedYear}</Text>
                        <Text style={styles.monthText}>{monthNames[selectedMonth]}</Text>
                      </View>
                      
                      <TouchableOpacity 
                        style={styles.navButton} 
                        onPress={handleSwipeLeft}
                      >
                        <Text style={styles.navButtonText}>›</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Day names header */}
                    <View style={styles.dayNamesRow}>
                      {dayNames.map((dayName, index) => (
                        <View key={index} style={styles.dayNameCell}>
                          <Text style={styles.dayNameText}>{dayName}</Text>
                        </View>
                      ))}
                    </View>

                    {/* Calendar Grid */}
                    <View style={styles.calendarGrid}>
                      {calendarGrid.map((cell) => (
                        <TouchableOpacity
                          key={cell.key}
                          style={[
                            styles.dayCell,
                            cell.isEmpty && styles.emptydayCell
                          ]}
                          onPress={() => handleDayPress(cell.day)}
                          onPressIn={() => setPressedDay(cell.day)}
                          onPressOut={() => setPressedDay(null)}
                          activeOpacity={1}
                          disabled={cell.isEmpty}
                        >
                          {!cell.isEmpty && (
                            <View style={[
                              styles.dayCard,
                              cell.isSelected && styles.selectedDayCard
                            ]}>
                              <Text style={[
                                styles.dayText,
                                cell.isSelected && styles.selectedDayText
                              ]}>
                                {cell.day}
                              </Text>
                              {/* White overlay for press state */}
                              {pressedDay === cell.day && (
                                <View style={[
                                  styles.dayPressOverlay,
                                  { borderRadius: cell.isSelected ? 18 : 0 }
                                ]} />
                              )}
                            </View>
                          )}
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </PanGestureHandler>
              </GestureHandlerRootView>

              {/* Modal Actions */}
              <View style={styles.modalActions}>
                <TouchableOpacity 
                  style={styles.cancelButton} 
                  onPress={onClose}
                  onPressIn={() => setPressedButton('cancel')}
                  onPressOut={() => setPressedButton(null)}
                  activeOpacity={1}
                >
                  <Text style={styles.cancelButtonText}>Mégse</Text>
                  {pressedButton === 'cancel' && (
                    <View style={styles.buttonPressOverlay} />
                  )}
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.confirmButton} 
                  onPress={handleConfirm}
                  onPressIn={() => setPressedButton('confirm')}
                  onPressOut={() => setPressedButton(null)}
                  activeOpacity={1}
                >
                  <Text style={styles.confirmButtonText}>Kiválaszt</Text>
                  {pressedButton === 'confirm' && (
                    <View style={styles.buttonPressOverlay} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

// Styles
const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalContent: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    margin: 0,              // Remove margins
    maxWidth: screenWidth,  // Full screen width
    width: '100%',          // Full screen width
    maxHeight: '80%',
  },

  datePickerContainer: {
    paddingVertical: theme.spacing.base,
  },
  
  calendarContainer: {
    backgroundColor: theme.colors.white,
  },
  
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.gray200,
  },
  
  navButton: {
    padding: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  navButtonText: {
    fontSize: 20,
    fontWeight: 'bold',
    color: theme.colors.gray800,
  },
  
  dateHeaderContainer: {
    alignItems: 'center',
    marginTop: -15, // Move 15px higher (10 + 5)
  },
  
  yearText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.gray500,
    marginBottom: -2, // Bring month text closer to year
  },
  
  monthText: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.gray800,
  },
  
  dayNamesRow: {
    flexDirection: 'row',
    backgroundColor: theme.colors.white,
    borderBottomWidth: 2,
    borderBottomColor: theme.colors.gray200,
  },
  
  dayNameCell: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  
  dayNameText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.gray600,
  },
  
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: theme.colors.white,
    paddingHorizontal: theme.spacing.base,
    paddingTop: theme.spacing.sm,
    minHeight: 240,
  },
  
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  emptydayCell: {
    opacity: 0,
  },
  
  dayCard: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  selectedDayCard: {
    backgroundColor: theme.colors.primary,
    borderRadius: 18,
  },
  
  dayText: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.gray600,
  },
  
  selectedDayText: {
    color: theme.colors.white,
    fontWeight: '700',
  },

  dayPressOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },

  buttonPressOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: theme.borderRadius.button,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },

  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 26, // Increased to match bottom padding
    paddingVertical: theme.spacing.base,
    gap: 15, // Same gap as transaction pills
    paddingBottom: 26, // Increased bottom padding to move buttons up
  },

  cancelButton: {
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15,    // Match transaction pills height
    flex: 1, // Take equal space like transaction pills
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  confirmButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15,    // Match transaction pills height
    flex: 1, // Take equal space like transaction pills
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  cancelButtonText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray500,
    fontWeight: '600',
  },

  confirmButtonText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.white,
    fontWeight: '600',
  },
});

export default DatePickerMenu;