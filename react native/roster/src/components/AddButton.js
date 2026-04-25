import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

// Brand gradient — matches the logo circle: teal top-left → sky-blue bottom-right
export const BRAND_GRADIENT_COLORS = ['#2ECDC4', '#29ABE2'];
export const BRAND_GRADIENT_START = { x: 0, y: 0 };
export const BRAND_GRADIENT_END   = { x: 1, y: 1 };

const AddButton = ({ onPress, size = 'large' }) => {
  const buttonSize = size === 'large' ? 64 : 56;
  const iconSize   = size === 'large' ? 32 : 32;
  const radius     = buttonSize / 2;

  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.wrapper, { width: buttonSize, height: buttonSize, borderRadius: radius }]}
    >
      <LinearGradient
        colors={BRAND_GRADIENT_COLORS}
        start={BRAND_GRADIENT_START}
        end={BRAND_GRADIENT_END}
        style={[styles.gradient, { borderRadius: radius }]}
      >
        <Ionicons name="add" size={iconSize} color="#FFFFFF" />
      </LinearGradient>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    shadowColor: '#29ABE2',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
    // No overflow:hidden here — it kills elevation shadow on Android
  },
  gradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden', // clips gradient to circle shape (moved from wrapper)
  },
});

export default AddButton;
