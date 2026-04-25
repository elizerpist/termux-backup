import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { COLORS } from '../constants/colors';
import { getAllColorSlots, getAllIconSlots, getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { useRoles } from '../hooks/useRoles';
import { WorkerDB } from '../database/WorkerDB';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const EditWorkerModal = ({ route, navigation }) => {
  const { workerId } = route.params || {};
  const { roles } = useRoles();

  const [loadedWorker, setLoadedWorker] = useState(null);
  const [avatarMode, setAvatarMode] = useState('icon'); // 'icon' | 'photo'
  const [photoUri, setPhotoUri] = useState(null);
  const [name, setName] = useState('');
  const [selectedColorSlot, setSelectedColorSlot] = useState(1);
  const [selectedIconSlot, setSelectedIconSlot] = useState(1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const colorSlots = getAllColorSlots();
  const iconSlots = getAllIconSlots();

  const pickPhoto = async (fromCamera) => {
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return;
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const dest = FileSystem.documentDirectory + 'worker_' + Date.now() + '.jpg';
        await FileSystem.copyAsync({ from: result.assets[0].uri, to: dest });
        setPhotoUri(dest);
      }
    } catch (err) {
      console.error('pickPhoto error:', err);
    }
  };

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
        setSelectedRoleIds(fresh.roles?.map(r => r.id) || []);
        const hasPhoto = !!fresh.photo_uri;
        setPhotoUri(fresh.photo_uri || null);
        setAvatarMode(hasPhoto ? 'photo' : 'icon');
      } catch (err) {
        console.error('EditWorkerModal: load error', err);
      }
    };
    load();
  }, [workerId]);

  const toggleRole = (roleId) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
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
        skillIds: [],
        roleIds: selectedRoleIds,
        shiftIds: [],
        photoUri: avatarMode === 'photo' ? photoUri : null,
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
        {/* Avatar mode toggle — floating inner pill in outer track */}
        <Text style={styles.label}>Avatar típus</Text>
        <View style={styles.avatarToggle}>
          {/* Active pill — slides left/right */}
          <View style={[styles.avatarActivePill, avatarMode === 'photo' ? { right: 3 } : { left: 3 }]}>
            <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={StyleSheet.absoluteFill} />
          </View>
          <TouchableOpacity style={styles.avatarToggleBtn} onPress={() => setAvatarMode('icon')} activeOpacity={1}>
            <Ionicons name="color-palette-outline" size={18} color={avatarMode === 'icon' ? '#fff' : COLORS.textSecondary} />
            <Text style={[styles.avatarToggleText, avatarMode === 'icon' && styles.avatarToggleTextActive]}>Szín + Ikon</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatarToggleBtn} onPress={() => setAvatarMode('photo')} activeOpacity={1}>
            <Ionicons name="camera-outline" size={18} color={avatarMode === 'photo' ? '#fff' : COLORS.textSecondary} />
            <Text style={[styles.avatarToggleText, avatarMode === 'photo' && styles.avatarToggleTextActive]}>Profilkép</Text>
          </TouchableOpacity>
        </View>

        {/* Photo mode */}
        {avatarMode === 'photo' && (
          <View style={styles.photoSection}>
            {photoUri
              ? <Image source={{ uri: photoUri }} style={styles.photoCircle} />
              : <View style={[styles.photoCircle, styles.photoPlaceholder]}>
                  <Ionicons name="camera" size={32} color={COLORS.textSecondary} />
                </View>
            }
            <View style={styles.photoButtons}>
              <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(true)}>
                <Ionicons name="camera" size={18} color={COLORS.text} />
                <Text style={styles.photoBtnText}>Kamera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(false)}>
                <Ionicons name="image" size={18} color={COLORS.text} />
                <Text style={styles.photoBtnText}>Galéria</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <Text style={styles.label}>Név</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Munkavállaló neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        {/* Icon mode color+icon pickers */}
        {avatarMode === 'icon' && (
          <>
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
          </>
        )}

        <Text style={styles.label}>Szerepkörök</Text>
        {roles.length === 0 ? (
          <Text style={styles.noItemsText}>Még nincsenek elérhető szerepkörök</Text>
        ) : (
          <View style={styles.rolePillsContainer}>
            {roles.map((role) => {
              const roleColor = getColorForSlot(role.color_slot);
              const iconConfig = getIconForSlot(role.icon_slot);
              const isSelected = selectedRoleIds.includes(role.id);
              return (
                <TouchableOpacity
                  key={role.id}
                  style={[styles.rolePill, { backgroundColor: roleColor, opacity: isSelected ? 1.0 : 0.35 }]}
                  onPress={() => toggleRole(role.id)}
                  activeOpacity={1}
                >
                  <Ionicons name={iconConfig.iconName} size={14} color="#FFF" />
                  <Text style={styles.rolePillText} numberOfLines={1}>{role.name}</Text>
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
  input: { backgroundColor: COLORS.surface, borderRadius: 22, padding: 12, paddingHorizontal: 18, fontSize: 16, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border },
  slotContainer: { flexDirection: 'row', gap: 12 },
  colorSlot: { width: 60, height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center' },
  selectedSlot: { borderWidth: 3, borderColor: COLORS.text },
  iconSlot: { width: 60, height: 60, borderRadius: 12, backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  selectedIconSlot: { borderColor: COLORS.worldBlue, backgroundColor: COLORS.surface },
  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  rolePillsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rolePill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20,
  },
  rolePillText: { fontSize: 13, fontWeight: '600', color: '#FFF' },
  avatarToggle: {
    flexDirection: 'row',
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E0E0E0',
    padding: 3,
    position: 'relative',
  },
  avatarActivePill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    width: '50%',
    borderRadius: 19,
    overflow: 'hidden',
  },
  avatarToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    zIndex: 1,
  },
  avatarToggleText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  avatarToggleTextActive: { color: '#fff' },
  photoSection: { flexDirection: 'row', alignItems: 'center', marginTop: 16, gap: 16 },
  photoCircle: { width: 80, height: 80, borderRadius: 40, overflow: 'hidden' },
  photoPlaceholder: { backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  photoButtons: { flexDirection: 'column', gap: 8 },
  photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  photoBtnText: { fontSize: 14, color: COLORS.text },
  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditWorkerModal;
