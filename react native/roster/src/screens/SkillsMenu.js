import React, { useEffect } from 'react';
import { View, StyleSheet, FlatList, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LongPressGestureHandler, State } from 'react-native-gesture-handler';
import { COLORS } from '../constants/colors';
import { LinearGradient } from 'expo-linear-gradient';
import { roleGradient } from '../utils/colorDistributor';
import { useSkills } from '../hooks/useSkills';
import BackChevron from '../components/BackChevron';
import AddButton from '../components/AddButton';
import SkillPill from '../components/SkillPill';

const SkillsMenu = ({ navigation }) => {
  const { skills, loading, refreshSkills } = useSkills();

  // Refresh skills when component mounts
  useEffect(() => {
    refreshSkills();
  }, []);

  const handleAddSkill = () => {
    navigation.navigate('AddNewSkillModal');
  };

  const handleEditSkill = (skill) => {
    navigation.navigate('EditSkillModal', { skill });
  };

  // Add "add button" placeholder to data
  const skillsWithAddButton = [...skills, { id: 'add-button', isAddButton: true }];

  const renderSkill = ({ item }) => {
    if (item.isAddButton) {
      return (
        <View style={styles.gridItem}>
          <AddButton onPress={handleAddSkill} size="large" />
        </View>
      );
    }
    return (
      <View style={styles.gridItem}>
        <SkillItem skill={item} onLongPress={handleEditSkill} />
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <BackChevron onPress={() => navigation.goBack()} />
        <Text style={styles.title}>Skillek</Text>
      </View>

      {/* Skills grid */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Betöltés...</Text>
        </View>
      ) : skills.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Még nincsenek skillek</Text>
          <Text style={styles.emptySubtext}>
            Koppints a + gombra az első skill hozzáadásához
          </Text>
          <View style={styles.emptyAddButton}>
            <AddButton onPress={handleAddSkill} size="large" />
          </View>
        </View>
      ) : (
        <FlatList
          data={skillsWithAddButton}
          renderItem={renderSkill}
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

const SkillItem = ({ skill, onLongPress }) => {
  const handleLongPress = ({ nativeEvent }) => {
    if (nativeEvent.state === State.ACTIVE) {
      onLongPress && onLongPress(skill);
    }
  };

  return (
    <LongPressGestureHandler onHandlerStateChange={handleLongPress} minDurationMs={500}>
      <View style={styles.skillItem}>
          <SkillPill skill={skill} size="medium" />
          <View style={styles.skillDetails}>
            <Text style={styles.timeText}>
              {skill.start_time} - {skill.end_time}
            </Text>
            {skill.roles && skill.roles.length > 0 && (
              <View style={styles.rolesRow}>
                {skill.roles.map((role) => (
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
  skillItem: {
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
  skillDetails: {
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

export default SkillsMenu;
