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

export const BackupOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [backups, setBackups] = useState([
    // Mock data for demonstration
    {
      id: '1',
      name: '2025.01.15 - 14:30:22',
      date: new Date('2025-01-15T14:30:22'),
      size: '2.4 MB',
    },
    {
      id: '2', 
      name: '2025.01.10 - 09:15:45',
      date: new Date('2025-01-10T09:15:45'),
      size: '2.1 MB',
    }
  ]);
  const [selectedBackup, setSelectedBackup] = useState(null);
  const [isCreatingBackup, setIsCreatingBackup] = useState(false);
  
  useEffect(() => {
    console.log('💾 BackupOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('💾 BackupOptionsMenu showing');
      slideAnimation.setValue(1);
    } else {
      console.log('💾 BackupOptionsMenu hiding');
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

  const handleCreateBackup = async () => {
    setIsCreatingBackup(true);
    console.log('💾 Creating new backup...');
    
    // Simulate backup creation
    try {
      // Mock API call to create backup
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Create new backup entry with current date/time
      const now = new Date();
      const backupName = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')} - ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
      
      const newBackup = {
        id: Date.now().toString(),
        name: backupName,
        date: now,
        size: '2.3 MB', // Mock size
      };
      
      // Add to beginning of list (newest first)
      setBackups(prev => [newBackup, ...prev]);
      
      Alert.alert('Siker', 'Biztonsági mentés sikeresen elkészült!');
      console.log('💾 Backup created successfully:', backupName);
      
    } catch (error) {
      Alert.alert('Hiba', 'Biztonsági mentés készítése sikertelen!');
      console.error('💾 Backup creation failed:', error);
    } finally {
      setIsCreatingBackup(false);
    }
  };

  const formatDate = (date) => {
    const now = new Date();
    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) {
      return 'Ma';
    } else if (diffDays === 1) {
      return 'Tegnap';
    } else if (diffDays < 7) {
      return `${diffDays} napja`;
    } else {
      return `${Math.floor(diffDays / 7)} hete`;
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
            <Text style={styles.menuHeaderText}>Biztonsági mentés</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        {/* Top Section - Create Backup */}
        <View style={styles.createBackupSection}>
          <Text style={styles.sectionTitle}>Új biztonsági mentés</Text>
          <TouchableOpacity 
            style={[
              styles.createBackupButton,
              isCreatingBackup && styles.createBackupButtonDisabled
            ]}
            onPress={handleCreateBackup}
            disabled={isCreatingBackup}
          >
            <View style={styles.createBackupContent}>
              <Ionicons 
                name={isCreatingBackup ? "hourglass-outline" : "cloud-upload-outline"} 
                size={24} 
                color={isCreatingBackup ? theme.colors.gray400 : theme.colors.primary} 
              />
              <Text style={[
                styles.createBackupText,
                isCreatingBackup && styles.createBackupTextDisabled
              ]}>
                {isCreatingBackup ? 'Mentés készítése...' : 'Biztonsági mentés készítése'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Bottom Section - Backup List */}
        <View style={styles.backupListSection}>
          <Text style={styles.sectionTitle}>Korábbi mentések</Text>
          <ScrollView 
            style={styles.backupScrollView}
            showsVerticalScrollIndicator={false}
          >
            {backups.length === 0 ? (
              <View style={styles.emptyState}>
                <Ionicons name="archive-outline" size={48} color={theme.colors.gray400} />
                <Text style={styles.emptyStateText}>Még nincs biztonsági mentés</Text>
              </View>
            ) : (
              backups.map((backup) => (
                <TouchableOpacity
                  key={backup.id}
                  style={[
                    styles.backupItem,
                    selectedBackup === backup.id && styles.selectedBackupItem
                  ]}
                  onPress={() => setSelectedBackup(selectedBackup === backup.id ? null : backup.id)}
                >
                  <View style={styles.backupItemContent}>
                    <View style={[
                      styles.radioCircle,
                      selectedBackup === backup.id && styles.selectedRadioCircle
                    ]}>
                      {selectedBackup === backup.id && (
                        <View style={styles.radioInner} />
                      )}
                    </View>
                    <View style={styles.backupInfo}>
                      <Text style={styles.backupName}>{backup.name}</Text>
                      <View style={styles.backupMeta}>
                        <Text style={styles.backupDate}>{formatDate(backup.date)}</Text>
                        <Text style={styles.backupSize}>• {backup.size}</Text>
                      </View>
                    </View>
                    <Ionicons name="archive" size={20} color={theme.colors.gray400} />
                  </View>
                </TouchableOpacity>
              ))
            )}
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
          onPress={async () => {
            if (selectedBackup) {
              const backup = backups.find(b => b.id === selectedBackup);
              console.log('💾 Restoring backup:', backup?.name);
              
              Alert.alert(
                'Visszaállítás', 
                `Biztonsági mentés visszaállítása: ${backup?.name}?\n\nEz felülírja a jelenlegi adatokat!`,
                [
                  { text: 'Mégse', style: 'cancel' },
                  { 
                    text: 'Visszaállítás', 
                    style: 'destructive',
                    onPress: () => {
                      // Here you would restore the backup
                      Alert.alert('Siker', 'Biztonsági mentés sikeresen visszaállítva!');
                      if (onClose) onClose();
                    }
                  }
                ]
              );
            } else {
              Alert.alert('Figyelem', 'Kérlek válassz ki egy biztonsági mentést a visszaállításhoz!');
            }
          }}
          style={[
            styles.saveButton,
            !selectedBackup && styles.saveButtonDisabled
          ]}
        >
          <Text style={[
            styles.saveButtonText,
            !selectedBackup && styles.saveButtonTextDisabled
          ]}>
            Visszaállítás
          </Text>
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
  
  // Create Backup Section (Top)
  createBackupSection: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 15,
    textAlign: 'center',
  },
  
  createBackupButton: {
    backgroundColor: theme.colors.white,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    paddingVertical: 20,
    paddingHorizontal: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  createBackupButtonDisabled: {
    borderColor: theme.colors.gray300,
    opacity: 0.6,
  },
  
  createBackupContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  createBackupText: {
    marginLeft: 12,
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.primary,
  },
  
  createBackupTextDisabled: {
    color: theme.colors.gray400,
  },
  
  // Backup List Section (Bottom)
  backupListSection: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 100, // Space for bottom buttons
  },
  
  backupScrollView: {
    flex: 1,
  },
  
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  
  emptyStateText: {
    fontSize: 14,
    color: theme.colors.gray500,
    marginTop: 12,
    textAlign: 'center',
  },
  
  backupItem: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.gray200,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  
  selectedBackupItem: {
    borderColor: theme.colors.primary,
    backgroundColor: '#f0f9ff',
  },
  
  backupItemContent: {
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
  
  backupInfo: {
    flex: 1,
  },
  
  backupName: {
    fontSize: 15,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  backupMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  backupDate: {
    fontSize: 12,
    color: theme.colors.gray500,
  },
  
  backupSize: {
    fontSize: 12,
    color: theme.colors.gray500,
    marginLeft: 4,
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
  
  saveButton: {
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
  
  saveButtonDisabled: {
    backgroundColor: theme.colors.gray300,
  },
  
  saveButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  
  saveButtonTextDisabled: {
    color: theme.colors.gray500,
  },
});

// Export default
export default BackupOptionsMenu;