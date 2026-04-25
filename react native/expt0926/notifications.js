import React from 'react';
import { View, Text } from 'react-native';

// Notification Pill Component - only for main menu
export const NotificationPill = ({ visible, message, type }) => {
  if (!visible) return null;

  // Color mapping for notification types - using category limit exceeded colors
  const getBackgroundColor = () => {
    switch (type) {
      case 'success': return '#06b6d4';  // Turquoise for success
      case 'error': return '#ff4444';    // Red for error (same as over budget)
      case 'warning': return '#ff8800';  // Orange for warning (same as approaching limit)
      default: return '#64748b';         // Grey as fallback
    }
  };

  return (
    <View style={[
      styles.notificationPill,
      { backgroundColor: getBackgroundColor() }
    ]}>
      <Text style={styles.notificationText}>
        {message}
      </Text>
    </View>
  );
};

const styles = {
  // Notification Pill Styles - matching SummaryPill design exactly
  notificationPill: {
    position: 'absolute',
    bottom: 128,                    // Position 28px higher above FAB
    left: 20,                       // Same margins as SummaryPill (20px)
    right: 20,                      // Same margins as SummaryPill (20px)
    minHeight: 70,                  // Same height as SummaryPill (70px)
    borderRadius: 25,               // Same border radius as SummaryPill (25px)
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,          // Same padding as SummaryPill
    paddingVertical: 12,            // Same padding as SummaryPill
    borderWidth: 1,                 // Same border as SummaryPill
    borderColor: '#e2e8f0',         // Same border color as SummaryPill (gray200)
    zIndex: 350,                    // Below FAB but above other elements
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,             // Same shadow opacity as SummaryPill
    shadowRadius: 3,                // Same shadow radius as SummaryPill
    elevation: 2,                   // Same elevation as SummaryPill
  },
  notificationText: {
    fontSize: 16,                   // Same as SummaryPill value text
    fontWeight: '700',              // Bold weight
    color: '#ffffff',               // White text for all types
    textAlign: 'center',
  },
};

export default NotificationPill;