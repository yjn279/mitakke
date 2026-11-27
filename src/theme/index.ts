import { useColorScheme } from 'react-native';

const palettes = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F4F6',
    text: '#111114',
    textSecondary: '#6B6B76',
    separator: '#E4E4E8',
    accent: '#0A5CFF',
    onAccent: '#FFFFFF',
    error: '#C62828',
    destructive: '#E5484D',
    onDestructive: '#FFFFFF',
  },
  dark: {
    background: '#000000',
    surface: '#161618',
    text: '#F5F5F7',
    textSecondary: '#9A9AA5',
    separator: '#2A2A2E',
    accent: '#4C8DFF',
    onAccent: '#000000',
    error: '#FF6B6B',
    destructive: '#E5484D',
    onDestructive: '#FFFFFF',
  },
};

export type Palette = typeof palettes.light;

export const spacing = { small: 4, medium: 8, large: 16, xlarge: 24, xxlarge: 48 };

export const radius = 12;

export const fontSize = { small: 13, body: 16 };

/** Thumbnail edge of a list row */
export const thumbnailSize = 72;

export function usePalette(): Palette {
  return useColorScheme() === 'dark' ? palettes.dark : palettes.light;
}
