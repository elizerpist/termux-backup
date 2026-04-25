import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
  },
};

export const Heatmap = () => {
  // Sample heatmap data - 7 days x 4 weeks (28 days)
  const heatmapData = [
    // Week 1
    [120, 85, 200, 45, 180, 90, 0],
    // Week 2
    [150, 110, 75, 320, 95, 160, 220],
    // Week 3
    [80, 190, 140, 60, 250, 35, 180],
    // Week 4
    [200, 70, 130, 290, 40, 170, 85],
  ];

  // Get intensity color based on spending amount
  const getIntensityColor = (value) => {
    if (value === 0) return '#f1f5f9'; // gray100 - no spending
    if (value <= 50) return '#dbeafe'; // very light blue
    if (value <= 100) return '#93c5fd'; // light blue
    if (value <= 150) return '#60a5fa'; // medium blue
    if (value <= 200) return '#3b82f6'; // blue
    if (value <= 250) return '#2563eb'; // dark blue
    return '#1d4ed8'; // very dark blue - high spending
  };

  const dayLabels = ['H', 'K', 'S', 'C', 'P', 'S', 'V'];

  return (
    <View style={styles.container}>
      {/* Chart Title */}
      <Text style={styles.chartTitle}>
        Heatmap - Napi kiadások (4 hét)
      </Text>
      
      {/* Day Labels */}
      <View style={styles.dayLabelsContainer}>
        <View style={styles.weekLabelSpace} />
        {dayLabels.map((day, index) => (
          <Text key={index} style={styles.dayLabel}>{day}</Text>
        ))}
      </View>
      
      {/* Heatmap Grid */}
      <View style={styles.heatmapContainer}>
        {heatmapData.map((week, weekIndex) => (
          <View key={weekIndex} style={styles.weekRow}>
            <Text style={styles.weekLabel}>{weekIndex + 1}. hét</Text>
            {week.map((value, dayIndex) => (
              <View
                key={dayIndex}
                style={[
                  styles.heatmapCell,
                  { backgroundColor: getIntensityColor(value) }
                ]}
              >
                <Text style={styles.cellText}>
                  {value > 0 ? `${Math.round(value/10)}` : ''}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      
      {/* Legend */}
      <View style={styles.legendContainer}>
        <Text style={styles.legendTitle}>Kiadás szint:</Text>
        <View style={styles.legendRow}>
          {[
            { label: 'Nincs', color: '#f1f5f9' },
            { label: 'Alacsony', color: '#dbeafe' },
            { label: 'Közepes', color: '#60a5fa' },
            { label: 'Magas', color: '#2563eb' },
          ].map((item, index) => (
            <View key={index} style={styles.legendItem}>
              <View style={[styles.legendColor, { backgroundColor: item.color }]} />
              <Text style={styles.legendText}>{item.label}</Text>
            </View>
          ))}
        </View>
      </View>
      
      <Text style={styles.chartSummary}>
        Átlag napi kiadás: 12,450 Ft
      </Text>
      
      <Text style={styles.chartFooter}>
        Swipe left/right to switch • 3/3
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 32, // Account for navigation
  },
  
  chartTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.gray600,
    marginBottom: 16,
    textAlign: 'center',
  },
  
  dayLabelsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  
  weekLabelSpace: {
    width: 45,
  },
  
  dayLabel: {
    width: 20,
    fontSize: 9,
    fontWeight: '600',
    color: theme.colors.gray500,
    textAlign: 'center',
    marginHorizontal: 2,
  },
  
  heatmapContainer: {
    marginBottom: 12,
  },
  
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 3,
  },
  
  weekLabel: {
    width: 45,
    fontSize: 8,
    color: theme.colors.gray500,
    textAlign: 'right',
    marginRight: 4,
  },
  
  heatmapCell: {
    width: 20,
    height: 20,
    marginHorizontal: 2,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0.5,
    borderColor: theme.colors.gray200,
  },
  
  cellText: {
    fontSize: 6,
    fontWeight: '600',
    color: theme.colors.gray800,
  },
  
  legendContainer: {
    marginBottom: 10,
  },
  
  legendTitle: {
    fontSize: 9,
    fontWeight: '600',
    color: theme.colors.gray600,
    marginBottom: 6,
    textAlign: 'center',
  },
  
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 2,
  },
  
  legendColor: {
    width: 8,
    height: 8,
    marginRight: 3,
    borderRadius: 2,
    borderWidth: 0.5,
    borderColor: theme.colors.gray200,
  },
  
  legendText: {
    fontSize: 8,
    color: theme.colors.gray600,
  },
  
  chartSummary: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.gray800,
    textAlign: 'center',
    marginTop: 6,
  },
  
  chartFooter: {
    fontSize: 9,
    color: theme.colors.gray500,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default Heatmap;