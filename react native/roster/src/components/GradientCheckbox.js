import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from './AddButton';

const GradientCheckbox = ({ checked, size = 24, borderRadius = 6 }) => {
  if (checked) {
    return (
      <LinearGradient
        colors={BRAND_GRADIENT_COLORS}
        start={BRAND_GRADIENT_START}
        end={BRAND_GRADIENT_END}
        style={[styles.box, { width: size, height: size, borderRadius }]}
      >
        <Ionicons name="checkmark" size={size * 0.67} color="#fff" />
      </LinearGradient>
    );
  }
  return (
    <View style={[styles.box, styles.unchecked, { width: size, height: size, borderRadius }]} />
  );
};

const styles = StyleSheet.create({
  box: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  unchecked: {
    borderWidth: 2,
    borderColor: COLORS.border,
  },
});

export default GradientCheckbox;
