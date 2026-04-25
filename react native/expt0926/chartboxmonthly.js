import React, { useState } from 'react';
import { View, TouchableOpacity, Dimensions, PanResponder, Text, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HeatmapMonth } from './heatmapmonth';
import { DailyDominantChart } from './dailydominantchart';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray600: '#475569',
    gray800: '#1e293b',
  },
};

export const ChartBoxMonthly = ({ expandStage, onDownwardSwipe }) => {
  const [activeMonthlyChart, setActiveMonthlyChart] = useState(0); // 0 = heatmap, 1 = dominant chart

  if (!(expandStage === 2)) {
    return null;
  }

  // Calculate position: chartboxcategory top (200px) + height (250px) + gap (45px) - 10px up = 485px
  const topPosition = 200 + 250 + 45 - 10;

  // Handle horizontal swipe for monthly chart navigation
  const handleMonthlyChartSwipe = (gestureState) => {
    const { dx } = gestureState;
    const threshold = 50; // Minimum swipe distance
    
    if (Math.abs(dx) > threshold) {
      if (dx > 0) {
        // Swipe right -> previous chart (0->1, 1->0)
        setActiveMonthlyChart((activeMonthlyChart - 1 + 2) % 2);
      } else {
        // Swipe left -> next chart (0->1, 1->0)
        setActiveMonthlyChart((activeMonthlyChart + 1) % 2);
      }
    }
  };

  // Create PanResponder for monthly chart swipes
  const monthlyChartPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Respond to any meaningful swipe
      return Math.abs(gestureState.dx) > 10 || Math.abs(gestureState.dy) > 10;
    },
    onPanResponderGrant: () => {
      console.log('Monthly chart touched');
    },
    onPanResponderMove: (evt, gestureState) => {
      console.log('Monthly chart swipe dx:', gestureState.dx, 'dy:', gestureState.dy);
    },
    onPanResponderRelease: (evt, gestureState) => {
      console.log('Monthly chart swipe released, dx:', gestureState.dx, 'dy:', gestureState.dy);
      
      // Check if it's a downward swipe FIRST (priority)
      const isDownwardSwipe = gestureState.dy > 25;
      const isHorizontalSwipe = Math.abs(gestureState.dx) > 40;
      
      if (isDownwardSwipe && onDownwardSwipe) {
        console.log('Monthly downward swipe detected! Showing testbox 1');
        onDownwardSwipe(); // Trigger testbox 1
      } else if (isHorizontalSwipe) {
        // Handle horizontal chart swipe only if not downward
        console.log('Monthly horizontal chart swipe');
        handleMonthlyChartSwipe(gestureState);
      }
    },
  });

  return (
    <View style={{
      position: 'absolute',
      top: topPosition, // Fixed position - 40px below the upper chartbox
      left: 0,
      right: 0,
      paddingHorizontal: 20, // Same as app margins
      zIndex: 700, // Higher than pink area to stay on top
    }}
    {...monthlyChartPanResponder.panHandlers}
    >
      <View style={{
        width: '100%',
        height: 250, // Same height as category chartbox (increased by 20px)
        paddingHorizontal: 0,
        paddingVertical: 0,
        backgroundColor: theme.colors.white,
        borderRadius: 20, // Same rounded corners
        borderWidth: 1,
        borderColor: theme.colors.gray200,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        overflow: 'hidden',
      }}>
        {/* Chart Navigation Buttons */}
        <View style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'absolute',
          top: 8,
          left: 8,
          right: 8,
          zIndex: 10,
        }}>
          <TouchableOpacity
            onPress={() => {
              const newChart = (activeMonthlyChart - 1 + 2) % 2;
              console.log(`Monthly chart back pressed! ${activeMonthlyChart} -> ${newChart}`);
              setActiveMonthlyChart(newChart);
            }}
            style={{
              width: 30,
              height: 20,
              backgroundColor: 'rgba(255,255,255,0.9)',
              borderRadius: 10,
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: theme.colors.gray300,
            }}
            activeOpacity={0.7}
          >
            <Ionicons 
              name="chevron-back" 
              size={16} 
              color={theme.colors.gray600} 
            />
          </TouchableOpacity>
          
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
          }}>
            <View style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: activeMonthlyChart === 0 ? theme.colors.primary : theme.colors.gray300,
              marginHorizontal: 2,
            }} />
            <View style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: activeMonthlyChart === 1 ? theme.colors.primary : theme.colors.gray300,
              marginHorizontal: 2,
            }} />
          </View>
          
          <TouchableOpacity
            onPress={() => {
              const newChart = (activeMonthlyChart + 1) % 2;
              console.log(`Monthly chart forward pressed! ${activeMonthlyChart} -> ${newChart}`);
              setActiveMonthlyChart(newChart);
            }}
            style={{
              width: 30,
              height: 20,
              backgroundColor: 'rgba(255,255,255,0.9)',
              borderRadius: 10,
              justifyContent: 'center',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: theme.colors.gray300,
            }}
            activeOpacity={0.7}
          >
            <Ionicons 
              name="chevron-forward" 
              size={16} 
              color={theme.colors.gray600} 
            />
          </TouchableOpacity>
        </View>
        
        {/* Chart Content - Conditional Rendering */}
        {(() => {
          console.log(`Rendering monthly chart: activeMonthlyChart=${activeMonthlyChart}`);
          return activeMonthlyChart === 0 ? (
            <HeatmapMonth />
          ) : (
            <DailyDominantChart />
          );
        })()}
      </View>
    </View>
  );
};