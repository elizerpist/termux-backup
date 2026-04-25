import React, { useEffect } from 'react';
import { View, StyleSheet, FlatList, Text, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LongPressGestureHandler, State } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/colors';
import { getIconForSlot } from '../utils/slotManager';
import { LinearGradient } from 'expo-linear-gradient';
import { roleGradient } from '../utils/colorDistributor';
import { TimeslotDB } from '../database/TimeslotDB';
import { useTimeslots } from '../hooks/useTimeslots';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import SkillPill from '../components/SkillPill';

const TimeslotItem = ({ timeslot, onLongPress }) => {
  const handleLongPress = ({ nativeEvent }) => {
    if (nativeEvent.state === State.ACTIVE) {
      onLongPress && onLongPress(timeslot);
    }
  };

  // Derive time range from roles (all roles share same start/end)
  const timeLabel = timeslot.roles && timeslot.roles.length > 0
    ? `${timeslot.roles[0].start_time} - ${timeslot.roles[0].end_time}`
    : null;

  return (
    <LongPressGestureHandler onHandlerStateChange={handleLongPress} minDurationMs={500}>
      <View style={styles.timeslotItem}>
          <SkillPill
            skill={{ name: timeslot.name, color_slot: timeslot.color_slot, icon_slot: timeslot.icon_slot }}
            size="medium"
          />
          <View style={styles.timeslotDetails}>
            {timeLabel && (
              <Text style={styles.timeText}>{timeLabel}</Text>
            )}
            {timeslot.roles && timeslot.roles.length > 0 && (
              <View style={styles.rolesRow}>
                {timeslot.roles.map((role) => (
                  <LinearGradient
                    key={role.id}
                    colors={roleGradient(role.color_slot)}
                    start={{x:0,y:0}} end={{x:1,y:1}}
                    style={[styles.roleDot, {borderRadius:5}]}
                  />
                ))}
              </View>
            )}
          </View>
        </View>
    </LongPressGestureHandler>
  );
};

const TimeslotMenu = ({ navigation }) => {
  const { timeslots, loading, refreshTimeslots } = useTimeslots();

  useEffect(() => {
    refreshTimeslots();
  }, []);

  const handleAddTimeslot = () => {
    navigation.navigate('AddNewTimeslotModal');
  };

  const handleLongPress = (timeslot) => {
    navigation.navigate('EditTimeslotModal', { timeslot });
  };

  const gridData = [...timeslots, { id: 'add-button', isAddButton: true }];

  const renderItem = ({ item }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddTimeslot} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <TimeslotItem timeslot={item} onLongPress={() => handleLongPress(item)} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Timeslotok</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : timeslots.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek timeslotok</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első timeslot hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddTimeslot} size="large" />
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
  timeslotItem: {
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
  timeslotDetails: {
    marginTop: 8,
    alignItems: 'center',
  },
  timeText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  rolesRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  roleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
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

export default TimeslotMenu;
