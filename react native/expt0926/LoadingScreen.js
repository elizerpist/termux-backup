import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width: screenWidth } = Dimensions.get('window');

const LoadingScreen = ({ onLoadingComplete, isRealMode = false, onProgressUpdate = null }) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(0);
  const [statusText, setStatusText] = useState('Initializing...');
  
  // Animation values
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const pulseAnimation = useRef(new Animated.Value(1)).current;
  const fadeAnimation = useRef(new Animated.Value(0)).current;

  // Loading steps with descriptions
  const loadingSteps = [
    { id: 0, text: 'Initializing app...', weight: 5 },
    { id: 1, text: 'Loading backend connection...', weight: 10 },
    { id: 2, text: 'Prerendering transaction logs...', weight: 15 },
    { id: 3, text: 'Loading categories and icons...', weight: 15 },
    { id: 4, text: 'Prerendering calendar views...', weight: 20 },
    { id: 5, text: 'Loading notifications...', weight: 10 },
    { id: 6, text: 'Prerendering options menus...', weight: 10 },
    { id: 7, text: 'Loading budget data...', weight: 10 },
    { id: 8, text: 'Finalizing components...', weight: 5 },
  ];

  // Method to update progress from external source (real mode)
  const updateProgress = (step, progressValue, message) => {
    setCurrentStep(step - 1); // Convert to 0-based index
    setProgress(progressValue);
    setStatusText(message);
    
    // Call external progress update callback if provided
    if (onProgressUpdate) {
      onProgressUpdate({ step, progress: progressValue, message });
    }
    
    // Complete loading when progress reaches 100%
    if (progressValue >= 100) {
      setTimeout(() => {
        setStatusText('Ready!');
        setTimeout(() => {
          Animated.timing(fadeAnimation, {
            toValue: 0,
            duration: 500,
            useNativeDriver: true,
          }).start(() => {
            onLoadingComplete();
          });
        }, 800);
      }, 200);
    }
  };

  // Expose updateProgress method for external use
  LoadingScreen.updateProgress = updateProgress;

  useEffect(() => {
    // Start fade in animation
    Animated.timing(fadeAnimation, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    }).start();

    // Start pulse animation
    const startPulse = () => {
      Animated.sequence([
        Animated.timing(pulseAnimation, {
          toValue: 1.2,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnimation, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]).start(() => startPulse());
    };
    startPulse();

    // Simulate loading process only if not in real mode
    if (!isRealMode) {
      simulateLoading();
    }
  }, []);

  useEffect(() => {
    // Update progress bar animation
    Animated.timing(progressAnimation, {
      toValue: progress,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [progress]);

  const simulateLoading = async () => {
    let totalProgress = 0;
    
    for (let i = 0; i < loadingSteps.length; i++) {
      const step = loadingSteps[i];
      setCurrentStep(i);
      setStatusText(step.text);
      
      // Simulate loading time based on step weight
      const loadingTime = step.weight * 100; // milliseconds
      
      // Gradual progress within each step
      const stepStartProgress = totalProgress;
      const stepEndProgress = totalProgress + step.weight;
      
      for (let j = 0; j <= 10; j++) {
        const stepProgress = stepStartProgress + (stepEndProgress - stepStartProgress) * (j / 10);
        setProgress(stepProgress);
        await new Promise(resolve => setTimeout(resolve, loadingTime / 10));
      }
      
      totalProgress += step.weight;
    }

    // Loading complete
    setStatusText('Ready!');
    setProgress(100);
    
    // Wait a moment then fade out and call completion
    setTimeout(() => {
      Animated.timing(fadeAnimation, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }).start(() => {
        onLoadingComplete();
      });
    }, 800);
  };

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnimation }]}>
      {/* Background */}
      <View style={styles.background} />
      
      {/* Logo/Icon */}
      <Animated.View style={[styles.logoContainer, { transform: [{ scale: pulseAnimation }] }]}>
        <View style={styles.logoCircle}>
          <Ionicons name="wallet-outline" size={60} color="#ffffff" />
        </View>
      </Animated.View>
      
      {/* App Title */}
      <Text style={styles.title}>Expense Tracker</Text>
      <Text style={styles.subtitle}>Preparing your data...</Text>
      
      {/* Progress Bar Container */}
      <View style={styles.progressContainer}>
        <View style={styles.progressBarBackground}>
          <Animated.View
            style={[
              styles.progressBarFill,
              {
                width: progressAnimation.interpolate({
                  inputRange: [0, 100],
                  outputRange: ['0%', '100%'],
                  extrapolate: 'clamp',
                }),
              },
            ]}
          />
        </View>
        
        {/* Progress Percentage */}
        <Text style={styles.progressText}>{Math.round(progress)}%</Text>
      </View>
      
      {/* Status Text */}
      <Text style={styles.statusText}>{statusText}</Text>
      
      {/* Loading Steps Indicator */}
      <View style={styles.stepsContainer}>
        {loadingSteps.map((step, index) => (
          <View
            key={step.id}
            style={[
              styles.stepDot,
              {
                backgroundColor: index <= currentStep ? '#06b6d4' : 'rgba(255, 255, 255, 0.3)',
                transform: [{ scale: index === currentStep ? 1.2 : 1 }],
              },
            ]}
          />
        ))}
      </View>
      
      {/* Current Step Details */}
      <View style={styles.currentStepContainer}>
        <Text style={styles.currentStepText}>
          Step {currentStep + 1} of {loadingSteps.length}
        </Text>
        <Text style={styles.currentStepDescription}>
          {loadingSteps[currentStep]?.text || 'Loading...'}
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0f172a', // Dark slate background
    padding: 20,
  },
  
  background: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0f172a',
  },
  
  logoContainer: {
    marginBottom: 30,
  },
  
  logoCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#06b6d4', // Turquoise
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
  },
  
  subtitle: {
    fontSize: 16,
    color: '#94a3b8', // Light gray
    marginBottom: 40,
    textAlign: 'center',
  },
  
  progressContainer: {
    width: screenWidth - 80,
    alignItems: 'center',
    marginBottom: 20,
  },
  
  progressBarBackground: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 10,
  },
  
  progressBarFill: {
    height: '100%',
    backgroundColor: '#06b6d4',
    borderRadius: 4,
    shadowColor: '#06b6d4',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 4,
  },
  
  progressText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#06b6d4',
  },
  
  statusText: {
    fontSize: 14,
    color: '#cbd5e1', // Light gray
    textAlign: 'center',
    marginBottom: 30,
    minHeight: 20,
  },
  
  stepsContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 30,
    flexWrap: 'wrap',
  },
  
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
    marginVertical: 2,
  },
  
  currentStepContainer: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  
  currentStepText: {
    fontSize: 12,
    color: '#64748b', // Medium gray
    marginBottom: 4,
    textAlign: 'center',
  },
  
  currentStepDescription: {
    fontSize: 14,
    color: '#94a3b8', // Light gray
    textAlign: 'center',
    fontStyle: 'italic',
  },
});

export default LoadingScreen;