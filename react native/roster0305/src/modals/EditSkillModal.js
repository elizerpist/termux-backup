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
import { getAllSkillColorSlots, getAllIconSlots } from '../utils/slotManager';
import { skillGradient, roleGradient, roleColorA } from '../utils/colorDistributor';
import { SkillDB } from '../database/SkillDB';
import { RoleDB } from '../database/RoleDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { useRoles } from '../hooks/useRoles';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';
import GradientCheckbox from '../components/GradientCheckbox';

const toMins = (timeStr) => {
  const [h, m] = timeStr.split(':').map(Number);
  return h * 60 + m;
};

// True if two time ranges overlap (strict: adjacent is NOT overlap, overnight-aware)
const timesOverlap = (s1Str, e1Str, s2Str, e2Str) => {
  const s1 = toMins(s1Str), e1 = toMins(e1Str);
  const s2 = toMins(s2Str), e2 = toMins(e2Str);
  const eff1 = e1 <= s1 ? e1 + 1440 : e1;
  const eff2 = e2 <= s2 ? e2 + 1440 : e2;
  if (s1 < eff2 && eff1 > s2) return true;
  if (s1 < eff2 + 1440 && eff1 > s2 + 1440) return true;
  if (s1 + 1440 < eff2 && eff1 + 1440 > s2) return true;
  return false;
};

