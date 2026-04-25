import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  Animated,
  TouchableOpacity,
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

// Get screen dimensions
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Mock expense categories with SlotManager slot numbers
const mockMonthlyCategories = [
  { id: 1, name: 'Étel', amount: 85000, slotNumber: 6 }, // Coffee slot
  { id: 2, name: 'Közlekedés', amount: 45000, slotNumber: 2 }, // Car slot
  { id: 3, name: 'Lakás', amount: 120000, slotNumber: 1 }, // Home slot
  { id: 4, name: 'Egészség', amount: 25000, slotNumber: 3 }, // Medical slot
  { id: 5, name: 'Szórakozás', amount: 35000, slotNumber: 10 }, // Gaming slot
  { id: 6, name: 'Ruházat', amount: 28000, slotNumber: 5 }, // Shopping slot
  { id: 7, name: 'Oktatás', amount: 40000, slotNumber: 4 }, // School slot
  { id: 8, name: 'Sport', amount: 18000, slotNumber: 20 }, // Fitness slot
];

const mockYearlyCategories = [
  { id: 1, name: 'Lakás', amount: 1440000, slotNumber: 1 }, // Home slot
  { id: 2, name: 'Étel', amount: 1020000, slotNumber: 6 }, // Coffee slot
  { id: 3, name: 'Közlekedés', amount: 540000, slotNumber: 2 }, // Car slot
  { id: 4, name: 'Oktatás', amount: 480000, slotNumber: 4 }, // School slot
  { id: 5, name: 'Szórakozás', amount: 420000, slotNumber: 10 }, // Gaming slot
  { id: 6, name: 'Ruházat', amount: 336000, slotNumber: 5 }, // Shopping slot
  { id: 7, name: 'Egészség', amount: 300000, slotNumber: 3 }, // Medical slot
  { id: 8, name: 'Sport', amount: 216000, slotNumber: 20 }, // Fitness slot
  { id: 9, name: 'Utazás', amount: 180000, slotNumber: 7 }, // Airplane slot
  { id: 10, name: 'Technológia', amount: 150000, slotNumber: 16 }, // Laptop slot
];


