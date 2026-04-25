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
    warning: '#f59e0b',
  },
};

export const ImportOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [selectedFormat, setSelectedFormat] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  
  // Available import formats with descriptions
  const importFormats = [
    {
      id: 'json',
      name: 'JSON',
      description: 'Teljes adatstruktúra programozói felhasználásra',
      icon: 'code-outline',
      fileExtension: '.json',
      color: '#f59e0b',
      acceptedTypes: ['application/json', 'text/json']
    },
    {
      id: 'csv',
      name: 'CSV',
      description: 'Excel/táblázatkezelő kompatibilis formátum',
      icon: 'grid-outline',
      fileExtension: '.csv',
      color: '#10b981',
      acceptedTypes: ['text/csv', 'application/csv']
    },
    {
      id: 'backup',
      name: 'Backup',
      description: 'Korábbi biztonsági mentés visszaállítása',
      icon: 'archive-outline',
      fileExtension: '.backup',
      color: '#8b5cf6',
      acceptedTypes: ['application/backup', 'application/octet-stream']
    }
  ];

  // Mock existing backup files for demonstration
  const [availableFiles] = useState([
    // JSON files
    {
      id: '1',
      name: 'expense_data_2025.09.10_14-30.json',
      format: 'json',
      size: '45.2 KB',
      date: '2025.09.10 14:30'
    },
    {
      id: '4',
      name: 'financial_export_2025.09.08.json',
      format: 'json',
      size: '67.8 KB',
      date: '2025.09.08 11:22'
    },
    {
      id: '5',
      name: 'monthly_data_2025.08.json',
      format: 'json',
      size: '34.1 KB',
      date: '2025.08.31 23:59'
    },
    {
      id: '6',
      name: 'budget_tracker_2025.08.15.json',
      format: 'json',
      size: '28.9 KB',
      date: '2025.08.15 16:45'
    },
    
    // CSV files
    {
      id: '2',
      name: 'transactions_export_2025.09.08.csv',
      format: 'csv', 
      size: '128.7 KB',
      date: '2025.09.08 09:15'
    },
    {
      id: '7',
      name: 'september_expenses.csv',
      format: 'csv',
      size: '89.3 KB',
      date: '2025.09.07 18:30'
    },
    {
      id: '8',
      name: 'income_report_q3.csv',
      format: 'csv',
      size: '156.2 KB',
      date: '2025.09.01 10:00'
    },
    {
      id: '9',
      name: 'category_breakdown.csv',
      format: 'csv',
      size: '43.7 KB',
      date: '2025.08.28 14:15'
    },
    {
      id: '10',
      name: 'annual_summary_2024.csv',
      format: 'csv',
      size: '234.5 KB',
      date: '2025.01.02 09:30'
    },
    
    // Backup files
    {
      id: '3',
      name: 'backup_2025.09.05.backup',
      format: 'backup',
      size: '2.1 MB',
      date: '2025.09.05 16:45'
    },
    {
      id: '11',
      name: 'full_backup_2025.08.30.backup',
      format: 'backup',
      size: '1.8 MB',
      date: '2025.08.30 20:00'
    },
    {
      id: '12',
      name: 'weekly_backup_2025.08.25.backup',
      format: 'backup',
      size: '1.5 MB',
      date: '2025.08.25 12:30'
    },
    {
      id: '13',
      name: 'emergency_backup_2025.08.15.backup',
      format: 'backup',
      size: '2.3 MB',
      date: '2025.08.15 08:45'
    }
  ]);
  
  useEffect(() => {
    console.log('📥 ImportOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('📥 ImportOptionsMenu showing');
      slideAnimation.setValue(1);
    } else {
      console.log('📥 ImportOptionsMenu hiding');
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

  const handleSelectFile = () => {
    if (!selectedFormat) {
      Alert.alert('Figyelem', 'Kérlek válassz ki egy import formátumot!');
      return;
    }

    // Mock file picker simulation
    console.log('📥 Opening file picker for format:', selectedFormat);
    
    Alert.alert(
      'Fájl kiválasztása',
      `Válassz ki egy ${selectedFormat.toUpperCase()} fájlt az importáláshoz`,
      [
        { text: 'Mégse', style: 'cancel' },
        { 
          text: 'Fájl kiválasztása', 
          onPress: () => {
            // Simulate file selection
            const format = importFormats.find(f => f.id === selectedFormat);
            const mockFile = {
              name: `mock_import${format.fileExtension}`,
              size: '234.5 KB',
              type: format.acceptedTypes[0]
            };
            setSelectedFile(mockFile);
            console.log('📥 File selected:', mockFile);
          }
        }
      ]
    );
  };

  const handleImport = async () => {
    if (!selectedFormat) {
      Alert.alert('Figyelem', 'Kérlek válassz ki egy import formátumot!');
      return;
    }

    if (!selectedFile) {
      Alert.alert('Figyelem', 'Kérlek válassz ki egy fájlt az importáláshoz!');
      return;
    }

    setIsImporting(true);
    console.log('📥 Importing data from file:', selectedFile.name, 'format:', selectedFormat);
    
    try {
      // Simulate import process
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // Get format details
      const format = importFormats.find(f => f.id === selectedFormat);
      
      Alert.alert(
        'Siker', 
        `Adatok sikeresen importálva!\n\nFájl: ${selectedFile.name}\nFormátum: ${format.name}\n\nÚj tranzakciók száma: 47\nÚj kategóriák száma: 12`,
        [
          { 
            text: 'OK', 
            onPress: () => {
              if (onClose) onClose();
            }
          }
        ]
      );
      console.log('📥 Import completed successfully:', selectedFile.name);
      
    } catch (error) {
      Alert.alert('Hiba', 'Adatok importálása sikertelen!\n\nEllenőrizd a fájl formátumát és próbáld újra.');
      console.error('📥 Import failed:', error);
    } finally {
      setIsImporting(false);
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
            <Text style={styles.menuHeaderText}>Adatok Importálása</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <ScrollView 
          style={styles.contentScrollView}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentArea}>
            {/* Step 1: Format Selection */}
            <Text style={styles.sectionTitle}>1. Import formátum kiválasztása</Text>
            <Text style={styles.sectionSubtitle}>Válaszd ki, milyen formátumból szeretnéd betölteni az adatokat:</Text>
            
            <View style={styles.formatsContainer}>
              {importFormats.map((format) => (
                <TouchableOpacity
                  key={format.id}
                  style={[
                    styles.formatOption,
                    selectedFormat === format.id && styles.selectedFormatOption
                  ]}
                  onPress={() => {
                    setSelectedFormat(format.id);
                    setSelectedFile(null); // Reset file selection when format changes
                  }}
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

            {/* Step 2: File Selection */}
            {selectedFormat && (
              <View style={styles.fileSelectionSection}>
                <Text style={styles.sectionTitle}>2. Fájl kiválasztása</Text>
                <Text style={styles.sectionSubtitle}>Válaszd ki a {selectedFormat.toUpperCase()} fájlt az importáláshoz:</Text>
                
                <TouchableOpacity
                  style={styles.filePickerButton}
                  onPress={handleSelectFile}
                >
                  <View style={styles.filePickerContent}>
                    <Ionicons name="folder-open-outline" size={24} color={theme.colors.primary} />
                    <Text style={styles.filePickerText}>
                      {selectedFile ? selectedFile.name : 'Fájl kiválasztása...'}
                    </Text>
                  </View>
                </TouchableOpacity>

                {selectedFile && (
                  <View style={styles.selectedFileInfo}>
                    <Ionicons name="document-outline" size={16} color={theme.colors.gray600} />
                    <Text style={styles.fileInfoText}>
                      Méret: {selectedFile.size} • Típus: {selectedFile.type}
                    </Text>
                  </View>
                )}

                {/* Available Files Section */}
                <View style={styles.availableFilesSection}>
                  <Text style={styles.availableFilesTitle}>Elérhető fájlok:</Text>
                  <View style={styles.availableFilesContainer}>
                    {availableFiles
                      .filter(file => file.format === selectedFormat)
                      .map((file) => (
                        <TouchableOpacity
                          key={file.id}
                          style={[
                            styles.availableFileItem,
                            selectedFile?.name === file.name && styles.selectedFileItem
                          ]}
                          onPress={() => setSelectedFile({
                            name: file.name,
                            size: file.size,
                            type: importFormats.find(f => f.id === file.format)?.acceptedTypes[0]
                          })}
                        >
                          <Ionicons 
                            name="document-outline" 
                            size={16} 
                            color={theme.colors.gray600} 
                          />
                          <View style={styles.fileItemInfo}>
                            <Text style={styles.fileName}>{file.name}</Text>
                            <Text style={styles.fileDetails}>{file.date} • {file.size}</Text>
                          </View>
                          {selectedFile?.name === file.name && (
                            <Ionicons name="checkmark-circle" size={20} color={theme.colors.primary} />
                          )}
                        </TouchableOpacity>
                      ))}
                  </View>
                </View>
              </View>
            )}
          </View>
        </ScrollView>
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
          onPress={handleImport}
          style={[
            styles.importButton,
            (!selectedFormat || !selectedFile || isImporting) && styles.importButtonDisabled
          ]}
          disabled={!selectedFormat || !selectedFile || isImporting}
        >
          <View style={styles.importButtonContent}>
            {isImporting ? (
              <Ionicons name="hourglass-outline" size={16} color={(!selectedFormat || !selectedFile || isImporting) ? theme.colors.gray500 : theme.colors.white} />
            ) : (
              <Ionicons name="cloud-upload-outline" size={16} color={(!selectedFormat || !selectedFile || isImporting) ? theme.colors.gray500 : theme.colors.white} />
            )}
            <Text style={[
              styles.importButtonText,
              (!selectedFormat || !selectedFile || isImporting) && styles.importButtonTextDisabled
            ]}>
              {isImporting ? 'Importálás...' : 'Importálás'}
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
  
  contentScrollView: {
    flex: 1,
  },
  
  contentContainer: {
    paddingBottom: 100, // Add space for bottom buttons
  },
  
  contentArea: {
    paddingHorizontal: 20,
    paddingTop: 30,
    paddingBottom: 20,
  },
  
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
    textAlign: 'center',
    marginBottom: 10,
    marginTop: 20,
  },
  
  sectionSubtitle: {
    fontSize: 14,
    color: theme.colors.gray600,
    textAlign: 'center',
    marginBottom: 20,
    lineHeight: 20,
  },
  
  formatsContainer: {
    gap: 12,
    marginBottom: 20,
  },
  
  formatOption: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.gray200,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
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
    width: 16,
    height: 16,
    borderRadius: 8,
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
    width: 6,
    height: 6,
    borderRadius: 3,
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
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginRight: 8,
  },
  
  formatExtension: {
    fontSize: 11,
    color: theme.colors.gray500,
    backgroundColor: theme.colors.gray200,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
    fontFamily: 'monospace',
  },
  
  formatDescription: {
    fontSize: 12,
    color: theme.colors.gray600,
    lineHeight: 16,
  },
  
  formatIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  
  // File Selection Styles
  fileSelectionSection: {
    marginTop: 20,
  },
  
  filePickerButton: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.gray300,
    borderStyle: 'dashed',
    paddingVertical: 20,
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  
  filePickerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  filePickerText: {
    marginLeft: 10,
    fontSize: 16,
    color: theme.colors.gray700,
    fontWeight: '500',
  },
  
  selectedFileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },
  
  fileInfoText: {
    marginLeft: 6,
    fontSize: 12,
    color: theme.colors.gray600,
  },
  
  availableFilesSection: {
    marginTop: 20,
  },
  
  availableFilesTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray700,
    marginBottom: 10,
  },
  
  availableFilesContainer: {
    // Container for available files, no height restrictions
  },
  
  availableFileItem: {
    backgroundColor: theme.colors.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  selectedFileItem: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff',
  },
  
  fileItemInfo: {
    flex: 1,
    marginLeft: 10,
  },
  
  fileName: {
    fontSize: 13,
    fontWeight: '500',
    color: theme.colors.gray800,
  },
  
  fileDetails: {
    fontSize: 11,
    color: theme.colors.gray500,
    marginTop: 2,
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
  
  importButton: {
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
  
  importButtonDisabled: {
    backgroundColor: theme.colors.gray300,
  },
  
  importButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  importButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 8,
  },
  
  importButtonTextDisabled: {
    color: theme.colors.gray500,
  },
});

// Export default
export default ImportOptionsMenu;