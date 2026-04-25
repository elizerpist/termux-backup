import React, { useState, useEffect, useMemo } from 'react';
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
import { getAllRoleColorSlots, getAllIconSlots, getIconForSlot } from '../utils/slotManager';
import { roleGradient, roleColorA } from '../utils/colorDistributor';
import { TimeslotDB } from '../database/TimeslotDB';
import { ScheduleDB } from '../database/ScheduleDB';
import { useRoles } from '../hooks/useRoles';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const EditTimeslotModal = ({ route, navigation }) => {
  const { timeslot } = route.params || {};

  const [name, setName] = useState(timeslot?.name || '');
  const [selectedColorSlot, setSelectedColorSlot] = useState(timeslot?.color_slot || 1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(timeslot?.icon_slot || 1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { roles } = useRoles();
  const colorSlots = getAllRoleColorSlots();
  const iconSlots = getAllIconSlots();

  // Load existing timeslot-role assignments
  useEffect(() => {
    if (!timeslot?.id) return;
    TimeslotDB.getTimeslotRoles(timeslot.id).then((existingRoles) => {
      setSelectedRoleIds(existingRoles.map(r => r.id));
    }).catch(err => console.error('Error loading timeslot roles:', err));
  }, [timeslot?.id]);

  // Group roles by time range
  const roleGroups = useMemo(() => {
    const groups = {};
    for (const role of roles) {
      const key = `${role.start_time} - ${role.end_time}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(role);
    }
    return groups;
  }, [roles]);

  const lockedTimeKey = useMemo(() => {
    if (selectedRoleIds.length === 0) return null;
    const firstRole = roles.find(r => selectedRoleIds.includes(r.id));
    return firstRole ? `${firstRole.start_time} - ${firstRole.end_time}` : null;
  }, [selectedRoleIds, roles]);

  const toggleRole = (role) => {
    const key = `${role.start_time} - ${role.end_time}`;
    if (lockedTimeKey && key !== lockedTimeKey) return;
    setSelectedRoleIds(prev =>
      prev.includes(role.id) ? prev.filter(id => id !== role.id) : [...prev, role.id]
    );
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a timeslot nevét!');
      return;
    }
    try {
      setIsSubmitting(true);
      // Capture old role IDs before saving (for retroactive sync)
      const oldRoles = await TimeslotDB.getTimeslotRoles(timeslot.id);
      const oldRoleIds = oldRoles.map(r => r.id);

      await TimeslotDB.updateTimeslot(timeslot.id, {
        name: name.trim(),
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
      });
      await TimeslotDB.saveTimeslotRoles(timeslot.id, selectedRoleIds);

      // Retroactive sync: remove calendar entries for roles no longer in this timeslot
      const removedRoleIds = oldRoleIds.filter(id => !selectedRoleIds.includes(id));
      if (removedRoleIds.length > 0) {
        await ScheduleDB.removeEntriesBySourceAndRoles('timeslot', timeslot.id, removedRoleIds);
      }

      navigation.goBack();
    } catch (error) {
      console.error('Error updating timeslot:', error);
      alert('Hiba történt a timeslot módosítása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd ${timeslot.name}-t?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await TimeslotDB.deleteTimeslot(timeslot.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting timeslot:', error);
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
        <Text style={styles.title}>Timeslot szerkesztése</Text>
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
          placeholder="Timeslot neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        <Text style={styles.label}>Szín</Text>
        <View style={styles.slotContainer}>
          {colorSlots.map((slot) => (
            <TouchableOpacity
              key={slot.slot}
              style={[styles.colorSlot, { overflow: 'hidden' }, selectedColorSlot === slot.slot && styles.selectedSlot]}
              onPress={() => setSelectedColorSlot(slot.slot)}
            >
              <LinearGradient colors={roleGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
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

        <Text style={styles.label}>Szerepkörök</Text>
        {roles.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek szerepkörök</Text>
        ) : (
          <View style={styles.groupsContainer}>
            {Object.entries(roleGroups).map(([timeKey, groupRoles]) => {
              const isGroupEnabled = !lockedTimeKey || lockedTimeKey === timeKey;
              return (
                <View key={timeKey} style={[styles.roleGroup, !isGroupEnabled && styles.disabledGroup]}>
                  <Text style={[styles.timeGroupLabel, !isGroupEnabled && styles.disabledText]}>{timeKey}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.roleRow}>
                    {groupRoles.map((role) => {
                      const isSelected = selectedRoleIds.includes(role.id);
                      const roleColor = roleColorA(role.color_slot);
                      const iconConfig = getIconForSlot(role.icon_slot);
                      return (
                        <TouchableOpacity
                          key={role.id}
                          style={[
                            styles.roleChip,
                            isSelected ? { backgroundColor: roleColor } : styles.roleChipUnselected,
                            !isGroupEnabled && styles.disabledChip,
                          ]}
                          onPress={() => toggleRole(role)}
                          disabled={!isGroupEnabled}
                          activeOpacity={isGroupEnabled ? 0.7 : 1}
                        >
                          <Ionicons
                            name={iconConfig.iconName}
                            size={12}
                            color={isSelected ? '#FFF' : COLORS.textSecondary}
                          />
                          <Text style={[styles.roleChipText, { color: isSelected ? '#FFF' : COLORS.text }]} numberOfLines={1}>
                            {role.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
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
  slotContainer: { flexDirection: 'row', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  groupsContainer: { gap: 12 },
  roleGroup: { backgroundColor: COLORS.surface, borderRadius: 10, padding: 10 },
  disabledGroup: { opacity: 0.35 },
  timeGroupLabel: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary, marginBottom: 8 },
  disabledText: { color: COLORS.textSecondary },
  roleRow: { flexDirection: 'row' },
  roleChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, marginRight: 8, gap: 4 },
  roleChipUnselected: { backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border },
  disabledChip: { opacity: 0.5 },
  roleChipText: { fontSize: 12, fontWeight: '600', maxWidth: 80 },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditTimeslotModal;
