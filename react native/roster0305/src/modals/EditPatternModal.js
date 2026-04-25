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
import { skillGradient, roleGradient, shiftGradient } from '../utils/colorDistributor';
import { useRoles } from '../hooks/useRoles';
import { useSkills } from '../hooks/useSkills';
import { useTimeslots } from '../hooks/useTimeslots';
import { useShifts } from '../hooks/useShifts';
import { PatternDB } from '../database/PatternDB';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';

const getItemGradient = (item) => {
  switch (item?.type) {
    case 'shift': return shiftGradient(item.color_slot);
    case 'role': case 'timeslot': return roleGradient(item.color_slot);
    default: return skillGradient(item?.color_slot ?? 0);
  }
};
const getItemColorA = (item) => getItemGradient(item)[0];

const DAYS_LABELS = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

const PICKER_TYPES = [
  { key: 'role', label: 'Szerepkör' },
  { key: 'skill', label: 'Skill' },
  { key: 'timeslot', label: 'Timeslot' },
  { key: 'shift', label: 'Műszak' },
];

const initItemRows = (pattern) => {
  if (!pattern?.entries?.length) return [];
  const rowMap = new Map();
  pattern.entries.forEach(entry => {
    const key = `${entry.entry_type}_${entry.reference_id}_${entry.sort_order}`;
    if (!rowMap.has(key)) {
      rowMap.set(key, {
        item: { type: entry.entry_type, id: entry.reference_id, name: entry.display_name, color_slot: entry.display_color_slot, icon_slot: entry.display_icon_slot },
        sort_order: entry.sort_order,
        slots: pattern.type === 'continuous' ? [] : undefined,
        days: pattern.type === 'weekly' ? new Array(7).fill(false) : undefined,
      });
    }
    const row = rowMap.get(key);
    if (pattern.type === 'continuous') {
      while (row.slots.length <= entry.position) row.slots.push({ is_active: false });
      row.slots[entry.position] = { is_active: entry.is_active === 1 };
    } else {
      if (entry.position >= 0 && entry.position < 7) {
        row.days[entry.position] = entry.is_active === 1;
      }
    }
  });
  return Array.from(rowMap.values()).sort((a, b) => a.sort_order - b.sort_order);
};

