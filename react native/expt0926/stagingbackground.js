import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Theme colors
const theme = {
  colors: {
    success: '#16a34a',
    white: '#ffffff',
  },
};

/**
 * Stage 1: Small icon background (32x32 circle with 24px icon)
 */
export const Stage1IconBackground = ({ 
  iconName = "cash-outline", 
  iconColor = theme.colors.white,
  backgroundColor = theme.colors.success,
  style = {} 
}) => {
  return (
    <View style={[styles.stage1Container, { backgroundColor }, style]}>
      <Ionicons name={iconName} size={24} color={iconColor} />
    </View>
  );
};

/**
 * Stage 2: Large icon background (42x42 circle with 34px icon)
 */
export const Stage2IconBackground = ({ 
  iconName = "cash-outline", 
  iconColor = theme.colors.white,
  backgroundColor = theme.colors.success,
  style = {} 
}) => {
  return (
    <View style={[styles.stage2Container, { backgroundColor }, style]}>
      <Ionicons name={iconName} size={29} color={iconColor} />
    </View>
  );
};

const styles = StyleSheet.create({
  stage1Container: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  
  stage2Container: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
});