const EditSkillModal = ({ route, navigation }) => {
  const { skill, onSuccess } = route.params || {};
  const { roles } = useRoles();

  const parseTime = (timeStr) => {
    const [hours, minutes] = (timeStr || '08:00').split(':').map(Number);
    return new Date(2000, 0, 1, hours, minutes);
  };

  const [isEmpty, setIsEmpty] = useState(skill?.is_empty === 1);
  const [name, setName] = useState(skill?.name || '');
  const [startTime, setStartTime] = useState(parseTime(skill?.start_time || '08:00'));
  const [endTime, setEndTime] = useState(parseTime(skill?.end_time || '16:00'));
  const [selectedColorSlot, setSelectedColorSlot] = useState(skill?.color_slot || 1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(skill?.icon_slot || 1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);

  const colorSlots = getAllSkillColorSlots();
  const iconSlots = getAllIconSlots();

  // Load existing skill-role assignments
  useEffect(() => {
    if (!skill?.id) return;
    RoleDB.getSkillRoles(skill.id).then((existingRoles) => {
      setSelectedRoleIds(existingRoles.map((r) => r.id));
      // If skill has roles, it's a roles-based skill regardless of is_empty flag
      if (existingRoles.length > 0) setIsEmpty(false);
    }).catch((err) => console.error('Error loading skill roles:', err));
  }, [skill?.id]);

  const formatTime = (date) => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const getRoleStatus = (role) => {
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
    if (status === 'conflict') return;
    setSelectedRoleIds((prev) =>
      prev.includes(role.id) ? prev.filter((id) => id !== role.id) : [...prev, role.id]
    );
  };

  // Auto-calculate skill time from selected roles (first start → last end)
  const getAutoTimes = () => {
    if (selectedRoleIds.length === 0) return { start: formatTime(startTime), end: formatTime(endTime) };
    const selectedRoles = selectedRoleIds.map(id => roles.find(r => r.id === id)).filter(Boolean);
    const sorted = [...selectedRoles].sort((a, b) => toMins(a.start_time) - toMins(b.start_time));
    return { start: sorted[0].start_time, end: sorted[sorted.length - 1].end_time };
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a skill nevét!');
      return;
    }
    if (!isEmpty && selectedRoleIds.length === 0) {
      alert('Szerepkörös skillhez jelölj ki legalább egy szerepkört, vagy válaszd az Üres skill típust!');
      return;
    }
    try {
      setIsSubmitting(true);

      let skillStartStr, skillEndStr;
      if (isEmpty) {
        skillStartStr = formatTime(startTime);
        skillEndStr = formatTime(endTime);
      } else {
        const autoTimes = getAutoTimes();
        skillStartStr = autoTimes.start;
        skillEndStr = autoTimes.end;
      }

      await SkillDB.updateSkill(skill.id, {
        name: name.trim(),
        startTime: skillStartStr,
        endTime: skillEndStr,
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
        isEmpty: isEmpty ? 1 : 0,
      });

      const newRoleIds = isEmpty ? [] : selectedRoleIds;
      await RoleDB.saveSkillRoles(skill.id, newRoleIds);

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

        {/* Skill type toggle */}
        <Text style={styles.label}>Skill típusa</Text>
        <View style={styles.typeToggle}>
          <TouchableOpacity
            style={[styles.typeBtn, !isEmpty && styles.typeBtnActive]}
            onPress={() => setIsEmpty(false)}
          >
            <Ionicons name="layers-outline" size={18} color={!isEmpty ? '#fff' : COLORS.text} />
            <Text style={[styles.typeBtnText, !isEmpty && styles.typeBtnTextActive]}>Szerepkörös</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typeBtn, isEmpty && styles.typeBtnActive]}
            onPress={() => setIsEmpty(true)}
          >
            <Ionicons name="time-outline" size={18} color={isEmpty ? '#fff' : COLORS.text} />
            <Text style={[styles.typeBtnText, isEmpty && styles.typeBtnTextActive]}>Üres konténer</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>Név</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Skill neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        {/* Time pickers — only for empty skill */}
        {isEmpty && (
          <>
            <Text style={styles.label}>Kezdés</Text>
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

            <Text style={styles.label}>Vége</Text>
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
          </>
        )}

        {/* Auto-calculated time preview for roles-based skill */}
        {!isEmpty && selectedRoleIds.length > 0 && (
          <View style={styles.autoTimeInfo}>
            <Ionicons name="information-circle-outline" size={16} color={COLORS.textSecondary} />
            <Text style={styles.autoTimeText}>
              Idő: {getAutoTimes().start} – {getAutoTimes().end} (automatikus)
            </Text>
          </View>
        )}

        <Text style={styles.label}>Szín</Text>
        <View style={styles.slotContainer}>
          {colorSlots.map((slot) => (
            <TouchableOpacity
              key={slot.slot}
              style={[styles.colorSlot, { overflow: 'hidden' }, selectedColorSlot === slot.slot && styles.selectedSlot]}
              onPress={() => setSelectedColorSlot(slot.slot)}
            >
              <LinearGradient colors={skillGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
              {selectedColorSlot === slot.slot && (
                <Ionicons name="checkmark" size={24} color="#FFF" />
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

        {/* Role selection — only for roles-based skill */}
        {!isEmpty && (
          <>
            <Text style={styles.label}>Szerepkörök (egymás utáni, nem fedő)</Text>
            {roles.length === 0 ? (
              <Text style={styles.noItemsText}>Még nincsenek szerepkörök</Text>
            ) : (
              <View style={styles.rolesList}>
                {roles.map((role) => {
                  const status = getRoleStatus(role);
                  const isSelected = status === 'selected';
                  const isDisabled = status === 'conflict';
                  return (
                    <TouchableOpacity
                      key={role.id}
                      style={[styles.roleCheckbox, isDisabled && styles.roleCheckboxDisabled]}
                      onPress={() => toggleRole(role)}
                      activeOpacity={isDisabled ? 1 : 0.7}
                    >
                      <GradientCheckbox checked={isSelected} />
                      <LinearGradient colors={roleGradient(role.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={[styles.roleColorDot, {borderRadius:10}]} />
                      <View style={styles.roleInfo}>
                        <Text style={[styles.roleName, isDisabled && styles.roleNameDisabled]}>{role.name}</Text>
                        <Text style={styles.roleTimeText}>{role.start_time} – {role.end_time}</Text>
                      </View>
                      {status === 'conflict' && (
                        <Text style={[styles.statusLabel, styles.conflictLabel]}>Fedés</Text>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </>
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
            <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={StyleSheet.absoluteFill} />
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
  typeToggle: { flexDirection: 'row', gap: 8 },
  typeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 8, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  typeBtnActive: { backgroundColor: COLORS.worldBlue, borderColor: COLORS.worldBlue },
  typeBtnText: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  typeBtnTextActive: { color: '#fff' },
  timeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.surface, borderRadius: 8, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  timeButtonText: { fontSize: 16, color: COLORS.text },
  autoTimeInfo: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 4 },
  autoTimeText: { fontSize: 13, color: COLORS.textSecondary },
  slotContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  rolesList: { gap: 8 },
  roleCheckbox: { flexDirection: 'row', alignItems: 'center', padding: 10, backgroundColor: COLORS.surface, borderRadius: 8, gap: 10 },
  roleCheckboxDisabled: { opacity: 0.4 },
  roleColorDot: { width: 20, height: 20, borderRadius: 10 },
  roleInfo: { flex: 1 },
  roleName: { fontSize: 14, color: COLORS.text, fontWeight: '500' },
  roleNameDisabled: { color: COLORS.textSecondary },
  roleTimeText: { fontSize: 12, color: COLORS.textSecondary },
  statusLabel: { fontSize: 11, color: COLORS.textSecondary, fontStyle: 'italic' },
  conflictLabel: { color: COLORS.warning },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditSkillModal;
