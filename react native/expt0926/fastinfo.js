import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// Theme colors (matching the app design system)
const theme = {
  colors: {
    primary: '#06b6d4',        // Primary turquoise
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

/**
 * FastInfo component
 * Quick information display for pulled-down header area
 * Dynamic interface with customizable pills and boxes
 */
export const FastInfo = ({ fastInfoConfig, backgroundColor }) => {
  console.log('🎨 FastInfo backgroundColor prop:', backgroundColor);
  const line6Position = 35 + 90; // Moved down 90px total

  // Default configuration if none provided
  const defaultConfig = {
    pills: [
      { id: 'megtakaritas', icon: 'diamond-outline', label: 'Megtakarítás', value: '156,780 Ft', type: 'pill' },
      null,
      null
    ],
    boxes: [
      { id: 'mai_nap', icon: 'calendar-outline', label: 'Mai nap', value: '2 db', extra: '-4,500 Ft', type: 'box' },
      { id: 'havi_limit', icon: 'flag-outline', label: 'Havi limit', value: '180k / 200k', progress: 0.9, type: 'box' },
      { id: 'trend', icon: 'stats-chart-outline', label: 'Trend', value: '+12%', type: 'box' }
    ]
  };

  const config = fastInfoConfig || defaultConfig;

  const renderPill = (item, index) => {
    if (!item) {
      return (
        <View key={`empty-pill-${index}`} style={{
          flexDirection: 'row',
          justifyContent: 'center',
          alignItems: 'center',
          paddingVertical: 8,
          paddingHorizontal: 15,
          backgroundColor: '#f1f5f9', // Same solid gray as header card
          borderRadius: 12,
          borderWidth: 2,
          borderColor: '#dee2e6',
          borderStyle: 'dashed',
          minHeight: 40,
        }}>
          <Text style={{ fontSize: 14, color: theme.colors.gray500, opacity: 0.7 }}>
            Üres pill slot
          </Text>
        </View>
      );
    }

    return (
      <View key={item.id || `pill-${index}`} style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 15,
        backgroundColor: theme.colors.white, // White background like SummaryPill
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.1)',
        
        // Enhanced shadow matching SummaryPill
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 6,
      }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name={item.icon} size={18} color={theme.colors.primary} style={{ marginRight: 8 }} />
          <View style={{ flex: 1, alignItems: 'center', paddingLeft: 35 }}>
            <Text style={{
              fontSize: 10,
              color: theme.colors.gray400,
              textTransform: 'uppercase',
              letterSpacing: 0.5,
              opacity: 0.7,
              textAlign: 'center',
            }}>
              {item.label}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', paddingRight: 5 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: theme.colors.gray800 }}>{item.value}</Text>
          </View>
        </View>
      </View>
    );
  };

  const renderBox = (item, index) => {
    if (!item) {
      return (
        <View key={`empty-box-${index}`} style={{
          flex: 1,
          backgroundColor: '#f1f5f9', // Same solid gray as header card
          borderRadius: 15,
          padding: 12,
          alignItems: 'center',
          borderWidth: 2,
          borderColor: '#dee2e6',
          borderStyle: 'dashed',
          minHeight: 110,
          justifyContent: 'center',
        }}>
          <Text style={{ fontSize: 12, color: theme.colors.gray500, opacity: 0.7, textAlign: 'center' }}>
            Üres box
          </Text>
        </View>
      );
    }

    return (
      <View key={item.id || `box-${index}`} style={{
        flex: 1,
        backgroundColor: theme.colors.white, // White background like SummaryPill
        borderRadius: 15,
        padding: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.1)',
        
        // Enhanced shadow matching SummaryPill
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 8,
        elevation: 6,
        minHeight: 110,
      }}>
        <Ionicons name={item.icon} size={16} color={theme.colors.primary} style={{ marginBottom: 5 }} />
        <Text style={{
          fontSize: 10,
          color: theme.colors.gray400,
          marginBottom: 3,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          textAlign: 'center',
          opacity: 0.7,
        }}>
          {item.label}
        </Text>
        <Text style={{
          fontSize: 16,
          fontWeight: '700',
          color: theme.colors.gray800,
          marginBottom: 2,
          textAlign: 'center',
        }}>
          {item.value}
        </Text>
        {item.extra && (
          <Text style={{
            fontSize: 12,
            color: '#dc2626',
            fontWeight: '600',
            textAlign: 'center',
          }}>
            {item.extra}
          </Text>
        )}
        {item.progress && (
          <View style={{
            width: 40,
            height: 4,
            backgroundColor: theme.colors.gray300,
            borderRadius: 2,
            overflow: 'hidden',
            marginTop: 4,
          }}>
            <View style={{
              width: `${item.progress * 100}%`,
              height: '100%',
              backgroundColor: theme.colors.primary,
            }} />
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={{
      paddingHorizontal: 20,
      paddingTop: 40,
      paddingBottom: 20,
      height: 280,
      backgroundColor: backgroundColor || '#f1f5f9', // Use dynamic background color from props
    }}>
      
      


      {/* 3 Info Pills - Vertically stacked - Dynamic */}
      <View style={{
        position: 'absolute',
        top: line6Position + 15 - 107, // Moved up 107px (100 + 5 + 2)
        left: 0, // Extend to screen edge
        right: 0, // Extend to screen edge
        paddingHorizontal: 20, // Keep internal spacing
        gap: 10,
        padding: 10,
        zIndex: 100000, // Higher z-index to ensure pills are above boxes
        elevation: 1000, // Higher elevation to ensure pills are above boxes
        overflow: 'visible', // Ensure children can extend beyond container
      }}>
        {config.pills.map((pill, index) => (
          <View key={`pill-wrapper-${index}`} style={{
            zIndex: index === 0 ? 9200 : 9150, // Highest z-index to appear above FAB menu (9100) and BottomNav (9000) during swipe down
            elevation: index === 0 ? 25 : 23, // Highest elevation to appear above all menus during swipe down
          }}>
            {renderPill(pill, index)}
          </View>
        ))}
      </View>

      {/* 3 Info Boxes - Horizontally arranged - Dynamic */}
      <View style={{
        position: 'absolute',
        top: line6Position + 161 - 107, // Moved up 107px (was 161, now 54)
        left: 0, // Extend to screen edge
        right: 0, // Extend to screen edge
        paddingHorizontal: 20, // Keep internal spacing
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: backgroundColor || '#f1f5f9', // Dynamic background for boxes area
        borderRadius: 15,
        padding: 10,
        zIndex: 99999, // Container level z-index to ensure boxes are above rectangle
        elevation: 999, // Container level elevation to ensure boxes are above rectangle
        overflow: 'visible', // Ensure children can extend beyond container
      }}>
        {config.boxes.map((box, index) => (
          <View key={`box-wrapper-${index}`} style={{
            flex: 1,
            zIndex: index === 0 ? 99999 : 99998, // Very high z-index to appear above shadow blocking rectangle (9999)
            elevation: index === 0 ? 999 : 998, // Very high elevation to appear above shadow blocking rectangle (99)
          }}>
            {renderBox(box, index)}
          </View>
        ))}
      </View>
      
    </View>
  );
};

export default FastInfo;