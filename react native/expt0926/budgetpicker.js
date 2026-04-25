import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import NewApiService from './newApiService';
import { BellIcon } from './BellIcon';

// Helper function to format currency
const formatCurrency = (amount) => {
  if (amount === null || amount === undefined) return '0 Ft';
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  if (isNaN(num)) return '0 Ft';
  return num.toLocaleString('hu-HU', { maximumFractionDigits: 0 }) + ' Ft';
};

// Theme colors (matching TimePicker and project design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise (matches FAB)
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',        // Border color
    gray400: '#94a3b8',        // Placeholder text
    gray500: '#64748b',        // Secondary text
    gray800: '#1e293b',        // Primary text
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
 * BudgetPicker Dialog Component
 * Modal dialog for setting budget limits with notification toggle
 */
export const BudgetPicker = ({
  visible = false,
  onClose = () => {},
  onSave = () => {},
  selectedBudget = null,
  alertStates = {},
  setAlertStates = () => {},
  setBudgetOverviewAlert = () => {},
  onBellToggleUpdate = () => {}
}) => {
  const [budgetLimit, setBudgetLimit] = useState(() => {
    if (!selectedBudget) return '';
    // Always prefer limitAmount from backend
    if (selectedBudget.limitAmount !== undefined && selectedBudget.limitAmount !== null) {
      return selectedBudget.limitAmount > 0 ? selectedBudget.limitAmount.toString() : '';
    }
    // Fallback to budget if no limitAmount
    if (selectedBudget.budget && selectedBudget.budget > 0) {
      return selectedBudget.budget.toString();
    }
    return '';
  });
  // Track bell state updates for instant UI feedback
  const [bellState, setBellState] = useState(() => {
    return selectedBudget ? selectedBudget.alertActive || false : false;
  });
  
  // Update states when selectedBudget changes
  React.useEffect(() => {
    if (!selectedBudget) {
      setBellState(false);
      setBudgetLimit('');
      return;
    }
    
    setBellState(selectedBudget.alertActive || false);
    
    // Always prefer limitAmount from backend
    if (selectedBudget.limitAmount !== undefined && selectedBudget.limitAmount !== null) {
      setBudgetLimit(selectedBudget.limitAmount > 0 ? selectedBudget.limitAmount.toString() : '');
    } else if (selectedBudget.budget && selectedBudget.budget > 0) {
      // Fallback to budget if no limitAmount
      setBudgetLimit(selectedBudget.budget.toString());
    } else {
      setBudgetLimit('');
    }
  }, [selectedBudget?.alertActive, selectedBudget?.limitAmount, selectedBudget?.budget]);

  const formatCurrency = (amount) => {
    if (!amount || isNaN(amount)) return '0 Ft';
    return Number(amount).toLocaleString('hu-HU') + ' Ft';
  };

  const handleSave = async () => {
    const numericLimit = parseInt(budgetLimit) || 0;
    
    try {
      // Save budget limit to backend
      if (selectedBudget.transactionCategoryID) {
        // Category budget limit
        await NewApiService.updateCategoryBudgetLimit(
          selectedBudget.transactionCategoryID,
          numericLimit > 0, // hasLimit
          numericLimit, // limitAmount
          bellState // Use current bell state
        );
        
        console.log('💰 Category budget limit saved to backend:', {
          tcid: selectedBudget.transactionCategoryID,
          hasLimit: numericLimit > 0,
          limitAmount: numericLimit,
          alertActive: bellState
        });
      } else if (selectedBudget.id === 'budget') {
        // Overall budget overview limit - save to general budget endpoint
        try {
          const response = await fetch('http://localhost:3001/budget/overview', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              limit: numericLimit,
              hasLimit: numericLimit > 0,
              alertActive: bellState
            }),
          });
          
          if (response.ok) {
            console.log('💰 Overall budget limit saved to backend:', {
              limit: numericLimit,
              hasLimit: numericLimit > 0,
              alertActive: bellState
            });
          } else {
            console.error('❌ Failed to save overall budget limit');
          }
        } catch (error) {
          console.error('❌ Error saving overall budget limit:', error);
        }
      }
      
      // Call parent onSave callback
      if (onSave) {
        onSave({
          ...selectedBudget,
          budget: numericLimit,
          hasLimit: numericLimit > 0,
          limitAmount: numericLimit,
          alertActive: bellState
        });
      }
    } catch (error) {
      console.error('❌ Error saving budget limit:', error);
      // Still call onSave even if backend fails
      if (onSave) {
        onSave({
          ...selectedBudget,
          budget: numericLimit,
          hasLimit: numericLimit > 0,
          limitAmount: numericLimit,
          alertActive: bellState
        });
      }
    }
    
    onClose();
  };

  const handleCancel = () => {
    // Reset to original values
    if (!selectedBudget) {
      setBellState(false);
      setBudgetLimit('');
    } else {
      setBellState(selectedBudget.alertActive || false);
      
      if (selectedBudget.limitAmount && selectedBudget.limitAmount > 0) {
        setBudgetLimit(selectedBudget.limitAmount.toString());
      } else if (selectedBudget.budget) {
        setBudgetLimit(selectedBudget.budget.toString());
      } else {
        setBudgetLimit('');
      }
    }
    onClose();
  };

  if (!selectedBudget) return null;

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={handleCancel}
    >
      <TouchableWithoutFeedback onPress={handleCancel}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            
            {/* Modal Header - no border */}
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {selectedBudget?.id === 'budget' ? 'Költségvetés beállítása' : `${selectedBudget?.category || 'Kategória'} limit`}
              </Text>
            </View>

            {/* Budget Picker Container */}
            <View style={styles.budgetPickerContainer}>
              {/* Selected Budget Bar Display - matches Stage1 floating bars exactly */}
              <View style={[styles.budgetBarDisplay, { backgroundColor: selectedBudget?.color || '#06b6d4' }]}>
                <Ionicons 
                  name={selectedBudget?.icon || 'wallet-outline'} 
                  size={35} 
                  color="white" 
                  style={{ marginRight: 10 }}
                />
                
                {/* Budget Content - matches Stage1 layout */}
                <View style={{ flex: 1, marginRight: 8 }}>
                  {/* Budget Text and Amount - positioning matches Stage1 */}
                  <View style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    height: '100%',
                    marginTop: (selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) ? -3 : 0, // Move up 3px when limit exists (matches Stage1)
                  }}>
                    {/* Category text */}
                    <Text style={styles.budgetBarTitle}>
                      {selectedBudget?.category || 'Kategória'}
                    </Text>
                    
                    <Text style={[styles.budgetBarAmount, {
                      marginRight: (selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) ? 24 : 0, // 24px right margin when limit exists (2px more left)
                      marginLeft: (selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) ? 2 : 0, // 2px left margin to move towards text (matches Stage1)
                      marginTop: (selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) ? 1 : 0, // Move down 1px when limit exists (matches Stage1)
                    }]}>
                      {(selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0)
                        ? `${formatCurrency(selectedBudget?.spent || 0)} / ${formatCurrency(parseInt(budgetLimit) || selectedBudget?.limitAmount || 0)}`
                        : formatCurrency(selectedBudget?.spent || 0)
                      }
                    </Text>
                  </View>
                </View>

                {/* Notification Bell - top-right corner when limit exists (matches Stage1) */}
                {(selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) && (
                  <TouchableOpacity 
                    style={{
                      position: 'absolute',
                      top: 10, // 1px higher (matches Stage1)
                      right: -2, // 1px right (matches Stage1)
                      paddingVertical: 14, // Increased tappable area (matches Stage1)
                      paddingHorizontal: 13, // Increased tappable area (matches Stage1)
                      zIndex: 10, // Above other elements
                    }}
                    onPress={async () => {
                      const currentAlertState = bellState;
                      const newAlertState = !currentAlertState;
                      
                      console.log('🔔 BudgetPicker bell toggle (instant backend update):', {
                        category: selectedBudget?.category,
                        tcid: selectedBudget?.transactionCategoryID,
                        budgetId: selectedBudget?.id,
                        currentAlert: currentAlertState,
                        newAlert: newAlertState,
                        hasLimit: selectedBudget?.hasLimit,
                        limitAmount: selectedBudget?.limitAmount
                      });
                      
                      // Update UI immediately
                      setBellState(newAlertState);
                      
                      // Update shared alertStates for Stage1 sync
                      if (selectedBudget.transactionCategoryID) {
                        setAlertStates(prev => ({
                          ...prev,
                          [selectedBudget.transactionCategoryID]: newAlertState
                        }));
                      }
                      
                      try {
                        if (selectedBudget.transactionCategoryID) {
                          // Category alert - update backend immediately
                          await NewApiService.updateCategoryBudgetLimit(
                            selectedBudget.transactionCategoryID,
                            selectedBudget?.hasLimit || false,
                            selectedBudget?.limitAmount || 0,
                            newAlertState
                          );
                          
                          console.log('🔔 Category notification instantly updated in backend:', {
                            tcid: selectedBudget.transactionCategoryID,
                            alertActive: newAlertState
                          });
                          
                          // Trigger instant sync with floating bar
                          onBellToggleUpdate();
                        } else if (selectedBudget.id === 'budget') {
                          // Overall budget alert - update instant state for Stage1 sync
                          setBudgetOverviewAlert(newAlertState);
                          
                          // Overall budget alert - update backend immediately
                          const response = await fetch('http://localhost:3001/budget/overview', {
                            method: 'PUT',
                            headers: {
                              'Content-Type': 'application/json',
                            },
                            body: JSON.stringify({
                              limit: selectedBudget?.limitAmount || 0,
                              hasLimit: selectedBudget?.hasLimit || false,
                              alertActive: newAlertState
                            }),
                          });
                          
                          if (response.ok) {
                            console.log('🔔 Overall budget notification instantly updated in backend and Stage1:', {
                              alertActive: newAlertState
                            });
                            
                            // Trigger instant sync with floating bar
                            onBellToggleUpdate();
                          } else {
                            console.error('❌ Failed to update overall budget notification');
                            throw new Error('Backend update failed');
                          }
                        }
                        
                      } catch (error) {
                        console.error('❌ Error instantly updating notification:', error);
                        // Revert UI state on error
                        setBellState(currentAlertState);
                        if (selectedBudget.transactionCategoryID) {
                          setAlertStates(prev => ({
                            ...prev,
                            [selectedBudget.transactionCategoryID]: currentAlertState
                          }));
                        } else if (selectedBudget.id === 'budget') {
                          // Revert budget overview alert on error
                          setBudgetOverviewAlert(currentAlertState);
                        }
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <BellIcon 
                      size={25} 
                      color="white"
                      filled={bellState}
                    />
                  </TouchableOpacity>
                )}
                
                {/* Progress Bar - positioned to the right of icon when limit exists (matches Stage1) */}
                {(selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) && (
                  <View style={{
                    position: 'absolute',
                    bottom: 22, // 22px from bottom of the main bar (matches Stage1)
                    left: 60, // Start right after icon (matches Stage1)
                    right: 47, // Progress bar shorter by 5px (matches Stage1)
                    height: 3, // Progress bar height (matches Stage1)
                    zIndex: -1, // Below TouchableOpacity to not interfere with touch events
                    pointerEvents: 'none', // Don't capture touch events
                  }}>
                    {/* Progress bar background */}
                    <View style={{
                      width: '100%',
                      height: '100%',
                      backgroundColor: 'rgba(255, 255, 255, 0.3)', // Semi-transparent white background
                      borderRadius: 2, // Rounded corners
                    }}>
                      {/* Progress bar fill */}
                      <View style={{
                        width: `${Math.min(100, Math.max(0, 
                          ((selectedBudget?.spent || 0) / 
                           (((parseInt(budgetLimit) || 0) > 0 ? (parseInt(budgetLimit) || 0) : selectedBudget?.limitAmount) || 1)) * 100
                        ))}%`, // Progress percentage, clamped between 0-100%
                        height: '100%',
                        backgroundColor: (() => {
                          const spent = selectedBudget?.spent || 0;
                          const limit = ((parseInt(budgetLimit) || 0) > 0 ? (parseInt(budgetLimit) || 0) : selectedBudget?.limitAmount) || 1;
                          const percentage = (spent / limit) * 100;
                          
                          if (percentage >= 100) return '#ff4444'; // Red when over budget
                          if (percentage >= 80) return '#ff8800'; // Orange when approaching limit
                          return 'white'; // White for normal progress
                        })(),
                        borderRadius: 2, // Rounded corners matching background
                      }} />
                    </View>
                  </View>
                )}
              </View>

              {/* Second Bar - Remaining/Over Budget Display */}
              {(selectedBudget?.hasLimit || (parseInt(budgetLimit) || 0) > 0) && (() => {
                const spent = selectedBudget?.spent || 0;
                const limit = parseInt(budgetLimit) || selectedBudget?.limitAmount || 0;
                const remaining = limit - spent;
                const isOverBudget = remaining < 0;
                const displayAmount = Math.abs(remaining);
                const percentage = Math.min(Math.abs(remaining) / limit * 100, 100);
                
                return (
                  <View style={[
                    styles.budgetBarDisplay, 
                    { 
                      backgroundColor: isOverBudget ? '#dc2626' : '#10b981', // Red if over, green if under
                      marginTop: 10, // 10px gap between bars
                      opacity: 0.9, // Slightly transparent
                    }
                  ]}>
                    <Ionicons 
                      name={isOverBudget ? 'alert-circle-outline' : 'checkmark-circle-outline'} 
                      size={35} 
                      color="white" 
                      style={{ marginRight: 10 }}
                    />
                    
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <View style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        height: '100%',
                      }}>
                        <Text style={styles.budgetBarTitle}>
                          {isOverBudget ? 'Túllépés' : 'Még elkölthető'}
                        </Text>
                        
                        <Text style={[styles.budgetBarAmount]}>
                          {formatCurrency(displayAmount)}
                        </Text>
                      </View>
                    </View>
                    
                    {/* Progress Bar for remaining/over amount */}
                    <View style={{
                      position: 'absolute',
                      bottom: 22,
                      left: 60,
                      right: 20,
                      height: 3,
                      zIndex: -1,
                      pointerEvents: 'none',
                    }}>
                      <View style={{
                        width: '100%',
                        height: '100%',
                        backgroundColor: 'rgba(255, 255, 255, 0.3)',
                        borderRadius: 2,
                      }}>
                        <View style={{
                          width: `${percentage}%`,
                          height: '100%',
                          backgroundColor: 'white',
                          borderRadius: 2,
                        }} />
                      </View>
                    </View>
                  </View>
                );
              })()}

              {/* Budget Limit Input Section */}
              <View style={styles.inputSection}>
                <Text style={styles.inputLabel}>
                  {selectedBudget?.id === 'budget' ? 'Teljes költségvetés' : 'Kategória limit'}
                </Text>
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.input}
                    value={budgetLimit}
                    onChangeText={setBudgetLimit}
                    placeholder="0"
                    placeholderTextColor={theme.colors.gray400}
                    keyboardType="numeric"
                    returnKeyType="done"
                  />
                  <Text style={styles.currency}>Ft</Text>
                </View>
              </View>

              {/* Reset Limit Button - below input */}
              {((parseInt(budgetLimit) || 0) > 0 || (selectedBudget?.limitAmount > 0) || (selectedBudget?.hasLimit)) && (
                <TouchableOpacity 
                  style={styles.resetButton}
                  onPress={() => {
                    console.log('🔄 Reset limit pressed for:', selectedBudget?.category || 'unknown');
                    setBudgetLimit('');
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons 
                    name="refresh-outline" 
                    size={20} 
                    color={theme.colors.gray500} 
                  />
                  <Text style={styles.resetButtonText}>Limit törlése</Text>
                </TouchableOpacity>
              )}

              {/* Notification section removed - notifications managed in Stage1 menu only */}
            </View>

            {/* Modal Actions - no border */}
            <View style={styles.modalActions}>
              <TouchableOpacity 
                style={styles.cancelButton} 
                onPress={handleCancel}
              >
                <Text style={styles.cancelButtonText}>Mégse</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={styles.confirmButton} 
                onPress={handleSave}
              >
                <Text style={styles.confirmButtonText}>Mentés</Text>
              </TouchableOpacity>
            </View>

          </View>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const styles = StyleSheet.create({
  // Modal styles (matching TimePicker)
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 0, // Full width
  },

  modalContent: {
    backgroundColor: theme.colors.white,
    borderRadius: 20,
    width: '100%', // Full screen width
    maxHeight: '80%',
    marginHorizontal: 0, // No horizontal margin
  },

  modalHeader: {
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    alignItems: 'center',
  },

  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: theme.colors.gray800,
  },

  budgetPickerContainer: {
    paddingVertical: theme.spacing.lg,
    paddingHorizontal: theme.spacing.lg,
  },
  
  budgetBarDisplay: {
    height: 70, // Same height as Stage1 floating bars
    backgroundColor: theme.colors.primary,
    borderRadius: 25, // Pill-shaped border radius like Stage1
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 15,
    marginBottom: theme.spacing.lg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 15, // Higher elevation like Stage1
  },
  
  budgetBarTitle: {
    color: 'white',
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'left',
    lineHeight: 15, // Matches Stage1 lineHeight
  },
  
  budgetBarAmount: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'right',
    lineHeight: 12, // Matches Stage1 lineHeight
  },
  
  inputSection: {
    marginBottom: theme.spacing.lg,
  },
  
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.gray500,
    marginBottom: theme.spacing.sm,
  },
  
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa', // Same as SearchPill: light grey background
    borderWidth: 1, // 1px outline like SearchPill
    borderColor: theme.colors.gray200, // Same border color as SearchPill
    borderRadius: 25, // 25px like SearchPill pills
    minHeight: 40, // Same as addnewtransactionmenucontent input
    paddingHorizontal: theme.spacing.base, // 16px horizontal padding like SearchPill
    paddingVertical: 0, // No vertical padding to let text center properly
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2, // Same elevation as SearchPill
  },
  
  input: {
    flex: 1,
    fontSize: 16,
    color: theme.colors.gray800,
    padding: 0, // Remove all padding
    margin: 0, // Remove all margin
    textAlign: 'left',
    textAlignVertical: 'center', // Center vertically on Android
  },
  
  currency: {
    fontSize: 16,
    color: theme.colors.gray500,
    marginLeft: theme.spacing.sm,
  },
  
  notificationSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.spacing.base,
  },
  
  notificationContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  
  notificationLabel: {
    fontSize: 14,
    color: theme.colors.gray500,
  },
  
  toggleContainer: {
    padding: 4,
  },
  
  toggle: {
    width: 40,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.gray200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  
  toggleActive: {
    backgroundColor: theme.colors.primary,
  },

  // Modal Actions (matching TimePicker)
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.base,
    gap: 15, // Same gap as TimePicker
  },

  cancelButton: {
    backgroundColor: theme.colors.gray100,
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15, // Match TimePicker button height
    flex: 1,
    alignItems: 'center',
    marginRight: theme.spacing.sm / 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  confirmButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.button,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 15, // Match TimePicker button height
    flex: 1,
    alignItems: 'center',
    marginLeft: theme.spacing.sm / 2,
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

  resetButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 8,
    backgroundColor: 'transparent',
    borderRadius: 8,
  },

  resetButtonText: {
    marginLeft: 6,
    fontSize: 13,
    color: theme.colors.gray500,
    fontWeight: '400',
  },
});

export default BudgetPicker;

/**
 * Usage Example:
 * 
 * <BudgetPicker
 *   visible={showBudgetPicker}
 *   selectedBudget={selectedBudgetData}
 *   onClose={() => setShowBudgetPicker(false)}
 *   onSave={(updatedBudget) => handleBudgetSave(updatedBudget)}
 * />
 */