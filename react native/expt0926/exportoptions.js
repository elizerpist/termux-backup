import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  Alert,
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
    success: '#16a34a',
  },
};

export const ExportOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [selectedFormat, setSelectedFormat] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  
  // Available export formats with descriptions
  const exportFormats = [
    {
      id: 'json',
      name: 'JSON',
      description: 'Teljes adatstruktúra programozói felhasználásra',
      icon: 'code-outline',
      fileExtension: '.json',
      color: '#f59e0b'
    },
    {
      id: 'csv',
      name: 'CSV',
      description: 'Excel/táblázatkezelő kompatibilis formátum',
      icon: 'grid-outline',
      fileExtension: '.csv',
      color: '#10b981'
    },
    {
      id: 'pdf',
      name: 'PDF',
      description: 'Nyomtatható jelentés formátum',
      icon: 'document-text-outline',
      fileExtension: '.pdf',
      color: '#ef4444'
    },
    {
      id: 'txt',
      name: 'TXT',
      description: 'Egyszerű szöveges formátum',
      icon: 'document-outline',
      fileExtension: '.txt',
      color: '#6b7280'
    }
  ];
  
  useEffect(() => {
    console.log('📤 ExportOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('📤 ExportOptionsMenu showing');
      slideAnimation.setValue(1);
    } else {
      console.log('📤 ExportOptionsMenu hiding');
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Don't render if not visible
  if (!visible) return null;

  const defaultLine5Position = 700;
  const actualLine5Position = line5Position || defaultLine5Position;

  const slideTranslateY = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0],
  });

  const menuOpacity = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const handleExport = async () => {
    if (!selectedFormat) {
      Alert.alert('Figyelem', 'Kérlek válassz ki egy export formátumot!');
      return;
    }

    setIsExporting(true);
    console.log('📤 Exporting data in format:', selectedFormat);
    
    try {
      // Simulate export process
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Get format details
      const format = exportFormats.find(f => f.id === selectedFormat);
      const now = new Date();
      const timestamp = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
      const fileName = `expense_data_${timestamp}${format.fileExtension}`;
      
      Alert.alert(
        'Siker', 
        `Adatok sikeresen exportálva!\n\nFájl: ${fileName}\nFormátum: ${format.name}`,
        [
          { 
            text: 'OK', 
            onPress: () => {
              if (onClose) onClose();
            }
          }
        ]
      );
      console.log('📤 Export completed successfully:', fileName);
      
    } catch (error) {
      Alert.alert('Hiba', 'Adatok exportálása sikertelen!');
      console.error('📤 Export failed:', error);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: 34,
          height: actualLine5Position - 34,
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity,
        },
        style
      ]}>
        {/* Menu Header */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
                    <View style={styles.headerInner}>
            <TouchableOpacity style={styles.backButton} onPress={onClose}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>Adatok Exportálása</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <View style={styles.contentArea}>
          <Text style={styles.sectionTitle}>Export formátum kiválasztása</Text>
          <Text style={styles.sectionSubtitle}>Válaszd ki, milyen formátumban szeretnéd kimenteni az adatokat:</Text>
          
          <ScrollView 
            style={styles.formatsScrollView}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.formatsContainer}>
              {exportFormats.map((format) => (
                <TouchableOpacity
                  key={format.id}
                  style={[
                    styles.formatOption,
                    selectedFormat === format.id && styles.selectedFormatOption
                  ]}
                  onPress={() => setSelectedFormat(format.id)}
                >
                  <View style={styles.formatOptionContent}>
                    <View style={[
                      styles.radioCircle,
                      selectedFormat === format.id && styles.selectedRadioCircle
                    ]}>
                      {selectedFormat === format.id && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                    <View style={styles.formatInfo}>
                      <View style={styles.formatHeader}>
                        <Text style={styles.formatName}>{format.name}</Text>
                        <Text style={styles.formatExtension}>{format.fileExtension}</Text>
                      </View>
                      <Text style={styles.formatDescription}>{format.description}</Text>
                    </View>
                    <View style={[styles.formatIcon, { backgroundColor: format.color }]}>
                      <Ionicons name={format.icon} size={20} color={theme.colors.white} />
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
      
      {/* Bottom buttons */}
      <View style={styles.bottomContainer}>
        <View style={styles.buttonContainer}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>Mégse</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleExport}
          style={[
            styles.exportButton,
            (!selectedFormat || isExporting) && styles.exportButtonDisabled
          ]}
          disabled={!selectedFormat || isExporting}
        >
          <View style={styles.exportButtonContent}>
            {isExporting ? (
              <Ionicons name="hourglass-outline" size={16} color={(!selectedFormat || isExporting) ? theme.colors.gray500 : theme.colors.white} />
            ) : (
              <Ionicons name="download-outline" size={16} color={(!selectedFormat || isExporting) ? theme.colors.gray500 : theme.colors.white} />
            )}
            <Text style={[
              styles.exportButtonText,
              (!selectedFormat || isExporting) && styles.exportButtonTextDisabled
            ]}>
              {isExporting ? 'Exportálás...' : 'Exportálás'}
            </Text>
          </View>
        </TouchableOpacity>
        </View>
      </View>
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Same container styles as other option menus
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100,
    zIndex: 200,
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.gray100,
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
  
  formatsScrollView: {
    flex: 1,
  },
  
  formatsContainer: {
    gap: 15,
  },
  
  formatOption: {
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
  
  selectedFormatOption: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff',
  },
  
  formatOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: theme.colors.gray300,
    marginRight: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  selectedRadioCircle: {
    borderColor: theme.colors.primary,
  },
  
  radioInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
  },
  
  formatInfo: {
    flex: 1,
  },
  
  formatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  
  formatName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginRight: 8,
  },
  
  formatExtension: {
    fontSize: 12,
    color: theme.colors.gray500,
    backgroundColor: theme.colors.gray200,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontFamily: 'monospace',
  },
  
  formatDescription: {
    fontSize: 13,
    color: theme.colors.gray600,
    lineHeight: 18,
  },
  
  formatIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  
  // Bottom buttons
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: theme.colors.gray100,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 10,
  },
  
  buttonContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
  },
  
  cancelButton: {
    flex: 1,
    backgroundColor: theme.colors.white,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  cancelButtonText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
  },
  
  exportButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  
  exportButtonDisabled: {
    backgroundColor: theme.colors.gray300,
  },
  
  exportButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  exportButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  
  exportButtonTextDisabled: {
    color: theme.colors.gray500,
  },
});

// Export default
export default ExportOptionsMenu;