import type { CardLook } from './card';
import { border, fontSize, layout, lineHeight, spacing } from '../theme';

/** Width / height of a photo, kept within the range the cards allow */
export function clampRatio(width: number, height: number): number {
  const { min, max } = layout.photoRatio;
  if (!(width > 0) || !(height > 0)) return 1;
  return Math.min(max, Math.max(min, width / height));
}

/**
 * The size of a photo that fills a square of `side` with `cover`: its short side is `side` and the long side overhangs.
 * Loading the photo at this size keeps it sharp, because it is decoded to fit inside the view, not to fill it.
 */
export function coverBox(ratio: number, side: number): { width: number; height: number } {
  return ratio >= 1 ? { width: side * ratio, height: side } : { width: side, height: side / ratio };
}

/** Width of one card column on a screen of this width */
export function columnWidth(screenWidth: number): number {
  return (screenWidth - layout.cardMargin * 2 - layout.columnGap) / 2;
}

/** Height of a photo inside a photo sticker */
export function photoHeight(cardWidth: number, ratio: number): number {
  return (cardWidth - border.photoSticker * 2) / ratio;
}

// Characters wider than a Latin letter: CJK, Hangul, full-width forms and anything outside the basic plane (emoji)
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{10000}-\u{1ffff}]/u;
/** Width of a Latin letter relative to the font size, on average */
const NARROW_EM = 0.55;

/** How many lines the text takes in a box of this width, at most `maxLines` */
export function textLines(text: string, size: number, width: number, maxLines: number): number {
  let lines = 1;
  let used = 0;
  for (const char of text) {
    if (char === '\n') {
      lines += 1;
      used = 0;
    } else {
      const em = (WIDE.test(char) ? 1 : NARROW_EM) * size;
      if (used + em > width) {
        lines += 1;
        used = 0;
      }
      used += em;
    }
    if (lines >= maxLines) return maxLines;
  }
  return lines;
}

/** Height of one line of the caption */
const CAPTION_LINE = fontSize.caption * 1.25;
/** Space above the caption */
const CAPTION_GAP = 6;

export type CardShape = CardLook & {
  title: string;
  /** The line about a failed or pending fetch; empty when there is none */
  note: string;
};

/** The height of a card, from its content, including the gap above it. Photos follow their ratio and memos the length of the title. */
export function estimateHeight(card: CardShape, width: number): number {
  const photo = card.kind === 'photo';
  const titleSize = photo ? fontSize.photoTitle : fontSize.memoTitle;
  const titleLine = titleSize * (photo ? lineHeight.photoTitle : lineHeight.memoTitle);
  const textWidth = photo
    ? width - border.photoSticker * 2 - spacing.medium * 2
    : width - layout.memoPadding.horizontal * 2;
  const titleLinesCount = textLines(card.title, titleSize, textWidth, photo ? layout.titleLines.photo : layout.titleLines.memo);
  const noteLines = card.note === '' ? 0 : textLines(card.note, fontSize.caption, textWidth - 16, Infinity);
  const text = titleLinesCount * titleLine + CAPTION_GAP + CAPTION_LINE + noteLines * CAPTION_LINE;
  const body = photo
    ? border.photoSticker * 2 + photoHeight(width, card.ratio) + 10 + text + 6
    : layout.memoPadding.top + text + layout.memoPadding.bottom;
  return layout.cardGap + body;
}

/**
 * Deals the cards, in order, to whichever column is lower so far (the left one when level).
 * Returns the item positions of each column. The two bottoms never differ by more than the tallest card.
 */
export function assignColumns(heights: number[]): [number[], number[]] {
  const columns: [number[], number[]] = [[], []];
  const bottoms = [0, 0];
  heights.forEach((height, index) => {
    const side = bottoms[1] < bottoms[0] ? 1 : 0;
    columns[side].push(index);
    bottoms[side] += height;
  });
  return columns;
}
