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

export const ParsedAppOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [selectedApp, setSelectedApp] = useState('Notification Test'); // Default selection
  const [isLoading, setIsLoading] = useState(false);
  
  useEffect(() => {
    console.log('⚙️ ParsedAppOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('⚙️ ParsedAppOptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
      // Load current selected app from backend
      loadSelectedApp();
    } else {
      console.log('⚙️ ParsedAppOptionsMenu hiding');
      // No animation - instant hide
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  const loadSelectedApp = async () => {
    try {
      setIsLoading(true);
      const response = await fetch('http://localhost:3001/test-notifications/selected-app');
      if (response.ok) {
        const result = await response.json();
        if (result.selectedApp) {
          setSelectedApp(result.selectedApp);
          console.log('📊 Loaded selected app from backend:', result.selectedApp);
        }
      } else {
        console.log('📊 No selected app found in backend, using default');
      }
    } catch (error) {
      console.error('❌ Error loading selected app:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as FastInfoOptionsMenu
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine5Position = line5Position || defaultLine5Position;
  const menuHeight = actualLine5Position; // From top (0) to line5
  const headerBottomHeight = 50; // Same as FastInfoOptionsMenu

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
          top: 34, // Start 10px lower (24px status bar + 10px extra) - same as FastInfoOptionsMenu
          height: actualLine5Position - 34, // Adjust height to compensate for top offset
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity, // Add opacity animation
        },
        style
      ]}>
        {/* Menu Header - same as FastInfoOptionsMenu */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
                    <View style={styles.headerInner}>
            <TouchableOpacity style={styles.backButton} onPress={onClose}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>Megfigyelni kívánt alkalmazás</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Will contain parsed app options */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <View style={styles.contentArea}>
          <Text style={styles.sectionSubtitle}>Válaszd ki azt az alkalmazást, amelynek push üzeneteit szeretnéd érzékelni és automatikusan rögzíteni a tranzakciókat:</Text>
          
          <View style={styles.appOptionsContainer}>
            {/* Notification Test Option */}
            <TouchableOpacity 
              style={[
                styles.appOption, 
                selectedApp === 'Notification Test' && styles.selectedAppOption
              ]}
              onPress={() => setSelectedApp('Notification Test')}
            >
              <View style={styles.appOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedApp === 'Notification Test' && styles.selectedRadioCircle
                ]}>
                  {selectedApp === 'Notification Test' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.appInfo}>
                  <Text style={styles.appName}>Notification Test</Text>
                  <Text style={styles.appDescription}>Teszt alkalmazás notifikációkhoz</Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Revolut Option */}
            <TouchableOpacity 
              style={[
                styles.appOption, 
                selectedApp === 'Revolut' && styles.selectedAppOption
              ]}
              onPress={() => setSelectedApp('Revolut')}
            >
              <View style={styles.appOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedApp === 'Revolut' && styles.selectedRadioCircle
                ]}>
                  {selectedApp === 'Revolut' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.appInfo}>
                  <Text style={styles.appName}>Revolut</Text>
                  <Text style={styles.appDescription}>Digitális bank és pénzügyi szolgáltatások</Text>
                </View>
              </View>
            </TouchableOpacity>

            {/* Google Wallet Option */}
            <TouchableOpacity 
              style={[
                styles.appOption, 
                selectedApp === 'Google Wallet' && styles.selectedAppOption
              ]}
              onPress={() => setSelectedApp('Google Wallet')}
            >
              <View style={styles.appOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedApp === 'Google Wallet' && styles.selectedRadioCircle
                ]}>
                  {selectedApp === 'Google Wallet' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.appInfo}>
                  <Text style={styles.appName}>Google Wallet</Text>
                  <Text style={styles.appDescription}>Fizetési és digitális tárca alkalmazás</Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </View>
      
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Same container styles as FastInfoOptionsMenu
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like header card
    zIndex: 200, // Same z-index as FastInfoOptionsMenu
    // No internal z-index - controlled by parent wrapper
    // No border radius - covers full screen
    // No shadow or elevation - completely shadow-free
  },
  
  // Menu Header Styles - same as FastInfoOptionsMenu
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
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 20,
  },
  
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
    textAlign: 'center',
    marginBottom: 10,
  },
  
  sectionSubtitle: {
    fontSize: 14,
    color: theme.colors.gray600,
    textAlign: 'center',
    marginBottom: 30,
    lineHeight: 20,
  },
  
  appOptionsContainer: {
    gap: 15,
  },
  
  appOption: {
    backgroundColor: theme.colors.white,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: theme.colors.gray200,
    paddingHorizontal: 20,
    paddingVertical: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  selectedAppOption: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff', // Light blue background for selected
  },
  
  appOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  radioCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: theme.colors.gray300,
    marginRight: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  selectedRadioCircle: {
    borderColor: theme.colors.primary,
  },
  
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: theme.colors.primary,
  },
  
  appInfo: {
    flex: 1,
  },
  
  appName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  appDescription: {
    fontSize: 13,
    color: theme.colors.gray600,
    lineHeight: 18,
  },
  
});

// Export default
export default ParsedAppOptionsMenu;