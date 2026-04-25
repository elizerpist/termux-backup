import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BRAND_GRADIENT_COLORS, BRAND_GRADIENT_START, BRAND_GRADIENT_END } from './AddButton';

/**
 * Wraps children with a gradient border effect.
 * Uses LinearGradient as outer background + inner View with white/surface fill.
 *
 * @param borderWidth  - gradient border thickness (default 2)
 * @param borderRadius - corner radius of outer wrapper (default 14)
 * @param innerStyle   - style applied to the inner content View
 * @param style        - style applied to the outer LinearGradient wrapper
 */
const GradientBorderView = ({
  children,
  borderWidth = 2,
  borderRadius = 14,
  innerStyle,
  style,
}) => {
  const innerRadius = Math.max(0, borderRadius - borderWidth);
  return (
    <LinearGradient
      colors={BRAND_GRADIENT_COLORS}
      start={BRAND_GRADIENT_START}
      end={BRAND_GRADIENT_END}
      style={[{ borderRadius, padding: borderWidth }, style]}
    >
      <View style={[{ borderRadius: innerRadius, overflow: 'hidden' }, innerStyle]}>
        {children}
      </View>
    </LinearGradient>
  );
};

export default GradientBorderView;
