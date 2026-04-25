import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Animated,
  Alert,
  PanResponder,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeleteConfirm } from './deleteconfirm';
import NewApiService from './newApiService';
import { HapticFeedback } from './haptics';
import { HardcodedIcons } from './HardcodedIcons';
import { SlotManager } from './SlotManager';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray500: '#64748b',
    gray800: '#1e293b',
    success: '#22c55e',
    error: '#ef4444',
    warning: '#f59e0b',
  },
};

export const TransactionLogBox = ({
  visible = true,
  merchantName = 'Tesco', // Eladó neve (pl. Tesco, MOL, Lidl)
  categoryName = 'Élelmiszer', // Kategória neve
  categoryIcon = 'restaurant-outline',
  categoryColor = '#22c55e',
  transactionType = 'expense', // 'income' or 'expense'
  amount = '2,500 Ft',
  timestamp = '14:23',
  onClose,
  onNext,
  onPrevious,
  onMerchantNameChange, // Callback for merchant name update
  onCategoryIconPress, // Callback for category icon press to open category menu
  onCategoryChange, // Callback for category change (icon, color only)
  onDelete, // Callback for delete transaction
  onAmountChange, // Callback for amount change
  transactionId, // Transaction ID for deletion (required for backend operations)
  onFastFilter, // Callback for fast filter by merchant
  position = 0,
  totalLogs = 1,
  categories = [], // Available categories for selection
  currentCategoryId, // Current category ID
  themeSettings = { backgroundColor: 'white', boxColor: 'white' }, // Theme settings from App.js
  style,
}) => {
  const slideAnimation = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const swipeRightAnimation = useRef(new Animated.Value(0)).current; // For delete (right swipe)
  const swipeLeftAnimation = useRef(new Animated.Value(0)).current;  // For filter (left swipe)
  const [isAnimating, setIsAnimating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedMerchantName, setEditedMerchantName] = useState(merchantName);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isEditingAmount, setIsEditingAmount] = useState(false);
  // Get background color based on theme settings
  const getBackgroundColor = () => {
    console.log('🎨 TransactionLogBox getBackgroundColor:', themeSettings.backgroundColor);
    switch (themeSettings.backgroundColor) {
      case 'white':
        return theme.colors.white;
      case 'gray':
        return theme.colors.gray100;
      default:
        return theme.colors.white; // Default white
    }
  };

  // Get logbox background color based on boxColor theme setting
  const getLogboxBackgroundColor = () => {
    console.log('🎨 TransactionLogBox getLogboxBackgroundColor:', themeSettings.boxColor);
    switch (themeSettings.boxColor) {
      case 'white':
        return '#ffffff'; // Solid white (no transparency)
      case 'gray':
        return '#fdfdfe'; // Even lighter gray - almost white
      default:
        return '#ffffff'; // Default solid white
    }
  };

  // Get input background color for TextInput fields
  const getInputBackgroundColor = () => {
    console.log('🎨 TransactionLogBox getInputBackgroundColor:', themeSettings.boxColor);
    switch (themeSettings.boxColor) {
      case 'white':
        return '#ffffff'; // Solid white for inputs
      case 'gray':
        return '#fdfdfe'; // Same as logbox background
      default:
        return '#ffffff'; // Default white
    }
  };

  // Get input border color for TextInput fields
  const getInputBorderColor = () => {
    switch (themeSettings.boxColor) {
      case 'white':
        return theme.colors.primary; // Normal border for white theme
      case 'gray':
        return 'transparent'; // No border for gray theme
      default:
        return theme.colors.primary; // Default border
    }
  };

  const [editedAmount, setEditedAmount] = useState(() => {
    // Extract only digits from the formatted amount string
    const digits = amount.replace(/[^\d]/g, '');
    return digits || '0';
  });

  // Update edited merchant name when merchantName prop changes
  React.useEffect(() => {
    setEditedMerchantName(merchantName);
  }, [merchantName]);

  // Update edited amount when amount prop changes
  React.useEffect(() => {
    const digits = amount.replace(/[^\d]/g, '');
    setEditedAmount(digits || '0');
  }, [amount]);

  // Force re-render when categories become available
  React.useEffect(() => {
    console.log('🔄 TransactionLogBox: Categories prop changed for merchant:', merchantName);
    console.log('🔄 Categories available:', categories?.length || 0);
    console.log('🔄 DEBUG: categories type:', typeof categories, Array.isArray(categories) ? 'array' : 'not-array');
    console.log('🔄 Current categoryIcon:', categoryIcon);
    console.log('🔄 Current categoryColor:', categoryColor);
    console.log('🔄 Current currentCategoryId:', currentCategoryId);
    
    // If we're showing fallback icon and categories are now available, trigger parent refresh
    if (categoryIcon === 'help-outline' && categories && categories.length > 0 && currentCategoryId) {
      console.log('🔄 TransactionLogBox: Detected fallback icon with available categories - need parent refresh');
      // Note: This will be handled by the parent component re-rendering with proper category data
    }
  }, [categories, categoryIcon, categoryColor, currentCategoryId, merchantName]);

  // Handle merchant name editing
  const handleEditStart = () => {
    setIsEditing(true);
    console.log('💰 TransactionLog: Started editing merchant name');
  };

  const handleEditSave = () => {
    if (editedMerchantName.trim() && editedMerchantName !== merchantName) {
      // Call the merchant name update function
      if (onMerchantNameChange) {
        onMerchantNameChange(merchantName, editedMerchantName.trim());
      }
    }
    setIsEditing(false);
    console.log('💰 TransactionLog: Saved merchant name:', editedMerchantName.trim());
  };

  const handleEditCancel = () => {
    setEditedMerchantName(merchantName); // Reset to original merchant name
    setIsEditing(false);
    console.log('💰 TransactionLog: Cancelled editing merchant name');
  };

  // Handle amount editing - INDIVIDUAL modification (only this transaction)
  const handleAmountEditStart = () => {
    setIsEditingAmount(true);
    console.log('💰 TransactionLog: Started editing amount (INDIVIDUAL modification - only this transaction)');
  };

  const handleAmountEditSave = async () => {
    if (editedAmount.trim() && editedAmount !== amount.replace(/[^\d]/g, '')) {
      try {
        const newAmountValue = parseFloat(editedAmount);
        if (isNaN(newAmountValue) || newAmountValue <= 0) {
          Alert.alert('Hiba', 'Érvényes összeget adjon meg!');
          return;
        }

        // Apply correct sign based on transaction type
        const signedAmount = transactionType === 'income' ? Math.abs(newAmountValue) : -Math.abs(newAmountValue);
        
        console.log('💰 TransactionLog: Updating INDIVIDUAL amount from', amount, 'to', signedAmount);
        console.log('💰 TransactionLog: This change affects ONLY this transaction, not other same-merchant transactions');
        
        // Call backend API to update ONLY THIS transaction amount (no collective update)
        if (transactionId) {
          const transactionToUpdate = {
            amount: signedAmount
          };
          
          await NewApiService.updateTransactionLog(transactionId, transactionToUpdate);
          console.log('✅ Individual amount updated successfully in backend');
          
          // Call parent callback to refresh data
          if (onAmountChange) {
            onAmountChange(transactionId, signedAmount);
          }
        }
      } catch (error) {
        console.error('❌ Failed to update amount:', error);
        Alert.alert('Hiba', 'Az összeg frissítése sikertelen volt.');
      }
    }
    setIsEditingAmount(false);
    console.log('💰 TransactionLog: Saved individual amount:', editedAmount);
  };

  const handleAmountEditCancel = () => {
    setEditedAmount(amount.replace(/[^\d]/g, '')); // Reset to original amount
    setIsEditingAmount(false);
    console.log('💰 TransactionLog: Cancelled editing amount');
  };

  // Handle category icon long press to open category menu - COLLECTIVE modification (all same-merchant)
  const handleCategoryIconLongPress = () => {
    // Add haptic feedback for category editing
    HapticFeedback.categoryEdit();
    
    console.log('💰 TransactionLog: Category icon long pressed for merchant:', merchantName);
    console.log('💰 TransactionLog: This will trigger COLLECTIVE icon/category modification for ALL same-merchant transactions');
    console.log('💰 TransactionLog: onCategoryIconPress callback exists:', !!onCategoryIconPress);
    console.log('💰 TransactionLog: transactionType:', transactionType);
    
    // Use external callback if provided (for collective modification)
    if (onCategoryIconPress) {
      console.log('💰 TransactionLog: Calling external COLLECTIVE callback with:', merchantName, transactionType);
      onCategoryIconPress(merchantName, transactionType);
    } else {
      console.log('💰 TransactionLog: No external callback - cannot open category menu');
      console.warn('⚠️ TransactionLogBox: onCategoryIconPress callback is required for category changes');
    }
  };

  // TransactionLogBox does NOT handle category selection directly
  // Category selection is handled by App.js CategoryMenu for COLLECTIVE updates
  // This function is kept for reference but should not be called
  const handleCategorySelect = async (selectedCategory) => {
    console.warn('⚠️ TransactionLogBox.handleCategorySelect should not be called - category selection is handled by App.js CategoryMenu');
    console.log('💰 TransactionLog: Category selected:', selectedCategory.name, 'for merchant:', merchantName);
    console.log('💰 TransactionLog: This should be handled by App.js CategoryMenu for COLLECTIVE updates');
  };

  // Handle fast filter - filter by merchant name
  const handleFastFilter = () => {
    console.log('🔍 TransactionLog: Fast filter triggered for merchant:', merchantName);
    
    // Trigger 30ms haptic feedback for fast filter (same as category modification)
    HapticFeedback.coreVibration();
    
    // Call parent callback to apply merchant filter
    if (onFastFilter) {
      onFastFilter(merchantName);
    } else {
      console.warn('⚠️ TransactionLogBox: onFastFilter callback is not provided');
    }
    
    // Reset swipe animation after filter
    swipeLeftAnimation.setValue(0);
  };

  // Handle delete confirmation - show custom delete dialog
  const handleDelete = () => {
    setShowDeleteConfirm(true);
    HapticFeedback.mediumImpact();
  };

  // Handle delete confirmation from custom dialog
  const handleDeleteConfirm = async () => {
    console.log('💰 TransactionLog: Deleting transaction:', transactionId, merchantName);
    
    // Check if transactionId is provided
    if (!transactionId) {
      console.warn('⚠️ No transaction ID provided - cannot delete transaction');
      Alert.alert(
        'Hiba',
        'Tranzakció azonosító hiányzik. A törlés nem lehetséges.',
        [{ text: 'OK' }]
      );
      setShowDeleteConfirm(false);
      swipeRightAnimation.setValue(0);
      return;
    }
    
    try {
      // Call backend API to delete transaction
      const result = await NewApiService.deleteTransactionLog(transactionId);
      console.log('✅ Transaction deleted successfully:', result);
      
      // Haptic feedback for successful deletion
      HapticFeedback.heavyImpact();
      
      // Call parent onDelete callback to update UI
      if (onDelete) {
        onDelete(transactionId);
      }
    } catch (error) {
      console.error('❌ Failed to delete transaction:', error);
      console.error('❌ Transaction ID was:', transactionId);
      console.error('❌ Error details:', error.message);
      
      // Show detailed error message to user
      Alert.alert(
        'Törlési hiba',
        `A tranzakció törlése sikertelen volt.\n\nHiba: ${error.message}\nTranzakció ID: ${transactionId}\n\nKérlek próbáld újra vagy ellenőrizd a kapcsolatot.`,
        [{ text: 'OK' }]
      );
    }
    
    // Reset animation after delete attempt
    swipeRightAnimation.setValue(0);
    setShowDeleteConfirm(false);
  };

  // Handle delete cancel from custom dialog
  const handleDeleteCancel = () => {
    setShowDeleteConfirm(false);
    // Reset swipe animation
    Animated.spring(swipeRightAnimation, {
      toValue: 0,
      useNativeDriver: true,
    }).start();
  };

  // Bidirectional swipe PanResponder - right for delete, left for filter
  const swipePanResponder = PanResponder.create({
    onStartShouldSetPanResponder: (evt, gestureState) => {
      // Don't capture if editing or tap is on category icon area
      const isOnCategoryIcon = evt.nativeEvent.locationX < 70; // Category icon + margin area
      return !isEditing && !isOnCategoryIcon;
    },
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // OPTIMIZED GESTURE DETECTION: Only process meaningful movements
      const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1; // Very lenient horizontal
      const hasMinDistance = Math.abs(gestureState.dx) > 15; // Increased threshold to reduce noise
      const isLogboxSwipe = Math.abs(gestureState.dx) < 120; // Wider capture zone
      const isOnCategoryIcon = evt.nativeEvent.locationX < 70; // Category icon + margin area
      
      const shouldRespond = isHorizontal && hasMinDistance && isLogboxSwipe && !isEditing && !isOnCategoryIcon;
      
      // Only log meaningful gesture attempts (reduce console spam)
      if (hasMinDistance && isHorizontal) {
        console.log('📦 LogBox gesture detected:', {
          dx: gestureState.dx,
          dy: gestureState.dy,
          shouldRespond: shouldRespond
        });
      }
      
      return shouldRespond;
    },
    onPanResponderGrant: (evt, gestureState) => {
      // PRIORITY CLAIM: Immediately claim the gesture to prevent background interference
      console.log('🎯 TransactionLogBox: Claimed gesture - blocking background swipe');
      // Reset animations when gesture starts to prevent stale state
      swipeRightAnimation.setValue(0);
      swipeLeftAnimation.setValue(0);
    },
    onPanResponderTerminationRequest: (evt, gestureState) => {
      // NEVER TERMINATE: LogBox has absolute priority over its gestures
      console.log('🔒 TransactionLogBox: REFUSING termination - logbox has absolute control');
      return false; // Never allow background to take over logbox gestures
    },
    onPanResponderMove: (evt, gestureState) => {
      if (gestureState.dx > 0) {
        // Swipe right - delete (positive dx)
        const swipeDistance = Math.max(0, gestureState.dx);
        swipeRightAnimation.setValue(swipeDistance);
        swipeLeftAnimation.setValue(0); // Reset left animation
      } else if (gestureState.dx < 0) {
        // Swipe left - filter (negative dx, convert to positive)
        const swipeDistance = Math.max(0, -gestureState.dx);
        swipeLeftAnimation.setValue(swipeDistance);
        swipeRightAnimation.setValue(0); // Reset right animation
      }
    },
    onPanResponderRelease: (evt, gestureState) => {
      if (gestureState.dx > 80) {
        // Swipe right more than 80px - trigger delete confirmation
        console.log('💰 TransactionLog: Swipe right detected - showing delete dialog');
        handleDelete();
      } else if (gestureState.dx < -80) {
        // Swipe left more than 80px - trigger fast filter
        console.log('🔍 TransactionLog: Swipe left detected - applying fast filter');
        handleFastFilter();
      } else {
        // Not swiped far enough - spring back to original position
        Animated.parallel([
          Animated.spring(swipeRightAnimation, {
            toValue: 0,
            useNativeDriver: true,
          }),
          Animated.spring(swipeLeftAnimation, {
            toValue: 0,
            useNativeDriver: true,
          })
        ]).start();
      }
    },
    onPanResponderTerminate: (evt, gestureState) => {
      // Gesture was terminated by another responder - reset animations
      Animated.parallel([
        Animated.spring(swipeRightAnimation, {
          toValue: 0,
          useNativeDriver: true,
        }),
        Animated.spring(swipeLeftAnimation, {
          toValue: 0,
          useNativeDriver: true,
        })
      ]).start();
    },
  });

  React.useEffect(() => {
    if (visible) {
      setIsAnimating(true);
      Animated.spring(slideAnimation, {
        toValue: 1,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start(() => {
        setIsAnimating(false);
      });
    } else {
      setIsAnimating(true);
      Animated.spring(slideAnimation, {
        toValue: 0,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start(() => {
        setIsAnimating(false);
      });
    }
  }, [visible]);


  // Don't render if not visible and not animating
  if (!visible && !isAnimating) return null;

  const animatedStyle = {
    transform: [
      {
        translateY: slideAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [30, 0],
        }),
      },
      {
        scale: slideAnimation.interpolate({
          inputRange: [0, 1],
          outputRange: [0.95, 1],
        }),
      },
    ],
    opacity: slideAnimation,
  };

  return (
    <View style={[styles.containerWrapper, { backgroundColor: 'transparent' }, style]}>
      <View {...swipePanResponder.panHandlers} style={{ flex: 1 }}>
        <Animated.View style={[styles.logBox, { backgroundColor: 'transparent' }, animatedStyle, {
          transform: [
            ...animatedStyle.transform,
            {
              translateX: Animated.add(
                swipeRightAnimation.interpolate({
                  inputRange: [0, 100],
                  outputRange: [0, 20], // Reduced from 50 to 20 - stay within margins
                  extrapolate: 'clamp',
                }),
                swipeLeftAnimation.interpolate({
                  inputRange: [0, 100],
                  outputRange: [0, -20], // Reduced from -50 to -20 - stay within margins
                  extrapolate: 'clamp',
                })
              ),
            },
          ],
        }]}>
          {/* Red border for delete (right swipe) */}
          <Animated.View
            style={[
              styles.redBorder,
              {
                opacity: swipeRightAnimation.interpolate({
                  inputRange: [0, 20, 40, 80],
                  outputRange: [0, 0.3, 0.6, 1],
                  extrapolate: 'clamp',
                }),
                borderColor: theme.colors.error,
              },
            ]}
          />
          
          {/* Turquoise border for filter (left swipe) */}
          <Animated.View
            style={[
              styles.turquoiseBorder,
              {
                opacity: swipeLeftAnimation.interpolate({
                  inputRange: [0, 20, 40, 80],
                  outputRange: [0, 0.3, 0.6, 1],
                  extrapolate: 'clamp',
                }),
                borderColor: theme.colors.primary, // Turquoise color
              },
            ]}
          />
          
          <View style={[styles.logContainer, { backgroundColor: getLogboxBackgroundColor() }]}>
            {/* 
              TRANSACTION MODIFICATION RULES (FINAL):
              1. COLLECTIVE: Category icon modification affects ALL same-merchant transactions
              2. INDIVIDUAL: Amount modification affects ONLY this transaction
              3. IMMUTABLE: Timestamp, date, and geolocation cannot be modified
            */}
            
            {/* Category Icon Circle - COLLECTIVE modification for all same-merchant transactions */}
            <TouchableOpacity 
            onLongPress={() => {
              console.log('🔵 Category icon long pressed - opening COLLECTIVE category menu');
              handleCategoryIconLongPress();
            }}
            style={[styles.categoryCircle, { backgroundColor: (() => {
              // Use central SlotManager colorConfig with category's colorSlot for ALL categories
              const categoryData = categories.find(cat => cat.id === currentCategoryId);
              if (categoryData && categoryData.colorSlot !== null && categoryData.colorSlot !== undefined) {
                const centralColor = SlotManager.colorConfig[categoryData.colorSlot];
                console.log('🎨 TransactionLogBox: Using SlotManager.colorConfig[' + categoryData.colorSlot + '] =', centralColor, '(instead of', categoryColor, ')');   
                return centralColor;
              }
              // Fallback to original color if no colorSlot
              return categoryColor;
            })() }]}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            {(() => {
              // Find category data to get iconId from SlotManager
              const categoryData = categories.find(cat => cat.id === currentCategoryId);
              console.log('🎯 TransactionLogBox: Category lookup for ID:', currentCategoryId, 'Found:', categoryData);
              
              // Get iconId directly from SlotManager - handles slot 0 correctly
              const iconId = categoryData?.iconSlot !== undefined ? 
                SlotManager.getIconIdForSlot(categoryData.iconSlot) : null;
              
              console.log('🎯 TransactionLogBox: Got iconId:', iconId, 'for slot:', categoryData?.iconSlot);
              
              // Simple icon rendering - just like stage1 floating bars
              if (iconId) {
                return HardcodedIcons.getIcon(iconId, { size: 24, color: theme.colors.white });
              }
              
              // Simple fallback
              return <Ionicons name="help-outline" size={24} color={theme.colors.white} />;
            })()}
          </TouchableOpacity>

            {/* Category Name - Middle */}
            <View style={[styles.centerContent, { backgroundColor: 'transparent' }]}>
          {isEditing ? (
            <View style={[styles.editContainer, { backgroundColor: 'transparent' }]}>
              <TextInput
                style={[styles.merchantInput, { 
                  backgroundColor: getInputBackgroundColor(),
                  borderColor: getInputBorderColor(),
                  borderWidth: themeSettings.boxColor === 'white' ? 1 : 0
                }]}
                value={editedMerchantName}
                onChangeText={setEditedMerchantName}
                onBlur={handleEditSave}
                onSubmitEditing={handleEditSave}
                autoFocus
                selectTextOnFocus
                placeholder="Eladó neve"
                maxLength={20}
              />
            </View>
          ) : (
            <TouchableOpacity onPress={handleEditStart} style={[styles.nameContainer, { backgroundColor: 'transparent' }]}>
              <Text style={styles.merchantName}>{merchantName}</Text>
            </TouchableOpacity>
          )}
          {totalLogs > 1 && (
            <Text style={styles.positionIndicator}>
              {position + 1} / {totalLogs}
            </Text>
          )}
            </View>

            {/* Amount and Time - Right side */}
            <View style={[styles.rightContent, { backgroundColor: 'transparent' }]}>
              {isEditingAmount ? (
                <View style={[styles.amountEditContainer, { backgroundColor: 'transparent' }]}>
                  <Text style={[styles.amountPrefix, { color: transactionType === 'income' ? '#22c55e' : '#ef4444' }]}>
                    {transactionType === 'income' ? '+' : '-'}
                  </Text>
                  <TextInput
                    style={[
                      styles.amountInput,
                      { 
                        color: transactionType === 'income' ? '#22c55e' : '#ef4444',
                        backgroundColor: getInputBackgroundColor(),
                        borderColor: getInputBorderColor(),
                        borderWidth: themeSettings.boxColor === 'white' ? 1 : 0
                      }
                    ]}
                    value={editedAmount}
                    onChangeText={setEditedAmount}
                    keyboardType="numeric"
                    placeholder="0"
                    autoFocus={true}
                    onBlur={handleAmountEditSave}
                    onSubmitEditing={handleAmountEditSave}
                    selectTextOnFocus={true}
                  />
                  <Text style={styles.amountSuffix}>Ft</Text>
                </View>
              ) : (
                <TouchableOpacity onPress={handleAmountEditStart} style={[styles.amountContainer, { backgroundColor: 'transparent' }]}>
                  <Text style={[
                    styles.amount,
                    { color: transactionType === 'income' ? '#22c55e' : '#ef4444' }
                  ]}>
                    {transactionType === 'income' ? '+' : '-'}{amount}
                  </Text>
                </TouchableOpacity>
              )}
              {/* IMMUTABLE timestamp - cannot be edited */}
              <Text style={[styles.timestamp, styles.immutableField]}>{timestamp}</Text>
            </View>

          </View>
      </Animated.View>
      </View>

      {/* Delete Confirmation Dialog */}
      <DeleteConfirm
        visible={showDeleteConfirm}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        merchantName={merchantName}
        amount={amount}
        timestamp={timestamp}
        categoryIcon={categoryIcon}
        categoryColor={categoryColor}
      />

      {/* Category Menu removed - ALWAYS use App.js CategoryMenu for collective modification */}
    </View>
  );
};

const styles = StyleSheet.create({
  containerWrapper: {
    position: 'relative',
    marginVertical: 4,
    marginHorizontal: 0, // Container respects parent's 20px padding
    // overflow: 'visible' by default - let shadows show properly
  },
  logBox: {
    marginHorizontal: 0, // No additional margin - parent handles spacing
    zIndex: 100, // High z-index to appear above other content
    width: '100%', // Fill available width within parent margins
    alignSelf: 'center', // Center within available space
  },
  redBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 25, // Same as logContainer
    borderWidth: 3, // Fixed border width
    zIndex: 101, // Above the main container to show border
    pointerEvents: 'none', // Don't interfere with touch events
  },
  turquoiseBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 25, // Same as logContainer
    borderWidth: 3, // Fixed border width
    zIndex: 101, // Above the main container to show border
    pointerEvents: 'none', // Don't interfere with touch events
  },
  
  logContainer: {
    // Same style as AddNewCategory previewContainer
    flexDirection: 'row',
    alignItems: 'center',
    // backgroundColor dynamically set via prop
    borderRadius: 25, // Same as AddNewCategory preview
    paddingHorizontal: 16,
    paddingVertical: 12,
    minHeight: 70, // Match SummaryPill height
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    // Same shadow as AddNewCategory preview
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
    position: 'relative', // For absolute positioned close button
    alignSelf: 'stretch', // Stretch to fill parent width (respecting margins)
    flexShrink: 1, // Allow shrinking to fit within container bounds
    maxWidth: '100%', // Hard limit to prevent overflow
  },

  // Same as AddNewCategory previewCircle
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

  centerContent: {
    flex: 1,
    justifyContent: 'center',
  },

  nameContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // Merchant name styling
  merchantName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 2,
    paddingRight: 8, // Add right padding for better spacing
  },

  editIcon: {
    marginLeft: 6,
    opacity: 0.7,
  },

  editContainer: {
    flex: 1,
    justifyContent: 'center', // Center the input vertically
    alignItems: 'center', // Center the input horizontally
  },

  merchantInput: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6, // Increased padding for better visual balance
    // backgroundColor removed - set dynamically via inline style
    height: 36, // Slightly taller for better appearance
    width: '100%', // Full width within container
    textAlign: 'left', // Left align the text
  },



  positionIndicator: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  rightContent: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    minWidth: 80,
    marginRight: 0, // Remove margin - container paddingHorizontal handles spacing
  },

  amount: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 2,
    // Color set dynamically based on transaction type
  },

  amountContainer: {
    // Container for tappable amount
  },

  amountEditContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },

  amountPrefix: {
    fontSize: 16,
    fontWeight: '600',
  },

  amountInput: {
    fontSize: 16,
    fontWeight: '600',
    // No minWidth - let content determine width
    paddingHorizontal: 6, // Match vertical padding for consistent spacing
    paddingVertical: 6,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: theme.colors.primary,
    borderRadius: 8,
    // backgroundColor removed - set dynamically via inline style
    height: 36, // Back to original 36px
  },

  amountSuffix: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginLeft: 2,
  },

  timestamp: {
    fontSize: 11,
    color: theme.colors.gray500,
    fontWeight: '500',
  },

  // Style for immutable fields (timestamp, geolocation)
  immutableField: {
    opacity: 0.8, // Slightly faded to indicate read-only status
    // No additional styling needed - timestamp already looks read-only
  },

  closeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },

});

export default TransactionLogBox;