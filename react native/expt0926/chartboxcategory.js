import React, { useState } from 'react';
import { View, TouchableOpacity, Dimensions, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Kordiagram } from './kordiagram';
import { Oszlopdiagram } from './oszlopdiagram';
import { WaffleChart } from './wafflechart';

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

export const ChartBoxCategory = ({ activeChart, setActiveChart, expandStage, onDownwardSwipe, categoryData = [], categorySpending = {}, selectedMonth, embedded = false }) => {
  console.log('ChartBoxCategory rendered with onDownwardSwipe:', typeof onDownwardSwipe);
  // Handle horizontal swipe for chart navigation
  const handleChartSwipe = (gestureState) => {
    const { dx } = gestureState;
    const threshold = 50; // Minimum swipe distance
    
    if (Math.abs(dx) > threshold) {
      if (dx > 0) {
        // Swipe right -> previous chart (0->2, 1->0, 2->1)
        setActiveChart((activeChart - 1 + 3) % 3);
      } else {
        // Swipe left -> next chart (0->1, 1->2, 2->0)
        setActiveChart((activeChart + 1) % 3);
      }
    }
  };

  // Create PanResponder for chart swipes
  const chartPanResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Respond to any meaningful swipe
      return Math.abs(gestureState.dx) > 10 || Math.abs(gestureState.dy) > 10;
    },
    onPanResponderGrant: () => {
      console.log('Chart touched');
    },
    onPanResponderMove: (evt, gestureState) => {
      console.log('Chart swipe dx:', gestureState.dx, 'dy:', gestureState.dy);
    },
    onPanResponderRelease: (evt, gestureState) => {
      console.log('Chart swipe released, dx:', gestureState.dx, 'dy:', gestureState.dy);
      
      const isHorizontalSwipe = Math.abs(gestureState.dx) > 40;
      
      if (isHorizontalSwipe) {
        console.log('Horizontal chart swipe');
        handleChartSwipe(gestureState);
      }
    },
  });

  if (!(expandStage === 2 || expandStage === 3)) {
    return null;
  }

  return (
    <View style={embedded ? {
      flex: 1,
      width: '100%',
      height: '100%',
    } : {
      position: 'absolute',
      top: 200, // Move up by 5px more: 205 - 5 = 200
      left: 0,
      right: 0,
      paddingHorizontal: 20, // Same as app margins
      zIndex: 700, // Higher than pink area to stay on top
    }}
    {...(!embedded ? chartPanResponder.panHandlers : {})}
    >
      <View style={embedded ? {
        flex: 1,
        width: '100%',
        height: '100%',
        paddingHorizontal: 0,
        paddingVertical: 0,
        backgroundColor: 'transparent',
        overflow: 'hidden',
      } : {
        width: '100%',
        height: 250, // Increased by 20px more: 230 + 20px
        paddingHorizontal: 0,
        paddingVertical: 0,
        backgroundColor: theme.colors.white,
        borderRadius: 20, // Slightly less rounded than pill for square look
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
              const newChart = (activeChart - 1 + 3) % 3;
              console.log(`Chart back pressed! ${activeChart} -> ${newChart}`);
              setActiveChart(newChart);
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
              backgroundColor: activeChart === 0 ? theme.colors.primary : theme.colors.gray300,
              marginHorizontal: 2,
            }} />
            <View style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: activeChart === 1 ? theme.colors.primary : theme.colors.gray300,
              marginHorizontal: 2,
            }} />
            <View style={{
              width: 6,
              height: 6,
              borderRadius: 3,
              backgroundColor: activeChart === 2 ? theme.colors.primary : theme.colors.gray300,
              marginHorizontal: 2,
            }} />
          </View>
          
          <TouchableOpacity
            onPress={() => {
              const newChart = (activeChart + 1) % 3;
              console.log(`Chart forward pressed! ${activeChart} -> ${newChart}`);
              setActiveChart(newChart);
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
          console.log(`Rendering chart: activeChart=${activeChart}`, { categoryDataLength: categoryData.length, categorySpending, selectedMonth });
          return activeChart === 0 ? (
            <Oszlopdiagram categoryData={categoryData} categorySpending={categorySpending} selectedMonth={selectedMonth} />
          ) : activeChart === 1 ? (
            <Kordiagram categoryData={categoryData} categorySpending={categorySpending} selectedMonth={selectedMonth} />
          ) : (
            <WaffleChart categoryData={categoryData} categorySpending={categorySpending} selectedMonth={selectedMonth} />
          );
        })()}
      </View>
    </View>
  );
};