const EditPatternModal = ({ route, navigation }) => {
  const { patternId } = route.params || {};
  const { roles } = useRoles();
  const { skills } = useSkills();
  const { timeslots } = useTimeslots();
  const { shifts } = useShifts();

  const [loadedPattern, setLoadedPattern] = useState(null);
  const [type, setType] = useState('continuous');
  const [isYearly, setIsYearly] = useState(false);
  const [name, setName] = useState('');
  const [itemRows, setItemRows] = useState([]);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerType, setPickerType] = useState('role');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load pattern fresh from DB on mount
  useEffect(() => {
    const load = async () => {
      try {
        const all = await PatternDB.getAllPatterns();
        const found = all.find(p => p.id === patternId);
        if (found) {
          setLoadedPattern(found);
          setType(found.type || 'continuous');
          setIsYearly(found.is_yearly === 1);
          setName(found.name || '');
          setItemRows(initItemRows(found));
        }
      } catch (err) {
        console.error('EditPatternModal: load error', err);
      }
    };
    load();
  }, [patternId]);

  const handleTypeChange = (newType) => {
    setType(newType);
    setItemRows([]);
  };

  const getPickerList = () => {
    switch (pickerType) {
      case 'role': return roles;
      case 'skill': return skills;
      case 'timeslot': return timeslots;
      case 'shift': return shifts;
      default: return [];
    }
  };

  const handleAddItem = (sourceItem) => {
    setShowPicker(false);
    const item = { type: pickerType, id: sourceItem.id, name: sourceItem.name, color_slot: sourceItem.color_slot };
    const sort_order = itemRows.length;
    if (type === 'continuous') {
      setItemRows(prev => [...prev, { item, sort_order, slots: [{ is_active: false }] }]);
    } else {
      setItemRows(prev => [...prev, { item, sort_order, days: new Array(7).fill(false) }]);
    }
  };

  const addSlot = (rowIndex) => {
    setItemRows(prev => {
      const next = [...prev];
      next[rowIndex] = { ...next[rowIndex], slots: [...next[rowIndex].slots, { is_active: false }] };
      return next;
    });
  };

  const toggleSlot = (rowIndex, slotIndex) => {
    setItemRows(prev => {
      const next = [...prev];
      const slots = [...next[rowIndex].slots];
      slots[slotIndex] = { is_active: !slots[slotIndex].is_active };
      next[rowIndex] = { ...next[rowIndex], slots };
      return next;
    });
  };

  const removeSlot = (rowIndex, slotIndex) => {
    setItemRows(prev => {
      const next = [...prev];
      const slots = next[rowIndex].slots.filter((_, i) => i !== slotIndex);
      next[rowIndex] = { ...next[rowIndex], slots };
      return next;
    });
  };

  const toggleDay = (rowIndex, dayIndex) => {
    setItemRows(prev => {
      const next = [...prev];
      const days = [...next[rowIndex].days];
      days[dayIndex] = !days[dayIndex];
      next[rowIndex] = { ...next[rowIndex], days };
      return next;
    });
  };

  const duplicateRow = (rowIndex) => {
    setItemRows(prev => {
      const row = prev[rowIndex];
      const newSortOrder = prev.length;
      let newRow;
      if (type === 'continuous') {
        newRow = { item: row.item, sort_order: newSortOrder, slots: row.slots.map(s => ({ ...s })) };
      } else {
        newRow = { item: row.item, sort_order: newSortOrder, days: [...row.days] };
      }
      return [...prev, newRow];
    });
  };

  const removeRow = (rowIndex) => {
    setItemRows(prev => {
      const next = prev.filter((_, i) => i !== rowIndex);
      return next.map((row, i) => ({ ...row, sort_order: i }));
    });
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert('Hiányzó adat', 'Kérlek add meg a minta nevét!');
      return;
    }
    if (itemRows.length === 0) {
      Alert.alert('Hiányzó adat', 'Adj hozzá legalább egy elemet!');
      return;
    }
    try {
      setIsSubmitting(true);
      await PatternDB.updatePattern(patternId, name.trim(), type, isYearly);
      const entries = [];
      if (type === 'continuous') {
        itemRows.forEach(row => {
          row.slots.forEach((slot, pos) => {
            entries.push({ entry_type: row.item.type, reference_id: row.item.id, position: pos, is_active: slot.is_active, sort_order: row.sort_order });
          });
        });
      } else {
        itemRows.forEach(row => {
          row.days.forEach((active, dayIdx) => {
            entries.push({ entry_type: row.item.type, reference_id: row.item.id, position: dayIdx, is_active: active, sort_order: row.sort_order });
          });
        });
      }
      await PatternDB.savePatternEntries(patternId, entries);
      navigation.goBack();
    } catch (error) {
      console.error('Error updating pattern:', error);
      Alert.alert('Hiba', 'Nem sikerült menteni a mintát.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Törlés megerősítése',
      `Biztosan törölni szeretnéd a(z) "${loadedPattern?.name || ''}" mintát?`,
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              await PatternDB.deletePattern(patternId);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting pattern:', error);
              Alert.alert('Hiba', 'Nem sikerült törölni a mintát.');
            }
          },
        },
      ]
    );
  };

  const renderContinuousRow = (row, rowIndex) => {
    const itemGradient = getItemGradient(row.item);
    const itemColor = getItemColorA(row.item);
    return (
      <View key={`row-${rowIndex}`} style={styles.skillRow}>
        <View style={styles.skillRowHeader}>
          <LinearGradient colors={itemGradient} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.skillPillSmall}>
            <Text style={styles.skillPillText} numberOfLines={1}>{row.item.name}</Text>
          </LinearGradient>
          <TouchableOpacity style={styles.rowActionBtn} onPress={() => addSlot(rowIndex)}>
            <Text style={styles.rowActionText}>+ Slot</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rowActionBtn} onPress={() => duplicateRow(rowIndex)}>
            <Text style={styles.rowActionText}>Duplikál</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rowRemoveBtn} onPress={() => removeRow(rowIndex)}>
            <Ionicons name="close" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.slotsScroll}>
          <View style={styles.slotsContainer}>
            {row.slots.map((slot, slotIdx) => (
              <TouchableOpacity
                key={slotIdx}
                style={[styles.slotCard, { backgroundColor: slot.is_active ? itemColor : '#E0E0E0' }]}
                onPress={() => toggleSlot(rowIndex, slotIdx)}
                onLongPress={() => removeSlot(rowIndex, slotIdx)}
                delayLongPress={400}
              />
            ))}
          </View>
        </ScrollView>
      </View>
    );
  };

  const renderWeeklyRow = (row, rowIndex) => {
    const itemGradient = getItemGradient(row.item);
    const itemColor = getItemColorA(row.item);
    return (
      <View key={`row-${rowIndex}`} style={styles.skillRow}>
        <View style={styles.skillRowHeader}>
          <LinearGradient colors={itemGradient} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.skillPillSmall}>
            <Text style={styles.skillPillText} numberOfLines={1}>{row.item.name}</Text>
          </LinearGradient>
          <TouchableOpacity style={styles.rowActionBtn} onPress={() => duplicateRow(rowIndex)}>
            <Text style={styles.rowActionText}>Duplikál</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rowRemoveBtn} onPress={() => removeRow(rowIndex)}>
            <Ionicons name="close" size={16} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
        <View style={styles.weekRow}>
          {DAYS_LABELS.map((label, dayIdx) => (
            <TouchableOpacity
              key={dayIdx}
              style={[styles.dayCell, { backgroundColor: row.days[dayIdx] ? itemColor : '#E0E0E0' }]}
              onPress={() => toggleDay(rowIndex, dayIdx)}
            >
              <Text style={[styles.dayCellText, { color: row.days[dayIdx] ? '#FFF' : COLORS.textSecondary }]}>
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Minta szerkesztése</Text>
        <TouchableOpacity onPress={handleDelete} style={styles.deleteButton}>
          <Ionicons name="trash-outline" size={24} color={COLORS.error} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        <Text style={styles.label}>Típus</Text>
        <View style={styles.typeSelector}>
          <TouchableOpacity
            style={[styles.typeBtn, type === 'continuous' && styles.typeBtnActive]}
            onPress={() => handleTypeChange('continuous')}
          >
            <Text style={[styles.typeBtnText, type === 'continuous' && styles.typeBtnTextActive]}>Folytonos</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.typeBtn, type === 'weekly' && styles.typeBtnActive]}
            onPress={() => handleTypeChange('weekly')}
          >
            <Text style={[styles.typeBtnText, type === 'weekly' && styles.typeBtnTextActive]}>Heti</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.checkboxRow} onPress={() => setIsYearly(prev => !prev)}>
          <View style={[styles.checkbox, isYearly && styles.checkedBox]}>
            {isYearly && <Ionicons name="checkmark" size={16} color={COLORS.background} />}
          </View>
          <Text style={styles.checkboxLabel}>Éves (az egész évet kiszínezi)</Text>
        </TouchableOpacity>

        <Text style={styles.label}>Név</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="Minta neve"
          placeholderTextColor={COLORS.textSecondary}
        />

        {type === 'weekly' && (
          <View style={styles.weekHeader}>
            <View style={styles.weekHeaderSpacer} />
            {DAYS_LABELS.map((label, i) => (
              <View key={i} style={styles.dayHeaderCell}>
                <Text style={styles.dayHeaderText}>{label}</Text>
              </View>
            ))}
          </View>
        )}

        {itemRows.map((row, i) =>
          type === 'continuous' ? renderContinuousRow(row, i) : renderWeeklyRow(row, i)
        )}

        <TouchableOpacity style={styles.addSkillBtn} onPress={() => setShowPicker(true)}>
          <Ionicons name="add-circle-outline" size={20} color={COLORS.secondary} />
          <Text style={styles.addSkillText}>Elem hozzáadása</Text>
        </TouchableOpacity>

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
          <Text style={styles.submitButtonText}>{isSubmitting ? 'Mentés...' : 'Mentés'}</Text>
        </TouchableOpacity>
      </View>

      {showPicker && (() => {
        const pickerList = getPickerList();
        return (
          <View style={styles.pickerOverlay}>
            <View style={styles.pickerCard}>
              <View style={styles.pickerHeader}>
                <Text style={styles.pickerTitle}>Elem kiválasztása</Text>
                <TouchableOpacity onPress={() => setShowPicker(false)}>
                  <Ionicons name="close" size={24} color={COLORS.text} />
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pickerTabs}>
                {PICKER_TYPES.map(pt => (
                  <TouchableOpacity
                    key={pt.key}
                    style={[styles.pickerTab, pickerType === pt.key && styles.pickerTabActive]}
                    onPress={() => setPickerType(pt.key)}
                  >
                    <Text style={[styles.pickerTabText, pickerType === pt.key && styles.pickerTabTextActive]}>
                      {pt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView>
                {pickerList.length === 0 ? (
                  <Text style={styles.noSkillsText}>Még nincsenek elérhető elemek</Text>
                ) : (
                  pickerList.map(item => (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.pickerItem}
                      onPress={() => handleAddItem(item)}
                    >
                      <LinearGradient colors={getItemGradient({ type: pickerType, color_slot: item.color_slot })} start={{x:0,y:0}} end={{x:1,y:1}} style={[styles.skillDot, {borderRadius:5}]} />
                      <Text style={styles.pickerItemText}>{item.name}</Text>
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </View>
          </View>
        );
      })()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  deleteButton: {
    padding: 8,
  },
  scrollView: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 14, fontWeight: '600', color: COLORS.text, marginBottom: 8, marginTop: 16 },
  typeSelector: { flexDirection: 'row', gap: 8 },
  typeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  typeBtnActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  typeBtnText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  typeBtnTextActive: { color: '#FFFFFF' },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16, gap: 10 },
  checkbox: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 2,
    borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center',
  },
  checkedBox: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  checkboxLabel: { fontSize: 14, color: COLORS.text },
  input: {
    backgroundColor: COLORS.surface, borderRadius: 8, padding: 12,
    fontSize: 16, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border,
  },
  weekHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 16, marginBottom: 4 },
  weekHeaderSpacer: { flex: 1 },
  dayHeaderCell: { width: 36, alignItems: 'center', marginHorizontal: 2 },
  dayHeaderText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  skillRow: {
    marginTop: 12, backgroundColor: COLORS.surface, borderRadius: 10,
    padding: 10, borderWidth: 1, borderColor: COLORS.border,
  },
  skillRowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' },
  skillPillSmall: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, maxWidth: 120 },
  skillPillText: { fontSize: 12, fontWeight: '600', color: '#FFF' },
  rowActionBtn: {
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
    backgroundColor: COLORS.background, borderWidth: 1, borderColor: COLORS.border,
  },
  rowActionText: { fontSize: 12, color: COLORS.text, fontWeight: '500' },
  rowRemoveBtn: { marginLeft: 'auto', padding: 4 },
  slotsScroll: { marginTop: 4 },
  slotsContainer: { flexDirection: 'row', gap: 6, paddingVertical: 4 },
  slotCard: { width: 28, height: 28, borderRadius: 6 },
  weekRow: { flexDirection: 'row', gap: 4, marginTop: 4, justifyContent: 'flex-end' },
  dayCell: { width: 36, height: 36, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginHorizontal: 2 },
  dayCellText: { fontSize: 12, fontWeight: '700' },
  addSkillBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16,
    paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10,
    borderWidth: 1, borderColor: COLORS.secondary, borderStyle: 'dashed',
  },
  addSkillText: { fontSize: 14, color: COLORS.secondary, fontWeight: '600' },
  buttonContainer: {
    flexDirection: 'row', gap: 12, padding: 16,
    backgroundColor: COLORS.background,
  },
  button: { flex: 1, padding: 14, borderRadius: 24, alignItems: 'center' },
  cancelButton: { backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border },
  cancelButtonText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  submitButton: { backgroundColor: COLORS.secondary },
  submitButtonText: { fontSize: 16, fontWeight: '600', color: '#FFFFFF' },
  pickerOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center',
  },
  pickerCard: { backgroundColor: COLORS.background, borderRadius: 16, padding: 16, width: '80%', maxHeight: '60%' },
  pickerHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  pickerTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  pickerTabs: { marginBottom: 8 },
  pickerTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  pickerTabActive: { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
  pickerTabText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  pickerTabTextActive: { color: '#FFFFFF' },
  pickerItem: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: COLORS.border, gap: 12,
  },
  skillDot: { width: 20, height: 20, borderRadius: 10 },
  pickerItemText: { fontSize: 16, color: COLORS.text },
  noSkillsText: { fontSize: 14, color: COLORS.textSecondary, fontStyle: 'italic', paddingVertical: 16, textAlign: 'center' },
});

export default EditPatternModal;
