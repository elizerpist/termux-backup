import React, { useState } from 'react';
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
import { getAllColorSlots, getAllIconSlots } from '../utils/slotManager';
import { RoleDB } from '../database/RoleDB';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const EditRoleModal = ({ route, navigation }) => {
  const { role } = route.params || {};

  const parseTime = (timeStr) => {
    const [hours, minutes] = (timeStr || '08:00').split(':').map(Number);
    return new Date(2000, 0, 1, hours, minutes);
  };

  const [name, setName] = useState(role?.name || '');
  const [startTime, setStartTime] = useState(parseTime(role?.start_time));
  const [endTime, setEndTime] = useState(parseTime(role?.end_time));
  const [selectedColorSlot, setSelectedColorSlot] = useState(role?.color_slot || 1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(role?.icon_slot || 1);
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

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert('Kérlek add meg a szerepkör nevét!');
      return;
    }
    try {
      setIsSubmitting(true);
      await RoleDB.updateRole(role.id, {
        name: name.trim(),
        startTime: formatTime(startTime),
        endTime: formatTime(endTime),
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
      });
      navigation.goBack();
    } catch (error) {
      console.error('Error updating role:', error);
      alert('Hiba történt a szerepkör módosítása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd a(z) "${role?.name}" szerepkört?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await RoleDB.deleteRole(role.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting role:', error);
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
        <Text style={styles.title}>Szerepkör szerkesztése</Text>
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
          placeholder="Szerepkör neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        <Text style={styles.label}>Időszak kezdés</Text>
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

        <Text style={styles.label}>Időszak vége</Text>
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
  timeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.surface, borderRadius: 8, padding: 12, borderWidth: 1, borderColor: COLORS.border },
  timeButtonText: { fontSize: 16, color: COLORS.text },
  slotContainer: { flexDirection: 'row', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditRoleModal;
