/** What the sheet of a tapped circle shows (pure) */
import type { Circle, NameCount, TaggedItem } from './circles';

export type SheetData = {
  /** The concrete names of the circle as of the date, most cards first. Empty when the circle has no card yet. */
  chips: NameCount[];
  /** The chip in use, or null for all. A name that has no card as of the date counts as none. */
  name: string | null;
  /** Newest first, narrowed to `name` when there is one */
  cards: TaggedItem[];
};

/** The circle's names and cards, narrowed to one name. `circle` is the circle as of the slider's date, or undefined if it has no card yet. */
export function sheetData(circle: Circle | undefined, name: string | null): SheetData {
  if (!circle) return { chips: [], name: null, cards: [] };
  const active = name !== null && circle.names.some((chip) => chip.name === name) ? name : null;
  return {
    chips: circle.names,
    name: active,
    cards: active === null ? circle.cards : circle.cards.filter((card) => card.names.includes(active)),
  };
}
