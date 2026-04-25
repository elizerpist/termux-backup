import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
  Easing,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { HapticFeedback } from './haptics';
import { HardcodedIcons } from './HardcodedIcons';
import SlotManager from './SlotManager';

// Theme colors
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray500: '#64748b',
    gray800: '#1e293b',
  },
};

// CategoryCardItem komponens egy kategória kártya kezelésére
const CategoryCardItem = ({ 
  category, 
  transactions, 
  categoryTransactionCounts = {},
  onDeleteCategory, 
  onEditCategory, 
  onCardPress,
  categoryMenuContext = 'main' // Add context prop
}) => {
  const [refreshTrigger, setRefreshTrigger] = useState(Date.now());

  // Monitor SlotManager for icon/color changes - same system as budget bars   
  useEffect(() => {
    const checkSlotUpdates = () => {
      console.log(`🎨 CategoryCard "${category.name}": Checking SlotManager updates...`);
      setRefreshTrigger(Date.now());
    };

    const interval = setInterval(checkSlotUpdates, 3000); // Check every 3 seconds
    return () => clearInterval(interval);
  }, [category.name]);

  // Use direct category color like stage1 floating bars - same pattern as backheader-stage1.js:1213
  // backgroundColor: (budgetData && budgetData[currentBudgetIndex])?.color
  
  // Removed useMemo - now using direct SlotManager calls like TransactionLogBox
  const [iconScale] = useState(new Animated.Value(1));
  const [cardScale] = useState(new Animated.Value(1));
  const [iconZIndex, setIconZIndex] = useState(20);
  
  // Check if category has transactions using backend counts or local transactions
  const backendCount = categoryTransactionCounts[category.transactionCategoryID] || categoryTransactionCounts[category.id] || 0;
  const localCount = transactions.filter(t => t.categoryId === category.id).length;
  const hasTransactions = backendCount > 0 || localCount > 0;
  
  // Icon animation (stay enlarged while pressed)
  const handleIconPressIn = () => {
    console.log('🔵 Icon press in - starting growth animation');
    setIconZIndex(100); // Bring to front when growing
    Animated.spring(iconScale, {
      toValue: 1.45, // Even larger growth animation for white icon (additional 5px more)
      useNativeDriver: true,
      tension: 200,
      friction: 8,
    }).start();
  };
  
  const handleIconPressOut = () => {
    console.log('🔵 Icon press out - returning to normal size over 2 seconds');
    // Return to normal size over 2 seconds
    Animated.timing(iconScale, {
      toValue: 1,
      duration: 2000, // 2 seconds
      useNativeDriver: true,
      easing: Easing.out(Easing.ease),
    }).start(() => {
      // Reset z-index when animation is complete
      setIconZIndex(20);
    });
  };
  
  // Card animation (white veil)
  const [whiteVeilOpacity] = useState(new Animated.Value(0));
  
  const handleCardPressIn = () => {
    console.log('⬜ Card press in - starting white veil and scale animation, holding at maximum');
    Animated.parallel([
      Animated.timing(whiteVeilOpacity, {
        toValue: 0.2, // More transparent white veil
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1.04, // 10px growth on ~250px card width - stays at maximum while pressed
        useNativeDriver: true,
        tension: 200,
        friction: 8,
      }),
    ]).start();
    // Animation stays at maximum until press out
  };
  
  const handleCardPressOut = () => {
    console.log('⬜ Card press out - removing white veil and returning to normal size');
    Animated.parallel([
      Animated.timing(whiteVeilOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1, // Return to normal size only when finger lifts
        useNativeDriver: true,
        tension: 200,
        friction: 8,
      }),
    ]).start();
  };
  
  return (
    <View style={{ width: '48%', marginBottom: 15, position: 'relative' }}>
      {/* Kártya (szürke háttér) */}
      <Animated.View
        style={{
          transform: [{ scale: cardScale }],
        }}
      >
        <TouchableOpacity
        style={{
          backgroundColor: '#f8fafc', // Same light color in both contexts
          borderRadius: 18,
          padding: 20,
          paddingTop: 85, // Extra space for bigger icon
          paddingBottom: 18,
          alignItems: 'center',
          borderWidth: 1,
          borderColor: theme.colors.gray200,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.12,
          shadowRadius: 6,
          elevation: 4,
          minHeight: 130,
        }}
        onPressIn={handleCardPressIn}
        onPressOut={handleCardPressOut}
        onPress={() => onCardPress(category)}
        activeOpacity={1} // Manual animation
      >
        {/* Card content */}
        <View style={{ width: '100%', alignItems: 'center' }}>
          <Text
            style={{
              fontSize: 15,
              fontWeight: '700',
              color: theme.colors.gray800,
              textAlign: 'center',
              marginBottom: 6,
              letterSpacing: 0.3,
            }}
          >
            {category.name}
          </Text>
          <Text
            style={{
              fontSize: 12,
              color: theme.colors.gray500,
              textAlign: 'center',
            }}
          >
            {categoryTransactionCounts[category.transactionCategoryID] || categoryTransactionCounts[category.id] || 0} tranzakció
          </Text>
        </View>
        
        {/* White veil overlay */}
        <Animated.View 
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: '#ffffff',
            opacity: whiteVeilOpacity,
            borderRadius: 15,
            pointerEvents: 'none',
            zIndex: 50, // Well above icon circle
          }} 
        />
        </TouchableOpacity>
      </Animated.View>
      
      {/* Ikon (absolutely positioned above card) - no opacity animation */}
      <TouchableOpacity
        style={{
          position: 'absolute',
          top: 15,
          left: '50%',
          marginLeft: -32.5, // Half of width to center (65/2)
          width: 65,
          height: 65,
          borderRadius: 32.5,
          backgroundColor: (category?.colorSlot !== null && category?.colorSlot !== undefined) 
            ? SlotManager.colorConfig[category.colorSlot] || category?.backgroundColor || '#64748b' 
            : category?.backgroundColor || '#64748b', // Use colorSlot lookup then fallback to backgroundColor
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
          zIndex: iconZIndex, // Dynamic z-index
          elevation: iconZIndex === 100 ? 10 : 6, // Higher elevation when enlarged
          // Enhanced shadow for 3D effect
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 3 },
          shadowOpacity: 0.2,
          shadowRadius: 4,
          // Remove white border
          borderWidth: 0,
        }}
        onPressIn={handleIconPressIn}
        onPressOut={handleIconPressOut}
        onLongPress={() => {
          HapticFeedback.categoryEdit();
          onEditCategory(category);
        }}
        activeOpacity={1} // Manual animation
      >
        <Animated.View
          style={{
            transform: [{ scale: iconScale }],
          }}
        >
          {(() => {
            // Get iconId directly from SlotManager - same pattern as working TransactionLogBox
            console.log('🎯 CategoryCard: Checking category for icons:', category.name, 'iconSlot:', category.iconSlot);
            
            // Get iconId directly from SlotManager - handles slot 0 correctly
            const iconId = category?.iconSlot !== undefined ? 
              SlotManager.getIconIdForSlot(category.iconSlot) : null;
            
            console.log('🎯 CategoryCard: Got iconId:', iconId, 'for slot:', category?.iconSlot);
            
            // Simple icon rendering - just like stage1 floating bars
            if (iconId) {
              return HardcodedIcons.getIcon(iconId, { size: 44, color: theme.colors.white });
            }
            
            // Simple fallback
            return <Ionicons name="help" size={44} color={theme.colors.white} />;
          })()}
        </Animated.View>
      </TouchableOpacity>
      

      {/* Delete button */}
      {hasTransactions ? (
        <View
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: 'rgba(100, 116, 139, 0.3)', // Semi-transparent gray - not deletable
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Ionicons name="close" size={16} color={theme.colors.white} />
        </View>
      ) : (
        <TouchableOpacity
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: 'rgba(220, 38, 38, 0.5)', // Semi-transparent red - deletable
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => onDeleteCategory(category.id)}
        >
          <Ionicons name="close" size={16} color={theme.colors.white} />
        </TouchableOpacity>
      )}
    </View>
  );
};

