import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';

const MenuDropdown = ({ visible, onClose, onAutoAssign, onStatistics, onSelectConsole, onClearMonth, buttonPosition }) => {
  if (!visible) return null;

  const topPosition = buttonPosition && !isNaN(buttonPosition.y) ? buttonPosition.y + 50 : 100;

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <View style={[styles.dropdown, { top: topPosition, right: 20 }]}>
            <TouchableOpacity style={styles.menuItem} onPress={onAutoAssign}>
              <Ionicons name="flash" size={20} color={COLORS.primary} />
              <Text style={[styles.menuText, { color: COLORS.primary }]}>Auto kiosztás</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onStatistics}>
              <Ionicons name="bar-chart" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Statisztika</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectConsole}>
              <Ionicons name="terminal" size={20} color={COLORS.info} />
              <Text style={styles.menuText}>Console Logok</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onClearMonth}>
              <Ionicons name="trash-outline" size={20} color={COLORS.error} />
              <Text style={[styles.menuText, { color: COLORS.error }]}>Hónap törlése</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  dropdown: {
    position: 'absolute',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 8,
    minWidth: 200,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 12,
  },
  menuText: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 4,
  },
});

export default MenuDropdown;
