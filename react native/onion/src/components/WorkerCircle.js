import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { COLORS } from '../constants/colors';
import SkillPill from './SkillPill';

const WorkerCircle = ({ worker, onLongPress, onSkillPress }) => {
  const circleColor = getColorForSlot(worker.color_slot);
  const iconConfig = getIconForSlot(worker.icon_slot);

  const [flipped, setFlipped] = useState(false);
  const flipAnim = useRef(new Animated.Value(0)).current;

  const handleTap = () => {
    const toValue = flipped ? 0 : 1;
    Animated.spring(flipAnim, {
      toValue,
      friction: 8,
      tension: 10,
      useNativeDriver: true,
    }).start();
    setFlipped(!flipped);
  };

  const frontRotate = flipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  const backRotate = flipAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['180deg', '360deg'],
  });

  const frontOpacity = flipAnim.interpolate({
    inputRange: [0, 0.5, 0.5, 1],
    outputRange: [1, 1, 0, 0],
  });

  const backOpacity = flipAnim.interpolate({
    inputRange: [0, 0.5, 0.5, 1],
    outputRange: [0, 0, 1, 1],
  });

  return (
    <TouchableOpacity
      onPress={handleTap}
      onLongPress={() => onLongPress && onLongPress(worker)}
      delayLongPress={500}
      activeOpacity={0.85}
      style={styles.wrapper}
    >
        {/* Front side: circle + name + skills */}
        <Animated.View
          style={[
            styles.card,
            {
              transform: [{ rotateY: frontRotate }],
              opacity: frontOpacity,
              backfaceVisibility: 'hidden',
            },
          ]}
        >
          <View style={[styles.circle, { backgroundColor: circleColor }]}>
            <Ionicons name={iconConfig.iconName} size={26} color={COLORS.background} />
          </View>
          <Text style={styles.name} numberOfLines={1}>{worker.name}</Text>
          <View style={styles.itemsContainer}>
            {worker.skills && worker.skills.map((skill) => (
              <SkillPill
                key={skill.id}
                skill={skill}
                size="small"
                onPress={onSkillPress ? () => onSkillPress(skill) : undefined}
              />
            ))}
          </View>
        </Animated.View>

        {/* Back side: circle + name + roles + shifts */}
        <Animated.View
          style={[
            styles.card,
            styles.cardBack,
            {
              transform: [{ rotateY: backRotate }],
              opacity: backOpacity,
              backfaceVisibility: 'hidden',
            },
          ]}
        >
          <View style={[styles.circle, { backgroundColor: circleColor }]}>
            <Ionicons name={iconConfig.iconName} size={26} color={COLORS.background} />
          </View>
          <Text style={styles.name} numberOfLines={1}>{worker.name}</Text>
          <View style={styles.itemsContainer}>
            {worker.roles && worker.roles.length > 0 ? (
              worker.roles.map((role) => {
                const roleColor = getColorForSlot(role.color_slot);
                const roleIcon = getIconForSlot(role.icon_slot);
                return (
                  <View key={role.id} style={[styles.rolePill, { backgroundColor: roleColor }]}>
                    <Ionicons name={roleIcon.iconName} size={10} color="#FFF" />
                    <Text style={styles.rolePillText} numberOfLines={1}>{role.name}</Text>
                  </View>
                );
              })
            ) : (
              <Text style={styles.noRolesText}>Nincs szerepkör</Text>
            )}
            {worker.shifts && worker.shifts.length > 0 && (
              <>
                <View style={styles.sectionDivider} />
                {worker.shifts.map((shift) => {
                  const shiftColor = getColorForSlot(shift.color_slot);
                  const shiftIcon = getIconForSlot(shift.icon_slot);
                  return (
                    <View key={shift.id} style={[styles.rolePill, { backgroundColor: shiftColor }]}>
                      <Ionicons name={shiftIcon.iconName} size={10} color="#FFF" />
                      <Text style={styles.rolePillText} numberOfLines={1}>{shift.name}</Text>
                    </View>
                  );
                })}
              </>
            )}
          </View>
        </Animated.View>
      </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '90%',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 10,
    padding: 10,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: 'center',
    width: '100%',
  },
  cardBack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  circle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
  },
  itemsContainer: {
    marginTop: 6,
    alignItems: 'center',
    gap: 3,
    width: '100%',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 3,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFF',
    maxWidth: 60,
  },
  noRolesText: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontStyle: 'italic',
    marginTop: 4,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    width: '80%',
    marginVertical: 4,
  },
});

export default WorkerCircle;
