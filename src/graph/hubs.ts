/**
 * The one table that describes the kinds of hubs. Layout, drawing and label choice read a hub's behaviour from here;
 * adding a kind of hub (a topic, say) is adding a row. Only this file and `build.ts` name the kinds.
 */

/** The name of a kind of hub: a key of the table in use */
export type HubKind = string;

export type HubSpec = {
  /**
   * Where the kind sits in the hierarchy. 0 is the broadest (a platform holds many authors); a larger tier is
   * narrower and sits inside the tiers before it. An item gathers around its narrowest hub.
   */
  tier: number;
  /** Size of the hub's dot on screen, in points: `min` for a hub of one item, growing to `max` for a large one */
  diameter: { min: number; max: number };
  /** `platform`: the colour of its platform. `site`: the colour of the site it is named after. */
  color: 'platform' | 'site';
  /** The hub stands for its platform: it is named, drawn and tagged by the platform (name and icon), not by its own label */
  byPlatform: boolean;
  /** Its label is always shown, ahead of the other kinds */
  required: boolean;
};

export type HubTable = Readonly<Record<HubKind, HubSpec>>;

export const HUB_TABLE = {
  platform: { tier: 0, diameter: { min: 16, max: 16 }, color: 'platform', byPlatform: true, required: true },
  author: { tier: 1, diameter: { min: 11, max: 11 }, color: 'platform', byPlatform: false, required: false },
  domain: { tier: 1, diameter: { min: 11, max: 11 }, color: 'site', byPlatform: false, required: false },
} as const satisfies HubTable;

/** The row of `kind`. An unknown kind is a mistake in the table or the graph, so it fails. */
export function specOf(table: HubTable, kind: HubKind): HubSpec {
  const spec = table[kind];
  if (!spec) throw new Error(`Unknown hub kind: ${kind}`);
  return spec;
}

/** Degree at which a hub's dot reaches its largest size */
const FULL_SIZE_DEGREE = 1000;

/** The dot's diameter on screen for a hub with `degree` connected items, between the row's `min` and `max` */
export function hubDiameter(spec: HubSpec, degree: number): number {
  const { min, max } = spec.diameter;
  const grown = Math.min(1, Math.log2(Math.max(degree, 1)) / Math.log2(FULL_SIZE_DEGREE));
  return min + (max - min) * grown;
}

/** Order of the optional labels: a broader tier first, then the hub with more connected items */
export const labelPriority = (spec: HubSpec, degree: number): number => degree - spec.tier * 1e6;
