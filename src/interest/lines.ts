/** The lines of the interest map (pure). The rule that links two topics lives only in this file and is never stored. */
import type { TaggedItem } from './circles';

/** Two topics linked by names they share. `a` sorts before `b`. */
export type Line = {
  a: string;
  b: string;
  /** The cards of A and B that carry a shared name, newest first. Their number is `weight`. */
  cardIds: string[];
  /** Number of cards involved: the strength of the line */
  weight: number;
};

/** The same name for the rule: case and full/half width only. Nothing is translated. */
export function normalizeName(name: string): string {
  return name.normalize('NFKC').toLowerCase().trim();
}

const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The lines as of `asOf` (Unix milliseconds), built from the items saved at or before then. Topics A and B are linked when a
 * normalized name appears on a card of A and on a card of B. Cumulative: moving `asOf` forward never removes a line or lowers a
 * weight. May be empty. Heaviest first, then by topic.
 */
export function linesAsOf(items: readonly TaggedItem[], asOf: number): Line[] {
  // name -> topic -> cards that carry it
  const carriers = new Map<string, Map<string, TaggedItem[]>>();
  for (const item of items) {
    if (item.topic === '' || item.savedAt > asOf) continue;
    for (const name of new Set(item.names.map(normalizeName))) {
      if (name === '') continue;
      let topics = carriers.get(name);
      if (!topics) carriers.set(name, (topics = new Map()));
      const cards = topics.get(item.topic);
      if (cards) cards.push(item);
      else topics.set(item.topic, [item]);
    }
  }
  const pairs = new Map<string, { a: string; b: string; cards: Map<string, TaggedItem> }>();
  for (const topics of carriers.values()) {
    if (topics.size < 2) continue;
    const sorted = [...topics.keys()].sort(byText);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const key = JSON.stringify([sorted[i], sorted[j]]);
        let pair = pairs.get(key);
        if (!pair) pairs.set(key, (pair = { a: sorted[i], b: sorted[j], cards: new Map() }));
        for (const card of [...topics.get(sorted[i])!, ...topics.get(sorted[j])!]) pair.cards.set(card.id, card);
      }
    }
  }
  return [...pairs.values()]
    .map(({ a, b, cards }) => {
      const cardIds = [...cards.values()].sort((x, y) => y.savedAt - x.savedAt || byText(x.id, y.id)).map((card) => card.id);
      return { a, b, cardIds, weight: cardIds.length };
    })
    .sort((x, y) => y.weight - x.weight || byText(x.a, y.a) || byText(x.b, y.b));
}
