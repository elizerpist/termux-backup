/**
 * DeleteConfirm Component
 * Modal popup for transaction deletion confirmation matching DatePicker design
 * Compatible with expt2 design system
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HardcodedIcons } from './HardcodedIcons';

// Theme colors (matching the app design system and date picker)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray400: '#94a3b8',        // Placeholder text
    gray500: '#64748b',        // Secondary text
    gray600: '#475569',        // Day text
    gray800: '#1e293b',        // Primary text
    error: '#ef4444',          // Red for delete action
  },
  spacing: {
    sm: 8,
    base: 16,
    lg: 20,
  },
  typography: {
    base: {
      fontSize: 14,
      lineHeight: 20,
    },
  },
  borderRadius: {
    button: 25,              // Pill-shaped border radius
  },
};

/**
 * DeleteConfirm component matching DatePicker design
 * @param {object} props - DeleteConfirm properties
 * @param {boolean} props.visible - Modal visibility
 * @param {function} props.onClose - Close modal handler (cancel)
 * @param {function} props.onConfirm - Confirm delete handler
 * @param {string} props.merchantName - Name of merchant to delete
 * @param {string} props.amount - Transaction amount
 * @param {string} props.timestamp - Transaction timestamp
 * @param {string} props.categoryIcon - Category icon name
 * @param {string} props.categoryColor - Category color
 */
export const DeleteConfirm = ({
  visible,
  onClose,
  onConfirm,
  merchantName = '',
  amount = '',
  timestamp = '',
  categoryIcon = 'help-outline',
  categoryColor = theme.colors.gray500,
}) => {

  const handleConfirm = () => {
    if (onConfirm) {
      onConfirm();
    }
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback onPress={() => {}}>
            <View style={styles.modalContent}>
              
              {/* Header */}
              <View style={styles.header}>
                <Ionicons 
                  name="warning-outline" 
                  size={48} 
                  color={theme.colors.error} 
                  style={styles.warningIcon}
                />
                <Text style={styles.title}>Tranzakció törlése</Text>
                <Text style={styles.subtitle}>
                  Biztos törölni szeretnéd ezt a tranzakciót?
                </Text>
              </View>

              {/* Transaction Details - matching TransactionLogBox design */}
              <View style={styles.transactionDetails}>
                <View style={styles.transactionRow}>
                  <View style={[styles.categoryCircle, { backgroundColor: categoryColor }]}>
                    {categoryIcon && categoryIcon.startsWith('file://') ? (
                      <Image source={{ uri: categoryIcon }} style={{ width: 24, height: 24, borderRadius: 4 }} />
                    ) : (() => {
                      // Check if categoryIcon is a HardcodedIcon ID (with or without -outline)
                      const cleanIconId = categoryIcon ? categoryIcon.replace('-outline', '') : null;
                      if (cleanIconId && HardcodedIcons.getAllIconIds().includes(cleanIconId)) {
                        return HardcodedIcons.getIcon(cleanIconId, { size: 24, color: theme.colors.white });
                      } else {
                        return <Ionicons name={categoryIcon} size={24} color={theme.colors.white} />;
                      }
                    })()}
                  </View>
                  <View style={styles.transactionInfo}>
                    <Text style={styles.merchantName}>{merchantName}</Text>
                    <Text style={styles.timestamp}>{timestamp}</Text>
                  </View>
                  <Text style={styles.amount}>{amount}</Text>
                </View>
              </View>

              {/* Warning Message */}
              <View style={styles.warningContainer}>
                <Text style={styles.warningText}>
                  Ez a művelet nem visszavonható. A tranzakció véglegesen törlődik.
                </Text>
              </View>

              {/* Modal Actions - matching DatePicker button layout */}
              <View style={styles.modalActions}>
                <TouchableOpacity 
                  style={styles.cancelButton} 
                  onPress={onClose}
                  activeOpacity={0.7}
                >
                  <Text style={styles.cancelButtonText}>Mégse</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.confirmButton} 
                  onPress={handleConfirm}
                  activeOpacity={0.7}
                >
                  <Text style={styles.confirmButtonText}>Törlés</Text>
                </TouchableOpacity>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

// Styles - matching DatePicker design patterns
const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalContent: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    margin: 0,              // Remove margins
    maxWidth: '100%',       // Full screen width
    width: '100%',          // Full screen width
    maxHeight: '70%',
  },

  header: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 30,
    paddingBottom: theme.spacing.base,
  },

  warningIcon: {
    marginBottom: 12,
  },

  title: {
    fontSize: 20,
    fontWeight: '700',
    color: theme.colors.gray800,
    marginBottom: 6,
    textAlign: 'center',
  },

  subtitle: {
    fontSize: 16,
    color: theme.colors.gray600,
    textAlign: 'center',
    lineHeight: 22,
  },

  transactionDetails: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
  },

  transactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 70,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  categoryCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },

  transactionInfo: {
    flex: 1,
    justifyContent: 'center',
  },

  merchantName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 2,
  },

  timestamp: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  amount: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.error,
    marginLeft: theme.spacing.sm,
  },

  warningContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingBottom: theme.spacing.base,
  },

  warningText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray500,
    textAlign: 'center',
    lineHeight: 20,
    fontStyle: 'italic',
  },

  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 26, // Match DatePicker padding
    paddingVertical: theme.spacing.base,
    gap: 15, // Same gap as DatePicker
    paddingBottom: 26, // Match DatePicker bottom padding
  },

  cancelButton: {
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15,    // Match DatePicker button height
    flex: 1, // Take equal space like DatePicker
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  confirmButton: {
    backgroundColor: theme.colors.error, // Red for delete action
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15,    // Match DatePicker button height
    flex: 1, // Take equal space like DatePicker
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  cancelButtonText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.gray500,
    fontWeight: '600',
  },

  confirmButtonText: {
    fontSize: theme.typography.base.fontSize,
    color: theme.colors.white,
    fontWeight: '600',
  },
});

export default DeleteConfirm;