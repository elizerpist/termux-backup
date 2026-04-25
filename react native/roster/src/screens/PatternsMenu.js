import React, { useEffect } from 'react';
import { View, StyleSheet, FlatList, Text, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { LinearGradient } from 'expo-linear-gradient';
import { skillGradient } from '../utils/colorDistributor';
import { usePatterns } from '../hooks/usePatterns';
import { PatternDB } from '../database/PatternDB';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';

const TYPE_LABELS = { continuous: 'Folytonos', weekly: 'Heti' };
const DAYS_SHORT = ['H', 'K', 'Sz', 'Cs', 'P', 'Sz', 'V'];

const PatternCard = ({ pattern, onLongPress }) => {
  // Build mini slot-grid preview
  const renderPreview = () => {
    const { entries, type } = pattern;
    if (!entries || entries.length === 0) {
      return <View style={styles.previewEmpty} />;
    }

    if (type === 'continuous') {
      // Group by (entry_type, reference_id, sort_order) - each unique combo is a row
      const rowMap = new Map();
      entries.forEach(entry => {
        const key = `${entry.entry_type}_${entry.reference_id}_${entry.sort_order}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, { reference_id: entry.reference_id, color_slot: entry.display_color_slot, slots: [] });
        }
        const row = rowMap.get(key);
        row.slots[entry.position] = entry.is_active;
      });
      const rows = Array.from(rowMap.values()).slice(0, 3); // max 3 rows in preview
      return (
        <View style={styles.previewGrid}>
          {rows.map((row, ri) => {
            const grad = skillGradient(row.color_slot);
            return (
              <View key={ri} style={styles.previewRow}>
                {row.slots.slice(0, 8).map((active, si) => (
                  active
                    ? <LinearGradient key={si} colors={grad} start={{x:0,y:0}} end={{x:1,y:1}} style={[styles.previewSlot, {borderRadius:2}]} />
                    : <View key={si} style={[styles.previewSlot, { backgroundColor: '#E0E0E0' }]} />
                ))}
              </View>
            );
          })}
        </View>
      );
    } else {
      // Weekly: group by (entry_type, reference_id, sort_order) - show 7 cells
      const rowMap = new Map();
      entries.forEach(entry => {
        const key = `${entry.entry_type}_${entry.reference_id}_${entry.sort_order}`;
        if (!rowMap.has(key)) {
          rowMap.set(key, { color_slot: entry.display_color_slot, days: new Array(7).fill(false) });
        }
        const row = rowMap.get(key);
        if (entry.position >= 0 && entry.position < 7) {
          row.days[entry.position] = entry.is_active === 1;
        }
      });
      const rows = Array.from(rowMap.values()).slice(0, 3);
      return (
        <View style={styles.previewGrid}>
          {rows.map((row, ri) => {
            const grad = skillGradient(row.color_slot);
            return (
              <View key={ri} style={styles.previewRow}>
                {row.days.map((active, di) => (
                  active
                    ? <LinearGradient key={di} colors={grad} start={{x:0,y:0}} end={{x:1,y:1}} style={[styles.previewSlot, {borderRadius:2}]} />
                    : <View key={di} style={[styles.previewSlot, { backgroundColor: '#E0E0E0' }]} />
                ))}
              </View>
            );
          })}
        </View>
      );
    }
  };

  return (
    <TouchableOpacity
      style={styles.patternCard}
      onLongPress={onLongPress}
      activeOpacity={1}
      delayLongPress={500}
    >
      <Text style={styles.patternName} numberOfLines={2}>{pattern.name}</Text>
      <View style={styles.typeBadge}>
        <Text style={styles.typeBadgeText}>{TYPE_LABELS[pattern.type] || pattern.type}</Text>
        {pattern.is_yearly ? <Text style={styles.yearlyBadge}>  Éves</Text> : null}
      </View>
      {renderPreview()}
    </TouchableOpacity>
  );
};

const PatternsMenu = ({ navigation, embedded }) => {
  const { patterns, loading, refreshPatterns } = usePatterns();

  useEffect(() => {
    refreshPatterns();
  }, []);

  const handleAddPattern = () => {
    navigation.navigate('AddNewPatternModal');
  };

  const handleLongPress = (pattern) => {
    navigation.navigate('EditPatternModal', { patternId: pattern.id });
  };

  const gridData = [...patterns, { id: 'add-button', isAddButton: true }];

  const renderItem = ({ item }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddPattern} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <PatternCard pattern={item} onLongPress={() => handleLongPress(item)} />
      </View>
    );
  };

  const Wrapper = embedded ? View : SafeAreaView;
  return (
    <Wrapper style={styles.container} {...(embedded ? {} : { edges: ['top', 'bottom'] })}>
      {/* Header — hidden when embedded (BottomCard provides its own header) */}
      {!embedded && (
        <View style={styles.header}>
          <BackChevron onPress={() => navigation.goBack()} />
          <Text style={styles.title}>Minták</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : patterns.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek minták</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első minta hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddPattern} size="large" />
          </View>
        </View>
      ) : (
        <FlatList
          data={gridData}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          numColumns={3}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.row}
          removeClippedSubviews={true}
          maxToRenderPerBatch={6}
          windowSize={5}
          initialNumToRender={9}
        />
      )}
    </Wrapper>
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
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  gridContent: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
  row: {
    justifyContent: 'flex-start',
    marginBottom: 16,
  },
  gridItem: {
    width: '33.33%',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  patternCard: {
    width: '100%',
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 100,
  },
  patternName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  typeBadgeText: {
    fontSize: 11,
    color: COLORS.secondary,
    fontWeight: '600',
  },
  yearlyBadge: {
    fontSize: 11,
    color: COLORS.warning,
    fontWeight: '600',
  },
  previewGrid: {
    gap: 2,
  },
  previewRow: {
    flexDirection: 'row',
    gap: 2,
    flexWrap: 'wrap',
  },
  previewSlot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  previewEmpty: {
    height: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 16,
    color: COLORS.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyAddButton: {
    marginTop: 16,
  },
});

export default PatternsMenu;
