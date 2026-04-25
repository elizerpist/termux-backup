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

export const CurrencyOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [selectedCurrency, setSelectedCurrency] = useState('HUF'); // Default selection
  
  useEffect(() => {
    console.log('💰 CurrencyOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('💰 CurrencyOptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('💰 CurrencyOptionsMenu hiding');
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
            <Text style={styles.menuHeaderText}>Pénznem Beállítások</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Will contain currency options */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <View style={styles.contentArea}>
          <Text style={styles.sectionTitle}>Pénznem kiválasztása</Text>
          <Text style={styles.sectionSubtitle}>Válaszd ki az alkalmazásban használni kívánt pénznemet:</Text>
          
          <View style={styles.currencyOptionsContainer}>
            {/* EUR Option */}
            <TouchableOpacity 
              style={[
                styles.currencyOption, 
                selectedCurrency === 'EUR' && styles.selectedCurrencyOption
              ]}
              onPress={() => setSelectedCurrency('EUR')}
            >
              <View style={styles.currencyOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedCurrency === 'EUR' && styles.selectedRadioCircle
                ]}>
                  {selectedCurrency === 'EUR' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.currencyInfo}>
                  <Text style={styles.currencyName}>EUR - Euro</Text>
                  <Text style={styles.currencyDescription}>Európai Unió hivatalos pénzneme</Text>
                </View>
                <Text style={styles.currencySymbol}>€</Text>
              </View>
            </TouchableOpacity>

            {/* HUF Option */}
            <TouchableOpacity 
              style={[
                styles.currencyOption, 
                selectedCurrency === 'HUF' && styles.selectedCurrencyOption
              ]}
              onPress={() => setSelectedCurrency('HUF')}
            >
              <View style={styles.currencyOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedCurrency === 'HUF' && styles.selectedRadioCircle
                ]}>
                  {selectedCurrency === 'HUF' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.currencyInfo}>
                  <Text style={styles.currencyName}>HUF - Magyar Forint</Text>
                  <Text style={styles.currencyDescription}>Magyarország hivatalos pénzneme</Text>
                </View>
                <Text style={styles.currencySymbol}>Ft</Text>
              </View>
            </TouchableOpacity>

            {/* USD Option */}
            <TouchableOpacity 
              style={[
                styles.currencyOption, 
                selectedCurrency === 'USD' && styles.selectedCurrencyOption
              ]}
              onPress={() => setSelectedCurrency('USD')}
            >
              <View style={styles.currencyOptionContent}>
                <View style={[
                  styles.radioCircle,
                  selectedCurrency === 'USD' && styles.selectedRadioCircle
                ]}>
                  {selectedCurrency === 'USD' && (
                    <View style={styles.radioInner} />
                  )}
                </View>
                <View style={styles.currencyInfo}>
                  <Text style={styles.currencyName}>USD - US Dollar</Text>
                  <Text style={styles.currencyDescription}>Amerikai Egyesült Államok dollárja</Text>
                </View>
                <Text style={styles.currencySymbol}>$</Text>
              </View>
            </TouchableOpacity>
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
  
  currencyOptionsContainer: {
    gap: 15,
  },
  
  currencyOption: {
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
  
  selectedCurrencyOption: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff', // Light blue background for selected
  },
  
  currencyOptionContent: {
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
  
  currencyInfo: {
    flex: 1,
  },
  
  currencyName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  currencyDescription: {
    fontSize: 13,
    color: theme.colors.gray600,
    lineHeight: 18,
  },
  
  currencySymbol: {
    fontSize: 24,
    fontWeight: '700',
    color: theme.colors.primary,
    marginLeft: 10,
  },
  
});

// Export default
export default CurrencyOptionsMenu;