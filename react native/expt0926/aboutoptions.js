import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray400: '#94a3b8',
    gray500: '#64748b',
    gray600: '#475569',
    gray700: '#334155',
    gray800: '#1e293b',
  },
};

export const AboutOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  
  useEffect(() => {
    console.log('ℹ️ AboutOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('ℹ️ AboutOptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('ℹ️ AboutOptionsMenu hiding');
      // No animation - instant hide
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as ParsedAppOptionsMenu
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine5Position = line5Position || defaultLine5Position;
  const menuHeight = actualLine5Position; // From top (0) to line5
  const headerBottomHeight = 50; // Same as ParsedAppOptionsMenu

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
          top: 34, // Start 10px lower (24px status bar + 10px extra) - same as ParsedAppOptionsMenu
          height: actualLine5Position - 34, // Adjust height to compensate for top offset
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity, // Add opacity animation
        },
        style
      ]}>
        {/* Menu Header - same as ParsedAppOptionsMenu */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
                    <View style={styles.headerInner}>
            <TouchableOpacity style={styles.backButton} onPress={onClose}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>Az Alkalmazásról</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Will contain about info */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <View style={styles.contentArea}>
          <View style={styles.aboutContent}>
            <Ionicons name="information-circle" size={64} color={theme.colors.primary} style={{ marginBottom: 20 }} />
            <Text style={styles.appTitle}>Expense Tracker</Text>
            <Text style={styles.versionText}>Verzió: 1.0.0</Text>
            <Text style={styles.descriptionText}>
              Egy egyszerű és hatékony kiadáskövető alkalmazás, amely segít nyomon követni bevételeit és kiadásait.
            </Text>
            <Text style={styles.copyrightText}>© 2024 - Minden jog fenntartva</Text>
          </View>
        </View>
      </View>
      
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Same container styles as ParsedAppOptionsMenu
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like header card
    zIndex: 200, // Same z-index as ParsedAppOptionsMenu
    // No internal z-index - controlled by parent wrapper
    // No border radius - covers full screen
    // No shadow or elevation - completely shadow-free
  },
  
  // Menu Header Styles - same as ParsedAppOptionsMenu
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
  
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
    menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  
  placeholder: {
    width: 40,
  },
  
  menuContent: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
  },
  
  contentArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  
  aboutContent: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  
  appTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: theme.colors.gray800,
    marginBottom: 10,
    textAlign: 'center',
  },
  
  versionText: {
    fontSize: 16,
    color: theme.colors.gray600,
    marginBottom: 20,
  },
  
  descriptionText: {
    fontSize: 14,
    color: theme.colors.gray600,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 30,
    paddingHorizontal: 20,
  },
  
  copyrightText: {
    fontSize: 12,
    color: theme.colors.gray500,
    textAlign: 'center',
  },
  
});

// Export default
export default AboutOptionsMenu;