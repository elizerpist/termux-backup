import React from 'react';
import { TouchableOpacity, StyleSheet, View, Text } from 'react-native';
import { COLORS } from '../constants/colors';

const OnionLogoButton = ({ onPress }) => {
  return (
    <TouchableOpacity onPress={onPress} style={styles.button}>
      <View style={styles.logoContainer}>
        {/* Placeholder for onion logo SVG */}
        <View style={styles.placeholderLogo}>
          <Text style={styles.logoText}>🧅</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    padding: 4,
    transform: [{ translateY: 2 }],
  },
  logoContainer: {
    width: 46,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderLogo: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: '#333333',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    fontSize: 28,
  },
});

export default OnionLogoButton;
