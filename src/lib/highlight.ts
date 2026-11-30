/** Finding the search terms inside a title (pure; no React Native / Expo). */

/** A stretch of a text, from `start` up to but not including `end` (UTF-16 offsets) */
export type Range = { start: number; end: number };

export type Segment = { text: string; match: boolean };

const escapeRegExp = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Where the terms of the query occur in the text. Terms are separated by whitespace (full-width spaces too),
 * letter case is ignored, and every character of a term is a plain character. Overlapping or touching
 * stretches are merged, so the result is in order and never overlaps. No terms, no ranges.
 */
export function matchRanges(text: string, query: string): Range[] {
  const terms = query.split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];
  const found: Range[] = [];
  for (const term of terms) {
    // The lookahead lets occurrences of one term overlap each other.
    for (const match of text.matchAll(new RegExp(`(?=(${escapeRegExp(term)}))`, 'giu'))) {
      found.push({ start: match.index, end: match.index + match[1].length });
    }
  }
  found.sort((a, b) => a.start - b.start);
  const merged: Range[] = [];
  for (const range of found) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  return merged;
}

/** The text cut into stretches that match the query and stretches that do not, in order. */
export function highlightSegments(text: string, query: string): Segment[] {
  const segments: Segment[] = [];
  let at = 0;
  for (const { start, end } of matchRanges(text, query)) {
    if (start > at) segments.push({ text: text.slice(at, start), match: false });
    segments.push({ text: text.slice(start, end), match: true });
    at = end;
  }
  if (at < text.length) segments.push({ text: text.slice(at), match: false });
  return segments;
}
