import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Svg, { G, Path, Circle, Text as SvgText } from 'react-native-svg';

const PieChart = ({ 
  data, 
  size = 200, 
  strokeWidth = 2, 
  showLabels = true, 
  showValues = true,
  showLegend = true,
  centerText = null,
  onSlicePress = null 
}) => {
  if (!data || data.length === 0) {
    return (
      <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Nincs adat</Text>
      </View>
    );
  }

  const radius = (size - strokeWidth * 2) / 2;
  const center = size / 2;
  
  // Összérték számítása
  const total = data.reduce((sum, item) => sum + item.value, 0);
  
  if (total === 0) {
    return (
      <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
        <Text>Nincs adat</Text>
      </View>
    );
  }

  // Szög számítások
  let currentAngle = -90; // Tetejéről indulunk
  const slices = data.map((item, index) => {
    const percentage = (item.value / total) * 100;
    const angle = (item.value / total) * 360;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angle;
    
    const slice = {
      ...item,
      percentage,
      angle,
      startAngle,
      endAngle,
      color: item.color || `hsl(${(index * 360) / data.length}, 70%, 50%)`
    };
    
    currentAngle += angle;
    return slice;
  });

  // SVG Path generálás körívhez
  const createArcPath = (centerX, centerY, radius, startAngle, endAngle) => {
    const start = polarToCartesian(centerX, centerY, radius, endAngle);
    const end = polarToCartesian(centerX, centerY, radius, startAngle);
    const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
    
    return [
      "M", centerX, centerY,
      "L", start.x, start.y,
      "A", radius, radius, 0, largeArcFlag, 0, end.x, end.y,
      "Z"
    ].join(" ");
  };

  // Polár koordináták Cartesian-ra
  function polarToCartesian(centerX, centerY, radius, angleInDegrees) {
    const angleInRadians = (angleInDegrees - 90) * Math.PI / 180.0;
    return {
      x: centerX + (radius * Math.cos(angleInRadians)),
      y: centerY + (radius * Math.sin(angleInRadians))
    };
  }

  // Label pozíció számítása
  const getLabelPosition = (slice) => {
    const angle = slice.startAngle + (slice.angle / 2);
    const labelRadius = radius * 0.7;
    return polarToCartesian(center, center, labelRadius, angle);
  };

  const renderPieChart = () => (
    <Svg width={size} height={size}>
      <G>
        {slices.map((slice, index) => {
          const path = createArcPath(center, center, radius, slice.startAngle, slice.endAngle);
          const labelPos = getLabelPosition(slice);
          
          return (
            <G key={index}>
              <Path
                d={path}
                fill={slice.color}
                stroke="#fff"
                strokeWidth={strokeWidth}
                onPress={() => onSlicePress && onSlicePress(slice, index)}
              />
              
              {showLabels && slice.percentage > 5 && (
                <SvgText
                  x={labelPos.x}
                  y={labelPos.y}
                  fontSize="12"
                  fill="#fff"
                  textAnchor="middle"
                  fontWeight="bold"
                >
                  {slice.label}
                </SvgText>
              )}
              
              {showValues && slice.percentage > 8 && (
                <SvgText
                  x={labelPos.x}
                  y={labelPos.y + 15}
                  fontSize="10"
                  fill="#fff"
                  textAnchor="middle"
                >
                  {slice.percentage.toFixed(1)}%
                </SvgText>
              )}
            </G>
          );
        })}
        
        {/* Középső kör (opcionális) */}
        {centerText && (
          <G>
            <Circle
              cx={center}
              cy={center}
              r={radius * 0.3}
              fill="#fff"
              stroke="#ddd"
              strokeWidth={1}
            />
            <SvgText
              x={center}
              y={center}
              fontSize="14"
              fill="#333"
              textAnchor="middle"
              fontWeight="bold"
            >
              {centerText}
            </SvgText>
          </G>
        )}
      </G>
    </Svg>
  );

  const renderLegend = () => (
    <View style={{ marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      {slices.map((slice, index) => (
        <TouchableOpacity
          key={index}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            margin: 5,
            paddingHorizontal: 8,
            paddingVertical: 4,
            backgroundColor: '#f5f5f5',
            borderRadius: 12,
          }}
          onPress={() => onSlicePress && onSlicePress(slice, index)}
        >
          <View
            style={{
              width: 12,
              height: 12,
              backgroundColor: slice.color,
              borderRadius: 6,
              marginRight: 6,
            }}
          />
          <Text style={{ fontSize: 12, color: '#333' }}>
            {slice.label} ({slice.percentage.toFixed(1)}%)
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  return (
    <View style={{ alignItems: 'center' }}>
      {renderPieChart()}
      {showLegend && renderLegend()}
    </View>
  );
};

export default PieChart;