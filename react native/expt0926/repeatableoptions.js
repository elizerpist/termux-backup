import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { API_BASE_URL } from './config.js';
import SlotManager from './SlotManager';
import { HardcodedIcons } from './HardcodedIcons';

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
    red500: '#ef4444',
    green500: '#3b82f6',
  },
};

export const RepeatableOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  onCategoryPress,
  selectedCategory,
  categories: liveCategories = [],
  categoryRefreshTrigger,
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [repeatableExpenses, setRepeatableExpenses] = useState([]);
  const [loading, setLoading] = useState(false);
  
  // Form states for new repeatable expense
  const [newExpenseForm, setNewExpenseForm] = useState({
    name: '',
    amount: '',
    dayOfMonth: '',
    category: null, // Changed to null for proper category object
    isActive: true
  });
  
  // Category selection states
  const [categories, setCategories] = useState([]);
  const [pressedElement, setPressedElement] = useState(null);
  
  // Edit mode states
  const [isEditMode, setIsEditMode] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState(null);

  useEffect(() => {
    console.log('🔄 RepeatableOptionsMenu visibility changed:', visible);
    if (visible) {
      console.log('🔄 RepeatableOptionsMenu showing');
      slideAnimation.setValue(1);
      loadRepeatableExpenses();
      loadCategories();
      // Reset edit mode when menu opens
      resetEditMode();
    } else {
      console.log('🔄 RepeatableOptionsMenu hiding');
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  // Central color resolution function using SlotManager
  const getCategoryColor = (category) => {
    if (!category) return theme.colors.gray400;
    return category.colorSlot !== null && category.colorSlot !== undefined ? 
      SlotManager.colorConfig[category.colorSlot] || theme.colors.gray400 : theme.colors.gray400;
  };
  
  // Update form when category is selected from parent or colors change
  useEffect(() => {
    if (selectedCategory) {
      console.log('🏷️ Category selected:', selectedCategory.name);
      console.log('🏷️ Is edit mode:', isEditMode);
      console.log('🏷️ Category icon:', selectedCategory.icon);
      
      // Update form category regardless of mode
      setNewExpenseForm(prev => ({ ...prev, category: selectedCategory }));
    }
  }, [selectedCategory, categoryRefreshTrigger]);

  // Load categories from backend
  const loadCategories = async () => {
    try {
      const response = await fetch(`http://localhost:3001/transaction-categories`);
      if (response.ok) {
        const data = await response.json();
        setCategories(data);
      }
    } catch (error) {
      console.error('Error loading categories:', error);
    }
  };
  
  // Handle category selection
  const handleCategoryPress = () => {
    console.log('🏷️ Category button pressed');
    console.log('🏷️ onCategoryPress prop available:', !!onCategoryPress);
    
    if (onCategoryPress) {
      onCategoryPress();
    } else {
      console.log('❌ onCategoryPress prop is missing!');
    }
  };

  // Load repeatable expenses from backend
  const loadRepeatableExpenses = async () => {
    setLoading(true);
    console.log('🔄 loadRepeatableExpenses: Starting to load repeatable expenses...');
    try {
      const url = `http://localhost:3001/api/repeatable-expenses`;
      console.log('🔄 Fetching from URL:', url);
      const response = await fetch(url);
      console.log('🔄 Response status:', response.status, response.statusText);
      if (response.ok) {
        const data = await response.json();
        console.log('🔄 Loaded repeatable expenses data:', data.length, 'items');
        setRepeatableExpenses(data);
      } else {
        console.error('❌ Response not OK:', response.status, response.statusText);
      }
    } catch (error) {
      console.error('❌ Error loading repeatable expenses:', error);
      console.error('❌ Error details:', error.message);
    } finally {
      setLoading(false);
    }
  };

  // Reset edit mode
  const resetEditMode = () => {
    setIsEditMode(false);
    setEditingExpenseId(null);
    setNewExpenseForm({
      name: '',
      amount: '',
      dayOfMonth: '',
      category: null,
      isActive: true
    });
  };

  // Handle edit expense (load data into form)
  const handleEditExpense = (expense) => {
    console.log('📝 Loading expense for editing:', expense.name);
    setIsEditMode(true);
    setEditingExpenseId(expense.id);
    
    // Find category object from categories array
    const categoryObj = categories.find(cat => 
      cat.id === expense.categoryId || cat.name === expense.category
    );
    
    setNewExpenseForm({
      name: expense.name,
      amount: expense.amount.toString(),
      dayOfMonth: expense.dayOfMonth.toString(),
      category: categoryObj || null,
      isActive: expense.isActive
    });
  };

  // Save expense (add new or update existing)
  const saveExpense = async () => {
    if (isEditMode) {
      return await updateExpense();
    } else {
      return await addRepeatableExpense();
    }
  };

  // Add new repeatable expense
  const addRepeatableExpense = async () => {
    if (!newExpenseForm.name || !newExpenseForm.amount || !newExpenseForm.dayOfMonth) {
      Alert.alert('Hiba', 'Kérjük, töltse ki az összes mezőt!');
      return;
    }

    const dayOfMonth = parseInt(newExpenseForm.dayOfMonth);
    if (dayOfMonth < 1 || dayOfMonth > 31) {
      Alert.alert('Hiba', 'A nap értéke 1 és 31 között kell legyen!');
      return;
    }

    const amount = parseFloat(newExpenseForm.amount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Hiba', 'Az összeg érvényes pozitív szám kell legyen!');
      return;
    }

    try {
      const requestData = {
        name: newExpenseForm.name,
        amount: amount,
        dayOfMonth: dayOfMonth,
        category: newExpenseForm.category ? newExpenseForm.category.name : 'Egyéb',
        categoryId: newExpenseForm.category ? newExpenseForm.category.id : null,
        categoryIcon: newExpenseForm.category ? newExpenseForm.category.icon : 'pricetag-outline',
        categoryColor: newExpenseForm.category ? getCategoryColor(newExpenseForm.category) : theme.colors.gray400,
        isActive: newExpenseForm.isActive
      };
      
      console.log('📤 Sending repeatable expense data:', requestData);
      
      const response = await fetch(`http://localhost:3001/api/repeatable-expenses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData),
      });

      if (response.ok) {
        resetEditMode();
        loadRepeatableExpenses();
        Alert.alert('Siker', 'Ismétlődő kiadás sikeresen hozzáadva!');
      } else {
        const errorData = await response.text();
        console.error('Backend error response:', response.status, errorData);
        Alert.alert('Hiba', `Nem sikerült hozzáadni az ismétlődő kiadást! (${response.status}): ${errorData}`);
      }
    } catch (error) {
      console.error('Error adding repeatable expense:', error);
      Alert.alert('Hiba', 'Hálózati hiba történt!');
    }
  };

  // Delete repeatable expense
  const deleteRepeatableExpense = async (id) => {
    Alert.alert(
      'Megerősítés',
      'Biztosan törölni szeretné ezt az ismétlődő kiadást?',
      [
        { text: 'Mégse', style: 'cancel' },
        {
          text: 'Törlés',
          style: 'destructive',
          onPress: async () => {
            try {
              const response = await fetch(`http://localhost:3001/api/repeatable-expenses/${id}`, {
                method: 'DELETE',
              });

              if (response.ok) {
                loadRepeatableExpenses();
                Alert.alert('Siker', 'Ismétlődő kiadás törölve!');
              } else {
                Alert.alert('Hiba', 'Nem sikerült törölni az ismétlődő kiadást!');
              }
            } catch (error) {
              console.error('Error deleting repeatable expense:', error);
              Alert.alert('Hiba', 'Hálózati hiba történt!');
            }
          },
        },
      ]
    );
  };

  // Toggle active status
  const toggleExpenseStatus = async (id, currentStatus) => {
    try {
      const response = await fetch(`http://localhost:3001/api/repeatable-expenses/${id}/toggle`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ isActive: !currentStatus }),
      });

      if (response.ok) {
        loadRepeatableExpenses();
      } else {
        Alert.alert('Hiba', 'Nem sikerült módosítani az állapotot!');
      }
    } catch (error) {
      console.error('Error toggling expense status:', error);
      Alert.alert('Hiba', 'Hálózati hiba történt!');
    }
  };

  // Don't render if not visible
  if (!visible) return null;

  // Use the same positioning as other option menus
  const defaultLine5Position = 700;
  const actualLine5Position = line5Position || defaultLine5Position;

  const slideTranslateY = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0],
  });

  const menuOpacity = slideAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  // Update existing expense
  const updateExpense = async () => {
    if (!newExpenseForm.name || !newExpenseForm.amount || !newExpenseForm.dayOfMonth) {
      Alert.alert('Hiba', 'Kérjük, töltse ki az összes mezőt!');
      return;
    }

    const dayOfMonth = parseInt(newExpenseForm.dayOfMonth);
    if (dayOfMonth < 1 || dayOfMonth > 31) {
      Alert.alert('Hiba', 'A nap értéke 1 és 31 között kell legyen!');
      return;
    }

    const amount = parseFloat(newExpenseForm.amount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Hiba', 'Az összeg érvényes pozitív szám kell legyen!');
      return;
    }

    try {
      const requestData = {
        name: newExpenseForm.name,
        amount: amount,
        dayOfMonth: dayOfMonth,
        category: newExpenseForm.category ? newExpenseForm.category.name : 'Egyéb',
        categoryId: newExpenseForm.category ? newExpenseForm.category.id : null,
        categoryIcon: newExpenseForm.category ? newExpenseForm.category.icon : 'pricetag-outline',
        categoryColor: newExpenseForm.category ? getCategoryColor(newExpenseForm.category) : theme.colors.gray400,
        isActive: newExpenseForm.isActive
      };
      
      console.log('📤 Updating repeatable expense data:', requestData);
      
      const response = await fetch(`http://localhost:3001/api/repeatable-expenses/${editingExpenseId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestData),
      });

      if (response.ok) {
        resetEditMode();
        loadRepeatableExpenses();
        Alert.alert('Siker', 'Ismétlődő kiadás sikeresen módosítva!');
      } else {
        const errorData = await response.text();
        console.error('Backend error response:', response.status, errorData);
        Alert.alert('Hiba', `Nem sikerült módosítani az ismétlődő kiadást! (${response.status}): ${errorData}`);
      }
    } catch (error) {
      console.error('Error updating repeatable expense:', error);
      Alert.alert('Hiba', 'Hálózati hiba történt!');
    }
  };
  

  const RepeatableExpenseItem = ({ expense }) => {
    const swipeRightAnimation = useRef(new Animated.Value(0)).current; // For delete (right swipe)
    const swipeLeftAnimation = useRef(new Animated.Value(0)).current;  // For toggle (left swipe)
    
    // PRIORITY 1: Use live categories if available with SlotManager
    let displayIconId = null;
    let displayColor = theme.colors.gray400;
    
    if (liveCategories && liveCategories.length > 0 && expense?.categoryId) {
      const liveCategory = liveCategories.find(cat => 
        cat.transactionCategoryID === parseInt(expense.categoryId)
      );
      if (liveCategory) {
        // Use SlotManager to get the proper icon ID
        displayIconId = liveCategory.iconSlot !== null && liveCategory.iconSlot !== undefined ?
          SlotManager.getIconIdForSlot(liveCategory.iconSlot) : null;
        displayColor = getCategoryColor(liveCategory);
      }
    } else {
      // PRIORITY 2: Use stored category data from backend
      displayColor = expense.categoryColor || theme.colors.gray400;
      
      // PRIORITY 3: Fallback to local categories lookup with SlotManager
      const fallbackCategory = categories.find(cat => 
        cat.name === expense.category || cat.id === expense.categoryId
      );
      if (fallbackCategory) {
        displayIconId = fallbackCategory.iconSlot !== null && fallbackCategory.iconSlot !== undefined ?
          SlotManager.getIconIdForSlot(fallbackCategory.iconSlot) : null;
        displayColor = getCategoryColor(fallbackCategory) || displayColor;
      }
    }

    // Swipe gesture handler for toggle and delete
    const swipePanResponder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (evt, gestureState) => {
        const isHorizontal = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1;
        const hasMinDistance = Math.abs(gestureState.dx) > 15;
        return isHorizontal && hasMinDistance;
      },
      onPanResponderGrant: () => {
        swipeRightAnimation.setValue(0);
        swipeLeftAnimation.setValue(0);
      },
      onPanResponderMove: (evt, gestureState) => {
        if (gestureState.dx > 0) {
          // Swipe right - delete
          const swipeDistance = Math.max(0, gestureState.dx);
          swipeRightAnimation.setValue(swipeDistance);
          swipeLeftAnimation.setValue(0);
        } else if (gestureState.dx < 0) {
          // Swipe left - toggle active/inactive
          const swipeDistance = Math.max(0, -gestureState.dx);
          swipeLeftAnimation.setValue(swipeDistance);
          swipeRightAnimation.setValue(0);
        }
      },
      onPanResponderRelease: (evt, gestureState) => {
        if (gestureState.dx > 80) {
          // Swipe right more than 80px - trigger delete
          console.log('🗑️ Swipe right detected - deleting expense:', expense.name);
          deleteRepeatableExpense(expense.id);
        } else if (gestureState.dx < -80) {
          // Swipe left more than 80px - toggle active/inactive
          console.log('🔄 Swipe left detected - toggling status:', expense.name);
          toggleExpenseStatus(expense.id, expense.isActive);
        } else {
          // Not swiped far enough - spring back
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
      onPanResponderTerminate: () => {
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
    
    return (
      <View style={styles.expenseItemWrapper}>
        <View {...swipePanResponder.panHandlers} style={{ flex: 1 }}>
          <Animated.View style={[
            styles.expenseItem,
            isEditMode && editingExpenseId === expense.id && styles.expenseItemEditing,
            {
              transform: [
                {
                  translateX: Animated.add(
                    swipeRightAnimation.interpolate({
                      inputRange: [0, 100],
                      outputRange: [0, 20],
                      extrapolate: 'clamp',
                    }),
                    swipeLeftAnimation.interpolate({
                      inputRange: [0, 100],
                      outputRange: [0, -20],
                      extrapolate: 'clamp',
                    })
                  ),
                },
              ],
            }
          ]}>
            {/* Red border for delete (right swipe) */}
            <Animated.View
              style={[
                styles.swipeBorder,
                {
                  opacity: swipeRightAnimation.interpolate({
                    inputRange: [0, 20, 40, 80],
                    outputRange: [0, 0.3, 0.6, 1],
                    extrapolate: 'clamp',
                  }),
                  borderColor: theme.colors.red500,
                },
              ]}
            />
            
            {/* Green border for toggle (left swipe) */}
            <Animated.View
              style={[
                styles.swipeBorder,
                {
                  opacity: swipeLeftAnimation.interpolate({
                    inputRange: [0, 20, 40, 80],
                    outputRange: [0, 0.3, 0.6, 1],
                    extrapolate: 'clamp',
                  }),
                  borderColor: theme.colors.primary, // Blue border for both activate and deactivate
                },
              ]}
            />
            
            <TouchableOpacity
              style={styles.expenseItemContent}
              onPress={() => handleEditExpense(expense)}
              activeOpacity={0.7}
            >
              <View style={styles.expenseItemLeft}>
                {/* Category Icon */}
                <View
                  style={[
                    styles.categoryIcon,
                    { backgroundColor: displayColor }
                  ]}
                >
                  {displayIconId ? (
                    HardcodedIcons.getIcon(displayIconId, { size: 28, color: theme.colors.white })
                  ) : (
                    <Ionicons name="help" size={28} color={theme.colors.white} />
                  )}
                </View>
                <View style={styles.expenseInfo}>
                  <Text style={styles.expenseName}>{expense.name}</Text>
                  <Text style={styles.expenseDetails}>
                    {expense.amount.toLocaleString()} Ft • {expense.dayOfMonth}. nap
                  </Text>
                </View>
              </View>
              <View style={styles.expenseActions}>
                <View style={[styles.statusIndicator, expense.isActive ? styles.activeIndicator : styles.inactiveIndicator]}>
                  <Text style={[styles.statusText, expense.isActive ? styles.activeText : styles.inactiveText]}>
                    {expense.isActive ? 'Aktív' : 'Inaktív'}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>
    );
  };

  return (
    <Animated.View style={[
        styles.menuContainer,
        {
          top: 34,
          height: actualLine5Position - 34,
          transform: [{ translateY: slideTranslateY }],
          opacity: menuOpacity,
        },
        style
      ]}>
        {/* Menu Header */}
        <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
          <View style={styles.headerInner}>
            <TouchableOpacity 
              style={styles.backButton} 
              onPress={isEditMode ? resetEditMode : onClose}
            >
              <Ionicons 
                name={isEditMode ? "close" : "arrow-back"} 
                size={24} 
                color={theme.colors.gray800} 
              />
            </TouchableOpacity>
            <Text style={styles.menuHeaderText}>
              {isEditMode ? `Módosítás: ${newExpenseForm.name || 'Névtelen'}` : 'Ismétlődő tranzakciók'}
            </Text>
            <View style={styles.placeholder} />
          </View>
        </View>
      
      {/* Menu Content */}
      <View style={[styles.menuContent, { flex: 1, marginTop: 0 }]}>
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          
          {/* Add New Expense Form */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Új ismétlődő kiadás hozzáadása</Text>
            <View style={styles.sectionContainer}>
              <View style={styles.formGroup}>
                <Text style={styles.label}>Kiadás neve</Text>
                <TextInput
                  style={styles.textInput}
                  value={newExpenseForm.name}
                  onChangeText={(text) => setNewExpenseForm(prev => ({ ...prev, name: text }))}
                  placeholder="pl. Lakbér, Telefon számla..."
                />
              </View>
              
              <View style={styles.formGroup}>
                <Text style={styles.label}>Összeg (Ft)</Text>
                <TextInput
                  style={styles.textInput}
                  value={newExpenseForm.amount}
                  onChangeText={(text) => setNewExpenseForm(prev => ({ ...prev, amount: text }))}
                  placeholder="pl. 50000"
                  keyboardType="numeric"
                />
              </View>

              {/* Category Selector Pill */}
              <View style={styles.formGroup}>
                <Text style={styles.label}>Kategória</Text>
                <TouchableOpacity
                  style={[
                    styles.categorySelector,
                    newExpenseForm.category && {
                      backgroundColor: getCategoryColor(newExpenseForm.category)
                    },
                    pressedElement === 'category-selector' && styles.pressedSelector
                  ]}
                  onPressIn={() => setPressedElement('category-selector')}
                  onPressOut={() => setPressedElement(null)}
                  onPress={handleCategoryPress}
                  activeOpacity={1}
                >
                  {pressedElement === 'category-selector' && (
                    <View style={styles.pressOverlay} />
                  )}
                  
                  <View style={styles.selectedCategoryContent}>
                    <Text style={[
                      styles.selectedCategoryText, 
                      { 
                        color: newExpenseForm.category ? theme.colors.white : theme.colors.gray400,
                        flex: 1
                      }
                    ]}>
                      {newExpenseForm.category ? newExpenseForm.category.name : 'Válassz kategóriát'}
                    </Text>
                    <Ionicons 
                      name="chevron-forward" 
                      size={16} 
                      color={newExpenseForm.category ? theme.colors.white : theme.colors.gray400} 
                    />
                  </View>
                </TouchableOpacity>
              </View>
              
              <View style={styles.formGroup}>
                <Text style={styles.label}>Hónap napja (1-31)</Text>
                <TextInput
                  style={styles.textInput}
                  value={newExpenseForm.dayOfMonth}
                  onChangeText={(text) => setNewExpenseForm(prev => ({ ...prev, dayOfMonth: text }))}
                  placeholder="pl. 15"
                  keyboardType="numeric"
                />
              </View>
              
              <TouchableOpacity style={styles.addButton} onPress={saveExpense}>
                <Text style={styles.addButtonText}>{isEditMode ? 'Módosítás' : 'Hozzáadás'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Existing Repeatable Expenses */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Meglévő ismétlődő kiadások</Text>
            {loading ? (
              <View style={[styles.loadingContainer, { paddingHorizontal: 0 }]}>
                <Text style={styles.loadingText}>Betöltés...</Text>
              </View>
            ) : repeatableExpenses.length === 0 ? (
              <View style={[styles.emptyContainer, { paddingHorizontal: 0 }]}>
                <Text style={styles.emptyText}>Még nincsenek ismétlődő kiadások</Text>
              </View>
            ) : (
              repeatableExpenses.map((expense, index) => (
                <RepeatableExpenseItem 
                  key={expense.id} 
                  expense={expense}
                />
              ))
            )}
          </View>

          {/* Info Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Információ</Text>
            <View style={styles.sectionContainer}>
              <View style={styles.infoItem}>
                <Text style={styles.infoText}>
                  Az ismétlődő kiadások automatikusan hozzáadódnak a kiválasztott napon minden hónapban.
                </Text>
              </View>
              <View style={styles.infoItem}>
                <Text style={styles.infoText}>
                  Az inaktív kiadások nem kerülnek automatikusan hozzáadásra, de manuálisan újra aktiválhatók.
                </Text>
              </View>
            </View>
          </View>

        </ScrollView>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100,
  },
  
  // Menu Header Styles
  menuHeader: {
    backgroundColor: theme.colors.gray100,
  },
  
  headerInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 0, // Remove padding since it's applied to parent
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
    paddingHorizontal: 20,
  },
  
  section: {
    marginVertical: 16,
  },
  
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
    marginLeft: 4,
  },
  
  sectionContainer: {
    backgroundColor: theme.colors.white, // White background for form section
    borderRadius: 20, // Pill-style radius
    elevation: 4, // Shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    padding: 20, // Padding inside the card
    marginHorizontal: 4, // Small margin for visual separation
  },
  
  formGroup: {
    marginBottom: 20,
    paddingHorizontal: 0, // Remove padding since it's back on container
  },
  
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 8,
  },
  
  textInput: {
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 25, // Full pill radius like add button
    paddingHorizontal: 20,
    paddingVertical: 15,
    fontSize: 16,
    backgroundColor: '#f8f9fa', // Light gray like FAB menu pills
    minHeight: 52, // Same as other buttons
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  addButton: {
    backgroundColor: theme.colors.primary,
    borderRadius: 25, // FAB-style pill shape
    paddingVertical: 15,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    minHeight: 52, // Same as other buttons
    alignSelf: 'stretch', // Fill container width like other pills
    marginHorizontal: 0, // No extra margin, respects container padding
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  
  addButtonText: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
  
  expenseItemWrapper: {
    position: 'relative',
    marginVertical: 2,
  },
  
  expenseItem: {
    position: 'relative',
    backgroundColor: theme.colors.white, // White background
    borderRadius: 15,
    marginVertical: 4,
    marginHorizontal: 0, // Full width between margins
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  expenseItemContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 15,
  },
  
  swipeBorder: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 15,
    borderWidth: 3,
    pointerEvents: 'none',
  },
  
  expenseItemEditing: {
    backgroundColor: theme.colors.gray100,
    borderRadius: 15,
    marginHorizontal: -4,
    paddingHorizontal: 8,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderBottomWidth: 2, // Override the inherited borderBottomWidth from expenseItem
  },
  
  expenseItemLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  categoryIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  
  expenseInfo: {
    flex: 1,
  },
  
  expenseName: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginBottom: 4,
  },
  
  expenseDetails: {
    fontSize: 14,
    color: theme.colors.gray500,
  },
  
  expenseActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  
  statusIndicator: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    borderWidth: 1,
    minWidth: 60,
    alignItems: 'center',
  },
  
  activeIndicator: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  
  inactiveIndicator: {
    backgroundColor: 'transparent',
    borderColor: theme.colors.gray300,
  },
  
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  
  activeText: {
    color: theme.colors.white,
  },
  
  inactiveText: {
    color: theme.colors.gray500,
  },
  
  
  loadingContainer: {
    padding: 20,
    alignItems: 'center',
  },
  
  loadingText: {
    fontSize: 16,
    color: theme.colors.gray500,
  },
  
  emptyContainer: {
    padding: 20,
    alignItems: 'center',
  },
  
  emptyText: {
    fontSize: 16,
    color: theme.colors.gray500,
    textAlign: 'center',
  },
  
  infoItem: {
    marginBottom: 12,
  },
  
  infoText: {
    fontSize: 14,
    color: theme.colors.gray500,
    lineHeight: 20,
  },
  
  
  // Category selector styles (from addnewtransactionmenucontent)
  categorySelector: {
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: theme.colors.gray200,
    borderRadius: 25, // Full pill radius like other inputs
    paddingHorizontal: 20,
    paddingVertical: 15,
    minHeight: 52,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  
  categorySelectorText: {
    fontSize: 16,
    color: theme.colors.gray400,
  },
  
  pressOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    borderRadius: 25,
  },

  pressedSelector: {
    transform: [{ scale: 0.98 }],
  },

  selectedCategoryContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },

  selectedCategoryIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },

  selectedCategoryText: {
    fontSize: 16,
    color: theme.colors.gray800,
    flex: 1,
  },
});

export default RepeatableOptionsMenu;