import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { COLORS } from '../constants/colors';

const SkillPill = ({ skill, size = 'medium', onPress }) => {
  const backgroundColor = getColorForSlot(skill.color_slot);
  const iconConfig = getIconForSlot(skill.icon_slot);

  const isSmall = size === 'small';
  const iconSize = isSmall ? 17 : 18; // 14 * 1.1 * 1.05 * 1.05 = 17.01 (+20.75% összesen)
  const fontSize = isSmall ? 13.3 : 13; // 11 * 1.1 * 1.05 * 1.05 = 13.335 (+20.75% összesen)
  const paddingVertical = isSmall ? 4.8 : 6; // 4 * 1.1 * 1.05 * 1.05 = 4.83 (+20.75% összesen)
  const paddingHorizontal = isSmall ? 9.7 : 12; // 8 * 1.1 * 1.05 * 1.05 = 9.66 (+20.75% összesen)

  const pillContent = (
    <View
      style={[
        styles.pill,
        {
          backgroundColor,
          paddingVertical,
          paddingHorizontal,
        },
      ]}
    >
      <Ionicons name={iconConfig.iconName} size={iconSize} color={COLORS.background} />
      <Text style={[styles.text, { fontSize }]} numberOfLines={1}>
        {skill.name}
      </Text>
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.7}>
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
