import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

const AddButton = ({ onPress, size = 'large' }) => {
  const buttonSize = size === 'large' ? 64 : 56;
  const iconSize = size === 'large' ? 32 : 32;

  return (
    <TouchableOpacity onPress={onPress} style={[styles.button, { width: buttonSize, height: buttonSize, borderRadius: buttonSize / 2 }]}>
      <Ionicons name="add" size={iconSize} color={COLORS.background} />
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    backgroundColor: COLORS.worldBlue,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
});

export default AddButton;
