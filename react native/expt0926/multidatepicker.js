import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Animated,
  StyleSheet,
  Dimensions,
  Alert,
  PanResponder,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons'; // Using expo-vector-icons instead
import { DatePickerMenu } from './datepickermenu';

const { width: screenWidth } = Dimensions.get('window');

const SwipeDateButton = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [isDragging, setIsDragging] = useState(false);
  const [hasMoved, setHasMoved] = useState(false);
  const [previewSteps, setPreviewSteps] = useState(0);
  const [mode, setMode] = useState('switch'); // 'switch' or 'write'
  const [inputValue, setInputValue] = useState('20250908');
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const inputRef = useRef(null);
  
  // Animated values
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(1)).current;

  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}.${month}.${day}`;
  };

  console.log('🔄 SwipeDateButton rendering! Current date:', formatDate(currentDate), 'Mode:', mode);

  const formatDateAsNumber = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}${month}${day}`;
  };

  const parseNumberToDate = (numberStr) => {
    if (numberStr.length === 8) {
      const year = parseInt(numberStr.substring(0, 4));
      const month = parseInt(numberStr.substring(4, 6)) - 1;
      const day = parseInt(numberStr.substring(6, 8));
      const date = new Date(year, month, day);
      if (!isNaN(date.getTime())) {
        return date;
      }
    }
    return null;
  };

  const getPreviewDate = () => {
    const previewDate = new Date(currentDate);
    previewDate.setDate(previewDate.getDate() + previewSteps);
    return previewDate;
  };

  const changeDate = (days) => {
    setCurrentDate(prevDate => {
      const newDate = new Date(prevDate);
      newDate.setDate(newDate.getDate() + days);
      const newNumberValue = formatDateAsNumber(newDate);
      setInputValue(newNumberValue);
      return newDate;
    });
  };

  const animateButton = (pressed) => {
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: pressed ? 0.95 : 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: pressed ? 0.8 : 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  // Simple PanResponder: swipe up = +1 day, swipe down = -1 day
  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true, // Capture immediately
    onMoveShouldSetPanResponder: (evt, gestureState) => {
      // Always respond to any movement
      return true;
    },
    onMoveShouldSetPanResponderCapture: (evt, gestureState) => {
      // Capture gesture immediately on any movement
      return Math.abs(gestureState.dy) > 0 || Math.abs(gestureState.dx) > 0;
    },
    onPanResponderTerminationRequest: () => false, // Don't allow termination

    onPanResponderGrant: (evt, gestureState) => {
      setHasMoved(false);
      animateButton(true);
      console.log('👆 Touch started for swipe');
    },

    onPanResponderMove: (evt, gestureState) => {
      const { dy, vy } = gestureState; // vy is velocity in Y direction
      
      // Make swipe UP more sensitive than swipe DOWN
      const upThreshold = 0.5;    // Ultra sensitive for up
      const downThreshold = 2;     // Normal sensitivity for down
      const upVelocity = -0.01;    // Very low velocity threshold for up
      const downVelocity = 0.08;   // Higher velocity threshold for down
      
      if (!hasMoved) {
        // Check for swipe UP (negative dy means moving up) - ULTRA SENSITIVE
        if (dy < -upThreshold || vy < upVelocity) {
          setHasMoved(true);
          changeDate(1); // Swipe UP = next day (+1)
          console.log('📅 Swipe UP: +1 day (dy:', dy, 'vy:', vy, ')');
        } 
        // Check for swipe DOWN (positive dy means moving down) - LESS SENSITIVE
        else if (dy > downThreshold || vy > downVelocity) {
          setHasMoved(true);
          changeDate(-1); // Swipe DOWN = previous day (-1)
          console.log('📅 Swipe DOWN: -1 day (dy:', dy, 'vy:', vy, ')');
        }
      }
    },

    onPanResponderRelease: (evt, gestureState) => {
      // Reset state
      setHasMoved(false);
      animateButton(false);
      console.log('👆 Touch ended');
    },
  });

  const handleCalendarPress = () => {
    setDatePickerVisible(true);
    console.log('📅 Calendar icon pressed - opening date picker');
  };

  const handleInputChange = (value) => {
    const numericValue = value.replace(/\D/g, ''); // Only numbers
    if (numericValue.length <= 8) {
      setInputValue(numericValue);
      
      // Try to parse and update date if valid
      const parsedDate = parseNumberToDate(numericValue);
      if (parsedDate) {
        setCurrentDate(parsedDate);
      }
    }
  };

  const handleInputSubmit = () => {
    // Validate and set final date
    const parsedDate = parseNumberToDate(inputValue);
    if (parsedDate) {
      setCurrentDate(parsedDate);
    } else {
      // Reset to current date if invalid
      setInputValue(formatDateAsNumber(currentDate));
    }
    setMode('switch');
  };

  const handleInputBlur = () => {
    handleInputSubmit();
  };

  const handleDatePickerClose = () => {
    setDatePickerVisible(false);
  };

  const handleDateChange = (year, month, day) => {
    const newDate = new Date(year, month, day);
    setCurrentDate(newDate);
    const newNumberValue = formatDateAsNumber(newDate);
    setInputValue(newNumberValue);
    console.log('Date picker date changed to:', formatDate(newDate));
  };

  const getDateTextColor = () => {
    if (isDragging && previewSteps !== 0) {
      return previewSteps > 0 ? '#86efac' : '#fca5a5'; // green-300 : red-300
    }
    return '#ffffff';
  };

  const getStepTextColor = () => {
    return previewSteps > 0 ? '#bbf7d0' : '#fecaca'; // green-200 : red-200
  };

  // Initialize inputValue on mount
  React.useEffect(() => {
    setInputValue(formatDateAsNumber(currentDate));
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Smart Dátum Gomb</Text>
        <Text style={styles.subtitle}>
          Tap = írható mód | Swipe = dátum váltás | Naptár = picker
        </Text>
      </View>

      <Animated.View
        style={[
          styles.button,
          {
            transform: [{ scale: scaleAnim }],
            opacity: opacityAnim,
            backgroundColor: isDragging ? '#6b7280' : '#9ca3af', // gray-500 : gray-400
          },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Left side - Interactive area */}
        <TouchableOpacity 
          style={styles.leftSide}
          onPress={() => {
            if (mode === 'switch') {
              console.log('📝 Tap detected - switching to write mode');
              setMode('write');
              setTimeout(() => {
                if (inputRef.current) {
                  inputRef.current.focus();
                }
              }, 100);
            }
          }}
          activeOpacity={0.8}
        >
          {mode === 'write' ? (
            <TextInput
              ref={inputRef}
              style={styles.input}
              value={inputValue}
              onChangeText={handleInputChange}
              onSubmitEditing={handleInputSubmit}
              onBlur={handleInputBlur}
              placeholder="YYYYMMDD"
              placeholderTextColor="#d1d5db"
              maxLength={8}
              keyboardType="numeric"
              autoFocus={true}
            />
          ) : (
            <View style={styles.dateContainer}>
              <Text style={[styles.dateText, { color: getDateTextColor() }]}>
                {isDragging && previewSteps !== 0 
                  ? formatDate(getPreviewDate()) 
                  : formatDate(currentDate)
                }
              </Text>
              
              {isDragging && previewSteps !== 0 && (
                <Text style={[styles.stepText, { color: getStepTextColor() }]}>
                  {previewSteps > 0 ? `+${previewSteps}` : previewSteps}
                </Text>
              )}
            </View>
          )}
        </TouchableOpacity>

        {/* Divider */}
        <View style={styles.divider} />

        {/* Right side - Calendar button */}
        <TouchableOpacity
          style={styles.calendarButton}
          onPress={handleCalendarPress}
          activeOpacity={0.7}
        >
          <Ionicons name="calendar-outline" size={16} color="#64748b" />
        </TouchableOpacity>
      </Animated.View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={[styles.controlButton, styles.prevButton, mode === 'write' && styles.disabledButton]}
          onPress={() => changeDate(-1)}
          disabled={mode === 'write'}
          activeOpacity={0.7}
        >
          <Text style={styles.controlButtonText}>← -1</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.controlButton, styles.todayButton]}
          onPress={() => {
            const today = new Date();
            setCurrentDate(today);
            setInputValue(formatDateAsNumber(today));
          }}
          activeOpacity={0.7}
        >
          <Text style={styles.controlButtonText}>📅 Ma</Text>
        </TouchableOpacity>
        
        <TouchableOpacity
          style={[styles.controlButton, styles.nextButton, mode === 'write' && styles.disabledButton]}
          onPress={() => changeDate(1)}
          disabled={mode === 'write'}
          activeOpacity={0.7}
        >
          <Text style={styles.controlButtonText}>+1 →</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.info}>
        <Text style={styles.infoTitle}>
          <Text style={styles.bold}>Aktuális mód:</Text>{' '}
          {mode === 'switch' ? 'Dátum váltás' : 'Írás (YYYYMMDD)'}
        </Text>
        <Text style={styles.infoText}>💡 <Text style={styles.bold}>Tap:</Text> Írható mód aktiválás</Text>
        <Text style={styles.infoText}>🔄 <Text style={styles.bold}>Swipe:</Text> Analóg dátum váltás</Text>
        <Text style={styles.infoText}>📅 <Text style={styles.bold}>Naptár gomb:</Text> Date picker activation</Text>
      </View>

      {/* Date Picker Modal */}
      <DatePickerMenu
        visible={datePickerVisible}
        onClose={handleDatePickerClose}
        onDateChange={handleDateChange}
        initialYear={currentDate.getFullYear()}
        initialMonth={currentDate.getMonth()}
        initialDay={currentDate.getDate()}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    // Removed flex: 1 to prevent expansion
    backgroundColor: '#f9fafb', // gray-50 equivalent
    alignItems: 'center',
    padding: 20,
    paddingTop: 50, // Reduced top padding
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1f2937', // gray-800
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280', // gray-600
    textAlign: 'center',
  },
  button: {
    backgroundColor: '#f8f9fa',          // Exact match with datePickerPill
    borderWidth: 1,
    borderColor: '#e2e8f0',             // Exact match with datePickerPill
    borderRadius: 20,                   // Perfect pill shape (half of height)
    paddingHorizontal: 16,              // Standard horizontal padding
    paddingVertical: 2,                 // Minimal vertical padding
    height: 40,                         // 30px less than original (~70px)
    maxHeight: 40,                      // Enforce max height
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',    // Exact match with datePickerPill
    width: 220,                         // Slightly wider for pill shape
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,                       // Exact match with datePickerPill
    overflow: 'hidden',                 // Clip any overflow
  },
  leftSide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    paddingVertical: 0,
  },
  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 13,                       // Readable size for 40px height
    fontWeight: '500',
    color: '#94a3b8',                   // Exact match with datePickerText theme.colors.gray400 (same grey as FAB menu date picker)
    flex: 1,
    lineHeight: 16,                     // Proper line height
  },
  stepText: {
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  input: {
    backgroundColor: 'transparent',
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    width: '100%',
    borderWidth: 0,
    padding: 0,
  },
  divider: {
    width: 1,
    height: 24,
    backgroundColor: '#d1d5db', // gray-300
    opacity: 0.5,
  },
  calendarButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
  },
  controls: {
    flexDirection: 'row',
    marginTop: 32,
    gap: 16,
  },
  controlButton: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
  },
  prevButton: {
    backgroundColor: '#ef4444', // red-500
  },
  todayButton: {
    backgroundColor: '#22c55e', // green-500
  },
  nextButton: {
    backgroundColor: '#3b82f6', // blue-500
  },
  disabledButton: {
    backgroundColor: '#9ca3af', // gray-400
    opacity: 0.5,
  },
  controlButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '500',
  },
  info: {
    marginTop: 24,
    alignItems: 'center',
    maxWidth: 320,
  },
  infoTitle: {
    fontSize: 14,
    color: '#6b7280', // gray-500
    textAlign: 'center',
    marginBottom: 4,
  },
  infoText: {
    fontSize: 14,
    color: '#6b7280', // gray-500
    textAlign: 'center',
    marginBottom: 2,
  },
  bold: {
    fontWeight: 'bold',
  },
});

export default SwipeDateButton;