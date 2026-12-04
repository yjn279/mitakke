/** What to draw for a view, decided from the space on screen (pure): no count of items is compared against a limit. */
import type { Graph } from './build';
import { dotDiameter, hubDotDiameter, hubDotScale, lineDensity, lineOpacity } from './dots';
import type { Size } from './fit';
import { HUB_TABLE, hubDiameter, labelPriority, specOf } from './hubs';
import { placeLabels, type Box, type LabelCandidate } from './labels';
import type { Positions } from './layout';
import type { ViewTransform } from './pick';
import { pickHubTags, pickStickers, tagSize, type TagPlacement } from './stickers';

/** Labels together cover at most this share of the screen */
export const LABEL_AREA_SHARE = 0.25;
/** Gap between a hub's dot and its label, in points */
export const LABEL_GAP = 4;
/** How much farther from the dot each further ring of places for a label lies, in points */
const LABEL_STEP = 14;

export type Detail = {
  /** Item node ids drawn as stickers */
  stickers: string[];
  /** Hub node ids drawn as tags, with their boxes */
  tags: TagPlacement[];
  /** Hub node ids that get a label, with the label's box on screen and where it sits relative to its hub's dot */
  labels: (Box & { id: string; dx: number; dy: number })[];
  /** Diameter of an item's dot, in points on screen */
  dotDiameter: number;
  /** Opacity of the lines */
  lineOpacity: number;
  /** How much hub dots shrink on screen, 1 being full size (see `hubDotScale`) */
  hubScale: number;
  /** Why a hub has no label (only when `explain` is set): hubs drawn as tags are not listed */
  unlabelled: Map<string, string>;
};

export type DetailInput = {
  graph: Graph;
  positions: Positions;
  /** The middle distance between neighbouring items, in layout units (see `itemSpacing`) */
  spacing: number;
  /** The middle distance between neighbouring hubs, in layout units. Infinity when hubs are not crowded. */
  hubSpacing?: number;
  view: ViewTransform;
  size: Size;
  /** The text of a hub's tag and label */
  nameOf: (hub: Extract<Graph['nodes'][number], { kind: 'hub' }>) => string;
  /** The size of a hub's label text (the drawing code measures it; a test estimates it) */
  measure: (hub: Extract<Graph['nodes'][number], { kind: 'hub' }>) => {
    width: number;
    height: number;
  };
  /** Hubs for which a label must not be chosen */
  skipLabel?: (id: string) => boolean;
  /** Fill `unlabelled` (for the lab's report; costs a string per hub) */
  explain?: boolean;
};

/**
 * Tags first (they are the largest), then labels where no tag is (the heaviest hub first, whatever its kind), then
 * stickers where neither is. Each looks at the view's screen space only, so a view of 10 items and a view of 10,000 follow the same rule.
 */
export function levelOfDetail({
  graph,
  positions,
  spacing,
  hubSpacing = Infinity,
  view,
  size,
  nameOf,
  measure,
  skipLabel,
  explain = false,
}: DetailInput): Detail {
  const hubScale = hubDotScale(hubSpacing * view.scale);
  const hubs = graph.nodes.filter((node) => node.kind === 'hub');
  const items: { id: string; x: number; y: number }[] = [];
  for (const node of graph.nodes) {
    if (node.kind !== 'item') continue;
    const at = positions.get(node.id)!;
    items.push({ id: node.id, x: at.x, y: at.y });
  }

  const tags = pickHubTags(
    hubs.map((hub) => {
      const spec = specOf(HUB_TABLE, hub.hubKind);
      const at = positions.get(hub.id)!;
      const { width, height } = tagSize(nameOf(hub), spec.byPlatform);
      return {
        id: hub.id,
        x: at.x,
        y: at.y,
        width,
        height,
        required: spec.required,
        priority: labelPriority(spec, hub.degree),
      };
    }),
    view,
    size,
  );
  const tagged = new Set(tags.map((tag) => tag.id));

  const unlabelled = new Map<string, string>();
  const candidates: LabelCandidate[] = [];
  const anchors = new Map<string, { x: number; y: number }>();
  for (const hub of hubs) {
    if (tagged.has(hub.id)) continue;
    if (skipLabel?.(hub.id)) {
      unlabelled.set(hub.id, 'skipped by the caller');
      continue;
    }
    const at = positions.get(hub.id)!;
    const x = at.x * view.scale + view.x;
    const y = at.y * view.scale + view.y;
    if (x < 0 || x > size.width || y < 0 || y > size.height) {
      if (explain) unlabelled.set(hub.id, 'offscreen');
      continue;
    }
    const spec = specOf(HUB_TABLE, hub.hubKind);
    const { width, height } = measure(hub);
    const reach = hubDotDiameter(hubDiameter(spec, hub.degree), hubScale) / 2 + LABEL_GAP;
    // Under the dot first; when that place is taken: above, right, left, then the diagonals, then the same a little farther out
    const boxAt = (left: number, top: number): Box => ({
      left,
      top,
      width,
      height,
    });
    const alternatives = (): Box[] => {
      const list: Box[] = [];
      for (const extra of [0, LABEL_STEP, 2 * LABEL_STEP]) {
        const r = reach + extra;
        const d = r * 0.75;
        if (extra > 0) list.push(boxAt(x - width / 2, y + r), boxAt(x - width / 2, y - r - height));
        else list.push(boxAt(x - width / 2, y - r - height), boxAt(x + r, y - height / 2), boxAt(x - r - width, y - height / 2));
        list.push(boxAt(x + d, y + d), boxAt(x - d - width, y + d), boxAt(x + d, y - d - height), boxAt(x - d - width, y - d - height));
        if (extra > 0) list.push(boxAt(x + r, y - height / 2), boxAt(x - r - width, y - height / 2));
      }
      return list;
    };
    candidates.push({
      id: hub.id,
      ...boxAt(x - width / 2, y + reach),
      required: spec.required,
      priority: labelPriority(spec, hub.degree),
      alternatives,
    });
    anchors.set(hub.id, { x, y });
  }
  const skipped = explain ? unlabelled : undefined;
  const shown = placeLabels(candidates, size.width, tags, size.width * size.height * LABEL_AREA_SHARE, skipped);
  const stickers = pickStickers(items, view, size, undefined, [...tags, ...shown.values()]);

  return {
    stickers,
    tags,
    labels: [...shown].map(([id, box]) => ({
      id,
      ...box,
      dx: box.left - anchors.get(id)!.x,
      dy: box.top - anchors.get(id)!.y,
    })),
    dotDiameter: dotDiameter(spacing * view.scale),
    lineOpacity: lineOpacity(lineDensity(graph, positions, view, size)),
    hubScale,
    unlabelled,
  };
}
