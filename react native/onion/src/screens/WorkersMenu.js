import React, { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, Text, TouchableOpacity, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { useWorkers } from '../hooks/useWorkers';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import WorkerCircle from '../components/WorkerCircle';

const WorkersMenu = ({ navigation }) => {
  const { workers, loading, refreshWorkers } = useWorkers();
  const [filterSkills, setFilterSkills] = useState([]);

  // Refresh workers when component mounts
  useEffect(() => {
    refreshWorkers();
  }, []);

  const handleAddWorker = () => {
    navigation.navigate('AddNewWorkerModal');
  };

  const handleEditWorker = (worker) => {
    navigation.navigate('EditWorkerModal', { workerId: worker.id });
  };

  const handleSkillFilter = (skill) => {
    // Toggle skill in filter array
    setFilterSkills(prev => {
      const isAlreadyFiltered = prev.some(s => s.id === skill.id);
      if (isAlreadyFiltered) {
        // Remove skill from filters
        return prev.filter(s => s.id !== skill.id);
      } else {
        // Add skill to filters
        return [...prev, skill];
      }
    });
  };

  const handleClearAllFilters = () => {
    setFilterSkills([]);
  };

  // Sort workers by created_at (oldest first, newest last)
  let sortedWorkers = [...workers].sort((a, b) => {
    return new Date(a.created_at) - new Date(b.created_at);
  });

  // Filter by skills if active (AND logic - worker must have ALL selected skills)
  if (filterSkills.length > 0) {
    sortedWorkers = sortedWorkers.filter(worker => {
      if (!worker.skills) return false;
      // Worker must have ALL filter skills
      return filterSkills.every(filterSkill =>
        worker.skills.some(workerSkill => workerSkill.id === filterSkill.id)
      );
    });
  }

  // Get all unique skills from currently filtered workers
  const availableSkills = [];
  if (filterSkills.length > 0) {
    const skillMap = new Map();
    sortedWorkers.forEach(worker => {
      if (worker.skills) {
        worker.skills.forEach(skill => {
          if (!skillMap.has(skill.id)) {
            skillMap.set(skill.id, skill);
          }
        });
      }
    });
    availableSkills.push(...skillMap.values());
  }

  // Calculate how to position the AddButton
  const workerCount = sortedWorkers.length;
  const lastRowPosition = workerCount % 3; // 0, 1, or 2

  // Create grid data with proper empty slots for positioning
  const gridData = [...sortedWorkers];

  // If last worker is in position 1 (2nd column), we don't add empty slots
  // The + button will naturally go to position 2 (3rd column)
  // If last worker is in position 2 (3rd column), + button goes to next row position 0
  // If last worker is in position 0 (1st column, meaning full row of 3), + button goes to position 0 of next row

  gridData.push({ id: 'add-button', isAddButton: true });

  const renderWorker = ({ item, index }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddWorker} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <WorkerCircle
          worker={item}
          onLongPress={handleEditWorker}
          onSkillPress={handleSkillFilter}
        />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Munkavállalók</Text>
      </View>

      {/* Filter bar with multiple skill pills */}
      {filterSkills.length > 0 && (
        <View style={styles.filterBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterScrollContent}
          >
            {/* Show all active filter pills */}
            {filterSkills.map((skill) => (
              <TouchableOpacity
                key={`filter-${skill.id}`}
                style={[styles.filterPillExtended, { backgroundColor: getColorForSlot(skill.color_slot) }]}
                onPress={() => handleSkillFilter(skill)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={getIconForSlot(skill.icon_slot).iconName}
                  size={14}
                  color={COLORS.background}
                />
                <Text style={styles.filterPillText} numberOfLines={1}>
                  {skill.name}
                </Text>
                <View style={styles.clearFilterButton}>
                  <Ionicons name="close" size={14} color={COLORS.background} />
                </View>
              </TouchableOpacity>
            ))}

            {/* Show available skills from filtered workers (not already in filter) */}
            {availableSkills
              .filter(skill => !filterSkills.some(f => f.id === skill.id))
              .map((skill) => (
                <TouchableOpacity
                  key={`available-${skill.id}`}
                  style={[styles.filterPill, { backgroundColor: getColorForSlot(skill.color_slot) }]}
                  onPress={() => handleSkillFilter(skill)}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={getIconForSlot(skill.icon_slot).iconName}
                    size={14}
                    color={COLORS.background}
                  />
                  <Text style={styles.filterPillText} numberOfLines={1}>
                    {skill.name}
                  </Text>
                </TouchableOpacity>
              ))
            }

            {/* Clear all button */}
            <TouchableOpacity
              style={styles.clearAllButton}
              onPress={handleClearAllFilters}
              activeOpacity={0.7}
            >
              <Text style={styles.clearAllText}>Törlés</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      {/* Workers grid */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : workers.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek munkavállalók</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első munkavállaló hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddWorker} size="large" />
          </View>
        </View>
      ) : sortedWorkers.length === 0 && filterSkills.length > 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Nincs ilyen skill kombinációval rendelkező munkavállaló</Text>
        </View>
      ) : (
        <FlatList
          data={gridData}
          renderItem={renderWorker}
          keyExtractor={(item) => item.id}
          numColumns={3}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gridContent}
          columnWrapperStyle={styles.row}
        />
      )}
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
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
    marginLeft: 8,
  },
  filterBar: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  filterScrollContent: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: 'center',
  },
  filterPillExtended: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: 16,
    gap: 4,
  },
  filterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 16,
    gap: 4,
    opacity: 0.7,
  },
  filterPillText: {
    color: COLORS.background,
    fontWeight: '600',
    fontSize: 11,
  },
  clearFilterButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearAllButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.error,
  },
  clearAllText: {
    color: COLORS.background,
    fontWeight: '600',
    fontSize: 11,
  },
  gridContent: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
  row: {
    justifyContent: 'flex-start',
    marginBottom: 24,
  },
  gridItem: {
    width: '33.33%',
    alignItems: 'center',
    paddingHorizontal: 4,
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

export default WorkersMenu;
