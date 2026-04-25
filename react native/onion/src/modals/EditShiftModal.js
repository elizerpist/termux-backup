import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getAllIconSlots, getColorForSlot } from '../utils/slotManager';
import { ShiftDB } from '../database/ShiftDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { useTimeslots } from '../hooks/useTimeslots';
import { useSkills } from '../hooks/useSkills';
import BackChevron from '../components/BackChevron';

const fitsInShift = (itemStart, itemEnd, shiftStart, shiftEnd) => {
  if (!shiftStart || !shiftEnd) return false;
  return itemStart >= shiftStart && itemEnd <= shiftEnd;
};

const timeStringToDate = (timeStr) => {
  const [h, m] = (timeStr || '08:00').split(':').map(Number);
  return new Date(2000, 0, 1, h, m);
};

const EditShiftModal = ({ route, navigation }) => {
  const { shiftId } = route.params || {};

  const [loadedShift, setLoadedShift] = useState(null);
  const [name, setName] = useState('');
  const [startTime, setStartTime] = useState(new Date(2000, 0, 1, 8, 0));
  const [endTime, setEndTime] = useState(new Date(2000, 0, 1, 16, 0));
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [selectedColorSlot, setSelectedColorSlot] = useState(1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(1);
  const [selectedTimeslotIds, setSelectedTimeslotIds] = useState([]);
  const [selectedSkillIds, setSelectedSkillIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { timeslots } = useTimeslots();
  const { skills } = useSkills();
  const colorSlots = getAllColorSlots();
  const iconSlots = getAllIconSlots();

  useEffect(() => {
    if (!shiftId) return;
    const load = async () => {
      try {
        const fresh = await ShiftDB.getShiftById(shiftId);
        if (!fresh) return;
        // getShiftById returns basic shift; fetch full with timeslots+skills
        const all = await ShiftDB.getAllShifts();
        const full = all.find(s => s.id === shiftId) || fresh;
        setLoadedShift(full);
        setName(full.name || '');
        setStartTime(timeStringToDate(full.start_time || '08:00'));
        setEndTime(timeStringToDate(full.end_time || '16:00'));
        setSelectedColorSlot(full.color_slot || 1);
        setSelectedIconSlot(full.icon_slot || 1);
        setSelectedTimeslotIds(full.timeslots?.map(t => t.id) || []);
        setSelectedSkillIds(full.skills?.map(s => s.id) || []);
      } catch (err) {
        console.error('EditShiftModal: load error', err);
      }
    };
    load();
  }, [shiftId]);

  const formatTime = (date) => {
    const h = date.getHours().toString().padStart(2, '0');
    const m = date.getMinutes().toString().padStart(2, '0');
    return `${h}:${m}`;
  };

  const shiftStart = formatTime(startTime);
  const shiftEnd = formatTime(endTime);

  const handleStartChange = (event, selected) => {
    setShowStartPicker(Platform.OS === 'ios');
    if (selected) {
      setStartTime(selected);
      const newStart = formatTime(selected);
      setSelectedSkillIds(prev => prev.filter(id => {
        const s = skills.find(sk => sk.id === id);
        return s && fitsInShift(s.start_time, s.end_time, newStart, shiftEnd);
      }));
      setSelectedTimeslotIds(prev => prev.filter(id => {
        const ts = timeslots.find(t => t.id === id);
        const t0 = ts?.roles?.[0];
        return t0 && fitsInShift(t0.start_time, t0.end_time, newStart, shiftEnd);
      }));
    }
  };

  const handleEndChange = (event, selected) => {
    setShowEndPicker(Platform.OS === 'ios');
    if (selected) {
      setEndTime(selected);
      const newEnd = formatTime(selected);
      setSelectedSkillIds(prev => prev.filter(id => {
        const s = skills.find(sk => sk.id === id);
        return s && fitsInShift(s.start_time, s.end_time, shiftStart, newEnd);
      }));
      setSelectedTimeslotIds(prev => prev.filter(id => {
        const ts = timeslots.find(t => t.id === id);
        const t0 = ts?.roles?.[0];
        return t0 && fitsInShift(t0.start_time, t0.end_time, shiftStart, newEnd);
      }));
    }
  };

  const toggleTimeslot = (id) => {
    setSelectedTimeslotIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const toggleSkill = (id) => {
    setSelectedSkillIds(prev =>
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a műszak nevét!');
      return;
    }
    if (!loadedShift) return;
    try {
      setIsSubmitting(true);

      // Capture old effective role IDs (from current shift's skills + timeslots) for retroactive sync
      const oldEffectiveRoleIds = await ScheduleDB.getEffectiveRoleIdsForShift(loadedShift.id);

      await ShiftDB.updateShift(loadedShift.id, {
        name: name.trim(),
        startTime: shiftStart,
        endTime: shiftEnd,
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
      });
      await ShiftDB.saveShiftTimeslots(loadedShift.id, selectedTimeslotIds);
      await ShiftDB.saveShiftSkills(loadedShift.id, selectedSkillIds);

      // Compute new effective role IDs and remove entries for removed roles
      const newEffectiveRoleIds = await ScheduleDB.getEffectiveRoleIdsForShift(loadedShift.id);
      const removedRoleIds = oldEffectiveRoleIds.filter(id => !newEffectiveRoleIds.includes(id));
      if (removedRoleIds.length > 0) {
        await ScheduleDB.removeEntriesBySourceAndRoles('shift', loadedShift.id, removedRoleIds);
      }

      navigation.goBack();
    } catch (error) {
      console.error('Error updating shift:', error);
      alert('Hiba történt a műszak módosítása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd ${loadedShift?.name}-t?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await ShiftDB.deleteShift(loadedShift.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting shift:', error);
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
        <Text style={styles.title}>Műszak szerkesztése</Text>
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
          placeholder="Műszak neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        <Text style={styles.label}>Kezdés</Text>
        <TouchableOpacity style={styles.timeButton} onPress={() => setShowStartPicker(true)}>
          <Text style={styles.timeButtonText}>{shiftStart}</Text>
          <Ionicons name="time-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
        {showStartPicker && (
          <DateTimePicker value={startTime} mode="time" is24Hour={true} onChange={handleStartChange} />
        )}

        <Text style={styles.label}>Vég</Text>
        <TouchableOpacity style={styles.timeButton} onPress={() => setShowEndPicker(true)}>
          <Text style={styles.timeButtonText}>{shiftEnd}</Text>
          <Ionicons name="time-outline" size={20} color={COLORS.text} />
        </TouchableOpacity>
        {showEndPicker && (
          <DateTimePicker value={endTime} mode="time" is24Hour={true} onChange={handleEndChange} />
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

        <Text style={styles.label}>Timeslotok</Text>
        {timeslots.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek timeslotok</Text>
        ) : (
          <View style={styles.itemsList}>
            {timeslots.map((ts) => {
              const t0 = ts.roles?.[0];
              const fits = t0 ? fitsInShift(t0.start_time, t0.end_time, shiftStart, shiftEnd) : false;
              const isSelected = selectedTimeslotIds.includes(ts.id);
              const tsColor = getColorForSlot(ts.color_slot);
              const timeLabel = t0 ? `${t0.start_time} - ${t0.end_time}` : 'Nincs időpont';
              return (
                <TouchableOpacity
                  key={ts.id}
                  style={[styles.itemCheckbox, !fits && styles.itemDisabled]}
                  onPress={() => fits && toggleTimeslot(ts.id)}
                  disabled={!fits}
                  activeOpacity={fits ? 0.7 : 1}
                >
                  <View style={[styles.checkbox, isSelected && fits && styles.checkedBox]}>
                    {isSelected && fits && (
                      <Ionicons name="checkmark" size={16} color={COLORS.background} />
                    )}
                  </View>
                  <View style={[styles.colorDot, { backgroundColor: tsColor }]} />
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, !fits && styles.disabledText]}>{ts.name}</Text>
                    <Text style={styles.itemSubText}>{timeLabel}</Text>
                  </View>
                  {!fits && <Text style={styles.statusLabel}>Nem fér bele</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <Text style={styles.label}>Skillek</Text>
        {skills.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek skillek</Text>
        ) : (
          <View style={styles.itemsList}>
            {skills.map((skill) => {
              const fits = fitsInShift(skill.start_time, skill.end_time, shiftStart, shiftEnd);
              const isSelected = selectedSkillIds.includes(skill.id);
              const skillColor = getColorForSlot(skill.color_slot);
              return (
                <TouchableOpacity
                  key={skill.id}
                  style={[styles.itemCheckbox, !fits && styles.itemDisabled]}
                  onPress={() => fits && toggleSkill(skill.id)}
                  disabled={!fits}
                  activeOpacity={fits ? 0.7 : 1}
                >
                  <View style={[styles.checkbox, isSelected && fits && styles.checkedBox]}>
                    {isSelected && fits && (
                      <Ionicons name="checkmark" size={16} color={COLORS.background} />
                    )}
                  </View>
                  <View style={[styles.colorDot, { backgroundColor: skillColor }]} />
                  <View style={styles.itemInfo}>
                    <Text style={[styles.itemName, !fits && styles.disabledText]}>{skill.name}</Text>
                    <Text style={styles.itemSubText}>{skill.start_time} - {skill.end_time}</Text>
                  </View>
                  {!fits && <Text style={styles.statusLabel}>Nem fér bele</Text>}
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
  itemsList: { gap: 8 },
  itemCheckbox: { flexDirection: 'row', alignItems: 'center', padding: 8, backgroundColor: COLORS.surface, borderRadius: 8, gap: 10 },
  itemDisabled: { opacity: 0.4 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  checkedBox: { backgroundColor: COLORS.worldBlue, borderColor: COLORS.worldBlue },
  colorDot: { width: 20, height: 20, borderRadius: 10 },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 14, color: COLORS.text },
  disabledText: { color: COLORS.textSecondary },
  itemSubText: { fontSize: 11, color: COLORS.textSecondary, marginTop: 1 },
  statusLabel: { fontSize: 11, color: COLORS.textSecondary, fontStyle: 'italic' },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 8, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { backgroundColor: COLORS.worldBlue },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditShiftModal;
