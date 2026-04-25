import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Animated,
  PanResponder,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { requestCameraPermissionsAsync, requestMediaLibraryPermissionsAsync, launchCameraAsync, launchImageLibraryAsync } from 'expo-image-picker';
import { documentDirectory, copyAsync } from 'expo-file-system';
import { COLORS } from '../constants/colors';
import { getAllWorkerColorSlots, getAllIconSlots, getIconForSlot } from '../utils/slotManager';
import { workerGradient, roleGradient, roleColorA } from '../utils/colorDistributor';
import { RoleDB } from '../database/RoleDB';
import { WorkerDB } from '../database/WorkerDB';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const { width: SCREEN_W } = Dimensions.get('window');
const COLS = 7;
const CELL = Math.floor((SCREEN_W - 32 - 20) / COLS); // 32=scrollPad*2, 20=gridPad*2
const AVATAR_H = CELL * 3 + 16;

// Pre-mounted modal — always in React tree, visible prop toggles opacity+pointerEvents.
// Megnyitás/bezárás = NINCS native view create/destroy → nincs bridge lag.
const AddNewWorkerModal = ({ route, navigation, onClose, onWorkerCreated, visible = true }) => {
  const close = onClose ?? (() => navigation.goBack());

  // Szerepkörök: csak akkor töltjük be, ha a modal megnyílik (nem app startup-kor)
  const [roles, setRoles] = useState([]);
  const loadRoles = () => {
    RoleDB.getAllRoles().then(data => setRoles(data)).catch(() => {});
  };

  const [avatarMode, setAvatarMode] = useState('icon');
  const [photoUri, setPhotoUri] = useState(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [selectedColorSlot, setSelectedColorSlot] = useState(0);
  const [selectedIconSlot, setSelectedIconSlot] = useState(1);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentView, setCurrentView] = useState('colors');

  // swipeAnim: csak translateX-et hajt (native driver compatible) — a reset useEffect előtt kell
  const swipeAnim = useRef(new Animated.Value(0)).current;

  // visible változáskor: megnyitáskor reset + roles frissítés
  const prevVisibleRef = useRef(false);
  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      // Modal most nyílik meg — töröljük az előző mezőket
      setFirstName('');
      setLastName('');
      setSelectedColorSlot(0);
      setSelectedIconSlot(1);
      setSelectedRoleIds([]);
      setAvatarMode('icon');
      setPhotoUri(null);
      setCurrentView('colors');
      swipeAnim.setValue(0);
      loadRoles();
    }
    prevVisibleRef.current = visible;
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const colorSlots = useMemo(() => getAllWorkerColorSlots(), []);
  const iconSlots = useMemo(() => getAllIconSlots(), []);

  // ScrollView ref: setNativeProps-al azonnali scroll disable, bridge nélkül
  const scrollViewRef = useRef(null);

  // PanResponder egyszer jön létre (useRef) — re-render NEM hozza újra létre
  // useNativeDriver: true → natív szálon fut, nincs JS bridge crossing per frame
  // Scroll fix: setNativeProps({ scrollEnabled: false }) azonnal, mikor vízszintes swipe indul
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        const { dx, dy } = gestureState;
        if (Math.abs(dx) > 15 && Math.abs(dx) > Math.abs(dy) * 2.5) {
          // Azonnali scroll disable — bridge nélkül, natív oldalon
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
        // Scroll visszakapcsolása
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
        // Ha valaki elvette a gesturet — scroll visszakapcsolása
        scrollViewRef.current?.setNativeProps({ scrollEnabled: true });
        Animated.timing(swipeAnim, { toValue: 0, duration: 100, useNativeDriver: true }).start();
      },
      onPanResponderTerminationRequest: () => false,
    })
  ).current;

  const handleClose = () => close();

  const pickPhoto = async (fromCamera) => {
    try {
      if (fromCamera) {
        const perm = await requestCameraPermissionsAsync();
        if (!perm.granted) return;
      } else {
        const perm = await requestMediaLibraryPermissionsAsync();
        if (!perm.granted) return;
      }
      const result = fromCamera
        ? await launchCameraAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 })
        : await launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.8 });
      if (!result.canceled && result.assets?.[0]?.uri) {
        const dest = documentDirectory + 'worker_' + Date.now() + '.jpg';
        await copyAsync({ from: result.assets[0].uri, to: dest });
        setPhotoUri(dest);
      }
    } catch (err) {
      console.error('pickPhoto error:', err);
    }
  };

  const toggleRole = (roleId) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const handleSubmit = async () => {
    if (!firstName.trim() && !lastName.trim()) {
      alert('Kérlek add meg a nevet!');
      return;
    }
    try {
      setIsSubmitting(true);
      await WorkerDB.createWorker({
        firstName: firstName.trim() || null,
        lastName: lastName.trim() || null,
        colorSlot: selectedColorSlot,
        iconSlot: selectedIconSlot,
        skillIds: [],
        roleIds: selectedRoleIds,
        shiftIds: [],
        photoUri: avatarMode === 'photo' ? photoUri : null,
      });
      if (onWorkerCreated) {
        onWorkerCreated();
      } else {
        handleClose();
      }
    } catch (error) {
      console.error('Error creating worker:', error);
      alert('Hiba történt a munkavállaló létrehozása során');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Pre-mount: a container mindig a fában van, opacity+pointerEvents váltja a láthatóságot.
  // opacity: 0 + pointerEvents: none → láthatatlan, nem interaktív, de native view-k fennmaradnak.
  // Megnyitás: opacity 0→1, nincs bridge create → azonnali.
  // Bezárás: opacity 1→0, nincs bridge destroy → azonnali.
  return (
    <View
      style={[styles.container, !visible && styles.modalHidden]}
      pointerEvents={visible ? 'auto' : 'none'}
    >
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Text style={styles.title}>Új munkavállaló</Text>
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
                  <Ionicons name="camera-outline" size={12} color="#fff" />
                  <Text style={styles.avatarToggleTextActive}>Profilkép</Text>
                </LinearGradient>
              ) : (
                <View style={styles.avatarInactivePill}>
                  <Ionicons name="camera-outline" size={12} color="#999" />
                  <Text style={styles.avatarToggleTextInactive}>Profilkép</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Two-column layout: photo section + palette section */}
          <View style={styles.avatarRow}>
            {/* Photo mode */}
            {avatarMode === 'photo' && (
              <View style={[styles.photoSection, { minHeight: AVATAR_H }]}>
                <View style={styles.photoCircleWrapper}>
                  {photoUri
                    ? <Image source={{ uri: photoUri }} style={styles.photoCircle} />
                    : <View style={[styles.photoCircle, styles.photoPlaceholder]}>
                        <Ionicons name="camera" size={36} color={COLORS.textSecondary} />
                      </View>
                  }
                </View>
                <View style={styles.photoButtonsRow}>
                  <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(true)}>
                    <Ionicons name="camera" size={16} color={COLORS.text} />
                    <Text style={styles.photoBtnText}>Kamera</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.photoBtn} onPress={() => pickPhoto(false)}>
                    <Ionicons name="image" size={16} color={COLORS.text} />
                    <Text style={styles.photoBtnText}>Galéria</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Icon mode — swipeable color/icon picker */}
            {avatarMode === 'icon' && (
              <View style={styles.slotSection}>
                <Text style={styles.label}>
                  {currentView === 'colors' ? 'Szín' : 'Ikon'}
                  <Text style={styles.swipeHint}> (swipe: váltás)</Text>
                </Text>
                <View style={[styles.swipeableContainer, { minHeight: AVATAR_H }]} {...panResponder.panHandlers}>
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
                      <View style={styles.colorGrid}>
                        {colorSlots.map((slot) => {
                          const isSelected = selectedColorSlot === slot.slot;
                          return (
                            <TouchableOpacity
                              key={slot.slot}
                              style={[styles.colorGridButton, isSelected && styles.colorGridButtonSelected]}
                              onPress={() => setSelectedColorSlot(slot.slot)}
                              activeOpacity={1}
                            >
                              <View style={[styles.colorGridInner, isSelected && styles.colorGridInnerSelected, { overflow: 'hidden' }]}>
                                <LinearGradient colors={workerGradient(slot.slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
                                {isSelected && <Ionicons name="checkmark" size={20} color="#fff" />}
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={styles.colorGrid}>
                        {iconSlots.map((slot) => {
                          const isSelected = selectedIconSlot === slot.slot;
                          return (
                            <TouchableOpacity
                              key={slot.slot}
                              style={[styles.iconGridButton, isSelected && styles.iconGridButtonSelected]}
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
          </View>

          <Text style={styles.label}>Keresztnév</Text>
          <TextInput
            style={styles.input}
            value={firstName}
            onChangeText={setFirstName}
            placeholder="Keresztnév"
            placeholderTextColor={COLORS.textSecondary}
          />

          <Text style={styles.label}>Családinév</Text>
          <TextInput
            style={styles.input}
            value={lastName}
            onChangeText={setLastName}
            placeholder="Családinév"
            placeholderTextColor={COLORS.textSecondary}
          />

          <Text style={styles.label}>Szerepkörök</Text>
          {roles.length === 0 ? (
            <Text style={styles.noItemsText}>Még nincsenek elérhető szerepkörök</Text>
          ) : (
            <View style={styles.rolePillsContainer}>
              {roles.map((role) => {
                const iconConfig = getIconForSlot(role.icon_slot);
                const isSelected = selectedRoleIds.includes(role.id);
                return (
                  <TouchableOpacity
                    key={role.id}
                    style={[styles.rolePill, { overflow: 'hidden', opacity: isSelected ? 1.0 : 0.35 }]}
                    onPress={() => toggleRole(role.id)}
                    activeOpacity={1}
                  >
                    <LinearGradient colors={roleGradient(role.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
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
              onPress={handleClose}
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
    </View>
  );
};

const styles = StyleSheet.create({
  container: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: COLORS.background },
  // Pre-mount hide: opacity 0 — native view-k fennmaradnak, nincs bridge lag megnyitáskor/bezáráskor
  modalHidden: { opacity: 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  title: { fontSize: 20, fontWeight: '700', color: COLORS.text },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 8, marginTop: 16 },
  swipeHint: { fontSize: 12, fontWeight: '400', color: COLORS.textSecondary },
  input: { backgroundColor: COLORS.surface, borderRadius: 100, padding: 12, paddingHorizontal: 18, fontSize: 16, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border },

  avatarRow: {},

  slotSection: { marginTop: 0 },
  swipeableContainer: { overflow: 'hidden' },
  slotGridContainer: { flex: 1 },

  colorGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10, paddingBottom: 8 },
  colorGridButton: { width: CELL, height: CELL, borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginBottom: 0 },
  colorGridButtonSelected: { borderWidth: 3, borderColor: COLORS.text },
  colorGridInner: { width: CELL - 6, height: CELL - 6, borderRadius: (CELL - 6) / 2, justifyContent: 'center', alignItems: 'center' },
  colorGridInnerSelected: { elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4 },

  iconGridButton: { width: CELL, height: CELL, borderRadius: CELL / 2, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  iconGridButtonSelected: { backgroundColor: COLORS.primary, borderColor: COLORS.primary, borderWidth: 3, elevation: 3, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 3 },

  noItemsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic' },
  rolePillsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rolePill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20 },
  rolePillText: { fontSize: 13, fontWeight: '600', color: '#FFF' },

  avatarToggle: { flexDirection: 'row', backgroundColor: '#FFFFFF', borderRadius: 100, padding: 3 },
  avatarToggleItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarActivePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6, borderRadius: 100, width: '100%', overflow: 'hidden' },
  avatarInactivePill: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingVertical: 6 },
  avatarToggleTextActive: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  avatarToggleTextInactive: { fontSize: 12, fontWeight: '500', color: '#999999' },

  photoSection: { alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 8 },
  photoCircleWrapper: { alignItems: 'center' },
  photoCircle: { width: CELL * 2, height: CELL * 2, borderRadius: CELL, overflow: 'hidden' },
  photoPlaceholder: { backgroundColor: COLORS.surface, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  photoButtonsRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.surface, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 100, borderWidth: 1, borderColor: COLORS.border },
  photoBtnText: { fontSize: 13, color: COLORS.text },

  buttonContainer: { flexDirection: 'row', gap: 12, padding: 16, backgroundColor: COLORS.background },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { overflow: 'hidden' },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.background },
});

export default AddNewWorkerModal;
