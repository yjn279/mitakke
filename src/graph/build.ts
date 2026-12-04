/** Builds the connection graph from saved items (pure). */
import { commonSiteName, siteKeyOf } from '../lib/site';
import type { Platform } from '../lib/url';
import type { HubKind } from './hubs';

export type GraphItem = {
  id: string;
  platform: Platform;
  domain: string;
  author: string;
  /** The recorded site name; empty before the details are fetched */
  site: string;
  savedAt: number;
};


export type GraphNode =
  | { id: string; kind: 'item'; platform: Platform; itemId: string }
  | { id: string; kind: 'hub'; hubKind: HubKind; platform: Platform; label: string; degree: number };

/** An edge always runs from an item node to a hub node. Both are indexes into `nodes`. */
export type GraphEdge = { source: number; target: number };

export type Graph = { nodes: GraphNode[]; edges: GraphEdge[] };

/** The key shared by the items of one hub, or null if the item has no such hub. */
const authorKey = (item: GraphItem) => {
  const author = item.author.trim().toLowerCase();
  return author === '' ? null : `author:${item.platform}:${author}`;
};
const domainKey = (item: GraphItem) =>
  item.platform === 'web' && item.domain.trim() !== '' ? `domain:${item.domain.trim().toLowerCase()}` : null;

/**
 * Every item connects to its platform hub. An author hub exists when the same author on the same platform has
 * two or more items; a domain hub exists when two or more web items share a domain, and it is named after the
 * site name most of those items use (equal counts: the most recent item's).
 * The result does not depend on the order of `items`.
 */
export function buildGraph(items: GraphItem[]): Graph {
  const sorted = [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const counts = new Map<string, number>();
  const members = new Map<string, GraphItem[]>();
  const keysOf = (item: GraphItem) => [`platform:${item.platform}`, authorKey(item), domainKey(item)];
  for (const item of sorted) {
    for (const key of keysOf(item)) {
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
      const list = members.get(key);
      if (list) list.push(item);
      else members.set(key, [item]);
    }
  }

  const hubs = new Map<string, GraphNode & { kind: 'hub' }>();
  const edges: { item: GraphItem; hub: string }[] = [];
  for (const item of sorted) {
    for (const key of keysOf(item)) {
      if (!key) continue;
      const count = counts.get(key) ?? 0;
      const isPlatform = key.startsWith('platform:');
      if (!isPlatform && count < 2) continue;
      if (!hubs.has(key)) {
        const hubKind: HubKind = isPlatform ? 'platform' : key.startsWith('author:') ? 'author' : 'domain';
        const label = hubKind === 'author' ? item.author.trim() : hubKind === 'domain' ? commonSiteName(members.get(key)!) : item.platform;
        hubs.set(key, { id: key, kind: 'hub', hubKind, platform: item.platform, label, degree: count });
      }
      edges.push({ item, hub: key });
    }
  }

  const hubNodes = [...hubs.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  // Two domain hubs of one name (ja.wikipedia.org and en.wikipedia.org are both "Wikipedia") are told apart by what
  // comes before the registered part of their domain: "Wikipedia (ja)"
  const named = new Map<string, (GraphNode & { kind: 'hub' })[]>();
  for (const hub of hubNodes) {
    if (hub.hubKind !== 'domain') continue;
    const same = named.get(siteKeyOf(hub.label));
    if (same) same.push(hub);
    else named.set(siteKeyOf(hub.label), [hub]);
  }
  for (const same of named.values()) {
    if (same.length < 2) continue;
    for (const hub of same) {
      const domain = hub.id.slice('domain:'.length);
      const front = domain.split('.').slice(0, -2).join('.');
      hub.label = `${hub.label} (${front === '' ? domain : front})`;
    }
  }
  const nodes: GraphNode[] = [
    ...hubNodes,
    ...sorted.map((item): GraphNode => ({ id: `item:${item.id}`, kind: 'item', platform: item.platform, itemId: item.id })),
  ];
  const index = new Map(nodes.map((node, i) => [node.id, i]));
  return {
    nodes,
    edges: edges.map(({ item, hub }) => ({ source: index.get(`item:${item.id}`)!, target: index.get(hub)! })),
  };
}

/** Identifies the structure. The layout is recomputed only when this changes. */
export function graphSignature(graph: Graph): string {
  const ids = graph.nodes.map((node) => node.id);
  return `${ids.join(',')}|${graph.edges.map((e) => `${e.source}-${e.target}`).join(',')}`;
}
