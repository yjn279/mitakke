import type { Platform } from '../lib/url';

/** The only colour set: a white paper with a few coloured stickers on it */
export const palette = {
  paper: '#FFFFFF',
  /** Dots of the grid behind the home screen */
  grid: '#E8E6EF',
  text: '#2B2540',
  textSecondary: '#918A9E',
  /** Thin dividers, empty progress, field and sample backgrounds */
  line: '#E8E6EF',
  /** Grey circles and bars inside tutorial samples */
  mock: '#DCD8E3',
  /** Sheet backdrop, dashed empty frames, the clear-input button, graph edges */
  muted: '#CFCBD9',
  accent: '#FFDD6B',
  onAccent: '#2B2540',
  /** Errors and deleting (4.96:1 on white) */
  danger: '#D7263D',
  onDanger: '#FFFFFF',
  scrim: 'rgba(43, 37, 64, .74)',
  /** The green + of the share sheet samples */
  mockGreen: '#34C759',
  /** The blue ✓ of the share screen samples */
  mockBlue: '#0A84FF',
  /** Used only for tags and photos' stand-ins */
  platform: {
    youtube: '#FF9A86',
    x: '#8FC3FF',
    tiktok: '#7EE0C0',
    instagram: '#CDB3FF',
    web: '#FFDD6B',
  } satisfies Record<Platform, string>,
  /** Tag colours of sites other than the four known platforms; each has at least the contrast of the platform colours against `text` */
  sites: ['#FFDD6B', '#FFA9C9', '#B5E48C', '#FFC48C', '#8EE3EF', '#E3A6F0', '#A9D6A0', '#E8B4A0'],
};

type Shadow = {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
};

const shadowOf = (y: number, blur: number, opacity: number, color = '#2B2540'): Shadow => ({
  shadowColor: color,
  shadowOffset: { width: 0, height: y },
  shadowOpacity: opacity,
  shadowRadius: blur / 2,
});

/**
 * Each entry is a stack of layers (React Native draws one shadow per view, so nest a view per layer).
 * `paper` is for cards, fields, buttons and panels; `label` for tags, small stickers and numbers.
 */
export const shadow = {
  paper: [shadowOf(1, 2, 0.08), shadowOf(8, 22, 0.11)],
  label: [shadowOf(2, 6, 0.16)],
  picked: [shadowOf(6, 14, 0.25)],
  sheet: [shadowOf(-2, 16, 0.12)],
  guide: [shadowOf(12, 32, 0.28, '#000000')],
};

export const radius = {
  /** Photo sticker */
  photoSticker: 20,
  /** Photo inside a photo sticker */
  photo: 13,
  /** White memo */
  memo: 12,
  /** Panels of the about sheet and the selected card */
  panel: 20,
  /** Top corners of the about sheet */
  sheet: 36,
  /** Sticker on the graph */
  graphSticker: 10,
  /** Tutorial guide card */
  guide: 22,
  /** Fields, buttons and tags */
  pill: 999,
};

/** Borders, in pt */
export const border = { photoSticker: 8, tag: 2.5, graphSticker: 3, focus: 3 };

/** Tilt in degrees: cards repeat in order, tags and graph stickers go up to 5 */
export const tilt = { card: [-1.2, 1.3, -0.9, 0.8, -0.6], tag: 5, graphStickerMax: 5, guideMax: 8 };

/** Round for titles, headings and guides; the system font (SF / Hiragino Sans) for tags, buttons, switches and captions */
export const font = { round: 'HiraMaruProN-W4' };

export const fontSize = {
  appName: 28,
  photoTitle: 16,
  memoTitle: 17,
  caption: 12,
  switch: 13.5,
  field: 16,
  tag: 11.5,
  guide: 18,
  intro: 25,
  introLong: 21,
  done: 34,
  button: 17,
  sheetButton: 15,
};

export const lineHeight = { photoTitle: 1.55, memoTitle: 1.6 };

export const spacing = { small: 4, medium: 8, large: 16, xlarge: 24, xxlarge: 48 };

/** Layout sizes of the screen */
export const layout = {
  /** Side margin of the card columns */
  cardMargin: 18,
  /** Space between the two card columns */
  columnGap: 14,
  /** Width / height of a photo, kept within this range */
  photoRatio: { min: 1 / 2, max: 3 },
  /** Lines of a title before it is cut off */
  titleLines: { photo: 2, memo: 6 },
  /** Side margin of the field */
  fieldMargin: 16,
  cardGap: 20,
  fieldHeight: 46,
  titleRowHeight: 44,
  /** Left margin of the app name */
  titleMargin: 20,
  infoButton: 36,
  buttonHeight: 54,
  sheetButtonHeight: 46,
  memoPadding: { top: 18, horizontal: 20, bottom: 14 },
  /** Grid behind the home screen */
  gridDotRadius: 1.1,
  gridSpacing: 22,
  /** Numbered badge of a step in the about sheet */
  stepBadge: 26,
  /** Height of a row of links in the about sheet */
  linkRowHeight: 56,
};

/** Edge length of an icon button (the minimum touch target) */
export const iconButtonSize = 44;

/** The card shown over the graph: thumbnail edge, corner radius, and the round button that opens the post */
export const graphCard = { thumbnail: 88, radius: 28, openButton: 52 };

/** The spotlight of the setup screens. The samples are drawn at `referenceWidth` and scaled to the screen width. */
export const spotlight = {
  referenceWidth: 402,
  /** How much larger than the target the hole is, and the corner radius of a square hole */
  pad: 8,
  radius: 18,
  rim: 3,
  moveMs: 280,
  numberSize: 26,
};
