import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getAllIconSlots, getColorForSlot } from '../utils/slotManager';
import { useSkills } from '../hooks/useSkills';
import { useRoles } from '../hooks/useRoles';
import { useShifts } from '../hooks/useShifts';
import { WorkerDB } from '../database/WorkerDB';
import BackChevron from '../components/BackChevron';

const EditWorkerModal = ({ route, navigation }) => {
  const { workerId } = route.params || {};
  const { skills } = useSkills();
  const { roles } = useRoles();
  const { shifts } = useShifts();

  const [loadedWorker, setLoadedWorker] = useState(null);
  const [name, setName] = useState('');
  const [selectedColorSlot, setSelectedColorSlot] = useState(1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(1);
  const [selectedSkillIds, setSelectedSkillIds] = useState([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [selectedShiftIds, setSelectedShiftIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const colorSlots = getAllColorSlots();
  const iconSlots = getAllIconSlots();

  // Load worker fresh from DB on mount
  useEffect(() => {
    if (!workerId) return;
    const load = async () => {
      try {
        const fresh = await WorkerDB.getWorkerById(workerId);
        if (!fresh) return;
        setLoadedWorker(fresh);
        setName(fresh.name || '');
        setSelectedColorSlot(fresh.color_slot || 1);
        setSelectedIconSlot(fresh.icon_slot || 1);
        setSelectedSkillIds(fresh.skills?.map(s => s.id) || []);
        setSelectedRoleIds(fresh.roles?.map(r => r.id) || []);
        setSelectedShiftIds(fresh.shifts?.map(s => s.id) || []);
      } catch (err) {
        console.error('EditWorkerModal: load error', err);
      }
    };
    load();
  }, [workerId]);

  const toggleSkill = (skillId) => {
    setSelectedSkillIds((prev) =>
      prev.includes(skillId) ? prev.filter((id) => id !== skillId) : [...prev, skillId]
    );
  };

  const toggleRole = (roleId) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const toggleShift = (shiftId) => {
    setSelectedShiftIds((prev) =>
      prev.includes(shiftId) ? prev.filter((id) => id !== shiftId) : [...prev, shiftId]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a nevet!');
      return;
    }
    try {
      setIsSubmitting(true);
      await WorkerDB.updateWorker(loadedWorker.id, {
        name: name.trim(),
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
        skillIds: selectedSkillIds,
        roleIds: selectedRoleIds,
        shiftIds: selectedShiftIds,
      });
      navigation.goBack();
    } catch (error) {
      console.error('Error updating worker:', error);
      alert('Hiba történt a munkavállaló módosítása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd ${loadedWorker?.name}-t?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await WorkerDB.deleteWorker(loadedWorker.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting worker:', error);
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
        <Text style={styles.title}>Munkavállaló szerkesztése</Text>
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
          placeholder="Munkavállaló neve"
          placeholderTextColor={COLORS.textSecondary}
        />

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

        <Text style={styles.label}>Skillek</Text>
        {skills.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek elérhető skillek</Text>
        ) : (
          <View style={styles.itemsList}>
            {skills.map((skill) => (
              <TouchableOpacity
                key={skill.id}
                style={styles.itemCheckbox}
                onPress={() => toggleSkill(skill.id)}
              >
                <View style={[styles.checkbox, selectedSkillIds.includes(skill.id) && styles.checkedBox]}>
                  {selectedSkillIds.includes(skill.id) && (
                    <Ionicons name="checkmark" size={16} color={COLORS.background} />
                  )}
                </View>
                <Text style={styles.itemName}>{skill.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <Text style={styles.label}>Szerepkörök</Text>
        {roles.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek elérhető szerepkörök</Text>
        ) : (
          <View style={styles.itemsList}>
            {roles.map((role) => {
              const roleColor = getColorForSlot(role.color_slot);
              return (
                <TouchableOpacity
                  key={role.id}
                  style={styles.itemCheckbox}
                  onPress={() => toggleRole(role.id)}
                >
                  <View style={[styles.checkbox, selectedRoleIds.includes(role.id) && styles.checkedBox]}>
                    {selectedRoleIds.includes(role.id) && (
                      <Ionicons name="checkmark" size={16} color={COLORS.background} />
                    )}
                  </View>
                  <View style={[styles.roleColorDot, { backgroundColor: roleColor }]} />
                  <View style={styles.roleInfo}>
                    <Text style={styles.itemName}>{role.name}</Text>
                    <Text style={styles.roleTimeText}>{role.start_time} – {role.end_time}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <Text style={styles.label}>Műszakok</Text>
        {shifts.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek elérhető műszakok</Text>
        ) : (
          <View style={styles.itemsList}>
            {shifts.map((shift) => {
              const shiftColor = getColorForSlot(shift.color_slot);
              return (
                <TouchableOpacity
                  key={shift.id}
                  style={styles.itemCheckbox}
                  onPress={() => toggleShift(shift.id)}
                >
                  <View style={[styles.checkbox, selectedShiftIds.includes(shift.id) && styles.checkedBox]}>
                    {selectedShiftIds.includes(shift.id) && (
                      <Ionicons name="checkmark" size={16} color={COLORS.background} />
                    )}
                  </View>
                  <View style={[styles.roleColorDot, { backgroundColor: shiftColor }]} />
                  <Text style={styles.itemName}>{shift.name}</Text>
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
  slotContainer: { flexDirection: 'row', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  itemsList: { gap: 8 },
  itemCheckbox: { flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: COLORS.surface, borderRadius: 8, gap: 10 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  checkedBox: { backgroundColor: COLORS.worldBlue, borderColor: COLORS.worldBlue },
  itemName: { fontSize: 14, color: COLORS.text },
  roleColorDot: { width: 20, height: 20, borderRadius: 10 },
  roleInfo: { flex: 1 },
  roleTimeText: { fontSize: 12, color: COLORS.textSecondary },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 8, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { backgroundColor: COLORS.worldBlue },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditWorkerModal;
