import React, { useState, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getColorForSlot, getIconForSlot } from '../utils/slotManager';
import { COLORS } from '../constants/colors';

const WorkerCircle = ({ worker, onLongPress, onRolePress, teamColor, isBeingDragged }) => {
  const circleColor = getColorForSlot(worker.color_slot);
  const iconConfig = getIconForSlot(worker.icon_slot);

  const [page, setPage] = useState(0);

  // Grey veil — only for quick taps, not long-press/drag
  const [veilVisible, setVeilVisible] = useState(false);
  const pressTimer = useRef(null);
  const onPressIn = () => {
    // Delay veil so it doesn't appear during long-press (threshold 180ms < drag long-press 200ms)
    pressTimer.current = setTimeout(() => setVeilVisible(true), 180);
  };
  const onPressOut = () => {
    if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; }
    setVeilVisible(false);
  };

  const roles = worker.roles || [];
  const totalPages = roles.length > 0 ? 1 + Math.ceil(roles.length / 3) : 1;

  const handleTap = () => {
    setPage(prev => (prev + 1) % totalPages);
  };

  const renderTopContent = () => {
    if (page === 0) {
      return worker.photo_uri
        ? <Image source={{ uri: worker.photo_uri }} style={styles.circle} />
        : <View style={[styles.circle, { backgroundColor: circleColor }]}>
            <Ionicons name={iconConfig.iconName} size={26} color={COLORS.background} />
          </View>;
    }
    const pageRoles = roles.slice((page - 1) * 3, page * 3);
    return (
      <View style={styles.itemsContainer}>
        {pageRoles.map((role) => {
          const roleColor = getColorForSlot(role.color_slot);
          const roleIcon = getIconForSlot(role.icon_slot);
          return (
            <TouchableOpacity
              key={role.id}
              activeOpacity={1}
              onPress={() => onRolePress && onRolePress(role)}
              style={[styles.rolePill, { backgroundColor: roleColor }]}
            >
              <Ionicons name={roleIcon.iconName} size={10} color="#FFF" />
              <Text style={styles.rolePillText} numberOfLines={1}>{role.name}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  return (
    <TouchableOpacity
      onPress={handleTap}
      onLongPress={() => onLongPress && onLongPress(worker)}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      delayLongPress={500}
      activeOpacity={1}
      style={styles.wrapper}
    >
      <View style={styles.card}>
        <View style={styles.cardTop}>
          {renderTopContent()}
        </View>
        <Text style={styles.name} numberOfLines={1}>{worker.name}</Text>
        {totalPages > 1 && (
          <View style={styles.pageDots}>
            {Array.from({ length: totalPages }, (_, i) => (
              <View key={i} style={[styles.pageDot, i === page && styles.pageDotActive]} />
            ))}
          </View>
        )}
        {/* Grey veil overlay */}
        {(veilVisible || isBeingDragged) && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.veil]} />
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '90%',
  },
  card: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    shadowColor: COLORS.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
    alignItems: 'center',
    width: '100%',
    height: 130,
    overflow: 'hidden',
  },
  cardTop: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  circle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  name: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
    textAlign: 'center',
  },
  itemsContainer: {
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
    width: '100%',
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFF',
    flex: 1,
  },
  pageDots: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#CCCCCC',
  },
  pageDotActive: {
    backgroundColor: '#2ECDC4',
  },
  veil: {
    backgroundColor: 'rgba(0,0,0,0.1)',
    borderRadius: 10,
  },
});

export default WorkerCircle;
