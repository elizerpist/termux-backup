/**
 * TimePickerMenu Component
 * Modal popup with ScrollView-based time picker with native Android swipe behavior
 * Compatible with expt2 design system
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
  Vibration,
  Modal,
  TouchableOpacity,
  TouchableWithoutFeedback,
} from 'react-native';
import * as Haptics from 'expo-haptics';

const { height: screenHeight } = Dimensions.get('window');
const ITEM_HEIGHT = 40;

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

/**
 * TimePickerMenu component with ScrollView in Modal
 * @param {object} props - TimePicker properties
 * @param {boolean} props.visible - Modal visibility
 * @param {function} props.onClose - Close modal handler
 * @param {function} props.onTimeChange - Time change handler (hour, minute)
 * @param {number} props.initialHour - Initial hour value (0-23)
 * @param {number} props.initialMinute - Initial minute value (0-59)
 */
export const TimePickerMenu = ({
  visible,
  onClose,
  onTimeChange,
  initialHour = new Date().getHours(),
  initialMinute = new Date().getMinutes(),
}) => {
  const [selectedHour, setSelectedHour] = useState(initialHour);
  const [selectedMinute, setSelectedMinute] = useState(initialMinute);
  
  const hourScrollRef = useRef(null);
  const minuteScrollRef = useRef(null);

  // Generate hours (0-23) and minutes (0-59)
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 60 }, (_, i) => i);

  useEffect(() => {
    if (visible) {
      // Initial scroll to selected values when modal opens
      setTimeout(() => {
        hourScrollRef.current?.scrollTo({
          y: selectedHour * ITEM_HEIGHT,
          animated: false
        });
        minuteScrollRef.current?.scrollTo({
          y: selectedMinute * ITEM_HEIGHT,
          animated: false
        });
      }, 100);
    }
  }, [visible]);

  const handleHourScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(23, index));
    
    if (clampedIndex !== selectedHour) {
      // Haptic feedback on number change
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (error) {
        Vibration.vibrate(30); // Shorter vibration for scroll feedback
      }
      
      setSelectedHour(clampedIndex);
      console.log('Hour changed to:', clampedIndex);
    }
  };

  const handleMinuteScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(59, index));
    
    if (clampedIndex !== selectedMinute) {
      // Haptic feedback on number change
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (error) {
        Vibration.vibrate(30); // Shorter vibration for scroll feedback
      }
      
      setSelectedMinute(clampedIndex);
      console.log('Minute changed to:', clampedIndex);
    }
  };

  const handleHourScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(23, index));
    
    // Snap to item
    hourScrollRef.current?.scrollTo({
      y: clampedIndex * ITEM_HEIGHT,
      animated: true
    });
  };

  const handleMinuteScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(59, index));
    
    // Snap to item
    minuteScrollRef.current?.scrollTo({
      y: clampedIndex * ITEM_HEIGHT,
      animated: true
    });
  };

  const handleConfirm = () => {
    onTimeChange(selectedHour, selectedMinute);
    onClose();
  };

  // Render scrollable column
  const renderColumn = (items, scrollRef, onScroll, onScrollEnd, label, isMinute = false) => (
    <View style={styles.columnContainer}>
      <Text style={styles.columnLabel}>{label}</Text>
      <View style={styles.scrollWrapper}>
        {/* Selection indicator */}
        <View style={styles.selectionIndicator} />
        
        <ScrollView
          ref={scrollRef}
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          onScroll={(e) => {
            const y = e.nativeEvent.contentOffset.y;
            console.log(`Scroll ${isMinute ? 'minute' : 'hour'}:`, y, 'Index:', Math.round(y / ITEM_HEIGHT));
            onScroll(e);
          }}
          onMomentumScrollEnd={onScrollEnd}
          scrollEventThrottle={16}
        >
          {/* Top padding */}
          <View style={{ height: ITEM_HEIGHT * 2 }} />
          
          {items.map((item, index) => (
            <View key={index} style={styles.timeItem}>
              <Text style={styles.timeText}>
                {item.toString().padStart(2, '0')}
              </Text>
            </View>
          ))}
          
          {/* Bottom padding */}
          <View style={{ height: ITEM_HEIGHT * 2 }} />
        </ScrollView>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
              {/* Modal Header */}
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Idő kiválasztása</Text>
              </View>

              {/* Time Picker Container */}
              <View style={styles.timePickerContainer}>
                {/* Current Time Display */}
                <View style={styles.timeDisplay}>
                  <Text style={styles.currentTimeText}>
                    {selectedHour.toString().padStart(2, '0')}:{selectedMinute.toString().padStart(2, '0')}
                  </Text>
                </View>

                {/* Time Columns */}
                <View style={styles.columnsContainer}>
                  {/* Hour Column */}
                  {renderColumn(hours, hourScrollRef, handleHourScroll, handleHourScrollEnd, 'Óra', false)}
                  
                  {/* Separator */}
                  <Text style={styles.separator}>:</Text>
                  
                  {/* Minute Column */}
                  {renderColumn(minutes, minuteScrollRef, handleMinuteScroll, handleMinuteScrollEnd, 'Perc', true)}
                </View>
              </View>

              {/* Modal Actions */}
              <View style={styles.modalActions}>
                <TouchableOpacity 
                  style={styles.cancelButton} 
                  onPress={onClose}
                >
                  <Text style={styles.cancelButtonText}>Mégse</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.confirmButton} 
                  onPress={handleConfirm}
                >
                  <Text style={styles.confirmButtonText}>Kiválaszt</Text>
                </TouchableOpacity>
              </View>
            </View>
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
    padding: 20,
  },

  modalContent: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    maxWidth: 350,
    width: '100%',
    maxHeight: '80%',
  },

  modalHeader: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
    alignItems: 'center',
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
  },

  timePickerContainer: {
    paddingVertical: theme.spacing.lg,
    alignItems: 'center',
  },

  timeDisplay: {
    marginBottom: 15,
  },

  currentTimeText: {
    fontSize: 28,
    fontWeight: 'bold',
    color: theme.colors.gray800,
    fontFamily: 'monospace',
  },

  columnsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 150,
  },

  columnContainer: {
    alignItems: 'center',
    flex: 1,
  },

  columnLabel: {
    fontSize: 14,
    color: theme.colors.gray500,
    marginBottom: 10,
    fontWeight: '500',
  },

  scrollWrapper: {
    height: 120,
    width: 80,
    position: 'relative',
    overflow: 'hidden',
  },

  selectionIndicator: {
    position: 'absolute',
    top: 40,
    left: 0,
    right: 0,
    height: ITEM_HEIGHT,
    backgroundColor: 'transparent',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: theme.colors.primary,
    zIndex: 1,
    pointerEvents: 'none',
  },

  scrollView: {
    flex: 1,
  },

  scrollContent: {
    alignItems: 'center',
  },

  timeItem: {
    height: ITEM_HEIGHT,
    justifyContent: 'center',
    alignItems: 'center',
    width: 60,
  },

  timeText: {
    fontSize: 20,
    color: theme.colors.gray800,
    fontWeight: '500',
    fontFamily: 'monospace',
  },

  separator: {
    fontSize: 24,
    color: theme.colors.gray500,
    fontWeight: 'bold',
    marginHorizontal: 15,
    fontFamily: 'monospace',
    marginTop: 30,
  },

  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    borderTopWidth: 1,
    borderTopColor: theme.colors.gray200,
  },

  cancelButton: {
    backgroundColor: theme.colors.gray100,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
    minWidth: 100,
    alignItems: 'center',
  },

  confirmButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 12,
    minWidth: 100,
    alignItems: 'center',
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

export default TimePickerMenu;