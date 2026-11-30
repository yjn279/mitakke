import { Canvas, Points, vec } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';

import { layout, palette } from '../theme';

/** The dotted grid paper behind the home screen */
export function DotGrid() {
  const { width, height } = useWindowDimensions();
  const points = useMemo(() => {
    const dots = [];
    for (let y = layout.gridSpacing / 2; y < height; y += layout.gridSpacing) {
      for (let x = layout.gridSpacing / 2; x < width; x += layout.gridSpacing) dots.push(vec(x, y));
    }
    return dots;
  }, [width, height]);

  return (
    <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
      <Points
        points={points}
        mode="points"
        color={palette.grid}
        style="stroke"
        strokeWidth={layout.gridDotRadius * 2}
        strokeCap="round"
      />
    </Canvas>
  );
}