export const CategoryCard = ({ 
  onSelectCategory, 
  onCancel, 
  categories = [], 
  transactions = [], 
  categoryTransactionCounts = {},
  onDeleteCategory,
  onEditCategory, // Új: ikon kattintásra
  onCardPress,    // Új: kártya kattintásra (filterezéshez)
  categoryMenuContext = 'main' // Add context prop
}) => {
  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 20,
      }}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
        }}
      >
        {categories.map((category) => (
          <CategoryCardItem
            key={`${category.id}-${category.name}-${category.color}-${category.icon}`}
            category={category}
            transactions={transactions}
            categoryTransactionCounts={categoryTransactionCounts}
            onDeleteCategory={onDeleteCategory}
            onEditCategory={onEditCategory}
            onCardPress={onCardPress}
            categoryMenuContext={categoryMenuContext} // Pass context to each card
          />
        ))}
      </View>
      
      {/* Usage instructions */}
      <View style={{
        paddingTop: 20,
        paddingBottom: 10,
        alignItems: 'center',
      }}>
        <Text style={{
          fontSize: 12,
          color: theme.colors.gray500,
          textAlign: 'center',
          lineHeight: 16,
        }}>
          Szűrés: kártya koppintás • Módosítás: ikon koppintás
        </Text>
      </View>
    </ScrollView>
  );
};

export default CategoryCard;