import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, Switch, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import BackChevron from '../components/BackChevron';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from '../components/AddButton';
import { AutomationDB } from '../database/AutomationDB';

const RULE_TYPES = [
  { key: 'all', label: 'Mind' },
  { key: 'sar', label: 'SAR' },
  { key: 'tbr', label: 'TBR' },
  { key: 'wlr', label: 'WLR' },
  { key: 'msd', label: 'MSD' },
  { key: 'orr', label: 'ORR' },
  { key: 'wap', label: 'WAP' },
];

const RULE_TYPE_LABELS = {
  sar: 'Váltakozó beosztás',
  tbr: 'Pihenőidő',
  wlr: 'Munkaidő limit',
  msd: 'Max műszak / nap',
  orr: 'Összefüggő szerepek',
  wap: 'Elérhetőségi preferencia',
};

const AutomationRulesScreen = ({ navigation, embedded }) => {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');

  const loadRules = useCallback(async () => {
    try {
      setLoading(true);
      const data = await AutomationDB.getRules();
      setRules(data);
    } catch (e) {
      console.error('AutomationRulesScreen: loadRules error', e);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { loadRules(); }, [loadRules]);

  const handleToggle = async (ruleId) => {
    await AutomationDB.toggleRule(ruleId);
    setRules(prev => prev.map(r => r.id === ruleId ? { ...r, is_active: r.is_active ? 0 : 1 } : r));
  };

  const handleDelete = (rule) => {
    Alert.alert('Szabály törlése', `Biztosan törlöd: "${rule.name}"?`, [
      { text: 'Mégsem', style: 'cancel' },
      { text: 'Törlés', style: 'destructive', onPress: async () => {
        await AutomationDB.deleteRule(rule.id);
        setRules(prev => prev.filter(r => r.id !== rule.id));
      }},
    ]);
  };

  const filteredRules = filterType === 'all'
    ? rules
    : rules.filter(r => r.rule_type === filterType);

  const renderRule = ({ item }) => (
    <View style={styles.ruleRow}>
      <View style={styles.ruleLeft}>
        <View style={styles.ruleTypeTag}>
          <Text style={styles.ruleTypeText}>{item.rule_type.toUpperCase()}</Text>
        </View>
        <View style={styles.ruleInfo}>
          <Text style={styles.ruleName} numberOfLines={1}>{item.name}</Text>
          <Text style={styles.ruleSubtitle} numberOfLines={1}>
            {RULE_TYPE_LABELS[item.rule_type] || item.rule_type}
          </Text>
        </View>
      </View>
      <View style={styles.ruleRight}>
        <TouchableOpacity
          onPress={() => handleDelete(item)}
          style={styles.deleteBtn}
          hitSlop={8}
        >
          <Ionicons name="trash-outline" size={18} color={COLORS.error} />
        </TouchableOpacity>
        <Switch
          value={!!item.is_active}
          onValueChange={() => handleToggle(item.id)}
          trackColor={{ false: '#DDD', true: '#2ECDC488' }}
          thumbColor={item.is_active ? '#2ECDC4' : '#AAA'}
        />
      </View>
    </View>
  );

  const Wrapper = embedded ? View : SafeAreaView;
  return (
    <Wrapper style={styles.container} {...(embedded ? {} : { edges: ['top'] })}>
      {/* Header — hidden when embedded (BottomCard provides its own header) */}
      {!embedded && (
        <View style={styles.header}>
          <BackChevron onPress={() => navigation.goBack()} />
          <Text style={styles.title}>Automatizálás</Text>
        </View>
      )}

      {/* Filter tabs */}
      <View style={styles.tabs}>
        {RULE_TYPES.map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={[styles.tab, filterType === key && styles.tabActive]}
            onPress={() => setFilterType(key)}
          >
            <Text style={[styles.tabText, filterType === key && styles.tabTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Rules list */}
      {loading ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Betöltés...</Text>
        </View>
      ) : filteredRules.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>Nincs szabály</Text>
        </View>
      ) : (
        <FlatList
          data={filteredRules}
          keyExtractor={item => item.id}
          renderItem={renderRule}
          contentContainerStyle={{ paddingBottom: 20 }}
          removeClippedSubviews={true}
          maxToRenderPerBatch={8}
          windowSize={5}
          initialNumToRender={10}
        />
      )}

      {/* Add rule button */}
      <TouchableOpacity
        style={styles.addButton}
        onPress={() => navigation.navigate('AddRuleModal')}
      >
        <Ionicons name="add" size={20} color='#2ECDC4' />
        <Text style={styles.addButtonText}>Új szabály</Text>
      </TouchableOpacity>
    </Wrapper>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
    elevation: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 6,
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#F0F0F0',
  },
  tabActive: { backgroundColor: '#2ECDC4' },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  tabTextActive: { color: '#FFFFFF' },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    marginHorizontal: 12,
    marginTop: 8,
    borderRadius: 10,
    padding: 12,
    elevation: 1,
  },
  ruleLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  ruleTypeTag: {
    backgroundColor: '#E8EAF6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  ruleTypeText: { fontSize: 11, fontWeight: '700', color: '#3949AB' },
  ruleInfo: { flex: 1 },
  ruleName: { fontSize: 15, fontWeight: '600', color: COLORS.text },
  ruleSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  ruleRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  deleteBtn: { padding: 4 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 16, color: COLORS.textSecondary },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 12,
    marginBottom: 16,
    marginTop: 8,
    borderRadius: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#2ECDC4',
    justifyContent: 'center',
    elevation: 1,
  },
  addButtonText: { fontSize: 16, fontWeight: '600', color: '#2ECDC4' },
});

export default AutomationRulesScreen;
