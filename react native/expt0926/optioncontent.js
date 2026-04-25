import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch } from 'react-native';

// Theme colors
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

export const OptionContent = ({ onClose, onFastInfoPress, onParsedAppPress, onCurrencyPress, onLanguagePress, onThemePress, onAboutPress, onHelpPress, onContactPress, onBackupPress, onExportPress, onImportPress, onRepeatativePress, onIconManagementPress, onStatisticsPress }) => {
  const [hapticFeedback, setHapticFeedback] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const OptionSection = ({ title, children }) => (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionContainer}>
        {children}
      </View>
    </View>
  );

  const OptionItem = ({ title, onPress, rightComponent, isLast = false }) => (
    <TouchableOpacity 
      style={[styles.optionItem, isLast && styles.optionItemLast]} 
      onPress={onPress}
    >
      <Text style={styles.optionText}>{title}</Text>
      {rightComponent}
    </TouchableOpacity>
  );

  const ToggleItem = ({ title, value, onValueChange, isLast = false }) => (
    <View style={[styles.optionItem, isLast && styles.optionItemLast]}>
      <Text style={styles.optionText}>{title}</Text>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: '#d1d5db', true: '#3b82f6' }}
        thumbColor={value ? '#ffffff' : '#ffffff'}
      />
    </View>
  );

  return (
    <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
      <OptionSection title="Alkalmazás beállítások">
        <OptionItem title="Megfigyelni kívánt alkalmazás" onPress={onParsedAppPress || (() => console.log('Parsed App settings pressed'))} />
        <OptionItem title="FastInfo" onPress={onFastInfoPress || (() => console.log('FastInfo settings pressed'))} />
        <OptionItem title="Statisztikák" onPress={onStatisticsPress || (() => console.log('Statistics pressed'))} />
        <OptionItem title="Ismétlődő tranzakciók" onPress={onRepeatativePress || (() => console.log('Repeatable transactions pressed'))} isLast={true} />
      </OptionSection>

      <OptionSection title="Megjelenítési beállítások">
        <OptionItem title="Pénznem" onPress={onCurrencyPress || (() => console.log('Currency pressed'))} />
        <OptionItem title="Nyelv" onPress={onLanguagePress || (() => console.log('Language pressed'))} />
        <OptionItem title="Téma" onPress={onThemePress || (() => console.log('Theme pressed'))} isLast={true} />
      </OptionSection>

      <OptionSection title="Adatkezelés">
        <OptionItem title="Export adatok" onPress={onExportPress || (() => console.log('Export pressed'))} />
        <OptionItem title="Import adatok" onPress={onImportPress || (() => console.log('Import pressed'))} />
        <OptionItem title="Biztonsági mentés" onPress={onBackupPress || (() => console.log('Backup pressed'))} />
        <OptionItem title="Adatok törlése" onPress={() => console.log('Clear data pressed')} isLast={true} />
      </OptionSection>

      <OptionSection title="Értesítési beállítások">
        <OptionItem title="Napi emlékeztetők" onPress={() => console.log('Daily reminders pressed')} />
        <OptionItem title="Költségvetési riasztások" onPress={() => console.log('Budget alerts pressed')} />
        <OptionItem title="Havi összefoglalók" onPress={() => console.log('Monthly summaries pressed')} isLast={true} />
      </OptionSection>

      <OptionSection title="Adatvédelem és biztonság">
        <OptionItem title="PIN kód beállítása" onPress={() => console.log('PIN setup pressed')} />
        <OptionItem title="Biometrikus azonosítás" onPress={() => console.log('Biometric auth pressed')} />
        <OptionItem title="Adatvédelmi szabályzat" onPress={() => console.log('Privacy policy pressed')} isLast={true} />
      </OptionSection>

      <OptionSection title="Visszajelzések">
        <ToggleItem 
          title="Haptikus visszajelzés" 
          value={hapticFeedback} 
          onValueChange={setHapticFeedback} 
        />
        <ToggleItem 
          title="Hang" 
          value={soundEnabled} 
          onValueChange={setSoundEnabled} 
          isLast={true}
        />
      </OptionSection>

      <OptionSection title="Információ és támogatás">
        <OptionItem title="Alkalmazásról" onPress={onAboutPress} />
        <OptionItem title="Súgó" onPress={onHelpPress} />
        <OptionItem title="Kapcsolat" onPress={onContactPress} />
        <OptionItem title="Verzió: 1.0.0" isLast={true} />
      </OptionSection>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scrollView: {
    flex: 1,
    paddingHorizontal: 20,
  },
  section: {
    marginVertical: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
    marginLeft: 4,
  },
  sectionContainer: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    // SummaryPill shadow style
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  optionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  optionItemLast: {
    borderBottomWidth: 0,
  },
  optionText: {
    fontSize: 16,
    color: '#374151',
    flex: 1,
  },
});