import React, { useEffect } from 'react';
import { View, StyleSheet, FlatList, Text, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LongPressGestureHandler, State } from 'react-native-gesture-handler';
import { COLORS } from '../constants/colors';
import { LinearGradient } from 'expo-linear-gradient';
import { roleGradient, skillGradient } from '../utils/colorDistributor';
import { useShifts } from '../hooks/useShifts';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import SkillPill from '../components/SkillPill';

const ShiftItem = ({ shift, onLongPress }) => {
  const handleLongPress = ({ nativeEvent }) => {
    if (nativeEvent.state === State.ACTIVE) {
      onLongPress && onLongPress(shift);
    }
  };

  return (
    <LongPressGestureHandler onHandlerStateChange={handleLongPress} minDurationMs={500}>
      <View style={styles.shiftItem}>
          <SkillPill
            skill={{ name: shift.name, color_slot: shift.color_slot, icon_slot: shift.icon_slot }}
            size="medium"
          />
          <View style={styles.shiftDetails}>
            {/* Time range */}
            {shift.start_time && shift.end_time && (
              <Text style={styles.timeText}>{shift.start_time} – {shift.end_time}</Text>
            )}
            {/* Timeslot dots */}
            {shift.timeslots && shift.timeslots.length > 0 && (
              <View style={styles.dotsRow}>
                {shift.timeslots.map((ts) => (
                  <LinearGradient
                    key={ts.id}
                    colors={roleGradient(ts.color_slot)}
                    start={{x:0,y:0}} end={{x:1,y:1}}
                    style={[styles.dot, {borderRadius:5}]}
                  />
                ))}
              </View>
            )}
            {/* Skill dots */}
            {shift.skills && shift.skills.length > 0 && (
              <View style={styles.dotsRow}>
                {shift.skills.map((sk) => (
                  <LinearGradient
                    key={sk.id}
                    colors={skillGradient(sk.color_slot)}
                    start={{x:0,y:0}} end={{x:1,y:1}}
                    style={[styles.dot, {borderRadius:5}]}
                  />
                ))}
              </View>
            )}
          </View>
        </View>
    </LongPressGestureHandler>
  );
};

const ShiftMenu = ({ navigation }) => {
  const { shifts, loading, refreshShifts } = useShifts();

  useEffect(() => {
    refreshShifts();
  }, []);

  const handleAddShift = () => {
    navigation.navigate('AddNewShiftModal');
  };

  const handleLongPress = (shift) => {
    navigation.navigate('EditShiftModal', { shiftId: shift.id });
  };

  const gridData = [...shifts, { id: 'add-button', isAddButton: true }];

  const renderItem = ({ item }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddShift} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <ShiftItem shift={item} onLongPress={() => handleLongPress(item)} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Műszakok</Text>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : shifts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek műszakok</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első műszak hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddShift} size="large" />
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
  shiftItem: {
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
  shiftDetails: {
    marginTop: 8,
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  dot: {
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

export default ShiftMenu;
