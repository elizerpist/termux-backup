/**
 * TimePickerOverlay Component
 * Full screen overlay time picker with working ScrollView
 * Combines Modal wrapper with inline ScrollView implementation
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Dimensions,
  Vibration,
} from 'react-native';

const ITEM_HEIGHT = 40;
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export const TimePickerOverlay = ({
  visible,
  onClose,
  onTimeChange,
  initialHour = new Date().getHours(),
  initialMinute = new Date().getMinutes(),
}) => {
  const [selectedHour, setSelectedHour] = useState(initialHour);
  const [selectedMinute, setSelectedMinute] = useState(initialMinute);
  const [pressedButton, setPressedButton] = useState(null);
  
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
    // Simple math: subtract 2 for padding, but keep minimum 0
    const adjustedIndex = Math.max(0, index - 2);
    const clampedIndex = Math.max(0, Math.min(23, adjustedIndex));
    
    if (clampedIndex !== selectedHour) {
      Vibration.vibrate(10);
      setSelectedHour(clampedIndex);
      console.log('Hour changed to:', clampedIndex);
    }
  };

  const handleMinuteScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    // Simple math: subtract 2 for padding, but keep minimum 0
    const adjustedIndex = Math.max(0, index - 2);
    const clampedIndex = Math.max(0, Math.min(59, adjustedIndex));
    
    if (clampedIndex !== selectedMinute) {
      Vibration.vibrate(10);
      setSelectedMinute(clampedIndex);
      console.log('Minute changed to:', clampedIndex);
    }
  };

  const handleHourScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    // Simple math: subtract 2 for padding, but keep minimum 0
    const adjustedIndex = Math.max(0, index - 2);
    const clampedIndex = Math.max(0, Math.min(23, adjustedIndex));
    
    hourScrollRef.current?.scrollTo({
      y: (clampedIndex + 2) * ITEM_HEIGHT, // Add back 2 for padding
      animated: true
    });
  };

  const handleMinuteScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    // Simple math: subtract 2 for padding, but keep minimum 0
    const adjustedIndex = Math.max(0, index - 2);
    const clampedIndex = Math.max(0, Math.min(59, adjustedIndex));
    
    minuteScrollRef.current?.scrollTo({
      y: (clampedIndex + 2) * ITEM_HEIGHT, // Add back 2 for padding
      animated: true
    });
  };

  const handleConfirm = () => {
    onTimeChange(selectedHour, selectedMinute);
    onClose();
    console.log('Overlay time picker - confirmed:', selectedHour, selectedMinute);
  };

  // Render scrollable column
  const renderColumn = (items, scrollRef, onScroll, onScrollEnd, label) => (
    <View style={styles.columnContainer}>
      <Text style={styles.columnLabel}>{label}</Text>
      <View style={styles.scrollWrapper}>
        <View style={styles.selectionIndicator} pointerEvents="none" />
        
        <ScrollView
          ref={scrollRef}
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          onScroll={onScroll}
          onMomentumScrollEnd={onScrollEnd}
          scrollEventThrottle={16}
        >
          <View style={{ height: ITEM_HEIGHT * 2 }} />
          
          {items.map((item, index) => (
            <View key={index} style={styles.timeItem}>
              <Text style={styles.timeText}>
                {item.toString().padStart(2, '0')}
              </Text>
            </View>
          ))}
          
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
      <View style={styles.fullScreenOverlay}>
        {/* Backdrop that closes modal when tapped */}
        <TouchableOpacity 
          style={styles.backdrop} 
          activeOpacity={1}
          onPress={onClose}
        />
        
        {/* Content container - NOT wrapped in TouchableOpacity */}
        <View style={styles.contentContainer} pointerEvents="box-none">
          <View style={styles.modalContent} pointerEvents="auto">
            <View style={styles.timePickerContainer}>
              <View style={styles.timeDisplay}>
                <Text style={styles.currentTimeText}>
                  {selectedHour.toString().padStart(2, '0')}:{selectedMinute.toString().padStart(2, '0')}
                </Text>
              </View>

              <View style={styles.columnsContainer}>
                {renderColumn(hours, hourScrollRef, handleHourScroll, handleHourScrollEnd, 'Óra')}
                <Text style={styles.separator}>:</Text>
                {renderColumn(minutes, minuteScrollRef, handleMinuteScroll, handleMinuteScrollEnd, 'Perc')}
              </View>
            </View>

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
        </View>
      </View>
    </Modal>
  );
};

const theme = {
  colors: {
    primary: '#06b6d4',        
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        
    gray400: '#94a3b8',        
    gray500: '#64748b',        
    gray800: '#1e293b',        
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
    button: 25,              
  },
};

const styles = StyleSheet.create({
  fullScreenOverlay: {
    flex: 1,
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: screenWidth,
    height: screenHeight,
  },

  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },

  contentContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: -30,        // Move 30px higher
  },

  modalContent: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    maxWidth: screenWidth,  // Full screen width
    width: '100%',          // Full screen width
    maxHeight: '92%',       // Increased from 85% to ~92% (another 50px higher)
    marginTop: -30,         // Move 30px higher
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

  buttonPressOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: theme.borderRadius.button,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
});

export default TimePickerOverlay;