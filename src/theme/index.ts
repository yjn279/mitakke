import { useColorScheme } from 'react-native';

import type { Platform } from '../lib/url';

const palettes = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F4F6',
    sheet: '#FFFFFF',
    sheetRow: '#F4F4F6',
    text: '#111114',
    textSecondary: '#6B6B76',
    separator: '#E4E4E8',
    accent: '#0A5CFF',
    onAccent: '#FFFFFF',
    error: '#C62828',
    destructive: '#E5484D',
    onDestructive: '#FFFFFF',
    graphEdge: '#C8C9D2',
    graphNode: {
      youtube: '#C4585C',
      x: '#5B6F8F',
      tiktok: '#2F9A9A',
      instagram: '#A064AD',
      web: '#6F9B68',
    } satisfies Record<Platform, string>,
  },
  dark: {
    background: '#000000',
    surface: '#161618',
    sheet: '#1C1C1E',
    sheetRow: '#2C2C2E',
    text: '#F5F5F7',
    textSecondary: '#9A9AA5',
    separator: '#2A2A2E',
    accent: '#4C8DFF',
    onAccent: '#000000',
    error: '#FF6B6B',
    destructive: '#E5484D',
    onDestructive: '#FFFFFF',
    graphEdge: '#3C3C46',
    graphNode: {
      youtube: '#E0787B',
      x: '#8FA6C8',
      tiktok: '#54C0BE',
      instagram: '#C792D3',
      web: '#8FBF86',
    } satisfies Record<Platform, string>,
  },
};

export type Palette = typeof palettes.light;

/** Edge length of an icon button (the minimum touch target) */
export const iconButtonSize = 44;

export const spacing = { small: 4, medium: 8, large: 16, xlarge: 24, xxlarge: 48 };

export const radius = 12;

export const fontSize = { small: 13, body: 16, title: 26 };

/** Thumbnail edge of a list row */
export const thumbnailSize = 72;

/** Thumbnail edge of the card shown over the graph */
export const cardThumbnailSize = 56;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? palettes.dark : palettes.light;
}
