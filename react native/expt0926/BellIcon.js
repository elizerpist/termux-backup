import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const BellIcon = ({ 
  size = 20, 
  color = '#64748b', 
  filled = false, 
  unreadCount = 0, 
  showBadge = false 
}) => {
  // Use filled/solid version when:
  // 1. Color is primary (türkiz) - for active bottom nav
  // 2. filled prop is explicitly true - for active alerts/notifications
  const isTürkiz = color === '#06b6d4';
  const shouldUseFilled = isTürkiz || filled;
  const hasUnread = unreadCount > 0 || showBadge;
  
  const renderBellIcon = () => {
    if (shouldUseFilled) {
      // Filled/highlighted bell icon
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path 
            d="M7.424,21a4.99,4.99,0,0,0,9.152,0Z"
            fill={color}
          />
          <Path 
            d="M22.392,12.549,20.656,6.826A9.321,9.321,0,0,0,2.58,7.28L1.232,12.817A5,5,0,0,0,6.09,19H17.607a5,5,0,0,0,4.785-6.451Z"
            fill={color}
          />
        </Svg>
      );
    }
    
    // Original outline version for non-türkiz colors
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth="1">
        <Path 
          d="M22.555,13.662l-1.9-6.836A9.321,9.321,0,0,0,2.576,7.3L1.105,13.915A5,5,0,0,0,5.986,20H7.1a5,5,0,0,0,9.8,0h.838a5,5,0,0,0,4.818-6.338ZM12,22a3,3,0,0,1-2.816-2h5.632A3,3,0,0,1,12,22Zm8.126-5.185A2.977,2.977,0,0,1,17.737,18H5.986a3,3,0,0,1-2.928-3.651l1.47-6.616a7.321,7.321,0,0,1,14.2-.372l1.9,6.836A2.977,2.977,0,0,1,20.126,16.815Z"
          fill={color}
          strokeWidth="0.8"
        />
      </Svg>
    );
  };

  if (hasUnread) {
    return (
      <View style={{ position: 'relative' }}>
        {renderBellIcon()}
        {/* Notification badge */}
        <View style={{
          position: 'absolute',
          top: -4,
          right: -6,
          backgroundColor: '#ef4444',
          borderRadius: 8,
          minWidth: 16,
          height: 16,
          justifyContent: 'center',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: '#ffffff',
        }}>
          <Text style={{
            color: '#ffffff',
            fontSize: 10,
            fontWeight: 'bold',
            textAlign: 'center',
          }}>
            {unreadCount > 99 ? '99+' : unreadCount > 0 ? unreadCount.toString() : '•'}
          </Text>
        </View>
      </View>
    );
  }

  return renderBellIcon();
};