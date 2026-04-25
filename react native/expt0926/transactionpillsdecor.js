import React, { useState, useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * TransactionPillsDecor Component
 * 
 * Creates animated turquoise icons that appear around the active turquoise transaction button.
 * Based on the magnet card algorithm from ButtonDecorAnimation.
 * 
 * Features:
 * - Only appears on the currently active turquoise transaction button (income/expense)
 * - Icons can extend beyond the button but remain clipped outside the blue button area
 * - Smaller, more subtle animation for transaction pills
 */
export const TransactionPillsDecor = ({ 
  buttonX = 160, // Center X position of the active turquoise button
  buttonY = 120, // Center Y position of the active turquoise button
  buttonWidth = 100, // Width of the transaction button for clipping
  buttonHeight = 40, // Height of the transaction button for clipping
  isActive = false, // External trigger for animation
  isTurquoise = false // Only show when button is turquoise colored
}) => {
  const [activeIcons, setActiveIcons] = useState([]);
  const animationId = useRef(0);

  // Smaller set of icons suitable for transaction buttons
  const transactionIcons = [
    'sparkles-outline',
    'star-outline', 
    'diamond-outline',
    'flash-outline',
    'sunny-outline'
  ];

  const triggerAnimation = () => {
    // Only trigger if the button is turquoise
    if (!isTurquoise) return;
    
    console.log('💎 TransactionPillsDecor: triggerAnimation called for turquoise button');
    // Generate fewer icons for smaller buttons
    const numIcons = Math.floor(Math.random() * 2) + 3; // 3-4 icons
    const newIcons = [];

    for (let i = 0; i < numIcons; i++) {
      const id = animationId.current++;
      
      // Position icons around the button edges, can extend beyond
      const angle = (Math.PI * 2 * i) / numIcons + (Math.random() - 0.5) * 0.5;
      const radius = Math.random() * 15 + 25; // 25-40px from button center
      
      const startX = buttonX + Math.cos(angle) * radius;
      const startY = buttonY + Math.sin(angle) * radius;
      
      // Create animated values
      const translateX = new Animated.Value(startX);
      const translateY = new Animated.Value(startY);
      const scale = new Animated.Value(0);
      const opacity = new Animated.Value(0);
      const rotation = new Animated.Value(0);
      
      const icon = {
        id,
        name: transactionIcons[Math.floor(Math.random() * transactionIcons.length)],
        translateX,
        translateY,
        scale,
        opacity,
        rotation,
        startX: startX,
        startY: startY
      };
      
      newIcons.push(icon);
      
      // Start the animation sequence
      Animated.sequence([
        // Appear animation
        Animated.parallel([
          Animated.spring(scale, {
            toValue: 0.8, // Smaller scale for transaction buttons
            tension: 150,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.4, // Slightly more visible than stage1 
            duration: 200,
            useNativeDriver: true,
          })
        ]),
        
        // Hold and subtle rotation
        Animated.timing(rotation, {
          toValue: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 180), // Smaller rotation
          duration: 800, // Faster animation
          useNativeDriver: true,
        }),
        
        // Fade out
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }),
          Animated.spring(scale, {
            toValue: 0,
            tension: 100,
            friction: 8,
            useNativeDriver: true,
          })
        ])
      ]).start(() => {
        // Remove icon after animation
        setActiveIcons(prev => prev.filter(ic => ic.id !== id));
      });
      
      // Start gentle floating motion
      startFloatingMotion(icon);
    }
    
    setActiveIcons(prev => [...prev, ...newIcons]);
  };

  const startFloatingMotion = (icon) => {
    // Get current position
    const currentX = icon.translateX._value;
    const currentY = icon.translateY._value;
    
    // Gentle floating motion
    const floatDistance = 30; // Small floating movement
    const horizontalDrift = (Math.random() - 0.5) * 20; // Gentle drift
    
    // Animate X and Y separately
    Animated.parallel([
      Animated.timing(icon.translateX, {
        toValue: currentX + horizontalDrift,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(icon.translateY, {
        toValue: currentY + floatDistance,
        duration: 800,
        useNativeDriver: true,
      })
    ]).start();
  };

  // Trigger animation when isActive changes to true and button is turquoise
  useEffect(() => {
    if (isActive && isTurquoise) {
      triggerAnimation();
    }
  }, [isActive, isTurquoise]);

  // Don't render anything if button is not turquoise
  if (!isTurquoise) {
    return null;
  }

  return (
    <View 
      style={{ 
        position: 'absolute', 
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        pointerEvents: 'none',
        zIndex: 999, // Above everything to cover transaction pills
      }}
    >
      {activeIcons.map((icon) => (
        <Animated.View
          key={icon.id}
          style={[
            {
              position: 'absolute',
              width: 20, // Smaller icons for transaction buttons
              height: 20,
              pointerEvents: 'none',
              // No need to adjust for container position since we cover full screen
            },
            {
              transform: [
                { translateX: icon.translateX },
                { translateY: icon.translateY },
                { translateX: -10 }, // Center the icon (20px / 2)
                { translateY: -10 },
                { scale: icon.scale },
                { rotate: icon.rotation.interpolate({
                  inputRange: [0, 360],
                  outputRange: ['0deg', '360deg']
                })}
              ],
              opacity: icon.opacity,
            }
          ]}
        >
          <Ionicons
            name={icon.name}
            size={20}
            color="#06b6d4" // Turquoise color
            style={{}}
          />
        </Animated.View>
      ))}
    </View>
  );
};

export default TransactionPillsDecor;

/**
 * Usage Example:
 * 
 * // In your transaction button component
 * const [animationTrigger, setAnimationTrigger] = useState(false);
 * 
 * <TouchableOpacity 
 *   style={{ backgroundColor: isTurquoise ? '#06b6d4' : '#64748b' }}
 *   onPress={() => {
 *     if (isTurquoise) {
 *       setAnimationTrigger(!animationTrigger);
 *     }
 *   }}
 * >
 *   <Text>Transaction Button</Text>
 *   
 *   <TransactionPillsDecor
 *     buttonX={buttonPosition.x}
 *     buttonY={buttonPosition.y}
 *     buttonWidth={100}
 *     buttonHeight={40}
 *     isActive={animationTrigger}
 *     isTurquoise={isTurquoise}
 *   />
 * </TouchableOpacity>
 */