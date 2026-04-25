import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import NewApiService from './newApiService';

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

export const ThemeOptionsMenu = React.forwardRef(({
  visible,
  line5Position,
  onClose,
  onSave, // Callback for FAB save
  style = {},
}, ref) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [loading, setLoading] = useState(false);
  
  // Original settings loaded from backend (for cancel functionality)
  const [originalSettings, setOriginalSettings] = useState(null);
  
  // Current working settings (user can modify these)
  const [currentSettings, setCurrentSettings] = useState({
    magnetType: 'fade',
    cardColor: 'white',
    theme: 'Türkiz', 
    backgroundColor: 'gray',
    boxColor: 'gray'
  });

  // Load theme settings from backend when menu opens
  useEffect(() => {
    if (visible) {
      loadThemeSettings();
    }
  }, [visible]);
  
  const loadThemeSettings = async () => {
    try {
      setLoading(true);
      console.log('🎨 Loading theme settings from backend...');
      const backendSettings = await NewApiService.getThemeSettings();
      console.log('🎨 Loaded backend theme settings:', backendSettings);
      
      // Transform backend format to frontend format
      const frontendSettings = {
        magnetType: 'fade', // Default
        cardColor: backendSettings.cardColor || 'white',
        theme: backendSettings.primaryColor === '#06b6d4' ? 'Türkiz' : 'Blue',
        backgroundColor: 'gray', // Default
        boxColor: 'gray' // Default
      };
      
      console.log('🎨 Transformed to frontend format:', frontendSettings);
      
      setOriginalSettings(frontendSettings);
      setCurrentSettings(frontendSettings);
    } catch (error) {
      console.error('❌ Error loading theme settings:', error);
      // Use defaults if backend fails
      const defaultSettings = {
        magnetType: 'fade',
        cardColor: 'white',
        theme: 'Türkiz',
        backgroundColor: 'gray',
        boxColor: 'gray'
      };
      setOriginalSettings(defaultSettings);
      setCurrentSettings(defaultSettings);
    } finally {
      setLoading(false);
    }
  };

  // Handle setting changes (local state only, no immediate backend save)
  const handleMagnetTypeChange = (type) => {
    setCurrentSettings(prev => ({ ...prev, magnetType: type }));
  };

  const handleCardColorChange = (color) => {
    setCurrentSettings(prev => ({ ...prev, cardColor: color }));
  };

  const handleThemeChange = (theme) => {
    setCurrentSettings(prev => ({ ...prev, theme: theme }));
  };

  const handleBackgroundColorChange = (bgColor) => {
    setCurrentSettings(prev => ({ ...prev, backgroundColor: bgColor }));
  };

  const handleBoxColorChange = (boxColor) => {
    setCurrentSettings(prev => ({ ...prev, boxColor: boxColor }));
  };
  
  // Save settings to backend (called by FAB)
  const saveSettings = async () => {
    try {
      setLoading(true);
      console.log('🎨 Saving theme settings to backend:', currentSettings);
      await NewApiService.updateThemeSettings(currentSettings);
      setOriginalSettings(currentSettings); // Update original to match saved
      console.log('✅ Theme settings saved successfully');
      
      // Apply theme globally by calling the save callback
      if (onSave) {
        onSave(currentSettings);
      }
      
      console.log('🎨 Theme applied globally:', currentSettings);
    } catch (error) {
      console.error('❌ Error saving theme settings:', error);
    } finally {
      setLoading(false);
    }
  };
  
  // Cancel changes (revert to original)
  const cancelChanges = () => {
    if (originalSettings) {
      setCurrentSettings(originalSettings);
    }
    if (onClose) {
      onClose();
    }
  };
  
  // Expose save function through ref
  React.useImperativeHandle(ref, () => ({
    saveSettings: saveSettings
  }), [currentSettings]);
  
  useEffect(() => {
    console.log('🎨 ThemeOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('🎨 ThemeOptionsMenu showing');
      slideAnimation.setValue(1);
    } else {
      console.log('🎨 ThemeOptionsMenu hiding');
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
            <TouchableOpacity style={styles.backButton} onPress={cancelChanges}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>Téma Beállítások</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Scrollable with 3 sections */}
      <ScrollView style={[styles.menuContent, { flex: 1, marginTop: 0 }]} showsVerticalScrollIndicator={false}>
        <View style={styles.contentArea}>
          
          {/* Loading Indicator */}
          {loading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.colors.primary} />
              <Text style={styles.loadingText}>Betöltés...</Text>
            </View>
          )}
          
          {/* Content (hidden when loading) */}
          {!loading && (
            <>
          {/* Section 1: Magnet Type */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Mágnes típusa</Text>
            <Text style={styles.sectionSubtitle}>A mágnescsík megjelenési módja a főmenüben:</Text>
            
            <View style={styles.optionsContainer}>
              {/* Fade Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.magnetType === 'fade' && styles.selectedOption
                ]}
                onPress={() => handleMagnetTypeChange('fade')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.magnetType === 'fade' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.magnetType === 'fade' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Átmenetes{currentSettings.magnetType === 'fade' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Fokozatos átmenet a két szín között</Text>
                  </View>
                  <View style={styles.magnetPreview}>
                    <LinearGradient
                      colors={['rgba(44, 44, 44, 0.3)', 'rgba(44, 44, 44, 0.05)']}
                      locations={[0, 1]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.previewGradient}
                    />
                  </View>
                </View>
              </TouchableOpacity>

              {/* No Fade Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.magnetType === 'nofade' && styles.selectedOption
                ]}
                onPress={() => handleMagnetTypeChange('nofade')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.magnetType === 'nofade' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.magnetType === 'nofade' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Éles átmenet{currentSettings.magnetType === 'nofade' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>100% teli csík → 0% minimális csík</Text>
                  </View>
                  <View style={styles.magnetPreview}>
                    <LinearGradient
                      colors={['rgba(44, 44, 44, 0.3)', 'rgba(44, 44, 44, 0.3)', 'rgba(44, 44, 44, 0.05)', 'rgba(44, 44, 44, 0.05)']}
                      locations={[0, 0.45, 0.65, 1]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.previewGradient}
                    />
                  </View>
                </View>
              </TouchableOpacity>

              {/* Budget Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.magnetType === 'budget' && styles.selectedOption
                ]}
                onPress={() => handleMagnetTypeChange('budget')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.magnetType === 'budget' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.magnetType === 'budget' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Budget vizualizáció{currentSettings.magnetType === 'budget' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Bal zöld, jobb piros a költségvetés alapján</Text>
                  </View>
                  <View style={styles.magnetPreview}>
                    <LinearGradient
                      colors={['#16a34a', '#dc2626']}
                      locations={[0, 1]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.previewGradient}
                    />
                  </View>
                </View>
              </TouchableOpacity>

              {/* Magnet Card Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.magnetType === 'magnetcard' && styles.selectedOption
                ]}
                onPress={() => handleMagnetTypeChange('magnetcard')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.magnetType === 'magnetcard' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.magnetType === 'magnetcard' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Mágneskártya{currentSettings.magnetType === 'magnetcard' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Felső és alsó keret, egyenes vonal az egyenleg színével</Text>
                  </View>
                  <View style={styles.magnetPreview}>
                    <View style={[styles.previewGradient, { 
                      backgroundColor: 'transparent',
                      borderTopWidth: 1,
                      borderBottomWidth: 1,
                      borderLeftWidth: 0,
                      borderRightWidth: 0,
                      borderColor: 'rgba(30, 41, 59, 0.4)', // Egyenleg felirat színe opacity 0.4
                    }]}>
                      <View style={{
                        position: 'absolute',
                        left: '30%', // Költség aránya pozíció
                        top: 0,
                        bottom: 0,
                        width: 1,
                        backgroundColor: 'rgba(30, 41, 59, 0.4)', // Egyenleg felirat színe opacity 0.4
                      }} />
                    </View>
                  </View>
                </View>
              </TouchableOpacity>

              {/* Adaptive Magnet Strip Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.magnetType === 'adaptive' && styles.selectedOption
                ]}
                onPress={() => handleMagnetTypeChange('adaptive')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.magnetType === 'adaptive' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.magnetType === 'adaptive' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Adaptív mágnescsík{currentSettings.magnetType === 'adaptive' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Íves pill forma, türkiz színnel, dinamikus méret</Text>
                  </View>
                  <View style={styles.magnetPreview}>
                    <View style={[styles.previewGradient, { 
                      backgroundColor: 'transparent',
                      overflow: 'hidden',
                    }]}>
                      {/* Curved pill shape preview with gradient */}
                      <View style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: '60%', // Preview width
                        borderTopRightRadius: 10, // Pill right side curve
                        borderBottomRightRadius: 10,
                        overflow: 'hidden',
                      }}>
                        <LinearGradient
                          colors={[
                            '#ffffff', 
                            'rgba(255, 255, 255, 0.8)', 
                            'rgba(6, 182, 212, 0.3)', 
                            'rgba(6, 182, 212, 0.8)', 
                            'rgba(6, 182, 212, 0.1)'
                          ]}
                          locations={[0, 0.3, 0.5, 0.8, 1]}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={{
                            position: 'absolute',
                            left: 0,
                            top: 0,
                            bottom: 0,
                            right: 0,
                          }}
                        />
                      </View>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 2: Theme Color */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Témaszín</Text>
            <Text style={styles.sectionSubtitle}>Az alkalmazás fő színe:</Text>
            
            <View style={styles.optionsContainer}>
              {/* Pink Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.theme === 'Pink' && styles.selectedOption
                ]}
                onPress={() => handleThemeChange('Pink')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.theme === 'Pink' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.theme === 'Pink' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Pink{currentSettings.theme === 'Pink' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Elegáns rózsaszín színvilág</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#ec4899' }]} />
                </View>
              </TouchableOpacity>

              {/* Turquoise Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.theme === 'Türkiz' && styles.selectedOption
                ]}
                onPress={() => handleThemeChange('Türkiz')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.theme === 'Türkiz' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.theme === 'Türkiz' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Türkiz{currentSettings.theme === 'Türkiz' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Jelenlegi alapértelmezett téma</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#06b6d4' }]} />
                </View>
              </TouchableOpacity>

              {/* Dark Mode Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.theme === 'Sötét' && styles.selectedOption
                ]}
                onPress={() => handleThemeChange('Sötét')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.theme === 'Sötét' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.theme === 'Sötét' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Sötét üzemmód{currentSettings.theme === 'Sötét' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Szemkímélő sötét háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#1f2937' }]} />
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 3: Card Color */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Kártya színe</Text>
            <Text style={styles.sectionSubtitle}>A főmenü kártya háttérszíne:</Text>
            
            <View style={styles.optionsContainer}>
              {/* White Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.cardColor === 'white' && styles.selectedOption
                ]}
                onPress={() => handleCardColorChange('white')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.cardColor === 'white' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.cardColor === 'white' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Fehér{currentSettings.cardColor === 'white' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Tiszta fehér háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }]} />
                </View>
              </TouchableOpacity>

              {/* Light Gray Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.cardColor === 'lightgray' && styles.selectedOption
                ]}
                onPress={() => handleCardColorChange('lightgray')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.cardColor === 'lightgray' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.cardColor === 'lightgray' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Világosszürke{currentSettings.cardColor === 'lightgray' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Jelenlegi alapértelmezett szín</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]} />
                </View>
              </TouchableOpacity>

              {/* Dark Gray Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.cardColor === 'darkgray' && styles.selectedOption
                ]}
                onPress={() => handleCardColorChange('darkgray')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.cardColor === 'darkgray' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.cardColor === 'darkgray' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Sötétebb szürke{currentSettings.cardColor === 'darkgray' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Élénkebb kontrasztú háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#e2e8f0', borderColor: '#94a3b8' }]} />
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 4: Background Color */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Háttér színe</Text>
            <Text style={styles.sectionSubtitle}>Az alkalmazás háttérszíne:</Text>
            
            <View style={styles.optionsContainer}>
              {/* White Background Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.backgroundColor === 'white' && styles.selectedOption
                ]}
                onPress={() => handleBackgroundColorChange('white')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.backgroundColor === 'white' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.backgroundColor === 'white' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Fehér{currentSettings.backgroundColor === 'white' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Tiszta fehér alkalmazás háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }]} />
                </View>
              </TouchableOpacity>

              {/* Gray Background Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.backgroundColor === 'gray' && styles.selectedOption
                ]}
                onPress={() => handleBackgroundColorChange('gray')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.backgroundColor === 'gray' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.backgroundColor === 'gray' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Szürke{currentSettings.backgroundColor === 'gray' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Világosszürke alkalmazás háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]} />
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Section 4: Box Colors */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Box színek</Text>
            <Text style={styles.sectionSubtitle}>Tranzakció és értesítés logbox-ok kitöltőszíne:</Text>
            
            <View style={styles.optionsContainer}>
              {/* White Box Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.boxColor === 'white' && styles.selectedOption
                ]}
                onPress={() => handleBoxColorChange('white')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.boxColor === 'white' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.boxColor === 'white' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Fehér{currentSettings.boxColor === 'white' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Fehér logbox háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#ffffff', borderColor: '#e2e8f0' }]} />
                </View>
              </TouchableOpacity>

              {/* Gray Box Option */}
              <TouchableOpacity 
                style={[
                  styles.option, 
                  currentSettings.boxColor === 'gray' && styles.selectedOption
                ]}
                onPress={() => handleBoxColorChange('gray')}
              >
                <View style={styles.optionContent}>
                  <View style={[
                    styles.radioCircle,
                    currentSettings.boxColor === 'gray' && styles.selectedRadioCircle
                  ]}>
                    {currentSettings.boxColor === 'gray' && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <View style={styles.optionInfo}>
                    <Text style={styles.optionName}>Szürke{currentSettings.boxColor === 'gray' ? ' (jelenlegi)' : ''}</Text>
                    <Text style={styles.optionDescription}>Szürke logbox háttér</Text>
                  </View>
                  <View style={[styles.colorPreview, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]} />
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Bottom spacing */}
          <View style={{ height: 40 }} />
          
            </>
          )} {/* End of !loading conditional */}
        </View>
      </ScrollView>
      
      
    </Animated.View>
  );
});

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
    paddingTop: 30,
    paddingBottom: 20,
  },
  
  section: {
    marginBottom: 40,
  },
  
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 8,
  },
  
  sectionSubtitle: {
    fontSize: 14,
    color: theme.colors.gray600,
    marginBottom: 20,
    lineHeight: 20,
  },
  
  optionsContainer: {
    gap: 12,
  },
  
  option: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.gray200,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  
  selectedOption: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff', // Light blue background for selected
  },
  
  optionContent: {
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
  
  optionInfo: {
    flex: 1,
  },
  
  optionName: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 3,
  },
  
  optionDescription: {
    fontSize: 12,
    color: theme.colors.gray600,
    lineHeight: 16,
  },
  
  colorPreview: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginLeft: 8,
    borderWidth: 2,
    borderColor: theme.colors.gray200,
  },
  
  magnetPreview: {
    width: 50,
    height: 16,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: theme.colors.gray200,
    marginLeft: 8,
  },
  
  previewGradient: {
    flex: 1,
    width: '100%',
  },
  
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: theme.colors.gray500,
  },
  
});

// Export default
export default ThemeOptionsMenu;