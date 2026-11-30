import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { palette, shadow } from '../theme';

type Props = {
  layers: (typeof shadow)[keyof typeof shadow];
  /** Style of the outermost view. Give it the corner radius and the size; the layers inside follow it. */
  style?: StyleProp<ViewStyle>;
  borderRadius: number;
  /** The face of the paper; it also lets each layer draw its shadow */
  backgroundColor?: string;
  children?: ReactNode;
};

/** A paper that casts several shadows. React Native draws one shadow per view, so each layer is a nested view. */
export function Shadowed({ layers, style, borderRadius, backgroundColor = palette.paper, children }: Props) {
  return layers.reduceRight<ReactNode>(
    (inner, layer, index) => (
      <View style={[layer, { backgroundColor, borderRadius }, index === 0 && style]}>{inner}</View>
    ),
    children,
  );
}
