import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import { SymbolView } from 'expo-symbols';

import type { Platform } from '../lib/url';

const BRAND_ICONS = {
  youtube: 'youtube',
  x: 'x-twitter',
  tiktok: 'tiktok',
  instagram: 'instagram',
} as const;

/** The platform's brand icon, or a globe for the web. Decorative: the platform name is read in the row label. */
export function PlatformIcon({ platform, size, color }: { platform: Platform; size: number; color: string }) {
  if (platform === 'web') {
    return <SymbolView name="globe" size={size} tintColor={color} />;
  }
  return <FontAwesome6 name={BRAND_ICONS[platform]} brand size={size} color={color} />;
}
