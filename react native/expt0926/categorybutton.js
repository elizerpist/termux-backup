import React from 'react';
import { View, TouchableOpacity } from 'react-native';
import { getThemeColor } from './themeutils';

/**
 * CategoryButton component - standalone button to avoid transparency issues
 * Rendered outside of header container to ensure proper z-index
 */
export const CategoryButton = ({ 
  visible = true, 
  onPress,
  style = {},
  themeSettings
}) => {
  if (!visible) return null;

  const themeColor = getThemeColor(themeSettings);

  return (
    <TouchableOpacity 
      style={{
        position: 'absolute',
        top: 140, // Absolute position from screen top
        right: 25,
        width: 48,
        height: 48,
        backgroundColor: themeColor, // Dynamic theme color
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 99999999, // Maximum z-index
        elevation: 10, // High elevation for Android
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        ...style,
      }}
      onPress={onPress}
      activeOpacity={0.8}
    >
      {/* Three horizontal lines (hamburger menu) */}
      <View style={{
        flexDirection: 'column',
        alignItems: 'center',
        gap: 3,
      }}>
        <View style={{ 
          width: 16, 
          height: 3, 
          backgroundColor: '#ffffff', 
          borderRadius: 2 
        }} />
        <View style={{ 
          width: 16, 
          height: 3, 
          backgroundColor: '#ffffff', 
          borderRadius: 2 
        }} />
        <View style={{ 
          width: 16, 
          height: 3, 
          backgroundColor: '#ffffff', 
          borderRadius: 2 
        }} />
      </View>
    </TouchableOpacity>
  );
};

export default CategoryButton;