/** What to draw for a view, decided from the space on screen (pure): no count of items is compared against a limit. */
import type { Graph } from './build';
import { dotDiameter, hubDotDiameter, hubDotScale, lineDensity, lineOpacity } from './dots';
import type { Size } from './fit';
import { HUB_TABLE, hubDiameter, labelPriority, specOf } from './hubs';
import { chooseLabels, type Box, type LabelCandidate } from './labels';
import type { Positions } from './layout';
import type { ViewTransform } from './pick';
import { pickHubTags, pickStickers, stickerBox, tagSize, type TagPlacement } from './stickers';

/** Labels together cover at most this share of the screen */
export const LABEL_AREA_SHARE = 0.25;
/** Gap between a hub's dot and its label, in points */
export const LABEL_GAP = 4;

export type Detail = {
  /** Item node ids drawn as stickers */
  stickers: string[];
  /** Hub node ids drawn as tags, with their boxes */
  tags: TagPlacement[];
  /** Hub node ids that get a label under their dot, with the label's box */
  labels: LabelCandidate[];
  /** Diameter of an item's dot, in points on screen */
  dotDiameter: number;
  /** Opacity of the lines */
  lineOpacity: number;
  /** How much hub dots shrink on screen, 1 being full size (see `hubDotScale`) */
  hubScale: number;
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
  measure: (hub: Extract<Graph['nodes'][number], { kind: 'hub' }>) => { width: number; height: number };
  /** Hubs for which a label must not be chosen */
  skipLabel?: (id: string) => boolean;
};

/**
 * Tags first (they are the largest), then stickers where no tag is, then labels where neither is. Each looks at the
 * view's screen space only, so a view of 10 items and a view of 10,000 follow the same rule.
 */
export function levelOfDetail({ graph, positions, spacing, hubSpacing = Infinity, view, size, nameOf, measure, skipLabel }: DetailInput): Detail {
  const hubScale = hubDotScale(hubSpacing * view.scale);
  const hubs = graph.nodes.filter((node) => node.kind === 'hub');
  const items = graph.nodes.filter((node) => node.kind === 'item').map((node) => ({ id: node.id, ...positions.get(node.id)! }));

  const tags = pickHubTags(
    hubs.map((hub) => {
      const spec = specOf(HUB_TABLE, hub.hubKind);
      return {
        id: hub.id,
        ...positions.get(hub.id)!,
        ...tagSize(nameOf(hub), spec.byPlatform),
        required: spec.required,
        priority: labelPriority(spec, hub.degree),
      };
    }),
    view,
    size,
  );
  const tagged = new Set(tags.map((tag) => tag.id));
  const stickers = pickStickers(items, view, size, undefined, tags);
  const obstacles: Box[] = [...tags, ...stickers.map((id) => stickerBox({ id, ...positions.get(id)! }, view))];

  const candidates: LabelCandidate[] = [];
  for (const hub of hubs) {
    if (tagged.has(hub.id) || skipLabel?.(hub.id)) continue;
    const at = positions.get(hub.id)!;
    const x = at.x * view.scale + view.x;
    const y = at.y * view.scale + view.y;
    if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
    const spec = specOf(HUB_TABLE, hub.hubKind);
    const { width, height } = measure(hub);
    candidates.push({
      id: hub.id,
      left: x - width / 2,
      top: y + hubDotDiameter(hubDiameter(spec, hub.degree), hubScale) / 2 + LABEL_GAP,
      width,
      height,
      required: spec.required,
      priority: labelPriority(spec, hub.degree),
    });
  }
  const shown = chooseLabels(candidates, size.width, obstacles, size.width * size.height * LABEL_AREA_SHARE);

  return {
    stickers,
    tags,
    labels: candidates.filter((candidate) => shown.has(candidate.id)),
    dotDiameter: dotDiameter(spacing * view.scale),
    lineOpacity: lineOpacity(lineDensity(graph, positions, view, size)),
    hubScale,
  };
}
