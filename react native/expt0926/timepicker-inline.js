/**
 * TimePickerInline Component
 * ScrollView-based time picker without Modal for direct inline use
 * Based on working ExpenseTracker implementation
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Vibration,
} from 'react-native';

const ITEM_HEIGHT = 40;

export const TimePickerInline = ({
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
    // Initial scroll to selected values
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
  }, []);

  const handleHourScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(23, index));
    
    if (clampedIndex !== selectedHour) {
      Vibration.vibrate(10);
      setSelectedHour(clampedIndex);
      if (onTimeChange) {
        onTimeChange(clampedIndex, selectedMinute);
      }
    }
  };

  const handleMinuteScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(59, index));
    
    if (clampedIndex !== selectedMinute) {
      Vibration.vibrate(10);
      setSelectedMinute(clampedIndex);
      if (onTimeChange) {
        onTimeChange(selectedHour, clampedIndex);
      }
    }
  };

  const handleHourScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(23, index));
    
    hourScrollRef.current?.scrollTo({
      y: clampedIndex * ITEM_HEIGHT,
      animated: true
    });
  };

  const handleMinuteScrollEnd = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(59, index));
    
    minuteScrollRef.current?.scrollTo({
      y: clampedIndex * ITEM_HEIGHT,
      animated: true
    });
  };

  // Render scrollable column
  const renderColumn = (items, scrollRef, onScroll, onScrollEnd, label) => (
    <View style={styles.columnContainer}>
      <Text style={styles.columnLabel}>{label}</Text>
      <View style={styles.scrollWrapper}>
        <View style={styles.selectionIndicator} />
        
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
    <View style={styles.container}>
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
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingVertical: 10,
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
});

export default TimePickerInline;