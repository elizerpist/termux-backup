import React, { useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Alert,
  Animated,
  PanResponder,
  Image,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { requestMediaLibraryPermissionsAsync, launchImageLibraryAsync } from 'expo-image-picker';
import { documentDirectory, copyAsync } from 'expo-file-system';
import { COLORS } from '../constants/colors';
import { getAllRoleColorSlots, getAllIconSlots } from '../utils/slotManager';
import { roleGradient } from '../utils/colorDistributor';
import { RoleDB } from '../database/RoleDB';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const { width: SCREEN_W } = Dimensions.get('window');
const COLS = 7;
const CELL = Math.floor((SCREEN_W - 32 - 20) / COLS);
const AVATAR_H = CELL * 3 + 16;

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
  const [avatarMode, setAvatarMode] = useState(role?.photo_uri ? 'photo' : 'icon');
  const [photoUri, setPhotoUri] = useState(role?.photo_uri || null);
  const [currentView, setCurrentView] = useState('colors');

  const colorSlots = useMemo(() => getAllRoleColorSlots(), []);
  const iconSlots = useMemo(() => getAllIconSlots(), []);

  const swipeAnim = useRef(new Animated.Value(0)).current;
  const scrollViewRef = useRef(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        const { dx, dy } = gestureState;
        if (Math.abs(dx) > 15 && Math.abs(dx) > Math.abs(dy) * 2.5) {
          scrollViewRef.current?.setNativeProps({ scrollEnabled: false });
          return true;
        }
        return false;
      },
      onPanResponderMove: (evt, gestureState) => {
        const progress = Math.max(-1, Math.min(1, gestureState.dx / 250));
        swipeAnim.setValue(progress);
      },
      onPanResponderRelease: (evt, gestureState) => {
        scrollViewRef.current?.setNativeProps({ scrollEnabled: true });
        if (Math.abs(gestureState.dx) > 80) {
          setCurrentView(v => v === 'colors' ? 'icons' : 'colors');
        }
        Animated.timing(swipeAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderTerminate: () => {
        scrollViewRef.current?.setNativeProps({ scrollEnabled: true });
        Animated.timing(swipeAnim, { toValue: 0, duration: 100, useNativeDriver: true }).start();
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  const formatTime = (date) => {
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const pickPhoto = async () => {
    try {
      const perm = await requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const result = await launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const dest = documentDirectory + 'role_' + Date.now() + '.jpg';
        await copyAsync({ from: result.assets[0].uri, to: dest });
        setPhotoUri(dest);
      }
    } catch (err) {
      console.error('pickPhoto error:', err);
    }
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
        photoUri: avatarMode === 'photo' ? photoUri : null,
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
        <Text style={styles.title}>Szerepkör szerkesztése</Text>
        <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
          <Ionicons name="trash-outline" size={24} color={COLORS.error} />
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Avatar mode toggle */}
        <Text style={styles.label}>Avatar típus</Text>
        <View style={styles.avatarToggle}>
          <TouchableOpacity style={styles.avatarToggleItem} onPress={() => setAvatarMode('icon')} activeOpacity={1}>
            {avatarMode === 'icon' ? (
              <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.avatarActivePill}>
                <Ionicons name="color-palette-outline" size={12} color="#fff" />
                <Text style={styles.avatarToggleTextActive}>Szín + Ikon</Text>
              </LinearGradient>
            ) : (
              <View style={styles.avatarInactivePill}>
                <Ionicons name="color-palette-outline" size={12} color="#999" />
                <Text style={styles.avatarToggleTextInactive}>Szín + Ikon</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatarToggleItem} onPress={() => setAvatarMode('photo')} activeOpacity={1}>
            {avatarMode === 'photo' ? (
              <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={styles.avatarActivePill}>
                <Ionicons name="image-outline" size={12} color="#fff" />
                <Text style={styles.avatarToggleTextActive}>Kép</Text>
              </LinearGradient>
            ) : (
              <View style={styles.avatarInactivePill}>
                <Ionicons name="image-outline" size={12} color="#999" />
                <Text style={styles.avatarToggleTextInactive}>Kép</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Photo mode — gallery only */}
        {avatarMode === 'photo' && (
          <View style={[styles.photoSection, { minHeight: AVATAR_H }]}>
            <View style={styles.photoCircleWrapper}>
              {photoUri
                ? <Image source={{ uri: photoUri }} style={styles.photoCircle} />
                : <View style={[styles.photoCircle, styles.photoPlaceholder]}>
                    <Ionicons name="image" size={36} color={COLORS.textSecondary} />
                  </View>
              }
            </View>
            <View style={styles.photoButtonsRow}>
              <TouchableOpacity style={styles.photoBtn} onPress={pickPhoto}>
                <Ionicons name="image" size={16} color={COLORS.text} />
                <Text style={styles.photoBtnText}>Galéria</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Icon mode — swipeable color/icon palette */}
        {avatarMode === 'icon' && (
          <View style={styles.slotSection}>
            <Text style={styles.label}>
              {currentView === 'colors' ? 'Szín' : 'Ikon'}
              <Text style={styles.swipeHint}> (swipe: váltás)</Text>
            </Text>
            <View style={styles.swipeableContainer} {...panResponder.panHandlers}>
              <Animated.View
                style={[
                  styles.slotGridContainer,
                  {
                    transform: [{
                      translateX: swipeAnim.interpolate({
                        inputRange: [-1, 0, 1],
                        outputRange: [-50, 0, 50],
                      }),
                    }],
                  },
                ]}
              >
                {currentView === 'colors' ? (
                  <View style={[styles.colorGrid, { minHeight: AVATAR_H }]}>
                    {colorSlots.map((slot) => {
                      const isSelected = selectedColorSlot === slot.slot;
                      return (
                        <TouchableOpacity
                          key={slot.slot}
                          style={[styles.colorGridButton, { width: CELL, height: CELL }, isSelected && styles.colorGridButtonSelected]}
                          onPress={() => setSelectedColorSlot(slot.slot)}
                          activeOpacity={1}
                        >
                          <View style={[styles.colorGridInner, isSelected && styles.colorGridInnerSelected, { overflow: 'hidden' }]}>
                            <LinearGradient colors={roleGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                            {isSelected && <Ionicons name="checkmark" size={20} color="#fff" />}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : (
                  <View style={[styles.colorGrid, { minHeight: AVATAR_H }]}>
                    {iconSlots.map((slot) => {
                      const isSelected = selectedIconSlot === slot.slot;
                      return (
                        <TouchableOpacity
                          key={slot.slot}
                          style={[styles.iconGridButton, { width: CELL, height: CELL }, isSelected && styles.iconGridButtonSelected]}
                          onPress={() => setSelectedIconSlot(slot.slot)}
                          activeOpacity={1}
                        >
                          <Ionicons
                            name={slot.iconName}
                            size={26}
                            color={isSelected ? '#fff' : COLORS.textSecondary}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </Animated.View>
            </View>
          </View>
        )}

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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text },
  deleteButton: { padding: 8 },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 8, marginTop: 16 },
  swipeHint: { fontSize: 12, fontWeight: '400', color: COLORS.textSecondary },
  input: { backgroundColor: COLORS.surface, borderRadius: 100, paddingHorizontal: 18, padding: 12, fontSize: 16, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border },
  timeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: COLORS.surface, borderRadius: 100, padding: 12, paddingHorizontal: 18, borderWidth: 1, borderColor: COLORS.border },
  timeButtonText: { fontSize: 16, color: COLORS.text },

  avatarToggle: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 100, padding: 3 },
  avatarToggleItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarActivePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6, borderRadius: 100, width: '100%', overflow: 'hidden' },
  avatarInactivePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6 },
  avatarToggleTextActive: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  avatarToggleTextInactive: { fontSize: 12, fontWeight: '500', color: '#999999' },

  photoSection: { flexDirection: 'row', alignItems: 'center', marginTop: 16, gap: 16 },
  photoCircleWrapper: { justifyContent: 'center', alignItems: 'center' },
  photoCircle: { width: 80, height: 80, borderRadius: 40, overflow: 'hidden' },
  photoPlaceholder: { backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  photoButtonsRow: { flexDirection: 'column', gap: 8 },
  photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  photoBtnText: { fontSize: 14, color: COLORS.text },

  slotSection: { marginTop: 0 },
  swipeableContainer: { overflow: 'hidden' },
  slotGridContainer: { flex: 1 },
  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 10 },
  colorGridButton: { justifyContent: 'center', alignItems: 'center', padding: 2 },
  colorGridButtonSelected: {},
  colorGridInner: { width: '100%', height: '100%', borderRadius: 100, justifyContent: 'center', alignItems: 'center' },
  colorGridInnerSelected: { borderWidth: 3, borderColor: COLORS.text, elevation: 3 },

  iconGridButton: { justifyContent: 'center', alignItems: 'center', padding: 2 },
  iconGridButtonSelected: {},

  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default EditRoleModal;
