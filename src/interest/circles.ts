/** The circles of the interest map, derived from the tagged items (pure; lines are in a separate function). */

/** What the map needs of an item. `topic` is empty until the item is tagged; `names` are 0 to 3 names in display order. */
export type TaggedItem = {
  id: string;
  /** Unix milliseconds */
  savedAt: number;
  topic: string;
  names: readonly string[];
};

/** A name with the number of cards of the circle that carry it. */
export type NameCount = { name: string; count: number };

/** One circle: a topic with its cards. `count` (the size of the circle) is the number of cards. */
export type Circle = {
  topic: string;
  count: number;
  /** Most cards first, equal counts by name */
  names: NameCount[];
  /** Newest first, equal times by id */
  cards: TaggedItem[];
};

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

const newestFirst = (a: TaggedItem, b: TaggedItem) => b.savedAt - a.savedAt || byName(a.id, b.id);

/**
 * The circles as of `asOf` (Unix milliseconds): every tagged item saved at or before that time, grouped by topic.
 * Cumulative, so moving `asOf` forward never removes a circle or lowers a count. Largest circle first, equal counts by topic.
 */
export function circlesAsOf(items: readonly TaggedItem[], asOf: number): Circle[] {
  const cardsOf = new Map<string, TaggedItem[]>();
  for (const item of items) {
    if (item.topic === '' || item.savedAt > asOf) continue;
    const cards = cardsOf.get(item.topic);
    if (cards) cards.push(item);
    else cardsOf.set(item.topic, [item]);
  }
  const circles: Circle[] = [];
  for (const [topic, cards] of cardsOf) {
    cards.sort(newestFirst);
    const counts = new Map<string, number>();
    for (const card of cards) for (const name of new Set(card.names)) counts.set(name, (counts.get(name) ?? 0) + 1);
    const names = [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || byName(a.name, b.name));
    circles.push({ topic, count: cards.length, names, cards });
  }
  return circles.sort((a, b) => b.count - a.count || byName(a.topic, b.topic));
}
