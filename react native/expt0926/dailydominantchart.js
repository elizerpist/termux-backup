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

export const DailyDominantChart = () => {
  // Category data with colors (matching other charts)
  const categories = {
    'Élelmiszer': { color: '#22c55e', shortName: 'Étel' },
    'Közlekedés': { color: '#3b82f6', shortName: 'Közl' },
    'Lakhatás': { color: '#ef4444', shortName: 'Lakh' },
    'Szórakozás': { color: '#f59e0b', shortName: 'Szór' },
    'Ruházat': { color: '#8b5cf6', shortName: 'Ruha' },
    'Egészség': { color: '#ec4899', shortName: 'Egés' },
    'Oktatás': { color: '#14b8a6', shortName: 'Okta' },
    'Technológia': { color: '#f97316', shortName: 'Tech' },
    'Utazás': { color: '#06b6d4', shortName: 'Utaz' },
    'Egyéb': { color: '#84cc16', shortName: 'Egyb' },
  };

  // Sample daily spending data with dominant category for each day
  // Each day has the category name that was dominant (spent most on)
  const monthlyDominantData = [
    null, 'Élelmiszer', 'Közlekedés', null, 'Élelmiszer', 'Lakhatás', 'Szórakozás',        // Week 1: 1-7
    'Élelmiszer', null, 'Utazás', 'Élelmiszer', null, 'Lakhatás', 'Lakhatás',       // Week 2: 8-14  
    'Szórakozás', 'Ruházat', null, 'Élelmiszer', 'Technológia', 'Közlekedés', null,        // Week 3: 15-21
    'Egészség', 'Élelmiszer', null, 'Oktatás', 'Lakhatás', 'Utazás', 'Szórakozás',  // Week 4: 22-28
    'Élelmiszer', 'Ruházat', null                                 // Week 5: 29-31
  ];

  // Get dominant category color for a day
  const getDominantCategoryColor = (categoryName) => {
    if (!categoryName) {
      return theme.colors.white; // White for no spending
    }
    return categories[categoryName]?.color || theme.colors.gray200;
  };

  // Days of the week headers (Hungarian abbreviations)
  const weekDays = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

  // Generate calendar grid (5 weeks x 7 days)
  const generateCalendarGrid = () => {
    const weeks = [];
    const daysInMonth = monthlyDominantData.length;
    
    for (let week = 0; week < 5; week++) {
      const weekDays = [];
      
      for (let day = 0; day < 7; day++) {
        const dayIndex = week * 7 + day;
        const dayNumber = dayIndex + 1;
        const isValidDay = dayIndex < daysInMonth;
        const dominantCategory = isValidDay ? monthlyDominantData[dayIndex] : null;
        
        weekDays.push(
          <View
            key={`${week}-${day}`}
            style={[
              styles.dayCell,
              { 
                backgroundColor: isValidDay ? getDominantCategoryColor(dominantCategory) : 'transparent',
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
      {/* Chart Title */}
      <Text style={styles.title}>
        2024 December - Domináns Kategóriák
      </Text>
      
      {/* Main content with calendar */}
      <View style={styles.mainContent}>
        {/* Calendar */}
        <View style={styles.calendarContainer}>
          {/* Week day headers */}
          <View style={styles.weekHeader}>
            {weekDays.map((day, index) => (
              <View key={index} style={styles.headerCell}>
                <Text style={styles.headerText}>{day}</Text>
              </View>
            ))}
          </View>
          
          {/* Calendar grid */}
          <View style={styles.calendarGrid}>
            {generateCalendarGrid()}
          </View>
        </View>
        
        {/* Right side: Vertical color legend */}
        <View style={styles.verticalLegend}>
          <View style={styles.verticalLegendContent}>
            {Object.entries(categories).map(([name, data], index) => (
              <View key={index} style={styles.verticalLegendItem}>
                <View style={[styles.verticalLegendColor, { backgroundColor: data.color }]} />
                <Text style={styles.verticalLegendText}>{data.shortName}</Text>
              </View>
            ))}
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
    marginLeft: -20, // Move entire content left to center within chartbox
  },
  
  calendarContainer: {
    flex: 1,
    alignItems: 'center', // Center the calendar horizontally
    marginLeft: -130, // Move left by 10px more: -120 - 10 = -130
  },

  verticalLegend: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginLeft: -98, // Move left by 20px: -78 - 20 = -98
    marginTop: 20, // Align with calendar grid top
  },
  
  verticalLegendContent: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    marginLeft: -70, // Move legend content left by 10px more: -60 - 10 = -70
  },
  
  verticalLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  
  verticalLegendColor: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
    borderWidth: 0.5,
    borderColor: theme.colors.gray300,
  },
  
  verticalLegendText: {
    fontSize: 7,
    color: theme.colors.gray600,
    fontWeight: '500',
  },
});

export default DailyDominantChart;