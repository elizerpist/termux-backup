import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4', // Menu turquoise
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
  },
};

export const HeatmapMonth = () => {
  // Sample spending data for current month (December 2024)
  // Amount in HUF for each day of the month
  const monthlySpendingData = [
    0, 15000, 8000, 0, 5000, 25000, 12000,        // Week 1: 1-7
    3000, 0, 18000, 7000, 0, 30000, 22000,       // Week 2: 8-14  
    9000, 11000, 0, 4000, 16000, 8000, 0,        // Week 3: 15-21
    20000, 6000, 0, 14000, 28000, 19000, 13000,  // Week 4: 22-28
    5000, 9000, 0                                 // Week 5: 29-31
  ];

  // Calculate max spending for color scaling
  const maxSpending = Math.max(...monthlySpendingData);
  const medianSpending = Math.round(maxSpending / 2);

  // Generate turquoise intensity based on spending amount (like waffle chart)
  const getTurquoiseIntensity = (amount) => {
    if (amount === 0) {
      return theme.colors.white; // White for no spending
    }
    
    // Calculate intensity (0 to 1)
    const intensity = amount / maxSpending;
    
    // Menu turquoise RGB values (#06b6d4)
    const r = 6;   // #06
    const g = 182; // #b6  
    const b = 212; // #d4
    
    // Blend with white based on intensity
    const newR = Math.round(r * intensity + 255 * (1 - intensity));
    const newG = Math.round(g * intensity + 255 * (1 - intensity));
    const newB = Math.round(b * intensity + 255 * (1 - intensity));
    
    return `rgb(${newR}, ${newG}, ${newB})`;
  };

  // Days of the week headers
  const weekDays = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

  // Generate calendar grid (5 weeks x 7 days)
  const generateCalendarGrid = () => {
    const weeks = [];
    const daysInMonth = monthlySpendingData.length;
    
    for (let week = 0; week < 5; week++) {
      const weekDays = [];
      
      for (let day = 0; day < 7; day++) {
        const dayIndex = week * 7 + day;
        const dayNumber = dayIndex + 1;
        const isValidDay = dayIndex < daysInMonth;
        const spendingAmount = isValidDay ? monthlySpendingData[dayIndex] : 0;
        
        weekDays.push(
          <View
            key={`${week}-${day}`}
            style={[
              styles.dayCell,
              { 
                backgroundColor: isValidDay ? getTurquoiseIntensity(spendingAmount) : 'transparent',
                borderColor: isValidDay ? theme.colors.gray200 : 'transparent',
              }
            ]}
          >
            {isValidDay && (
              <Text style={styles.dayNumber}>
                {dayNumber}
              </Text>
            )}
          </View>
        );
      }
      
      weeks.push(
        <View key={week} style={styles.weekRow}>
          {weekDays}
        </View>
      );
    }
    
    return weeks;
  };

  return (
    <View style={styles.container}>
      {/* Heatmap Title */}
      <Text style={styles.title}>
        2024 December - Napi Költések
      </Text>
      
      {/* Main content with heatmap and vertical scale */}
      <View style={styles.mainContent}>
        {/* Left side: Calendar */}
        <View style={styles.calendarContainer}>
          {/* Week day headers */}
          <View style={styles.weekHeader}>
            {weekDays.map((day, index) => (
              <View key={index} style={styles.headerCell}>
                <Text style={styles.headerText}>{day}</Text>
              </View>
            ))}
          </View>
          
          {/* Calendar heatmap grid */}
          <View style={styles.calendarGrid}>
            {generateCalendarGrid()}
          </View>
        </View>
        
        {/* Right side: Vertical color scale */}
        <View style={styles.verticalLegend}>
          {/* Vertical gradient bar */}
          <View style={styles.verticalGradientBar}>
            {Array.from({ length: 15 }, (_, i) => {
              const intensity = (14 - i) / 14; // Top to bottom: 1 to 0
              const amount = intensity * maxSpending;
              return (
                <View
                  key={i}
                  style={[
                    styles.verticalGradientSegment,
                    { backgroundColor: getTurquoiseIntensity(amount) }
                  ]}
                />
              );
            })}
          </View>
          
          {/* Scale numbers */}
          <View style={styles.verticalScaleNumbers}>
            <Text style={styles.verticalScaleText}>{Math.round(maxSpending/1000)}k</Text>
            <Text style={styles.verticalScaleText}>{Math.round(medianSpending/1000)}k</Text>
            <Text style={styles.verticalScaleText}>0</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    paddingTop: 32, // Account for navigation
    alignItems: 'center',
  },
  
  title: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.gray600,
    marginBottom: 12,
    textAlign: 'center',
  },
  
  weekHeader: {
    flexDirection: 'row',
    marginBottom: 4,
  },
  
  headerCell: {
    width: 28, // Match dayCell width: 24 + 4
    height: 18, // Slightly increased: 16 + 2
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 1,
  },
  
  headerText: {
    fontSize: 8,
    fontWeight: '600',
    color: theme.colors.gray500,
  },
  
  calendarGrid: {
    marginBottom: 12,
  },
  
  weekRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  
  dayCell: {
    width: 28, // Increased by 4px: 24 + 4
    height: 28, // Increased by 4px: 24 + 4
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 1,
    borderWidth: 1,
    borderRadius: 2,
  },
  
  dayNumber: {
    fontSize: 7,
    fontWeight: '500',
    color: theme.colors.gray800,
  },
  
  mainContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginRight: 30, // Move entire content right by 30px to preserve scale relationship
  },
  
  calendarContainer: {
    flex: 1,
    alignItems: 'center', // Center the calendar horizontally
    marginLeft: -194, // Move right by 1px: -195 + 1 = -194
  },
  
  verticalLegend: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginLeft: -168, // Restored to previous position: scale bar like dominant category dots
    marginTop: 20, // Align with calendar grid top (header height 16px + margin 4px)
  },
  
  verticalGradientBar: {
    flexDirection: 'column',
    width: 8,
    height: 100,
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.colors.gray200,
  },
  
  verticalGradientSegment: {
    flex: 1,
    width: '100%',
  },
  
  verticalScaleNumbers: {
    flexDirection: 'column',
    justifyContent: 'space-between',
    height: 100,
    marginLeft: 8, // Restored to previous position
  },
  
  verticalScaleText: {
    fontSize: 6,
    color: theme.colors.gray500,
    fontWeight: '500',
  },
});

export default HeatmapMonth;