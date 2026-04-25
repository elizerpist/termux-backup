import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
  PanResponder,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',
    white: '#ffffff',
    gray100: '#f1f5f9',
    gray200: '#e2e8f0',
    gray300: '#cbd5e1',
    gray400: '#94a3b8',
    gray500: '#64748b',
    gray600: '#475569',
    gray700: '#334155',
    gray800: '#1e293b',
  },
};


export const FastInfoOptionsMenu = ({
  visible,
  line5Position,
  onClose,
  fastInfoConfig,
  onUpdateFastInfo,
  transactions = [], // Add transactions prop for calculations
  style = {},
}) => {
  const [slideAnimation] = useState(new Animated.Value(0));
  const [draggedItem, setDraggedItem] = useState(null);
  const [dragPosition, setDragPosition] = useState({ x: 0, y: 0 });
  const [dropZones, setDropZones] = useState([]);
  const [highlightedZone, setHighlightedZone] = useState(null);
  const [snapAnimation] = useState(new Animated.Value(0));
  
  // Create refs for pills and boxes at top level
  const pillRefs = useRef([useRef(), useRef(), useRef()]);
  const boxRefs = useRef([useRef(), useRef(), useRef()]);
  const availableOptionsRef = useRef();
  
  // Initialize empty configuration if not provided
  const [config, setConfig] = useState(fastInfoConfig || {
    pills: [null, null, null],
    boxes: [null, null, null]
  });

  // Calculate current month expense statistics
  const calculateMonthlyExpenseStats = () => {
    const currentDate = new Date();
    const currentMonth = currentDate.getMonth();
    const currentYear = currentDate.getFullYear();
    
    // Filter transactions for current month and expense type
    const monthlyExpenses = transactions.filter(transaction => {
      if (transaction.transactionType !== 'expense') return false;
      
      const transactionDate = new Date(transaction.date || Date.now());
      return transactionDate.getMonth() === currentMonth && 
             transactionDate.getFullYear() === currentYear;
    });
    
    // Calculate count and total amount
    const count = monthlyExpenses.length;
    const totalAmount = monthlyExpenses.reduce((sum, transaction) => {
      // Extract numeric value from amount string (e.g., "2,500 Ft" -> 2500)
      const numericAmount = transaction.amount 
        ? parseFloat(transaction.amount.replace(/[^\d.-]/g, '')) || 0
        : 0;
      return sum + numericAmount;
    }, 0);
    
    // Format the amount with thousand separators
    const formattedAmount = new Intl.NumberFormat('hu-HU').format(totalAmount) + ' Ft';
    
    return {
      count: count,
      formattedCount: `${count} db`,
      totalAmount: totalAmount,
      formattedAmount: formattedAmount
    };
  };

  // Get dynamic stats
  const monthlyStats = calculateMonthlyExpenseStats();

  // Available FastInfo options with dynamic values
  const availableFastInfoOptions = [
    { id: 'megtakaritas', icon: 'diamond-outline', label: 'Megtakarítás', value: '156,780 Ft', type: 'pill' },
    { id: 'mai_nap', icon: 'calendar-outline', label: 'Mai nap', value: '2 db', extra: '-4,500 Ft', type: 'box' },
    { id: 'havi_limit', icon: 'flag-outline', label: 'Havi limit', value: '180k / 200k', progress: 0.9, type: 'box' },
    { id: 'trend', icon: 'stats-chart-outline', label: 'Trend', value: '+12%', type: 'box' },
    { id: 'kategoriak', icon: 'pricetag-outline', label: 'Kategóriák', value: '8 db', type: 'box' },
    { id: 'atlag_napi', icon: 'bar-chart-outline', label: 'Átlag/nap', value: '12,340 Ft', type: 'box' },
    { id: 'utolso_tranzakcio', icon: 'time-outline', label: 'Utolsó', value: '2 óra', type: 'box' },
    { id: 'legnepszerubb_kategoria', icon: 'star-outline', label: 'Top kategória', value: 'Élelmiszer', type: 'box' },
    { id: 'legnepszerubb_elado', icon: 'storefront-outline', label: 'Top eladó', value: 'Tesco', type: 'box' },
    { id: 'havi_kiadasi_szam', icon: 'receipt-outline', label: 'Havi kiadás', value: monthlyStats.formattedCount, type: 'box' },
    { id: 'havi_osszes_kiadás', icon: 'wallet-outline', label: 'Összes kiadás', value: monthlyStats.formattedAmount, type: 'box' },
  ];
  
  useEffect(() => {
    if (visible) {
      slideAnimation.setValue(1);
    } else {
      slideAnimation.setValue(0);
    }
  }, [visible]);
  
  useEffect(() => {
    if (fastInfoConfig) {
      setConfig(fastInfoConfig);
    }
  }, [fastInfoConfig]);

  // Debug: Log all drop zones
  useEffect(() => {
    console.log('Current drop zones:', dropZones);
  }, [dropZones]);
  
  if (!visible) return null;

  const actualLine5Position = line5Position || 700;
  const menuHeight = actualLine5Position;

  // Create drag responder for draggable items
  const createDragResponder = (item, isFromConfig = false) => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        setDraggedItem({ ...item, isFromConfig });
        setDragPosition({
          x: evt.nativeEvent.pageX,
          y: evt.nativeEvent.pageY - 60
        });
      },
      onPanResponderMove: (evt) => {
        const newX = evt.nativeEvent.pageX;
        const newY = evt.nativeEvent.pageY;
        
        setDragPosition({ x: newX, y: newY - 60 });
        
        // console.log(`Drag move: (${newX}, ${newY}) - item type: ${item.type}`);
        
        // Dynamic Y-based zone detection using actual drop zone measurements
        const availableOptionsZone = dropZones.find(zone => zone.id === 'available-options');
        const availableOptionsY = availableOptionsZone ? availableOptionsZone.y : 400; // Fallback to 400
        const pillLeftBound = 20;
        const pillRightBound = 400;
        
        let targetZone = null;
        
        // Check if within pill X bounds
        if (newX >= pillLeftBound && newX <= pillRightBound) {
          // Find pills based on actual Y positions
          const pillZones = dropZones.filter(zone => zone.type === 'pill').sort((a, b) => a.index - b.index);
          let foundPillZone = null;
          
          for (const pillZone of pillZones) {
            if (newY >= pillZone.y && newY <= (pillZone.y + pillZone.height)) {
              foundPillZone = pillZone;
              break;
            }
          }
          
          if (foundPillZone) {
            targetZone = foundPillZone;
          } else if (newY < availableOptionsY) {
            // Box highlighting
            const boxZones = dropZones.filter(z => z.type === 'box');
            if (newX < 140) {
              targetZone = boxZones.find(z => z.index === 0);
            } else if (newX < 260) {
              targetZone = boxZones.find(z => z.index === 1);
            } else {
              targetZone = boxZones.find(z => z.index === 2);
            }
          } else {
            // Available options section - highlight if in area
            targetZone = dropZones.find(zone => zone.id === 'available-options');
          }
        }
        
        // Re-enable highlighting
        const newHighlight = targetZone ? targetZone.id : null;
        setHighlightedZone(newHighlight);
      },
      onPanResponderRelease: (evt) => {
        const dropX = evt.nativeEvent.pageX;
        const dropY = evt.nativeEvent.pageY;
        
        // Dynamic Y-based pill selection using actual drop zone measurements
        const availableOptionsZone = dropZones.find(zone => zone.id === 'available-options');
        const availableOptionsY = availableOptionsZone ? availableOptionsZone.y : 400; // Fallback to 400
        const pillLeftBound = 20;  // Left edge of pills
        const pillRightBound = 400; // Right edge of pills (adjust based on screen width)
        
        let targetZone = null;
        
        // Check if X is within pill bounds
        if (dropX >= pillLeftBound && dropX <= pillRightBound) {
          // Find pills based on actual Y positions
          const pillZones = dropZones.filter(zone => zone.type === 'pill').sort((a, b) => a.index - b.index);
          let foundPillZone = null;
          
          for (const pillZone of pillZones) {
            if (dropY >= pillZone.y && dropY <= (pillZone.y + pillZone.height)) {
              foundPillZone = pillZone;
              break;
            }
          }
          
          if (foundPillZone) {
            targetZone = foundPillZone;
          } else if (dropY < availableOptionsY) {
            // Below pills, check for boxes
            const boxZones = dropZones.filter(zone => zone.type === 'box');
            // Simple box selection based on X position
            if (dropX < 140) {
              targetZone = boxZones.find(z => z.index === 0); // Left box
            } else if (dropX < 260) {
              targetZone = boxZones.find(z => z.index === 1); // Middle box
            } else {
              targetZone = boxZones.find(z => z.index === 2); // Right box
            }
          } else {
            // Available options section - drop removes from config
            targetZone = dropZones.find(zone => zone.id === 'available-options');
          }
        }
        
        // targetZone already selected above based on Y position
        // No need for additional zone matching logic

        // Special case: if dragging from config and no target zone found, remove from config
        if (!targetZone && isFromConfig) {
          console.log(`Removing item "${item.label}" from config - dropped outside zones`);
          const newConfig = { ...config };
          
          // Find and remove the item from config
          for (let i = 0; i < newConfig.pills.length; i++) {
            if (newConfig.pills[i] && newConfig.pills[i].id === item.id) {
              newConfig.pills[i] = null;
              break;
            }
          }
          for (let i = 0; i < newConfig.boxes.length; i++) {
            if (newConfig.boxes[i] && newConfig.boxes[i].id === item.id) {
              newConfig.boxes[i] = null;
              break;
            }
          }
          
          setConfig(newConfig);
          if (onUpdateFastInfo) {
            onUpdateFastInfo(newConfig);
          }
        }
        
        console.log(`Target zone found: ${targetZone ? targetZone.id : 'NONE'}`);
        console.log('=== END DROP EVENT ===\n');
        
        if (targetZone) {
          // Snap animation
          Animated.sequence([
            Animated.timing(snapAnimation, {
              toValue: 1,
              duration: 200,
              useNativeDriver: false,
            }),
            Animated.timing(snapAnimation, {
              toValue: 0,
              duration: 100,
              useNativeDriver: false,
            })
          ]).start();
          
          // Special case: dropping on available-options zone removes from config
          if (targetZone.id === 'available-options' && isFromConfig) {
            console.log(`Removing item "${item.label}" from config - dropped on available options`);
            const newConfig = { ...config };
            
            // Find and remove the item from config
            for (let i = 0; i < newConfig.pills.length; i++) {
              if (newConfig.pills[i] && newConfig.pills[i].id === item.id) {
                newConfig.pills[i] = null;
                break;
              }
            }
            for (let i = 0; i < newConfig.boxes.length; i++) {
              if (newConfig.boxes[i] && newConfig.boxes[i].id === item.id) {
                newConfig.boxes[i] = null;
                break;
              }
            }
            
            setConfig(newConfig);
            if (onUpdateFastInfo) {
              onUpdateFastInfo(newConfig);
            }
          } else {
            // Normal drop handling for pill/box zones
            handleDrop(item, targetZone, isFromConfig);
          }
        }
        
        setDraggedItem(null);
        setDragPosition({ x: 0, y: 0 });
        setHighlightedZone(null);
      },
    });
  };

  const handleDrop = (item, zone, isFromConfig = false) => {
    const newConfig = { ...config };
    
    // If moving from config, clear the old position first
    if (isFromConfig) {
      // Find and clear the old position
      for (let i = 0; i < newConfig.pills.length; i++) {
        if (newConfig.pills[i] && newConfig.pills[i].id === item.id) {
          newConfig.pills[i] = null;
          break;
        }
      }
      for (let i = 0; i < newConfig.boxes.length; i++) {
        if (newConfig.boxes[i] && newConfig.boxes[i].id === item.id) {
          newConfig.boxes[i] = null;
          break;
        }
      }
    }
    
    // Check if target position is occupied and swap if needed
    let targetItem = null;
    if (zone.type === 'pill') {
      targetItem = newConfig.pills[zone.index];
      newConfig.pills[zone.index] = item;
    } else if (zone.type === 'box') {
      targetItem = newConfig.boxes[zone.index];
      newConfig.boxes[zone.index] = item;
    }
    
    // If we displaced an item and we're moving from config, put the displaced item in the old position
    if (targetItem && isFromConfig) {
      // Find the original position and put the displaced item there
      for (let i = 0; i < newConfig.pills.length; i++) {
        if (newConfig.pills[i] === null) {
          newConfig.pills[i] = targetItem;
          break;
        }
      }
      if (!newConfig.pills.includes(targetItem)) {
        for (let i = 0; i < newConfig.boxes.length; i++) {
          if (newConfig.boxes[i] === null) {
            newConfig.boxes[i] = targetItem;
            break;
          }
        }
      }
    }
    
    setConfig(newConfig);
    if (onUpdateFastInfo) {
      onUpdateFastInfo(newConfig);
    }
  };


  const renderPill = (item, index) => {
    const isHighlighted = highlightedZone === `pill-${index}`;
    const pillRef = pillRefs.current[index];
    
    return (
      <View
        key={`pill-${index}`}
        ref={pillRef}
        style={[
          styles.pillSlot,
          isHighlighted && styles.highlightedSlot
        ]}
        onLayout={() => {
          // Force re-measurement for pills with detailed logging
          setTimeout(() => {
            if (pillRef.current) {
              pillRef.current.measureInWindow((x, y, width, height) => {
                const pillName = index === 0 ? 'TOP' : index === 1 ? 'MIDDLE' : 'BOTTOM';
                console.log(`👍 PILL-${index} (${pillName}): x=${x.toFixed(0)}, y=${y.toFixed(0)}, w=${width.toFixed(0)}, h=${height.toFixed(0)}`);
                console.log(`👍 PILL-${index} (${pillName}) Y-RANGE: ${y.toFixed(0)} to ${(y + height).toFixed(0)}`);
                
                setDropZones(prev => {
                  const filtered = prev.filter(zone => zone.id !== `pill-${index}`);
                  const newZone = { 
                    id: `pill-${index}`, 
                    name: pillName,
                    x, y, width, height, 
                    type: 'pill', 
                    index, 
                    accepts: 'pill' 
                  };
                  return [...filtered, newZone];
                });
              });
            }
          }, 200);
        }}
      >
        {item ? (
          <View 
            {...createDragResponder(item, true).panHandlers}
            style={styles.pillContent}
          >
            <View style={styles.pillLeft}>
              <Ionicons name={item.icon} size={23} color={theme.colors.primary} style={{ marginRight: 10 }} />
              <Text style={styles.pillLabel}>{item.label}</Text>
            </View>
            <View style={styles.pillRight}>
              <Text style={styles.pillValue}>{item.value}</Text>
            </View>
            <View style={styles.dragIndicatorCenter}>
              <Ionicons name="move" size={16} color={theme.colors.gray400} />
            </View>
          </View>
        ) : (
          <View style={styles.emptySlot}>
            <Ionicons name="add" size={24} color={theme.colors.gray400} />
            <Text style={styles.emptyText}>Pill hozzáadása</Text>
          </View>
        )}
      </View>
    );
  };

  const renderBox = (item, index) => {
    const isHighlighted = highlightedZone === `box-${index}`;
    const boxRef = boxRefs.current[index];
    
    console.log(`Rendering box ${index}, ref exists: ${!!boxRef.current}, isHighlighted: ${isHighlighted}`);
    
    return (
      <View
        key={`box-${index}`}
        ref={boxRef}
        style={[
          styles.boxSlot,
          isHighlighted && styles.highlightedSlot
        ]}
        onLayout={() => {
          // Force re-measurement after a short delay to account for layout changes
          setTimeout(() => {
            if (boxRef.current) {
              boxRef.current.measureInWindow((x, y, width, height) => {
                console.log(`📦 BOX-${index} REMEASURED: x=${x.toFixed(0)}, y=${y.toFixed(0)}, w=${width.toFixed(0)}, h=${height.toFixed(0)}`);
                setDropZones(prev => [
                  ...prev.filter(zone => zone.id !== `box-${index}`),
                  { id: `box-${index}`, x, y, width, height, type: 'box', index, accepts: 'box' }
                ]);
              });
            }
          }, 100);
        }}
      >
        {item ? (
          <View 
            {...createDragResponder(item, true).panHandlers}
            style={styles.boxContent}
          >
            <View style={styles.boxDragIndicator}>
              <Ionicons name="move" size={12} color={theme.colors.gray400} />
            </View>
            <Ionicons name={item.icon} size={21} color={theme.colors.primary} style={{ marginBottom: 10 }} />
            <Text style={styles.boxLabel}>{item.label}</Text>
            <Text style={styles.boxValue}>{item.value}</Text>
            {item.extra && (
              <Text style={styles.boxExtra}>{item.extra}</Text>
            )}
            {item.progress && (
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: `${item.progress * 100}%` }]} />
              </View>
            )}
          </View>
        ) : (
          <View style={styles.emptySlot}>
            <Ionicons name="add" size={20} color={theme.colors.gray400} />
            <Text style={styles.emptyText}>Box hozzáadása</Text>
          </View>
        )}
      </View>
    );
  };

  const renderDraggableItem = (item) => {
    // Check if item is already used in config
    const isUsed = [...config.pills, ...config.boxes].some(configItem => 
      configItem && configItem.id === item.id
    );
    
    // Don't render if already used
    if (isUsed) return null;
    
    const panResponder = createDragResponder(item, false);
    
    return (
      <View key={item.id} style={styles.draggableItemWrapper}>
        <View style={[
          styles.draggableItem,
          item.type === 'pill' ? styles.draggableItemPill : styles.draggableItemBox
        ]}>
          <Ionicons name={item.icon} size={23} color={theme.colors.primary} style={{ marginRight: 10 }} />
          <Text style={styles.draggableLabel}>{item.label}</Text>
          <View 
            {...panResponder.panHandlers}
            style={styles.dragHandle}
          >
            <Ionicons name="move" size={16} color={theme.colors.gray400} />
          </View>
        </View>
      </View>
    );
  };


  return (
    <Animated.View style={[
      styles.menuContainer,
      {
        top: 34, // Match settings menu position (24px status bar + 10px extra)
        bottom: -10, // Menu extends below bottom of screen
      },
      style
    ]}>
      {/* Menu Header - exactly matching settings menu */}
      <View style={[styles.menuHeader, { height: 80, backgroundColor: theme.colors.gray100, paddingHorizontal: 20, paddingTop: 40 }]}>
        <View style={styles.headerInner}>
          <TouchableOpacity style={styles.backButton} onPress={onClose}>
            <Ionicons name="arrow-back" size={24} color={theme.colors.gray800} />
          </TouchableOpacity>
          <Text style={styles.menuHeaderText}>FastInfo</Text>
          <View style={styles.placeholder} />
        </View>
      </View>
      
      {/* FastInfo Layout Preview - FIXED (moved up, no header) */}
      <View style={styles.previewSection}>
        
        {/* Pills Preview */}
        <View style={styles.pillsContainer}>
          {config.pills.map((item, index) => renderPill(item, index))}
        </View>
        
        {/* Boxes Preview */}
        <View style={styles.boxesContainer}>
          {config.boxes.map((item, index) => renderBox(item, index))}
        </View>
      </View>

      {/* Available Options Section */}
      <View style={styles.availableOptionsSection}>
        {/* Fixed Header */}
        <View style={styles.availableOptionsHeader}>
          <Text style={styles.sectionTitle}>Elérhető opciók</Text>
        </View>
        
        {/* Scrollable Cards */}
        <ScrollView 
          style={styles.scrollableCardsSection} 
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollableContent}
        >
          <View 
            style={[
              styles.optionsSection,
              highlightedZone === 'available-options' && styles.highlightedSection
            ]}
            ref={availableOptionsRef}
            onLayout={() => {
              if (availableOptionsRef.current) {
                availableOptionsRef.current.measureInWindow((x, y, width, height) => {
                  console.log(`Available options drop zone: x=${x}, y=${y}, w=${width}, h=${height}`);
                  setDropZones(prev => [
                    ...prev.filter(zone => zone.id !== 'available-options'),
                    { id: 'available-options', x, y, width, height, type: 'available', accepts: 'both' }
                  ]);
                });
              }
            }}
          >
            <View style={styles.availableItems}>
              {availableFastInfoOptions.map(item => renderDraggableItem(item))}
            </View>
            
            {/* Help text below cards in scrollable area */}
            <Text style={[styles.sectionSubtitle, { marginTop: 20, fontSize: 14, textAlign: 'center' }]}>
              Húzd az elemet feljebb vagy ide
            </Text>
          </View>
        </ScrollView>
        
        
      </View>
      
      {/* Dragged item overlay */}
      {draggedItem && (
        <Animated.View
          style={[
            styles.draggedItemOverlay,
            {
              left: dragPosition.x - 50,
              top: dragPosition.y - 25,
              transform: [{
                scale: snapAnimation.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.2],
                })
              }]
            }
          ]}
        >
          <Ionicons name={draggedItem.icon} size={25} color={theme.colors.primary} style={{ marginRight: 10 }} />
          <Text style={styles.draggedLabel}>{draggedItem.label}</Text>
        </Animated.View>
      )}
      
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  menuContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: theme.colors.gray100, // Grey background like ParsedApp
    zIndex: 8500, // Lower than BottomNav (9000) to show bottom navigation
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
    paddingHorizontal: 20,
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
  
  
  scrollContent: {
    flex: 1,
  },
  
  availableOptionsSection: {
    flex: 1,
    marginTop: 10, // Push entire available options section down 10px
  },
  
  availableOptionsHeader: {
    paddingHorizontal: 20,
    paddingTop: 20, // Header text moved down 10px (10+10)
    paddingBottom: 0, // Keep same
  },
  
  scrollableCardsSection: {
    flex: 1,
  },
  
  availableOptionsFooter: {
    paddingHorizontal: 0, // Remove horizontal padding since buttons have their own
    paddingTop: 0, // Reduced from 10 to 0 (10px less) 
    paddingBottom: -75, // Reduced by another 50px (from -25 to -75)
  },
  
  
  scrollableContent: {
    paddingBottom: 30, // Extra space for help text and comfortable scrolling
  },
  
  previewSection: {
    paddingTop: 25, // Reduced padding to match "Elérhető opciók" spacing
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
  },
  
  sectionTitle: {
    fontSize: 18, // Same as "Beállítások" header
    fontWeight: '600',
    color: theme.colors.gray800,
    marginTop: -10, // Move title 10px up
    marginBottom: 25, // Add 10px more bottom margin to compensate
    textAlign: 'center', // Center align section titles
  },
  
  sectionSubtitle: {
    fontSize: 12, // Reduced from 14 to 12
    color: theme.colors.gray600,
    marginBottom: 15,
  },
  
  pillsContainer: {
    gap: 10,
    marginBottom: 20,
  },
  
  pillSlot: {
    height: 50,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: theme.colors.gray300,
    borderStyle: 'dashed',
  },
  
  pillContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    backgroundColor: theme.colors.white, // White when filled
    borderRadius: 10,
    // No border when item is present
  },
  
  pillLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  pillIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  
  pillLabel: {
    fontSize: 14,
    color: theme.colors.gray700,
  },
  
  pillRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  pillValue: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.gray800,
    marginRight: 10,
  },
  
  
  boxesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  
  boxSlot: {
    flex: 1,
    height: 100,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: theme.colors.gray300,
    borderStyle: 'dashed',
  },
  
  boxContent: {
    flex: 1,
    padding: 12,
    backgroundColor: theme.colors.white, // White when filled
    borderRadius: 13,
    // No border when item is present
    alignItems: 'center',
    position: 'relative',
  },
  
  
  boxIcon: {
    fontSize: 18,
    marginBottom: 10,
  },
  
  boxLabel: {
    fontSize: 10,
    color: theme.colors.gray600,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  
  boxValue: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.gray800,
    textAlign: 'center',
  },
  
  boxExtra: {
    fontSize: 10,
    color: '#dc2626',
    fontWeight: '600',
    textAlign: 'center',
  },
  
  progressBar: {
    width: 30,
    height: 3,
    backgroundColor: theme.colors.gray300,
    borderRadius: 2,
    marginTop: 2,
    overflow: 'hidden',
  },
  
  progressFill: {
    height: '100%',
    backgroundColor: theme.colors.primary,
  },
  
  emptySlot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.gray200, // Grey background when empty
    borderRadius: 10,
    opacity: 0.8,
  },
  
  emptyText: {
    fontSize: 12,
    color: theme.colors.gray400,
    marginTop: 4,
  },
  
  optionsSection: {
    paddingHorizontal: 20,
  },
  
  availableItems: {
    backgroundColor: theme.colors.white,
    borderRadius: 15,
    marginHorizontal: 0, // No margin - full width like pills
    overflow: 'hidden',
    // Shadow for the unified card
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
  },
  
  draggableItemWrapper: {
    width: '100%',
    // No individual shadows - unified card has shadow
    backgroundColor: 'transparent',
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.gray200,
  },
  
  draggableItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    backgroundColor: theme.colors.white,
    minHeight: 60,
    // No border radius or borders - unified card design
  },
  
  draggableItemPill: {
    // No left border
  },
  
  draggableItemBox: {
    // No left border
  },
  
  draggableIcon: {
    fontSize: 16,
    marginRight: 10,
  },
  
  draggableLabel: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.gray700,
  },
  
  dragHandle: {
    padding: 6, // Reduced from 8 to 6
    marginLeft: 2, // Reduced from 5 to 2
  },
  
  draggedItemOverlay: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: theme.colors.gray100,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 5,
    zIndex: 1000,
  },
  
  draggedIcon: {
    fontSize: 14,
    marginRight: 10,
  },
  
  draggedLabel: {
    fontSize: 12,
    color: theme.colors.gray700,
  },
  
  highlightedSlot: {
    borderColor: theme.colors.primary,
    borderWidth: 3,
    borderStyle: 'solid',
    backgroundColor: 'rgba(6, 182, 212, 0.1)',
    transform: [{ scale: 1.05 }],
  },
  
  highlightedSection: {
    backgroundColor: 'rgba(6, 182, 212, 0.05)',
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderStyle: 'dashed',
    borderRadius: 12,
  },
  
  dragIndicator: {
    position: 'absolute',
    top: 4,
    right: 35,
    padding: 2,
  },
  
  dragIndicatorCenter: {
    position: 'absolute',
    top: 8,
    left: '50%',
    transform: [{ translateX: 3 }], // Center + 1px more to the right
    padding: 8,
    margin: -4,
  },
  
  boxDragIndicator: {
    position: 'absolute',
    top: 2,
    right: 2,
    padding: 8,
    margin: -4,
  },
  
});

export default FastInfoOptionsMenu;