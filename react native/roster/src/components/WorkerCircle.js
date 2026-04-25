import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { getIconForSlot } from '../utils/slotManager';
import { workerGradient, roleGradient } from '../utils/colorDistributor';
import { COLORS } from '../constants/colors';

const WorkerCircle = ({ worker, onEditPress, onRolePress, teamColor, isBeingDragged, noShadow }) => {
  const iconConfig  = getIconForSlot(worker.icon_slot);

  const [page, setPage] = useState(0);

  const roles      = worker.roles || [];
  const totalPages = roles.length > 0 ? 1 + Math.ceil(roles.length / 3) : 1;
  const handleTap  = () => setPage(prev => (prev + 1) % totalPages);

  const renderAvatar = () =>
    worker.photo_uri
      ? <Image source={{ uri: worker.photo_uri }} style={styles.circle} />
      : <LinearGradient colors={workerGradient(worker.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={styles.circle}>
          <Ionicons name={iconConfig.iconName} size={26} color={COLORS.background} />
        </LinearGradient>;

  const renderRoles = () => {
    const pageRoles = roles.slice((page - 1) * 3, page * 3);
    return (
      <View style={styles.itemsContainer}>
        {pageRoles.map((role) => {
          const roleIcon  = getIconForSlot(role.icon_slot);
          return (
            <TouchableOpacity
              key={role.id}
              activeOpacity={1}
              onPress={() => onRolePress?.(role)}
              style={styles.rolePill}
            >
              <LinearGradient colors={roleGradient(role.color_slot)} start={{x:0,y:0}} end={{x:1,y:1}} style={[StyleSheet.absoluteFill, {borderRadius: 100}]} />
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
      style={[styles.wrapper, noShadow && { elevation: 0, shadowOpacity: 0 }]}
      onPress={handleTap}
      activeOpacity={1}
    >
      <View style={styles.card}>
        {/* Edit icon — top-left corner */}
        <TouchableOpacity
          style={styles.editBtn}
          onPress={onEditPress}
          hitSlop={8}
          activeOpacity={0.7}
        >
          <Ionicons name="create-outline" size={14} color="#BBBBBB" />
        </TouchableOpacity>
        {/* Drag handle indicator — top-right corner */}
        <View style={styles.dragHandle} pointerEvents="none">
          <View style={styles.dragHandleLine} />
          <View style={styles.dragHandleLine} />
          <View style={styles.dragHandleLine} />
        </View>
        {/* Content area */}
        <View style={styles.cardTop}>
          {page === 0 ? renderAvatar() : renderRoles()}
        </View>
        {/* Name + page dots */}
        <View style={styles.nameArea}>
          <Text style={styles.name} numberOfLines={1}>{worker.name}</Text>
          {totalPages > 1 && (
            <View style={styles.pageDots}>
              {Array.from({ length: totalPages }, (_, i) => (
                <View key={i} style={[styles.pageDot, i === page && styles.pageDotActive]} />
              ))}
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '95%',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    width: '100%',
    height: 135,
    overflow: 'hidden',
  },
  editBtn: {
    position: 'absolute', top: 5, left: 5,
  },
  dragHandle: {
    position: 'absolute', top: 6, right: 6,
    gap: 2.5, pointerEvents: 'none',
  },
  dragHandleLine: {
    width: 14, height: 2, borderRadius: 1, backgroundColor: '#D0D0D0',
  },
  cardTop: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 6,
  },
  nameArea: {
    alignItems: 'center',
    width: '100%',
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
    gap: 4,
    width: '100%',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 100,
    gap: 3,
    width: '100%',
    overflow: 'hidden',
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
    marginTop: 5,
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
});

export default WorkerCircle;
