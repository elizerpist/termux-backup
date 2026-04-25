/**
 * TimePickerTest Component - Simple test without Modal
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';

const ITEM_HEIGHT = 40;

const TimePickerTest = ({ onTimeChange }) => {
  const [selectedHour, setSelectedHour] = useState(new Date().getHours());
  const [selectedMinute, setSelectedMinute] = useState(new Date().getMinutes());
  
  const hourScrollRef = useRef(null);
  const minuteScrollRef = useRef(null);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 60 }, (_, i) => i);

  const handleHourScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(23, index));
    
    console.log('Hour scroll:', y, 'Index:', clampedIndex);
    
    if (clampedIndex !== selectedHour) {
      setSelectedHour(clampedIndex);
      console.log('Hour changed to:', clampedIndex);
      onTimeChange && onTimeChange(clampedIndex, selectedMinute);
    }
  };

  const handleMinuteScroll = (event) => {
    const y = event.nativeEvent.contentOffset.y;
    const index = Math.round(y / ITEM_HEIGHT);
    const clampedIndex = Math.max(0, Math.min(59, index));
    
    console.log('Minute scroll:', y, 'Index:', clampedIndex);
    
    if (clampedIndex !== selectedMinute) {
      setSelectedMinute(clampedIndex);
      console.log('Minute changed to:', clampedIndex);
      onTimeChange && onTimeChange(selectedHour, clampedIndex);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Time Picker Test</Text>
      <Text style={styles.currentTime}>
        {selectedHour.toString().padStart(2, '0')}:{selectedMinute.toString().padStart(2, '0')}
      </Text>
      
      <View style={styles.pickersContainer}>
        {/* Hour Picker */}
        <View style={styles.pickerColumn}>
          <Text style={styles.label}>Óra</Text>
          <ScrollView
            ref={hourScrollRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={true}
            snapToInterval={ITEM_HEIGHT}
            decelerationRate="fast"
            onScroll={handleHourScroll}
            scrollEventThrottle={16}
          >
            <View style={{ height: ITEM_HEIGHT * 2 }} />
            {hours.map((hour, index) => (
              <View key={index} style={styles.timeItem}>
                <Text style={[
                  styles.timeText,
                  hour === selectedHour && styles.selectedText
                ]}>
                  {hour.toString().padStart(2, '0')}
                </Text>
              </View>
            ))}
            <View style={{ height: ITEM_HEIGHT * 2 }} />
          </ScrollView>
        </View>

        {/* Minute Picker */}
        <View style={styles.pickerColumn}>
          <Text style={styles.label}>Perc</Text>
          <ScrollView
            ref={minuteScrollRef}
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={true}
            snapToInterval={ITEM_HEIGHT}
            decelerationRate="fast"
            onScroll={handleMinuteScroll}
            scrollEventThrottle={16}
          >
            <View style={{ height: ITEM_HEIGHT * 2 }} />
            {minutes.map((minute, index) => (
              <View key={index} style={styles.timeItem}>
                <Text style={[
                  styles.timeText,
                  minute === selectedMinute && styles.selectedText
                ]}>
                  {minute.toString().padStart(2, '0')}
                </Text>
              </View>
            ))}
            <View style={{ height: ITEM_HEIGHT * 2 }} />
          </ScrollView>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#f0f0f0',
    padding: 20,
    alignItems: 'center',
  },
  
  title: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 10,
  },
  
  currentTime: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#06b6d4',
    marginBottom: 20,
  },
  
  pickersContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  pickerColumn: {
    alignItems: 'center',
    marginHorizontal: 20,
  },
  
  label: {
    fontSize: 14,
    color: '#666',
    marginBottom: 10,
    fontWeight: '500',
  },
  
  scrollView: {
    height: 120,
    width: 80,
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
    color: '#333',
    fontWeight: '500',
  },
  
  selectedText: {
    color: '#06b6d4',
    fontWeight: 'bold',
  },
});

export default TimePickerTest;