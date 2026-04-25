import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { OptionContent } from './optioncontent';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

export const OptionsMenu = ({
  visible,
  line5Position,
  onClose,
  onFastInfoPress,
  onParsedAppPress,
  onCurrencyPress,
  onLanguagePress,
  onThemePress,
  onAboutPress,
  onHelpPress,
  onContactPress,
  onBackupPress,
  onExportPress,
  onImportPress,
  onRepeatativePress,
  onStatisticsPress,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  
  useEffect(() => {
    console.log('⚙️ OptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('⚙️ OptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('⚙️ OptionsMenu hiding');
      // No animation - instant hide
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as CategoryMenu
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine5Position = line5Position || defaultLine5Position;
  const menuHeight = actualLine5Position; // From top (0) to line5
  const headerBottomHeight = 50; // Same as categorymenu.js

  const slideTranslateY = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0], // No movement - always at top of screen
  });

  const menuOpacity = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1], // Fade in/out
  });

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: 34, // Start 10px lower (24px status bar + 10px extra)
          height: actualLine5Position - 34, // Adjust height to compensate for top offset
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity, // Add opacity animation
        },
        style
      ]}>
        {/* Menu Header - without close button, with status bar padding */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
          <View style={styles.headerInner}>
            <Text style={styles.menuHeaderText}>Beállítások</Text>
          </View>
        </View>
      
      {/* Menu Content - Extended to bottom */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <OptionContent 
          onClose={onClose}
          onFastInfoPress={() => {
            console.log('FastInfo settings pressed from options menu');
            console.log('⚙️ OptionsMenu printing over settings menu');
            if (onFastInfoPress) onFastInfoPress(); // Open FastInfo settings immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onParsedAppPress={() => {
            console.log('ParsedApp settings pressed from options menu');
            console.log('📊 OptionsMenu printing over settings menu');
            if (onParsedAppPress) onParsedAppPress(); // Open ParsedApp settings immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onCurrencyPress={() => {
            console.log('Currency settings pressed from options menu');
            console.log('💰 OptionsMenu printing over settings menu');
            if (onCurrencyPress) onCurrencyPress(); // Open Currency settings immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onLanguagePress={() => {
            console.log('Language settings pressed from options menu');
            console.log('🌐 OptionsMenu printing over settings menu');
            if (onLanguagePress) onLanguagePress(); // Open Language settings immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onThemePress={() => {
            console.log('Theme settings pressed from options menu');
            console.log('🎨 OptionsMenu printing over settings menu');
            if (onThemePress) onThemePress(); // Open Theme settings immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onAboutPress={() => {
            console.log('About pressed from options menu');
            console.log('ℹ️ OptionsMenu printing over settings menu');
            if (onAboutPress) onAboutPress(); // Open About immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onHelpPress={() => {
            console.log('Help pressed from options menu');
            console.log('❓ OptionsMenu printing over settings menu');
            if (onHelpPress) onHelpPress(); // Open Help immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onContactPress={() => {
            console.log('Contact pressed from options menu');
            console.log('📞 OptionsMenu printing over settings menu');
            if (onContactPress) onContactPress(); // Open Contact immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onBackupPress={() => {
            console.log('Backup pressed from options menu');
            console.log('💾 OptionsMenu printing over settings menu');
            if (onBackupPress) onBackupPress(); // Open Backup immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onExportPress={() => {
            console.log('Export pressed from options menu');
            console.log('📤 OptionsMenu printing over settings menu');
            if (onExportPress) onExportPress(); // Open Export immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onImportPress={() => {
            console.log('Import pressed from options menu');
            console.log('📥 OptionsMenu printing over settings menu');
            if (onImportPress) onImportPress(); // Open Import immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onRepeatativePress={() => {
            console.log('Repeatable transactions pressed from options menu');
            console.log('🔄 OptionsMenu printing over settings menu');
            if (onRepeatativePress) onRepeatativePress(); // Open Repeatable transactions immediately
            if (onClose) onClose(); // Close options menu after
          }}
          onStatisticsPress={() => {
            console.log('Statistics pressed from options menu');
            console.log('📊 OptionsMenu printing over settings menu');
            if (onStatisticsPress) onStatisticsPress(); // Open Statistics menu immediately
            if (onClose) onClose(); // Close options menu after
          }}
        />
      </View>
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like header card
    // No internal z-index - controlled by parent wrapper
    // No border radius - covers full screen
    // No shadow or elevation - completely shadow-free
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.gray100,
    // No border radius - covers full width
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  
  menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.gray100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  menuContent: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
  },
  
  // Add Button Wrapper
  addButtonWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  
  // Add Button Container
  addButtonContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  
  // Menu Content Styles
  menuContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'stretch', // Allow full width
    position: 'relative',
  },
  
  // Fade overlay styles (same as CategoryMenu)
  fadeOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    pointerEvents: 'none',
  },
  
  fadeBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 20,
    backgroundColor: 'transparent',
  },
  
  fadeTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 20,
    backgroundColor: 'transparent',
  },
});