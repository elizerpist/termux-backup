import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import BackChevron from '../components/BackChevron';
import { AutomationDB } from '../database/AutomationDB';
import { WorkerDB } from '../database/WorkerDB';
import { RoleDB } from '../database/RoleDB';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';
import GradientCheckbox from '../components/GradientCheckbox';

const RULE_TYPES = [
  { key: 'sar', label: 'Váltakozó beosztás (SAR)', desc: 'Ciklikus rotáció munkavállalók között' },
  { key: 'tbr', label: 'Pihenőidő (TBR)',           desc: 'Min. X óra műszakok között' },
  { key: 'wlr', label: 'Munkaidő limit (WLR)',      desc: 'Max. X óra/hét vagy hónap' },
  { key: 'msd', label: 'Max műszak / nap (MSD)',    desc: 'Naponta max. X műszak egy munkavállalónak' },
  { key: 'orr', label: 'Összefüggő szerepek (ORR)', desc: 'Párhuzamos lefedettség kötelező' },
  { key: 'wap', label: 'Elérhetőségi preferencia (WAP)', desc: 'Szabadság, szabadnap és preferált napok figyelembevétele' },
];

const AddRuleModal = ({ navigation }) => {
  const [step, setStep] = useState(1); // 1: type, 2: config, 3: name/save
  const [ruleType, setRuleType] = useState(null);

  // Step 2 config state
  const [workers, setWorkers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [selectedWorkerIds, setSelectedWorkerIds] = useState([]);
  const [selectedRoleIds, setSelectedRoleIds] = useState([]);
  const [minRestHours, setMinRestHours] = useState('8');
  const [maxHours, setMaxHours] = useState('40');
  const [maxHoursPeriod, setMaxHoursPeriod] = useState('week'); // 'day' | 'week' | 'month'
  const [cycleOnDays, setCycleOnDays] = useState('2');
  const [cycleOffDays, setCycleOffDays] = useState('1');

  // MSD config
  const [maxShiftsPerDay, setMaxShiftsPerDay] = useState('1');

  // WAP config
  const [wapUseVacation, setWapUseVacation] = useState(true);
  const [wapUseDayoff, setWapUseDayoff] = useState(true);
  const [wapUsePreferred, setWapUsePreferred] = useState(true);

  // Step 3
  const [ruleName, setRuleName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      const [w, r] = await Promise.all([
        WorkerDB.getAllWorkers().catch(() => []),
        RoleDB.getAllRoles().catch(() => []),
      ]);
      setWorkers(w);
      setRoles(r);
    };
    loadData();
  }, []);

  // Auto-suggest name when reaching step 3
  useEffect(() => {
    if (step === 3 && ruleType && !ruleName) {
      const typeLabel = RULE_TYPES.find(t => t.key === ruleType)?.label || ruleType;
      setRuleName(typeLabel);
    }
  }, [step, ruleType]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleWorker = (id) => {
    setSelectedWorkerIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleRole = (id) => {
    setSelectedRoleIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const buildParameters = () => {
    switch (ruleType) {
      case 'tbr': return { min_rest_hours: Number(minRestHours) };
      case 'wlr': return { max_hours: Number(maxHours), period: maxHoursPeriod };
      case 'msd': return { max_shifts_per_day: Number(maxShiftsPerDay) };
      case 'sar': return { on_days: Number(cycleOnDays), off_days: Number(cycleOffDays) };
      case 'wap': return { use_vacation: wapUseVacation, use_dayoff: wapUseDayoff, use_preferred: wapUsePreferred };
      default: return {};
    }
  };

  const handleSave = async () => {
    if (!ruleName.trim()) return;
    setSaving(true);
    try {
      await AutomationDB.createRule(
        ruleName.trim(),
        ruleType,
        selectedWorkerIds,
        selectedRoleIds,
        buildParameters(),
      );
      navigation.goBack();
    } catch (e) {
      console.error('AddRuleModal: save error', e);
    } finally {
      setSaving(false);
    }
  };

  const canProceed = () => {
    if (step === 1) return !!ruleType;
    if (step === 2) {
      if (ruleType === 'wap') return true;
      if (ruleType === 'msd') return true; // workers optional (empty = all)
      if (ruleType === 'orr') return selectedRoleIds.length === 2;
      return selectedWorkerIds.length > 0;
    }
    return ruleName.trim().length > 0;
  };

  const renderStep1 = () => (
    <ScrollView contentContainerStyle={styles.stepContent}>
      <Text style={styles.stepTitle}>Válassz szabálytípust</Text>
      {RULE_TYPES.map(t => (
        <TouchableOpacity
          key={t.key}
          style={[styles.typeCard, ruleType === t.key && styles.typeCardActive]}
          onPress={() => setRuleType(t.key)}
        >
          <View style={styles.typeCardRow}>
            {ruleType === t.key
              ? <Ionicons name="radio-button-on" size={20} color={COLORS.primary} />
              : <Ionicons name="radio-button-off" size={20} color={COLORS.textSecondary} />
            }
            <View style={styles.typeCardText}>
              <Text style={[styles.typeLabel, ruleType === t.key && { color: COLORS.primary }]}>
                {t.label}
              </Text>
              <Text style={styles.typeDesc}>{t.desc}</Text>
            </View>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const renderStep2 = () => (
    <ScrollView contentContainerStyle={styles.stepContent}>
      <Text style={styles.stepTitle}>Konfiguráció</Text>

      {/* WAP: availability preference toggles */}
      {ruleType === 'wap' && (
        <>
          <Text style={styles.sectionLabel}>Alkalmazott preferenciák</Text>
          <View style={styles.wapRow}>
            <View style={styles.wapDot} />
            <View style={styles.wapInfo}>
              <Text style={styles.wapLabel}>Szabadság blokkolás</Text>
              <Text style={styles.wapDesc}>Szabadságon lévő munkavállalót nem oszt be</Text>
            </View>
            <Switch
              value={wapUseVacation}
              onValueChange={setWapUseVacation}
              trackColor={{ false: '#DDD', true: '#FF3B3088' }}
              thumbColor={wapUseVacation ? '#FF3B30' : '#AAA'}
            />
          </View>
          <View style={styles.wapRow}>
            <View style={[styles.wapDot, { backgroundColor: '#FFCC00' }]} />
            <View style={styles.wapInfo}>
              <Text style={styles.wapLabel}>Szabadnap kerülés</Text>
              <Text style={styles.wapDesc}>Szabadnapos munkavállalót csak végső esetben oszt be</Text>
            </View>
            <Switch
              value={wapUseDayoff}
              onValueChange={setWapUseDayoff}
              trackColor={{ false: '#DDD', true: '#FFCC0088' }}
              thumbColor={wapUseDayoff ? '#FFCC00' : '#AAA'}
            />
          </View>
          <View style={styles.wapRow}>
            <View style={[styles.wapDot, { backgroundColor: '#34C759' }]} />
            <View style={styles.wapInfo}>
              <Text style={styles.wapLabel}>Preferált nap előnyben</Text>
              <Text style={styles.wapDesc}>Preferált munkavállalót elsőként osztja be</Text>
            </View>
            <Switch
              value={wapUsePreferred}
              onValueChange={setWapUsePreferred}
              trackColor={{ false: '#DDD', true: '#34C75988' }}
              thumbColor={wapUsePreferred ? '#34C759' : '#AAA'}
            />
          </View>
        </>
      )}

      {/* Workers section (not needed for ORR or WAP; optional for MSD) */}
      {ruleType !== 'orr' && ruleType !== 'wap' && (
        <>
          <Text style={styles.sectionLabel}>Munkavállalók</Text>
          {workers.map(w => (
            <TouchableOpacity
              key={w.id}
              style={[styles.selectRow, selectedWorkerIds.includes(w.id) && styles.selectRowActive]}
              onPress={() => toggleWorker(w.id)}
            >
              <Text style={styles.selectRowText}>{w.name}</Text>
              <GradientCheckbox checked={selectedWorkerIds.includes(w.id)} />
            </TouchableOpacity>
          ))}
        </>
      )}

      {/* Roles section (AC, SAR, ORR — not WAP) */}
      {['ac', 'sar', 'orr'].includes(ruleType) && (
        <>
          <Text style={styles.sectionLabel}>
            {ruleType === 'orr' ? 'Szerepek (pontosan 2)' : 'Szerepkörök'}
          </Text>
          {roles.map(r => (
            <TouchableOpacity
              key={r.id}
              style={[styles.selectRow, selectedRoleIds.includes(r.id) && styles.selectRowActive]}
              onPress={() => toggleRole(r.id)}
            >
              <Text style={styles.selectRowText}>{r.name}</Text>
              <GradientCheckbox checked={selectedRoleIds.includes(r.id)} />
            </TouchableOpacity>
          ))}
        </>
      )}

      {/* TBR: min rest hours */}
      {ruleType === 'tbr' && (
        <>
          <Text style={styles.sectionLabel}>Min. pihenőidő (óra)</Text>
          <TextInput
            style={styles.numInput}
            keyboardType="number-pad"
            value={minRestHours}
            onChangeText={setMinRestHours}
          />
        </>
      )}

      {/* WLR: max hours + period */}
      {ruleType === 'wlr' && (
        <>
          <Text style={styles.sectionLabel}>Max. munkaóra</Text>
          <TextInput
            style={styles.numInput}
            keyboardType="number-pad"
            value={maxHours}
            onChangeText={setMaxHours}
          />
          <Text style={styles.sectionLabel}>Időszak</Text>
          {['day', 'week', 'month'].map(p => (
            <TouchableOpacity
              key={p}
              style={[styles.selectRow, maxHoursPeriod === p && styles.selectRowActive]}
              onPress={() => setMaxHoursPeriod(p)}
            >
              <Text style={styles.selectRowText}>
                {p === 'day' ? 'Nap' : p === 'week' ? 'Hét' : 'Hónap'}
              </Text>
              <GradientCheckbox checked={maxHoursPeriod === p} />
            </TouchableOpacity>
          ))}
        </>
      )}

      {/* SAR: cycle config */}
      {ruleType === 'sar' && (
        <>
          <Text style={styles.sectionLabel}>Aktív napok száma</Text>
          <TextInput
            style={styles.numInput}
            keyboardType="number-pad"
            value={cycleOnDays}
            onChangeText={setCycleOnDays}
          />
          <Text style={styles.sectionLabel}>Pihenő napok száma</Text>
          <TextInput
            style={styles.numInput}
            keyboardType="number-pad"
            value={cycleOffDays}
            onChangeText={setCycleOffDays}
          />
        </>
      )}

      {/* MSD: max shifts per day */}
      {ruleType === 'msd' && (
        <>
          <Text style={styles.sectionLabel}>Max. műszak / nap</Text>
          <TextInput
            style={styles.numInput}
            keyboardType="number-pad"
            value={maxShiftsPerDay}
            onChangeText={setMaxShiftsPerDay}
          />
        </>
      )}
    </ScrollView>
  );

  const renderStep3 = () => (
    <ScrollView contentContainerStyle={styles.stepContent}>
      <Text style={styles.stepTitle}>Elnevezés</Text>
      <Text style={styles.sectionLabel}>Szabály neve</Text>
      <TextInput
        style={styles.nameInput}
        value={ruleName}
        onChangeText={setRuleName}
        placeholder="Pl. Éjszakai limit"
        autoFocus
      />
      <Text style={styles.summaryText}>
        Típus: {RULE_TYPES.find(t => t.key === ruleType)?.label}
        {'\n'}Munkavállalók: {selectedWorkerIds.length}
        {'\n'}Szerepkörök: {selectedRoleIds.length}
      </Text>
    </ScrollView>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <BackChevron onPress={() => step > 1 ? setStep(s => s - 1) : navigation.goBack()} />
        <Text style={styles.title}>Új szabály ({step}/3)</Text>
      </View>

      {step === 1 && renderStep1()}
      {step === 2 && renderStep2()}
      {step === 3 && renderStep3()}

      <TouchableOpacity
        style={[styles.nextButton, !canProceed() && styles.nextButtonDisabled]}
        onPress={() => {
          if (!canProceed()) return;
          if (step < 3) setStep(s => s + 1);
          else handleSave();
        }}
        disabled={!canProceed() || saving}
      >
        <LinearGradient colors={BRAND_GRADIENT_COLORS} start={BRAND_GRADIENT_START} end={BRAND_GRADIENT_END} style={StyleSheet.absoluteFill} />
        <Text style={styles.nextButtonText}>
          {step === 3 ? (saving ? 'Mentés...' : 'Mentés') : 'Tovább'}
        </Text>
        {step < 3 && <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />}
      </TouchableOpacity>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#F5F5F5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEE',
    elevation: 2,
  },
  title: { fontSize: 18, fontWeight: '700', color: COLORS.text, flex: 1 },
  stepContent: { padding: 16, paddingBottom: 80 },
  stepTitle: { fontSize: 17, fontWeight: '700', color: COLORS.text, marginBottom: 16 },
  typeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#EEEEEE',
    elevation: 1,
  },
  typeCardActive: { borderColor: COLORS.primary },
  typeCardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  typeCardText: { flex: 1 },
  typeLabel: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  typeDesc: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginTop: 14,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#EEEEEE',
  },
  selectRowActive: { borderColor: COLORS.primary, backgroundColor: '#FFF5F5' },
  selectRowText: { fontSize: 15, color: COLORS.text },
  numInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    width: 100,
  },
  nameInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 14,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#DDDDDD',
    marginBottom: 16,
  },
  summaryText: {
    fontSize: 14,
    color: COLORS.textSecondary,
    lineHeight: 22,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 12,
  },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    overflow: 'hidden',
    margin: 16,
    borderRadius: 24,
    paddingVertical: 14,
    elevation: 2,
  },
  nextButtonDisabled: { opacity: 0.4 },
  nextButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  wapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    gap: 10,
  },
  wapDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#FF3B30',
  },
  wapInfo: { flex: 1 },
  wapLabel: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  wapDesc: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
});

export default AddRuleModal;
