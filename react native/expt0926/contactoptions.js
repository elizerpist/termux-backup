import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray400: '#94a3b8',
    gray500: '#64748b',
    gray600: '#475569',
    gray700: '#334155',
    gray800: '#1e293b',
  },
};

export const ContactOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  
  useEffect(() => {
    console.log('📞 ContactOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('📞 ContactOptionsMenu showing');
      // No animation - instant show
      slideAnimation.setValue(1);
    } else {
      console.log('📞 ContactOptionsMenu hiding');
      // No animation - instant hide
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as ParsedAppOptionsMenu
  const defaultLine5Position = 700; // Default screen height - 80 (line5 position)
  
  const actualLine5Position = line5Position || defaultLine5Position;
  const menuHeight = actualLine5Position; // From top (0) to line5
  const headerBottomHeight = 50; // Same as ParsedAppOptionsMenu

  const slideTranslateY = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0], // No movement - always at top of screen
  });

  const menuOpacity = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1], // Fade in/out
  });

  const contactItems = [
    {
      icon: 'mail',
      title: 'E-mail',
      description: 'support@expensetracker.com',
      action: () => Linking.openURL('mailto:support@expensetracker.com'),
    },
    {
      icon: 'globe',
      title: 'Weboldal',
      description: 'www.expensetracker.com',
      action: () => Linking.openURL('https://www.expensetracker.com'),
    },
    {
      icon: 'logo-github',
      title: 'GitHub',
      description: 'github.com/expensetracker',
      action: () => Linking.openURL('https://github.com/expensetracker'),
    },
    {
      icon: 'chatbubbles',
      title: 'Visszajelzés',
      description: 'Küldjön visszajelzést az alkalmazásról',
      action: () => Linking.openURL('mailto:feedback@expensetracker.com?subject=Expense Tracker Feedback'),
    },
    {
      icon: 'bug',
      title: 'Hibabejelentés',
      description: 'Jelentsen hibát vagy problémát',
      action: () => Linking.openURL('mailto:bugs@expensetracker.com?subject=Bug Report'),
    },
  ];

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: 34, // Start 10px lower (24px status bar + 10px extra) - same as ParsedAppOptionsMenu
          height: actualLine5Position - 34, // Adjust height to compensate for top offset
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity, // Add opacity animation
        },
        style
      ]}>
        {/* Menu Header - same as ParsedAppOptionsMenu */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
                    <View style={styles.headerInner}>
            <TouchableOpacity style={styles.backButton} onPress={onClose}>
              <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>Kapcsolat</Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content - Will contain contact info */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          <View style={styles.contentArea}>
            <View style={styles.headerSection}>
              <Ionicons name="people" size={48} color={theme.colors.primary} style={{ marginBottom: 15 }} />
              <Text style={styles.introText}>
                Kapcsolatfelvétel és támogatás
              </Text>
              <Text style={styles.subText}>
                Kérdés, javaslat vagy segítség esetén keressen minket az alábbi módokon:
              </Text>
            </View>
            
            {contactItems.map((item, index) => (
              <TouchableOpacity 
                key={index} 
                style={styles.contactItem}
                onPress={item.action}
                activeOpacity={0.7}
              >
                <View style={styles.contactIconContainer}>
                  <Ionicons name={item.icon} size={24} color={theme.colors.primary} />
                </View>
                <View style={styles.contactTextContainer}>
                  <Text style={styles.contactTitle}>{item.title}</Text>
                  <Text style={styles.contactDescription}>{item.description}</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.colors.gray400} />
              </TouchableOpacity>
            ))}
            
            <View style={styles.footerSection}>
              <Text style={styles.footerText}>
                Válaszidő: 24-48 óra munkanapokon
              </Text>
            </View>
          </View>
        </ScrollView>
      </View>
      
      {/* Bottom buttons - same position and size as ParsedAppOptionsMenu */}
      <View style={styles.bottomContainer}>
        <View style={styles.buttonContainer}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.cancelButton}
        >
          <Text style={styles.cancelButtonText}>Mégse</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={async () => {
            console.log('📞 Contact acknowledged');
            
            // Close and return to options menu
            if (onClose) {
              onClose();
            }
          }}
          style={styles.saveButton}
        >
          <Text style={styles.saveButtonText}>Rendben</Text>
        </TouchableOpacity>
        </View>
      </View>
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  // Same container styles as ParsedAppOptionsMenu
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like header card
    zIndex: 200, // Same z-index as ParsedAppOptionsMenu
    // No internal z-index - controlled by parent wrapper
    // No border radius - covers full screen
    // No shadow or elevation - completely shadow-free
  },
  
  // Menu Header Styles - same as ParsedAppOptionsMenu
  menuHeader: {
    backgroundColor: theme.colors.gray100,
    // No border radius - covers full width
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  
    menuHeaderText: {
    color: theme.colors.gray800,
    fontSize: 18,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  
  placeholder: {
    width: 40,
  },
  
  menuContent: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
  },
  
  scrollView: {
    flex: 1,
  },
  
  contentArea: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    paddingBottom: 100, // Extra padding for bottom buttons
  },
  
  headerSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  
  introText: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 10,
    textAlign: 'center',
  },
  
  subText: {
    fontSize: 14,
    color: theme.colors.gray600,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 10,
  },
  
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    padding: 15,
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  
  contactIconContainer: {
    marginRight: 15,
    width: 40,
    alignItems: 'center',
  },
  
  contactTextContainer: {
    flex: 1,
  },
  
  contactTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  contactDescription: {
    fontSize: 14,
    color: theme.colors.gray600,
    lineHeight: 18,
  },
  
  footerSection: {
    marginTop: 30,
    alignItems: 'center',
    padding: 15,
    backgroundColor: theme.colors.primary + '10',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.primary + '20',
  },
  
  footerText: {
    fontSize: 13,
    color: theme.colors.gray600,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  
  // Bottom buttons - same styles as ParsedAppOptionsMenu
  bottomContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 80,
    backgroundColor: theme.colors.gray100,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 10,
  },
  
  buttonContainer: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
  },
  
  cancelButton: {
    flex: 1,
    backgroundColor: theme.colors.white,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  cancelButtonText: {
    color: theme.colors.gray800,
    fontSize: 16,
    fontWeight: '600',
  },
  
  saveButton: {
    flex: 1,
    backgroundColor: theme.colors.primary,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  
  saveButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
});

// Export default
export default ContactOptionsMenu;