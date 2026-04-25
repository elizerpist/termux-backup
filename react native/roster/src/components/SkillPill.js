import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getIconForSlot } from '../utils/slotManager';
import { skillGradient } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';

const SkillPill = ({ skill, size = 'medium', onPress }) => {
  const gradient = skillGradient(skill.color_slot);
  const iconConfig = getIconForSlot(skill.icon_slot);

  const isSmall = size === 'small';
  const iconSize        = isSmall ? 17 : 18;
  const fontSize        = isSmall ? 13.3 : 13;
  const paddingVertical = isSmall ? 4.8 : 6;
  const paddingHorizontal = isSmall ? 9.7 : 12;

  const pillContent = (
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.pill, { paddingVertical, paddingHorizontal }]}
    >
      <Ionicons name={iconConfig.iconName} size={iconSize} color={COLORS.background} />
      <Text style={[styles.text, { fontSize }]} numberOfLines={1}>
        {skill.name}
      </Text>
    </LinearGradient>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={1}>
        {pillContent}
      </TouchableOpacity>
    );
  }

  return pillContent;
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    gap: 4,
  },
  text: {
    color: COLORS.background,
    fontWeight: '600',
  },
});

export default SkillPill;