export const BubbleView = ({ 
  timePeriod = 'month',
  // Real backend data props
  categories = [],
  currentMonthTransactions = [],
  selectedMonth,
  refreshTrigger = 0, // For live updates
}) => {
  const [bubbles, setBubbles] = useState([]);
  const [currentCategories, setCurrentCategories] = useState([]);
  const [slotRefreshTrigger, setSlotRefreshTrigger] = useState(Date.now());

  // Monitor SlotManager for icon/color changes - same system as budget bars
  useEffect(() => {
    const checkSlotUpdates = () => {
      console.log('🫧 BubbleView: Checking SlotManager updates...');
      setSlotRefreshTrigger(Date.now());
    };

    const interval = setInterval(checkSlotUpdates, 3000); // Check every 3 seconds
    return () => clearInterval(interval);
  }, []);

  // Calculate real spending amounts per category from transactions
  const calculateCategorySpending = (categories, transactions, period) => {
    const spendingByCategory = {};
    
    // Calculate spending for each category
    transactions.forEach(transaction => {
      // Only count expense transactions (negative amounts)
      if (transaction.amount < 0) {
        const categoryId = transaction.transactionCategoryID;
        const amount = Math.abs(transaction.amount);
        spendingByCategory[categoryId] = (spendingByCategory[categoryId] || 0) + amount;
      }
    });
    
    // Convert backend categories to bubble format with real spending
    return categories
      .filter(cat => cat.type === 'expense') // Only expense categories
      .map(cat => ({
        id: cat.transactionCategoryID,
        name: cat.name,
        amount: spendingByCategory[cat.transactionCategoryID] || 0, // Real spending amount
        colorSlot: cat.colorSlot,
        iconSlot: cat.iconSlot,
      }))
      .filter(cat => cat.amount > 0) // Only show categories with actual spending
      .sort((a, b) => b.amount - a.amount); // Sort by amount descending
  };
  
  // Update categories based on real backend data and transactions
  useEffect(() => {
    if (categories.length > 0 && currentMonthTransactions.length >= 0) {
      const realCategories = calculateCategorySpending(categories, currentMonthTransactions, timePeriod);
      console.log('🫧 BubbleView: Calculated real spending data:', realCategories);
      setCurrentCategories(realCategories);
    } else {
      // Fallback to mock data if no real data available
      const mockCategories = timePeriod === 'year' ? mockYearlyCategories : mockMonthlyCategories;
      console.log('🫧 BubbleView: Using mock data as fallback');
      setCurrentCategories(mockCategories);
    }
  }, [categories, currentMonthTransactions, timePeriod, refreshTrigger, slotRefreshTrigger]);

  // Check if two bubbles overlap (collision detection)
  const checkBubbleCollision = (bubble1, bubble2) => {
    const dx = bubble1.x - bubble2.x;
    const dy = bubble1.y - bubble2.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    const minDistance = (bubble1.size + bubble2.size) / 2 + 15; // 15px safety margin
    return distance < minDistance;
  };

  // Find a non-overlapping position for a bubble
  const findNonOverlappingPosition = (bubble, existingBubbles, maxAttempts = 100) => {
    const padding = 20;
    const maxX = screenWidth - bubble.size - padding;
    const maxY = screenHeight - 200 - bubble.size - padding; // Leave space for header
    
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      // Generate random position
      const x = Math.random() * Math.max(maxX, padding);
      const y = Math.random() * Math.max(maxY, padding);
      
      const testBubble = {
        ...bubble,
        x: Math.max(padding, Math.min(x, maxX)),
        y: Math.max(padding, Math.min(y, maxY)),
      };
      
      // Check collision with all existing bubbles
      let hasCollision = false;
      for (const existingBubble of existingBubbles) {
        if (checkBubbleCollision(testBubble, existingBubble)) {
          hasCollision = true;
          break;
        }
      }
      
      if (!hasCollision) {
        return { x: testBubble.x, y: testBubble.y };
      }
    }
    
    // If no non-overlapping position found, use grid fallback
    return null;
  };

  // Generate positions using grid fallback if collision detection fails
  const generateGridPosition = (index, bubbleSize, totalBubbles) => {
    const padding = 20;
    const cols = Math.ceil(Math.sqrt(totalBubbles));
    const rows = Math.ceil(totalBubbles / cols);
    
    const availableWidth = screenWidth - padding * 2;
    const availableHeight = screenHeight - 200 - padding * 2;
    
    const cellWidth = availableWidth / cols;
    const cellHeight = availableHeight / rows;
    
    const col = index % cols;
    const row = Math.floor(index / cols);
    
    const centerX = col * cellWidth + cellWidth / 2;
    const centerY = row * cellHeight + cellHeight / 2;
    
    return {
      x: Math.max(padding, Math.min(centerX - bubbleSize / 2, screenWidth - bubbleSize - padding)),
      y: Math.max(padding, Math.min(centerY - bubbleSize / 2, screenHeight - 200 - bubbleSize - padding)),
    };
  };

  // Generate random positions for bubbles with collision detection
  const generateBubblePositions = () => {
    if (currentCategories.length === 0) return;
    
    const maxAmount = Math.max(...currentCategories.map(cat => cat.amount));
    const minBubbleSize = 40;
    const maxBubbleSize = 120;
    const placedBubbles = [];
    
    const newBubbles = currentCategories.map((category, index) => {
      // Calculate bubble size based on amount (more money = bigger bubble)
      const sizeRatio = category.amount / maxAmount;
      const bubbleSize = minBubbleSize + (sizeRatio * (maxBubbleSize - minBubbleSize));
      
      // Get color and icon from SlotManager using real slot numbers
      const categoryColor = category.colorSlot !== null && category.colorSlot !== undefined ? 
        SlotManager.colorConfig[category.colorSlot] || '#64748b' : '#64748b';
      const categoryIconId = category.iconSlot !== null && category.iconSlot !== undefined ?
        SlotManager.getIconIdForSlot(category.iconSlot) : null;
      
      const baseBubble = {
        ...category,
        size: bubbleSize,
        color: categoryColor,
        iconId: categoryIconId,
        scale: new Animated.Value(0), // For animation
      };
      
      // Try to find non-overlapping position
      const position = findNonOverlappingPosition(baseBubble, placedBubbles);
      
      let finalPosition;
      if (position) {
        // Found non-overlapping position
        finalPosition = position;
        console.log(`🫧 "${category.name}": collision-free ✅`);
      } else {
        // Fallback to grid positioning
        finalPosition = generateGridPosition(index, bubbleSize, currentCategories.length);
        console.log(`🫧 "${category.name}": grid fallback 📐`);
      }
      
      const finalBubble = {
        ...baseBubble,
        x: finalPosition.x,
        y: finalPosition.y,
      };
      
      placedBubbles.push(finalBubble);
      return finalBubble;
    });
    
    setBubbles(newBubbles);
    
    // Animate bubbles in
    newBubbles.forEach((bubble, index) => {
      Animated.spring(bubble.scale, {
        toValue: 1,
        delay: index * 100,
        useNativeDriver: true,
        tension: 100,
        friction: 8,
      }).start();
    });
  };

  useEffect(() => {
    generateBubblePositions();
  }, [currentCategories, slotRefreshTrigger]);

  // Regenerate positions when time period or slots change
  useEffect(() => {
    if (bubbles.length > 0) {
      generateBubblePositions();
    }
  }, [timePeriod, slotRefreshTrigger]);

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('hu-HU', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const Bubble = ({ bubble }) => (
    <Animated.View
      style={[
        styles.bubble,
        {
          width: bubble.size,
          height: bubble.size,
          backgroundColor: bubble.color,
          left: bubble.x,
          top: bubble.y,
          transform: [{ scale: bubble.scale }],
        },
      ]}
    >
      <TouchableOpacity
        style={styles.bubbleContent}
        onPress={() => console.log('Bubble pressed:', bubble.name)}
        activeOpacity={0.8}
      >
        {bubble.iconId ? (
          HardcodedIcons.getIcon(bubble.iconId, { 
            size: bubble.size * 0.3, 
            color: theme.colors.white,
            style: styles.bubbleIcon,
          })
        ) : (
          <Ionicons 
            name="help" 
            size={bubble.size * 0.3} 
            color={theme.colors.white} 
            style={styles.bubbleIcon}
          />
        )}
        <Text style={[styles.bubbleName, { fontSize: bubble.size * 0.12 }]}>
          {bubble.name}
        </Text>
        <Text style={[styles.bubbleAmount, { fontSize: bubble.size * 0.1 }]}>
          {formatCurrency(bubble.amount)} Ft
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );

  return (
    <View style={styles.container}>
      {/* Bubbles */}
      {bubbles.map((bubble) => (
        <Bubble key={bubble.id} bubble={bubble} />
      ))}
      
      {/* Regenerate button */}
      <TouchableOpacity 
        style={styles.regenerateButton}
        onPress={generateBubblePositions}
      >
        <Ionicons name="refresh" size={24} color={theme.colors.white} />
        <Text style={styles.regenerateText}>Újrapozícionálás</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.gray100,
    position: 'relative',
  },
  
  bubble: {
    position: 'absolute',
    borderRadius: 1000, // Make it perfectly round
    justifyContent: 'center',
    alignItems: 'center',
    // Shadow for depth
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  
  bubbleContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 8,
  },
  
  bubbleIcon: {
    marginBottom: 4,
  },
  
  bubbleName: {
    color: theme.colors.white,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 2,
  },
  
  bubbleAmount: {
    color: theme.colors.white,
    fontWeight: '400',
    textAlign: 'center',
    opacity: 0.9,
  },
  
  regenerateButton: {
    position: 'absolute',
    bottom: 30,
    right: 20,
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 25,
    gap: 8,
    // Shadow
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 3,
  },
  
  regenerateText: {
    color: theme.colors.white,
    fontSize: 14,
    fontWeight: '600',
  },
});