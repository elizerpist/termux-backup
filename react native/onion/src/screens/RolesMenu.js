import React, { useEffect } from 'react';
import { View, StyleSheet, FlatList, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LongPressGestureHandler, State } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { useRoles } from '../hooks/useRoles';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';

// Same design as SkillItem in SkillsMenu
const RoleItem = ({ role, onLongPress }) => {
  const color = getColorForSlot(role.color_slot);
  const iconConfig = getIconForSlot(role.icon_slot);

  const handleLongPress = ({ nativeEvent }) => {
    if (nativeEvent.state === State.ACTIVE) {
      onLongPress && onLongPress(role);
    }
  };

  return (
    <LongPressGestureHandler onHandlerStateChange={handleLongPress} minDurationMs={500}>
      <View style={styles.roleItem}>
        {/* Colored pill matching SkillPill style */}
        <View style={[styles.rolePill, { backgroundColor: color }]}>
          <Ionicons name={iconConfig.iconName} size={18} color={COLORS.background} />
          <Text style={styles.rolePillText} numberOfLines={1}>{role.name}</Text>
        </View>
        <View style={styles.roleDetails}>
          <Text style={styles.timeText}>{role.start_time} - {role.end_time}</Text>
        </View>
      </View>
    </LongPressGestureHandler>
  );
};

const RolesMenu = ({ navigation }) => {
  const { roles, loading, refreshRoles } = useRoles();

  useEffect(() => {
    refreshRoles();
  }, []);

  const handleAddRole = () => {
    navigation.navigate('AddNewRoleModal');
  };

  const handleLongPress = (role) => {
    navigation.navigate('EditRoleModal', { role });
  };

  const gridData = [...roles, { id: 'add-button', isAddButton: true }];

  const renderItem = ({ item }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddRole} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <RoleItem role={item} onLongPress={() => handleLongPress(item)} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Szerepkörök</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : roles.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek szerepkörök</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első szerepkör hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddRole} size="large" />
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
  gridContent: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 40,
  },
  row: {
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  gridItem: {
    width: '30%',
    alignItems: 'center',
  },
  roleItem: {
    alignItems: 'center',
    width: '100%',
    padding: 12,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    gap: 4,
  },
  rolePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.background,
  },
  roleDetails: {
    marginTop: 8,
    alignItems: 'center',
  },
  timeText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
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

export default RolesMenu;
