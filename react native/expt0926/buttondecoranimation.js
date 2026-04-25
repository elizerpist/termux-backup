import React, { useState, useEffect, useRef } from 'react';
import { View, Text, Animated, PanResponder } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * ButtonDecorAnimation Component
 * 
 * Creates animated turquoise icons that appear randomly around a button
 * when stage1 swipe down is detected on the arrow icon.
 * 
 * Features:
 * - Detects swipe down gesture on arrow icon
 * - Spawns random turquoise icons around button in circular pattern
 * - Icons move in random circular motions
 * - Icons fade out after animation completes
 */
export const ButtonDecorAnimation = ({ 
  buttonX = 160, // Center X position of the button
  buttonY = 120, // Center Y position of the button
  isActive = false, // External trigger for animation
  onSwipeDown = null // Callback when swipe down detected
}) => {
  const [activeIcons, setActiveIcons] = useState([]);
  const animationId = useRef(0);

  // Available turquoise-themed icons
  const turquoiseIcons = [
    'sparkles-outline',
    'star-outline', 
    'heart-outline',
    'diamond-outline',
    'flash-outline',
    'leaf-outline',
    'flower-outline',
    'sunny-outline'
  ];

  const triggerAnimation = () => {
    console.log('🎆 ButtonDecorAnimation: triggerAnimation called');
    // Generate 6-8 random icons around the button
    const numIcons = Math.floor(Math.random() * 3) + 6; // 6-8 icons
    console.log(`🎆 ButtonDecorAnimation: Creating ${numIcons} icons at position (${buttonX}, ${buttonY})`);
    const newIcons = [];

    for (let i = 0; i < numIcons; i++) {
      const id = animationId.current++;
      
      // Position icons in a horizontal row with 30px spacing
      const totalWidth = (numIcons - 1) * 75; // 45px icon + 30px spacing = 75px per icon, minus last spacing
      const startRowX = buttonX - (totalWidth / 2); // Center the row around buttonX
      const startX = startRowX + (i * 75); // 75px spacing (45px icon + 30px gap)
      const startY = buttonY; // Position at the button level (20px lower)
      
      // Create animated values
      const translateX = new Animated.Value(startX);
      const translateY = new Animated.Value(startY);
      const scale = new Animated.Value(0);
      const opacity = new Animated.Value(0);
      const rotation = new Animated.Value(0);
      
      const icon = {
        id,
        name: turquoiseIcons[Math.floor(Math.random() * turquoiseIcons.length)],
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
            toValue: 1,
            tension: 150,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.3,
            duration: 300,
            useNativeDriver: true,
          })
        ]),
        
        // Random rolling rotation while falling
        Animated.timing(rotation, {
          toValue: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 720), // Random 1-3 rotations in random direction
          duration: 1000,
          useNativeDriver: true,
        }),
        
        // Fade out
        Animated.parallel([
          Animated.timing(opacity, {
            toValue: 0,
            duration: 500,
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
      
      // Start falling motion
      startFallingMotion(icon);
    }
    
    setActiveIcons(prev => [...prev, ...newIcons]);
  };

  const startFallingMotion = (icon) => {
    // Get current position
    const currentX = icon.translateX._value;
    const currentY = icon.translateY._value;
    
    // Animate falling downward with slight horizontal drift
    const fallDistance = 250; // How far down they fall (20px more)
    const horizontalDrift = (Math.random() - 0.5) * 50; // Random left/right drift
    
    // Animate X and Y separately
    Animated.parallel([
      Animated.timing(icon.translateX, {
        toValue: currentX + horizontalDrift,
        duration: 1000,
        useNativeDriver: true,
      }),
      Animated.timing(icon.translateY, {
        toValue: currentY + fallDistance,
        duration: 1000,
        useNativeDriver: true,
      })
    ]).start();
  };


  // Trigger animation when isActive changes to true
  useEffect(() => {
    if (isActive) {
      triggerAnimation();
    }
  }, [isActive]);

  // Swipe down gesture recognizer
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Only respond to significant vertical movement
      return Math.abs(gestureState.dy) > 10;
    },
    
    onPanResponderMove: (evt, gestureState) => {
      // Detect swipe down (positive dy, minimum distance)
      if (gestureState.dy > 30 && Math.abs(gestureState.dx) < 50) {
        triggerAnimation();
        if (onSwipeDown) onSwipeDown();
      }
    },
    
    onPanResponderRelease: () => {
      // Reset or handle release if needed
    }
  });

  console.log(`🎆 ButtonDecorAnimation: Rendering with ${activeIcons.length} active icons`);
  
  return (
    <View 
      style={{ 
        position: 'absolute', 
        top: 0, 
        left: 0, 
        right: 0, 
        bottom: 0, 
        pointerEvents: 'box-none',
        zIndex: 999, // Ensure it's above everything
        backgroundColor: 'transparent'
      }}
      {...panResponder.panHandlers}
    >
      
      {activeIcons.map((icon) => (
        <Animated.View
          key={icon.id}
          style={[
            {
              position: 'absolute',
              width: 50,
              height: 50,
              pointerEvents: 'none',
              zIndex: 9999, // Above most other elements
            },
            {
              transform: [
                { translateX: icon.translateX },
                { translateY: icon.translateY },
                { translateX: -25 }, // Center the icon (50px / 2)
                { translateY: -25 },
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
            size={50}
            color="#06b6d4" // Turquoise color
            style={{}}
          />
        </Animated.View>
      ))}
    </View>
  );
};

export default ButtonDecorAnimation;

/**
 * Usage Example:
 * 
 * <View style={{ flex: 1 }}>
 *   // Your button here
 *   <TouchableOpacity style={{ position: 'absolute', left: 145, top: 105 }}>
 *     <Ionicons name="chevron-down" size={30} />
 *   </TouchableOpacity>
 *   
 *   // Animation overlay
 *   <ButtonDecorAnimation
 *     buttonX={160}
 *     buttonY={120}
 *     isActive={triggerAnimation}
 *     onSwipeDown={() => console.log('Swipe down detected!')}
 *   />
 * </View>
 */