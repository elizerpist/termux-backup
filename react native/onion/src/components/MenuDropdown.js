import React, { useState } from 'react';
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

const MenuDropdown = ({ visible, onClose, onSelectWorkers, onSelectSkills, onSelectRoles, onSelectTimeslots, onSelectShifts, onSelectPatterns, onSelectConsole, buttonPosition }) => {
  if (!visible) return null;

  // Fallback to safe default if buttonPosition is invalid
  const topPosition = buttonPosition && !isNaN(buttonPosition.y) ? buttonPosition.y + 50 : 100;

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.overlay}>
          <View style={[styles.dropdown, { top: topPosition, right: 20 }]}>
            <TouchableOpacity style={styles.menuItem} onPress={onSelectWorkers}>
              <Ionicons name="people" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Munkavállalók</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectSkills}>
              <Ionicons name="build" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Skillek</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectRoles}>
              <Ionicons name="briefcase" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Szerepkörök</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectTimeslots}>
              <Ionicons name="time" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Timeslotok</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectShifts}>
              <Ionicons name="calendar" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Műszakok</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectPatterns}>
              <Ionicons name="color-palette" size={20} color={COLORS.text} />
              <Text style={styles.menuText}>Minták</Text>
            </TouchableOpacity>

            <View style={styles.divider} />

            <TouchableOpacity style={styles.menuItem} onPress={onSelectConsole}>
              <Ionicons name="terminal" size={20} color={COLORS.info} />
              <Text style={styles.menuText}>Console Logok</Text>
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
