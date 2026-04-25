import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getAllIconSlots, getColorForSlot } from '../utils/slotManager';
import { SkillDB } from '../database/SkillDB';
import { RoleDB } from '../database/RoleDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { useRoles } from '../hooks/useRoles';
import BackChevron from '../components/BackChevron';

const roleFitsInSkill = (role, skillStart, skillEnd) => {
  return role.start_time >= skillStart && role.end_time <= skillEnd;
};

const timesOverlap = (start1, end1, start2, end2) => {
  return start1 < end2 && end1 > start2;
};

const EditSkillModal = ({ route, navigation }) => {
  const { skill, onSuccess } = route.params || {};
  const { roles } = useRoles();

  const parseTime = (timeStr) => {
    const [hours, minutes] = (timeStr || '08:00').split(':').map(Number);
    return new Date(2000, 0, 1, hours, minutes);
  };

  const [name, setName] = useState(skill?.name || '');
  const [startTime, setStartTime] = useState(parseTime(skill?.start_time || '08:00'));
  const [endTime, setEndTime] = useState(parseTime(skill?.end_time || '16:00'));
  const [selectedColorSlot, setSelectedColorSlot] = useState(skill?.color_slot || 1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(skill?.icon_slot || 1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const colorSlots = getAllColorSlots();
  const iconSlots = getAllIconSlots();

  // Load existing skill-role assignments
  useEffect(() => {
    if (!skill?.id) return;
    RoleDB.getSkillRoles(skill.id).then((existingRoles) => {
      setSelectedRoleIds(existingRoles.map((r) => r.id));
    }).catch((err) => console.error('Error loading skill roles:', err));
  }, [skill?.id]);

  const formatTime = (date) => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const skillStartStr = formatTime(startTime);
  const skillEndStr = formatTime(endTime);

  const getRoleStatus = (role) => {
    if (!roleFitsInSkill(role, skillStartStr, skillEndStr)) return 'incompatible';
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
    if (status === 'incompatible' || status === 'conflict') return;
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
      // Capture old role IDs before saving (for retroactive sync)
      const oldRoles = await RoleDB.getSkillRoles(skill.id);
      const oldRoleIds = oldRoles.map(r => r.id);

      await SkillDB.updateSkill(skill.id, {
        name: name.trim(),
        startTime: skillStartStr,
        endTime: skillEndStr,
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
      });
      await RoleDB.saveSkillRoles(skill.id, selectedRoleIds);

      // Retroactive sync: remove calendar entries for roles no longer in this skill
      const removedRoleIds = oldRoleIds.filter(id => !selectedRoleIds.includes(id));
      if (removedRoleIds.length > 0) {
        await ScheduleDB.removeEntriesBySourceAndRoles('skill', skill.id, removedRoleIds);
      }

      navigation.goBack();
    } catch (error) {
      console.error('Error updating skill:', error);
      alert('Hiba történt a skill módosítása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd ${skill.name}-t?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await SkillDB.deleteSkill(skill.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting skill:', error);
              alert('Hiba történt a törlés során');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Skill szerkesztése</Text>
        <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
          <Ionicons name="trash-outline" size={24} color={COLORS.error} />
        </TouchableOpacity>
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
  title: { flex: 1, fontSize: 20, fontWeight: '700', color: COLORS.text, marginLeft: 8 },
  deleteButton: { padding: 8 },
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

export default EditSkillModal;
