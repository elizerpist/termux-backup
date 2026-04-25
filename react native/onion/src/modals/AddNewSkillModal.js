import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getAllIconSlots, getColorForSlot } from '../utils/slotManager';
import { SkillDB } from '../database/SkillDB';
import { RoleDB } from '../database/RoleDB';
import { useRoles } from '../hooks/useRoles';
import BackChevron from '../components/BackChevron';

// Returns true if role time fits WITHIN skill time range
const roleFitsInSkill = (role, skillStart, skillEnd) => {
  return role.start_time >= skillStart && role.end_time <= skillEnd;
};

// Returns true if two time ranges overlap (strict: adjacent is NOT overlap)
const timesOverlap = (start1, end1, start2, end2) => {
  return start1 < end2 && end1 > start2;
};

const AddNewSkillModal = ({ route, navigation }) => {
  const { onSuccess } = route.params || {};
  const { roles } = useRoles();

  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState(new Date(2000, 0, 1, 8, 0));
  const [endTime, setEndTime] = useState(new Date(2000, 0, 1, 16, 0));
  const [selectedColorSlot, setSelectedColorSlot] = useState(1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const colorSlots = getAllColorSlots();
  const iconSlots = getAllIconSlots();

  const formatTime = (date) => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const skillStartStr = formatTime(startTime);
  const skillEndStr = formatTime(endTime);

  const getRoleStatus = (role) => {
    // Check if role fits within skill time range
    if (!roleFitsInSkill(role, skillStartStr, skillEndStr)) return 'incompatible';
    // Check if role conflicts with any already-selected role
    const conflicting = selectedRoleIds.some((id) => {
      if (id === role.id) return false;
      const other = roles.find((r) => r.id === id);
      if (!other) return false;
      return timesOverlap(role.start_time, role.end_time, other.start_time, other.end_time);
    });
    if (conflicting) return 'conflict';
    if (selectedRoleIds.includes(role.id)) return 'selected';
    return 'available';
  };

  const toggleRole = (role) => {
    const status = getRoleStatus(role);
    if (status === 'incompatible') return; // can't select
    if (status === 'conflict') return; // can't select (would create overlap)
    setSelectedRoleIds((prev) =>
      prev.includes(role.id) ? prev.filter((id) => id !== role.id) : [...prev, role.id]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a skill nevét!');
      return;
    }
    try {
      setIsSubmitting(true);
      const skillData = {
        name: name.trim(),
        startTime: skillStartStr,
        endTime: skillEndStr,
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
      };
      const created = await SkillDB.createSkill(skillData);
      if (!created) throw new Error('Skill creation returned null');
      // Save role assignments
      if (selectedRoleIds.length > 0) {
        await RoleDB.saveSkillRoles(created.id, selectedRoleIds);
      }
      navigation.goBack();
    } catch (error) {
      console.error('[AddNewSkillModal] Error creating skill:', error);
      alert('Hiba történt a skill létrehozása során:\n' + (error.message || 'Ismeretlen hiba'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Új skill</Text>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <Text style={styles.label}>Név</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Skill neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        <Text style={styles.label}>Munkaidő kezdés</Text>
        <TouchableOpacity style={styles.timeButton} onPress={() => setShowStartPicker(true)}>
          <Text style={styles.timeButtonText}>{formatTime(startTime)}</Text>
          <Ionicons name="time-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
        {showStartPicker && (
          <DateTimePicker
            value={startTime}
            mode="time"
            is24Hour={true}
            onChange={(event, selectedDate) => {
              setShowStartPicker(Platform.OS === 'ios');
              if (selectedDate) setStartTime(selectedDate);
            }}
          />
        )}

        <Text style={styles.label}>Munkaidő vége</Text>
        <TouchableOpacity style={styles.timeButton} onPress={() => setShowEndPicker(true)}>
          <Text style={styles.timeButtonText}>{formatTime(endTime)}</Text>
          <Ionicons name="time-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
        {showEndPicker && (
          <DateTimePicker
            value={endTime}
            mode="time"
            is24Hour={true}
            onChange={(event, selectedDate) => {
              setShowEndPicker(Platform.OS === 'ios');
              if (selectedDate) setEndTime(selectedDate);
            }}
          />
        )}

        <Text style={styles.label}>Szín</Text>
        <View style={styles.slotContainer}>
          {colorSlots.map((slot) => (
            <TouchableOpacity
              key={slot.slot}
              style={[styles.colorSlot, { backgroundColor: slot.color }, selectedColorSlot === slot.slot && styles.selectedSlot]}
              onPress={() => setSelectedColorSlot(slot.slot)}
            >
              {selectedColorSlot === slot.slot && (
                <Ionicons name="checkmark" size={24} color={COLORS.background} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Ikon</Text>
        <View style={styles.slotContainer}>
          {iconSlots.map((slot) => (
            <TouchableOpacity
              key={slot.slot}
              style={[styles.iconSlot, selectedIconSlot === slot.slot && styles.selectedIconSlot]}
              onPress={() => setSelectedIconSlot(slot.slot)}
            >
              <Ionicons
                name={slot.iconName}
                size={28}
                color={selectedIconSlot === slot.slot ? COLORS.worldBlue : COLORS.text}
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* Role assignment */}
        <Text style={styles.label}>Szerepkörök</Text>
        {roles.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek szerepkörök</Text>
        ) : (
          <View style={styles.rolesList}>
            {roles.map((role) => {
              const status = getRoleStatus(role);
              const isSelected = status === 'selected';
              const isDisabled = status === 'incompatible' || status === 'conflict';
              const roleColor = getColorForSlot(role.color_slot);
              return (
                <TouchableOpacity
                  key={role.id}
                  style={[styles.roleCheckbox, isDisabled && styles.roleCheckboxDisabled]}
                  onPress={() => toggleRole(role)}
                  activeOpacity={isDisabled ? 1 : 0.7}
                >
                  <View style={[styles.checkbox, isSelected && styles.checkedBox]}>
                    {isSelected && <Ionicons name="checkmark" size={16} color={COLORS.background} />}
                  </View>
                  <View style={[styles.roleColorDot, { backgroundColor: roleColor }]} />
                  <View style={styles.roleInfo}>
                    <Text style={[styles.roleName, isDisabled && styles.roleNameDisabled]}>{role.name}</Text>
                    <Text style={styles.roleTimeText}>{role.start_time} – {role.end_time}</Text>
                  </View>
                  {status === 'incompatible' && (
                    <Text style={styles.statusLabel}>Nem fér bele</Text>
                  )}
                  {status === 'conflict' && (
                    <Text style={[styles.statusLabel, styles.conflictLabel]}>Fedés</Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={[styles.button, styles.cancelButton]}
          onPress={() => navigation.goBack()}
          disabled={isSubmitting}
        >
          <Text style={styles.cancelButtonText}>Mégse</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.button, styles.submitButton]}
          onPress={handleSubmit}
          disabled={isSubmitting}
        >
          <Text style={styles.submitButtonText}>{isSubmitting ? 'Mentés...' : 'OK'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: COLORS.background },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text, marginLeft: 8 },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 8, marginTop: 16 },
  input: { backgroundColor: COLORS.surface, borderRadius: 8, padding: 12, fontSize: 16, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border },
  timeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.surface, borderRadius: 8, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  timeButtonText: { fontSize: 16, color: COLORS.text },
  slotContainer: { flexDirection: 'row', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  rolesList: { gap: 8 },
  roleCheckbox: { flexDirection: 'row', alignItems: 'center', padding: 10, backgroundColor: COLORS.surface, borderRadius: 8, gap: 10 },
  roleCheckboxDisabled: { opacity: 0.4 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  checkedBox: { backgroundColor: COLORS.worldBlue, borderColor: COLORS.worldBlue },
  roleColorDot: { width: 20, height: 20, borderRadius: 10 },
  roleInfo: { flex: 1 },
  roleName: { fontSize: 14, color: COLORS.text, fontWeight: '500' },
  roleNameDisabled: { color: COLORS.textSecondary },
  roleTimeText: { fontSize: 12, color: COLORS.textSecondary },
  statusLabel: { fontSize: 11, color: COLORS.textSecondary, fontStyle: 'italic' },
  conflictLabel: { color: COLORS.warning },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 8, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { backgroundColor: COLORS.worldBlue },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default AddNewSkillModal;
