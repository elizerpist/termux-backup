import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SlotManager from './SlotManager';
import { HardcodedIcons } from './HardcodedIcons';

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
  onDeleteCategory, 
  onEditCategory, 
  onCardPress 
}) => {
  const [iconScale] = useState(new Animated.Value(1));
  const [cardOpacity] = useState(new Animated.Value(1));
  const [iconOpacity] = useState(new Animated.Value(1));
  
  const hasTransactions = transactions.some(t => t.categoryId === category.id);
  
  // Ikon animáció (növekedés és fehéredés)
  const handleIconPressIn = () => {
    Animated.parallel([
      Animated.spring(iconScale, {
        toValue: 1.1,
        useNativeDriver: true,
      }),
      Animated.timing(iconOpacity, {
        toValue: 0.7,
        duration: 150,
        useNativeDriver: true,
      })
    ]).start();
  };
  
  const handleIconPressOut = () => {
    Animated.parallel([
      Animated.spring(iconScale, {
        toValue: 1,
        useNativeDriver: true,
      }),
      Animated.timing(iconOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      })
    ]).start();
  };
  
  // Kártya animáció (fehér fátyol)
  const handleCardPressIn = () => {
    Animated.timing(cardOpacity, {
      toValue: 0.7,
      duration: 150,
      useNativeDriver: true,
    }).start();
  };
  
  const handleCardPressOut = () => {
    Animated.timing(cardOpacity, {
      toValue: 1,
      duration: 150,
      useNativeDriver: true,
    }).start();
  };
  
  return (
    <View style={{ width: '48%', marginBottom: 15, position: 'relative' }}>
      {/* Kártya (szürke háttér) */}
      <TouchableOpacity
        style={{
          backgroundColor: theme.colors.gray100,
          borderRadius: 15,
          padding: 20,
          paddingBottom: 15,
          alignItems: 'center',
          borderWidth: 1,
          borderColor: theme.colors.gray200,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 3,
          elevation: 2,
          minHeight: 130,
        }}
        onPressIn={handleCardPressIn}
        onPressOut={handleCardPressOut}
        onPress={() => onCardPress(category)}
        activeOpacity={1} // Manuális animáció használata
      >
        <Animated.View style={{ opacity: cardOpacity }}>
          {/* Ikon (külön interaktálható) */}
          <TouchableOpacity
            style={{
              width: 50,
              height: 50,
              borderRadius: 25,
              backgroundColor: category.colorSlot !== null && category.colorSlot !== undefined ? SlotManager.colorConfig[category.colorSlot] || '#64748b' : '#64748b',
              justifyContent: 'center',
              alignItems: 'center',
              marginBottom: 10,
              overflow: 'hidden',
            }}
            onPressIn={handleIconPressIn}
            onPressOut={handleIconPressOut}
            onPress={() => onEditCategory(category)}
            activeOpacity={1} // Manuális animáció használata
          >
            <Animated.View
              style={{
                transform: [{ scale: iconScale }],
                opacity: iconOpacity,
              }}
            >
              {category.iconSlot !== null && category.iconSlot !== undefined && SlotManager.getIconIdForSlot(category.iconSlot) ? HardcodedIcons.getIcon(SlotManager.getIconIdForSlot(category.iconSlot), { size: 44, color: theme.colors.white }) : (
                <Ionicons name="help" size={44} color={theme.colors.white} />
              )}
            </Animated.View>
          </TouchableOpacity>
          
          <Text
            style={{
              fontSize: 14,
              fontWeight: '600',
              color: theme.colors.gray800,
              textAlign: 'center',
              marginBottom: 5,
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
            {transactions.filter(t => t.categoryId === category.id).length} tranzakció
          </Text>
        </Animated.View>
      </TouchableOpacity>
      
      {/* Delete button */}
      {hasTransactions ? (
        <View
          style={{
            position: 'absolute',
            top: -5,
            right: -5,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#dc2626',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Ionicons name="alert-circle" size={16} color={theme.colors.white} />
        </View>
      ) : (
        <TouchableOpacity
          style={{
            position: 'absolute',
            top: -5,
            right: -5,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: '#dc2626',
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
  onDeleteCategory,
  onEditCategory, // Új: ikon kattintásra
  onCardPress     // Új: kártya kattintásra (filterezéshez)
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
            key={category.id}
            category={category}
            transactions={transactions}
            onDeleteCategory={onDeleteCategory}
            onEditCategory={onEditCategory}
            onCardPress={onCardPress}
          />
        ))}
      </View>
    </ScrollView>
  );
};