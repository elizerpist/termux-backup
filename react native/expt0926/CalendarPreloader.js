import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MonthCard } from './monthcard';

/**
 * CalendarPreloader Component
 * 
 * Preloads and caches all calendar views in the background during app startup.
 * Shows a loading bar indicating progress to the user.
 * Caches rendered components for instant access when user opens calendar.
 */
export const CalendarPreloader = ({ 
  transactions = [], 
  categories = [], 
  onComplete,
  visible = false 
}) => {
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadingStage, setLoadingStage] = useState('Inicializálás...');
  const [isComplete, setIsComplete] = useState(false);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const fadeAnimation = useRef(new Animated.Value(1)).current;
  
  // Cache for preloaded calendar components
  const calendarCache = useRef({
    normal: {},
    summary: {},
    heatmap: {},
    category: {}
  });

  // Generate month data for the current year and previous/next years
  const generateMonthsToPreload = () => {
    const currentYear = new Date().getFullYear();
    const monthsToPreload = [];
    
    // Preload current year and ±1 year (3 years total)
    for (let year = currentYear - 1; year <= currentYear + 1; year++) {
      for (let month = 0; month < 12; month++) {
        monthsToPreload.push({ year, month });
      }
    }
    
    return monthsToPreload;
  };

  const preloadCalendarViews = useCallback(async () => {
    const monthsToPreload = generateMonthsToPreload();
    const viewModes = ['normal', 'summary', 'heatmap', 'category'];
    const totalItems = monthsToPreload.length * viewModes.length;
    let processedItems = 0;

    console.log('📅 Starting calendar preloader - total items:', totalItems);

    for (const viewMode of viewModes) {
      setLoadingStage(`${viewMode.charAt(0).toUpperCase() + viewMode.slice(1)} nézet betöltése...`);
      
      for (const { year, month } of monthsToPreload) {
        // Simulate component creation and caching
        const cacheKey = `${year}-${month}`;
        
        // Cache component props for instant rendering later
        calendarCache.current[viewMode][cacheKey] = {
          year,
          month,
          transactions,
          categories,
          viewMode,
          // Pre-calculate common values to avoid runtime calculations
          monthStats: calculateMonthStats(transactions, year, month),
          isPreloaded: true,
          cacheTimestamp: Date.now()
        };

        processedItems++;
        const progress = (processedItems / totalItems) * 100;
        
        setLoadingProgress(progress);
        
        // Animate progress bar
        Animated.timing(progressAnimation, {
          toValue: progress / 100,
          duration: 50,
          useNativeDriver: false,
        }).start();

        // Small delay to prevent blocking the UI
        await new Promise(resolve => setTimeout(resolve, 2));
      }
    }

    // Finalization
    setLoadingStage('Befejezés...');
    await new Promise(resolve => setTimeout(resolve, 200));
    
    setIsComplete(true);
    console.log('📅 Calendar preloader completed - cached items:', Object.keys(calendarCache.current).length);
    
    // Fade out after completion
    Animated.timing(fadeAnimation, {
      toValue: 0,
      duration: 500,
      useNativeDriver: true,
    }).start(() => {
      if (onComplete) {
        onComplete(calendarCache.current);
      }
    });
  }, []);

  // Calculate month statistics for caching
  const calculateMonthStats = (transactions, year, month) => {
    let count = 0;
    let expense = 0;
    let income = 0;
    let dailyExpenses = {};
    
    transactions.forEach(t => {
      const tDate = new Date(t.date || t.datetime);
      if (tDate.getFullYear() === year && tDate.getMonth() === month) {
        count++;
        const amount = t.amount || 0;
        if (amount < 0) {
          expense += Math.abs(amount);
          
          // For daily expense tracking (used in heatmap/threshold modes)
          const dateKey = `${tDate.getDate()}`;
          dailyExpenses[dateKey] = (dailyExpenses[dateKey] || 0) + Math.abs(amount);
        } else {
          income += amount;
        }
      }
    });
    
    return { count, expense, income, dailyExpenses };
  };

  useEffect(() => {
    if (visible && !isComplete) {
      // Start preloading when component becomes visible with a small delay
      // to avoid useInsertionEffect scheduling conflicts
      const timer = setTimeout(() => {
        preloadCalendarViews();
      }, 0);
      
      return () => clearTimeout(timer);
    }
  }, [visible, isComplete, preloadCalendarViews]); // Stable callback now prevents warnings

  // Get cached data for external use
  const getCachedData = (viewMode, year, month) => {
    const cacheKey = `${year}-${month}`;
    return calendarCache.current[viewMode]?.[cacheKey] || null;
  };

  // Export cache access function
  CalendarPreloader.getCachedData = getCachedData;

  if (!visible || isComplete) {
    return null;
  }

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnimation }]}>
      <View style={styles.loadingCard}>
        <Text style={styles.title}>Naptár betöltése</Text>
        <Text style={styles.stage}>{loadingStage}</Text>
        
        {/* Progress Bar */}
        <View style={styles.progressContainer}>
          <View style={styles.progressTrack}>
            <Animated.View 
              style={[
                styles.progressFill,
                {
                  width: progressAnimation.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                }
              ]}
            >
              <LinearGradient
                colors={['#06b6d4', '#0891b2']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.progressGradient}
              />
            </Animated.View>
          </View>
          <Text style={styles.progressText}>
            {Math.round(loadingProgress)}%
          </Text>
        </View>
        
        <Text style={styles.description}>
          Az összes naptár nézet előkészítése folyamatban...
        </Text>
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  
  loadingCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 30,
    marginHorizontal: 40,
    alignItems: 'center',
    minWidth: 280,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1e293b',
    marginBottom: 8,
    textAlign: 'center',
  },
  
  stage: {
    fontSize: 14,
    fontWeight: '500',
    color: '#64748b',
    marginBottom: 20,
    textAlign: 'center',
  },
  
  progressContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 15,
  },
  
  progressTrack: {
    width: '100%',
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  
  progressGradient: {
    flex: 1,
    borderRadius: 4,
  },
  
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#06b6d4',
  },
  
  description: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 16,
  },
});

export default CalendarPreloader;

/**
 * Usage Example in App.js:
 * 
 * import { CalendarPreloader } from './CalendarPreloader';
 * 
 * const [showCalendarPreloader, setShowCalendarPreloader] = useState(true);
 * const [calendarCache, setCalendarCache] = useState(null);
 * 
 * <CalendarPreloader
 *   transactions={transactions}
 *   categories={categories}
 *   visible={showCalendarPreloader}
 *   onComplete={(cache) => {
 *     setCalendarCache(cache);
 *     setShowCalendarPreloader(false);
 *   }}
 * />
 */