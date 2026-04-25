import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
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

export const HelpOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  
  useEffect(() => {
    console.log('❓ HelpOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('❓ HelpOptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('❓ HelpOptionsMenu hiding');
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

  const helpItems = [
    {
      icon: 'add-circle',
      title: 'Tranzakció hozzáadása',
      description: 'Új kiadás vagy bevétel rögzítése a + gombbal'
    },
    {
      icon: 'list',
      title: 'Kategóriák kezelése',
      description: 'Saját kategóriák létrehozása és szerkesztése'
    },
    {
      icon: 'calendar',
      title: 'Dátum kiválasztása',
      description: 'Naptár használata időszakok kiválasztásához'
    },
    {
      icon: 'search',
      title: 'Keresés és szűrés',
      description: 'Tranzakciók keresése szöveg vagy kategória alapján'
    },
    {
      icon: 'stats-chart',
      title: 'Statisztikák megtekintése',
      description: 'Grafikus elemzések bevételekről és kiadásokról'
    },
    {
      icon: 'settings',
      title: 'Beállítások',
      description: 'Pénznem, nyelv és téma személyre szabása'
    }
  ];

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
            <Text style={styles.menuHeaderText}>Súgó</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Will contain help info */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.contentArea}>
            <Text style={styles.introText}>
              Az alkalmazás használatához segítség:
            </Text>
            
            {helpItems.map((item, index) => (
              <View key={index} style={styles.helpItem}>
                <View style={styles.helpIconContainer}>
                  <Ionicons name={item.icon} size={24} color={theme.colors.primary} />
                </View>
                <View style={styles.helpTextContainer}>
                  <Text style={styles.helpTitle}>{item.title}</Text>
                  <Text style={styles.helpDescription}>{item.description}</Text>
                </View>
              </View>
            ))}
            
            <View style={styles.tipContainer}>
              <Ionicons name="bulb" size={20} color={theme.colors.primary} />
              <Text style={styles.tipText}>
                Tipp: Hosszan nyomja meg az elemeket további opciókért!
              </Text>
            </View>
          </View>
        </ScrollView>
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
  
  scrollView: {
    flex: 1,
  },
  
  contentArea: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 100, // Extra padding for bottom buttons
  },
  
  introText: {
    fontSize: 16,
    color: theme.colors.gray700,
    marginBottom: 20,
    textAlign: 'center',
    fontWeight: '500',
  },
  
  helpItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
    padding: 15,
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  
  helpIconContainer: {
    marginRight: 15,
    marginTop: 2,
  },
  
  helpTextContainer: {
    flex: 1,
  },
  
  helpTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  helpDescription: {
    fontSize: 14,
    color: theme.colors.gray600,
    lineHeight: 20,
  },
  
  tipContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
    padding: 15,
    backgroundColor: theme.colors.primary + '10',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.primary + '20',
  },
  
  tipText: {
    fontSize: 14,
    color: theme.colors.gray700,
    marginLeft: 10,
    flex: 1,
    fontStyle: 'italic',
  },
  
});

// Export default
export default HelpOptionsMenu;