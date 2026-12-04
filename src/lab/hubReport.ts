/** What every hub got at the settled view (pure): written next to the metrics so that a missing name can be explained. */
import type { Graph } from '../graph/build';
import type { Detail } from '../graph/detail';
import { HUB_TABLE, specOf } from '../graph/hubs';
import type { Positions } from '../graph/layout';
import type { ViewTransform } from '../graph/pick';

type Hub = Extract<Graph['nodes'][number], { kind: 'hub' }>;
const round = (n: number) => Math.round(n * 10) / 10;

export function hubReport(graph: Graph, positions: Positions, view: ViewTransform, detail: Detail, nameOf: (hub: Hub) => string) {
  const tags = new Map(detail.tags.map((tag) => [tag.id, tag]));
  const labels = new Map(detail.labels.map((label) => [label.id, label]));
  const hubs = graph.nodes
    .filter((node): node is Hub => node.kind === 'hub')
    .map((hub) => {
      const at = positions.get(hub.id)!;
      const tag = tags.get(hub.id);
      const label = labels.get(hub.id);
      const box = tag ?? label;
      return {
        id: hub.id,
        kind: hub.hubKind,
        text: nameOf(hub),
        weight: hub.degree,
        required: specOf(HUB_TABLE, hub.hubKind).required,
        dot: { x: round(at.x * view.scale + view.x), y: round(at.y * view.scale + view.y) },
        box: box ? { left: round(box.left), top: round(box.top), width: round(box.width), height: round(box.height) } : null,
        shownAs: tag ? 'tag' : label ? 'label' : 'none',
        reason: tag || label ? null : (detail.unlabelled.get(hub.id) ?? 'unknown'),
      };
    })
    .sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1));
  return { updatedAt: new Date().toISOString(), view, hubs };
}
