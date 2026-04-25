import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getBottomNavActiveColor } from './themeutils';
import { HomeIcon } from './HomeIcon';
import { BellIcon } from './BellIcon';
import { SettingsIcon } from './SettingsIcon';

// Theme and styling
const theme = {
  colors: {
    primary: '#06b6d4',
    primaryDark: '#0891b2',
    white: '#ffffff',
    gray400: '#94a3b8',
    gray500: '#64748b',
    gray600: '#475569',
    gray700: '#334155',
    gray800: '#1e293b',
  },
  shadows: {
    lg: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.2,
      shadowRadius: 16,
      elevation: 3, // Same as header
    },
  },
};



// Navigation item color helper
const createNavItemColor = (isActive, themeSettings) => {
  return isActive ? getBottomNavActiveColor(themeSettings) : theme.colors.gray500;
};

// Navigation item background helper
const createNavItemBackground = (isActive, themeSettings) => {
  return isActive ? `${getBottomNavActiveColor(themeSettings)}15` : 'transparent';
};


// BottomNav Component
export const BottomNav = ({ 
  activeNavItem = 'home', 
  onNavPress,
  unreadNotificationCount = 0,
  themeSettings,
}) => {
  const handleNavPress = (navItem) => {
    if (onNavPress) {
      onNavPress(navItem);
    }
  };


  return (
      <View style={styles.bottomNav}>
        <TouchableOpacity 
          style={[
            styles.navItem,
            { backgroundColor: createNavItemBackground(activeNavItem === 'home', themeSettings) }
          ]}
          onPress={() => handleNavPress('home')}
        >
          <HomeIcon 
            size={20} 
            color={createNavItemColor(activeNavItem === 'home', themeSettings)} 
          />
          <Text style={[
            styles.navLabel, 
            activeNavItem === 'home' && { color: getBottomNavActiveColor(themeSettings) }
          ]}>Főoldal</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[
            styles.navItem,
            { backgroundColor: createNavItemBackground(activeNavItem === 'stats', themeSettings) }
          ]}
          onPress={() => handleNavPress('stats')}
        >
          <Ionicons 
            name="cart-outline" 
            size={20} 
            color={createNavItemColor(activeNavItem === 'stats', themeSettings)} 
          />
          <Text style={[
            styles.navLabel,
            activeNavItem === 'stats' && { color: getBottomNavActiveColor(themeSettings) }
          ]}>Groceries</Text>
        </TouchableOpacity>
        
        <View style={{ flex: 1 }} />

        <TouchableOpacity 
          style={[
            styles.navItem,
            { backgroundColor: createNavItemBackground(activeNavItem === 'notifications', themeSettings) }
          ]}
          onPress={() => handleNavPress('notifications')}
        >
          <BellIcon 
            size={20} 
            color={createNavItemColor(activeNavItem === 'notifications', themeSettings)} 
            unreadCount={unreadNotificationCount}
            showBadge={unreadNotificationCount > 0}
          />
          <Text style={[
            styles.navLabel,
            activeNavItem === 'notifications' && { color: getBottomNavActiveColor(themeSettings) }
          ]}>Értesítések</Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[
            styles.navItem,
            { backgroundColor: createNavItemBackground(activeNavItem === 'settings', themeSettings) }
          ]}
          onPress={() => handleNavPress('settings')}
        >
          <SettingsIcon 
            size={20} 
            color={createNavItemColor(activeNavItem === 'settings', themeSettings)} 
          />
          <Text style={[
            styles.navLabel,
            activeNavItem === 'settings' && { color: getBottomNavActiveColor(themeSettings) }
          ]}>Beállítások</Text>
        </TouchableOpacity>
      </View>
  );
};

// Styles
const styles = StyleSheet.create({
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: theme.colors.white, // Solid white background
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    height: 80,
    width: '100%',
    zIndex: 200, // Above menus (40-60) but below AddNewTransactionMenu
    ...theme.shadows.lg, // Same shadow as HeaderCard
  },
  
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    marginHorizontal: 4,
  },
  
  navLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.gray500,
    marginTop: 4,
    textAlign: 'center',
  },
  
});

export default BottomNav;