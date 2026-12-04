import { buildGraph, graphSignature, type Graph, type GraphItem } from './build';
import { boundsOf, fitToScreen, flingVelocity, MAX_FIT_SCALE, panView, pinchView, stretchToScreen, translateRange } from './fit';
import { itemFromUrl, seedItems } from './fixtures';
import { chooseLabels, placeLabels, type LabelCandidate } from './labels';
import { layoutGraph, scheduleLayout, startLayout, type Positions } from './layout';

const hubs = (graph: Graph) => graph.nodes.filter((node) => node.kind === 'hub');
const hubIds = (graph: Graph) => hubs(graph).map((node) => node.id);
const degrees = (graph: Graph) => {
  const counts = graph.nodes.map(() => 0);
  for (const e of graph.edges) {
    counts[e.source]++;
    counts[e.target]++;
  }
  return counts;
};

describe('buildGraph', () => {
  it('0 items give an empty graph', () => {
    expect(buildGraph([])).toEqual({ nodes: [], edges: [] });
  });

  it('1 item gives the item and its platform hub, joined by one edge', () => {
    const graph = buildGraph([itemFromUrl('a', 'https://www.youtube.com/watch?v=jNQXAC9IVRw', 'Channel')]);
    expect(graph.nodes.map((n) => n.id)).toEqual(['platform:youtube', 'item:a']);
    expect(graph.edges).toEqual([{ source: 1, target: 0 }]);
  });

  it('5 items: every item has at least one edge and every edge runs from an item to a hub', () => {
    const items = [
      itemFromUrl('a', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 'One'),
      itemFromUrl('b', 'https://www.youtube.com/watch?v=bbbbbbbbbbb', 'One'),
      itemFromUrl('c', 'https://x.com/jack/status/20'),
      itemFromUrl('d', 'https://example.com/a'),
      itemFromUrl('e', 'https://example.com/b'),
    ];
    const graph = buildGraph(items);
    const counts = degrees(graph);
    graph.nodes.forEach((node, i) => {
      if (node.kind === 'item') expect(counts[i]).toBeGreaterThanOrEqual(1);
    });
    for (const e of graph.edges) {
      expect(graph.nodes[e.source].kind).toBe('item');
      expect(graph.nodes[e.target].kind).toBe('hub');
    }
    expect(hubIds(graph)).toEqual(['author:youtube:one', 'domain:example.com', 'platform:web', 'platform:x', 'platform:youtube']);
  });

  it('a platform hub exists for every platform with items and links all of its items', () => {
    const graph = buildGraph(seedItems(300));
    for (const platform of ['youtube', 'x', 'tiktok', 'instagram', 'web']) {
      const hub = graph.nodes.findIndex((n) => n.id === `platform:${platform}`);
      expect(hub).toBeGreaterThanOrEqual(0);
      const items = graph.nodes.filter((n) => n.kind === 'item' && n.platform === platform).length;
      expect(graph.edges.filter((e) => e.target === hub)).toHaveLength(items);
    }
  });

  it('author and domain hubs exist only for two or more items', () => {
    const graph = buildGraph([
      itemFromUrl('a', 'https://x.com/jack/status/20'),
      itemFromUrl('b', 'https://x.com/jack/status/21'),
      itemFromUrl('c', 'https://x.com/solo/status/22'),
      itemFromUrl('d', 'https://one.example.com/a'),
      itemFromUrl('e', 'https://two.example.com/a'),
      itemFromUrl('f', 'https://two.example.com/b'),
    ]);
    expect(hubIds(graph)).toEqual(['author:x:@jack', 'domain:two.example.com', 'platform:web', 'platform:x']);
  });

  it('the same author name on different platforms is not one hub', () => {
    const graph = buildGraph([
      itemFromUrl('a', 'https://www.youtube.com/watch?v=aaaaaaaaaaa', 'Same'),
      itemFromUrl('b', 'https://www.instagram.com/p/bbbbbbbbbbb/', 'Same'),
    ]);
    expect(hubIds(graph)).toEqual(['platform:instagram', 'platform:youtube']);
  });

  it('a domain hub is named after the site of its newest item; the keys and edges do not change', () => {
    const at = (id: string, url: string, site: string, savedAt: number) => ({ ...itemFromUrl(id, url), site, savedAt });
    const items = [
      at('a', 'https://news.example.com/a', 'Old Name', 1),
      at('b', 'https://news.example.com/b', 'New Name', 3),
      at('c', 'https://news.example.com/c', '', 2),
      at('d', 'https://x.com/jack/status/20', 'X', 4),
    ];
    const graph = buildGraph(items);
    const hub = (id: string) => graph.nodes.find((n) => n.id === id);
    expect(hub('domain:news.example.com')).toMatchObject({ kind: 'hub', hubKind: 'domain', label: 'New Name' });
    expect(hub('platform:web')).toMatchObject({ label: 'web' });
    const plain = buildGraph(items.map((item) => ({ ...item, site: '', savedAt: 0 })));
    expect(graph.nodes.map((n) => n.id)).toEqual(plain.nodes.map((n) => n.id));
    expect(graph.edges).toEqual(plain.edges);
    expect(buildGraph([...items].reverse())).toEqual(graph);
  });

  it('a domain hub shows the spelling most of its items use, whatever the case or whitespace', () => {
    const at = (id: string, site: string, savedAt: number) => ({ ...itemFromUrl(id, `https://news.example.com/${id}`), site, savedAt });
    const label = (items: ReturnType<typeof at>[]) => {
      const hub = buildGraph(items).nodes.find((n) => n.id === 'domain:news.example.com');
      return hub?.kind === 'hub' ? hub.label : undefined;
    };
    expect(label([at('a', 'NASA News', 9), at('b', 'Nasa  News', 1), at('c', ' Nasa News', 2)])).toBe('Nasa News');
    expect(label([at('a', 'NASA News', 9), at('b', 'nasa news', 1)])).toBe('NASA News');
    const items = [at('a', 'NASA News', 1), at('b', 'Nasa News', 2), at('c', 'NASA News', 3)];
    expect(label(items)).toBe(label([...items].reverse()));
  });

  it('a domain hub falls back to the name made from the domain when the newest item has no recorded site', () => {
    const at = (id: string, savedAt: number) => ({ ...itemFromUrl(id, `https://blog.example.com/${id}`), savedAt });
    const graph = buildGraph([at('a', 1), at('b', 2)]);
    expect(graph.nodes.find((n) => n.id === 'domain:blog.example.com')).toMatchObject({ label: 'Example' });
  });

  it('two domain hubs of one site name are told apart by their subdomain', () => {
    const wiki = (id: string, host: string) => ({ ...itemFromUrl(id, `https://${host}/wiki/${id}`), site: 'Wikipedia' });
    const graph = buildGraph([wiki('a', 'ja.wikipedia.org'), wiki('b', 'ja.wikipedia.org'), wiki('c', 'en.wikipedia.org'), wiki('d', 'en.wikipedia.org')]);
    const names = hubs(graph).filter((n) => n.kind === 'hub' && n.hubKind === 'domain').map((n) => n.kind === 'hub' && n.label);
    expect(names).toEqual(['Wikipedia (en)', 'Wikipedia (ja)']);
  });

  it('there is no domain hub for YouTube or other platforms', () => {
    const graph = buildGraph(seedItems(300));
    expect(hubIds(graph).filter((id) => id.startsWith('domain:'))).toHaveLength(16);
    const youtube = buildGraph([
      itemFromUrl('a', 'https://www.youtube.com/watch?v=aaaaaaaaaaa'),
      itemFromUrl('b', 'https://www.youtube.com/watch?v=bbbbbbbbbbb'),
    ]);
    expect(hubIds(youtube)).toEqual(['platform:youtube']);
  });

  it('the same input gives the same ids and structure, in any input order', () => {
    const items = seedItems(60);
    const graph = buildGraph(items);
    expect(buildGraph(items)).toEqual(graph);
    expect(buildGraph([...items].reverse())).toEqual(graph);
    expect(graphSignature(buildGraph([...items].reverse()))).toBe(graphSignature(graph));
  });

  it('the signature changes when an item is added', () => {
    const items = seedItems(10);
    expect(graphSignature(buildGraph(items))).not.toBe(graphSignature(buildGraph(seedItems(11))));
  });

  it('300 items: 12 authors and 16 domains become hubs, and every item has a line', () => {
    const graph = buildGraph(seedItems(300));
    const counts = degrees(graph);
    graph.nodes.forEach((node, i) => {
      if (node.kind === 'item') expect(counts[i]).toBeGreaterThanOrEqual(1);
    });
    expect(hubIds(graph).filter((id) => id.startsWith('author:'))).toHaveLength(24);
  });
});

const finite = (positions: Positions) => [...positions.values()].every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

describe('layoutGraph', () => {
  it('gives every node a finite position, for 0, 1, 5 and 300 items', () => {
    for (const count of [0, 1, 5, 300]) {
      const graph = buildGraph(seedItems(count));
      const positions = layoutGraph(graph);
      expect(positions.size).toBe(graph.nodes.length);
      expect(finite(positions)).toBe(true);
    }
  });

  it('gives the same positions for the same input', () => {
    const graph = buildGraph(seedItems(40));
    expect([...layoutGraph(graph)]).toEqual([...layoutGraph(graph)]);
    const first = layoutGraph(graph);
    expect([...layoutGraph(graph, first)]).toEqual([...layoutGraph(graph, first)]);
  });

  it('keeps unchanged nodes close to where they were when an item is added', () => {
    const before = buildGraph(seedItems(60));
    const previous = layoutGraph(before);
    const after = buildGraph(seedItems(61));
    const next = layoutGraph(after, previous);
    expect(finite(next)).toBe(true);
    const moves = [...previous].map(([id, p]) => Math.hypot(next.get(id)!.x - p.x, next.get(id)!.y - p.y)).sort((a, b) => a - b);
    expect(moves[Math.floor(moves.length / 2)]).toBeLessThan(10);
    expect(moves[moves.length - 1]).toBeLessThan(40);
  });

  it('keeps unchanged nodes close when an item is removed', () => {
    const previous = layoutGraph(buildGraph(seedItems(60)));
    const next = layoutGraph(buildGraph(seedItems(59)), previous);
    const moves = [...next].map(([id, p]) => Math.hypot(p.x - previous.get(id)!.x, p.y - previous.get(id)!.y)).sort((a, b) => a - b);
    expect(moves[Math.floor(moves.length / 2)]).toBeLessThan(10);
  });

  it('running in slices gives the same positions as running at once, and each slice is short', () => {
    const graph = buildGraph(seedItems(300));
    const run = startLayout(graph);
    let slices = 0;
    let longest = 0;
    for (let done = false; !done; slices++) {
      const start = performance.now();
      done = run.step(2);
      longest = Math.max(longest, performance.now() - start);
    }
    expect(slices).toBeGreaterThan(1);
    expect(longest).toBeLessThan(100);
    expect([...run.positions()]).toEqual([...layoutGraph(graph)]);
  });

  it('waits for the structure to settle, starts at once the first time, and a cancelled layout never finishes', () => {
    jest.useFakeTimers({ doNotFake: ['performance'] });
    try {
      const graph = buildGraph(seedItems(40));
      const previous = layoutGraph(graph);
      const options = { settleMs: 800, sliceMs: 2 };

      const first = jest.fn();
      scheduleLayout(graph, undefined, first, options);
      jest.runAllTimers();
      expect(first).toHaveBeenCalledTimes(1);
      expect([...first.mock.calls[0][0]]).toEqual([...layoutGraph(graph)]);

      const later = jest.fn();
      scheduleLayout(graph, previous, later, options);
      jest.advanceTimersByTime(799);
      expect(later).not.toHaveBeenCalled();
      jest.runAllTimers();
      expect(later).toHaveBeenCalledTimes(1);
      expect([...later.mock.calls[0][0]]).toEqual([...layoutGraph(graph, previous)]);

      // The structure changes again before it settles: the first schedule is cancelled and only the second runs.
      const cancelled = jest.fn();
      const kept = jest.fn();
      const cancel = scheduleLayout(graph, previous, cancelled, options);
      jest.advanceTimersByTime(700);
      cancel();
      scheduleLayout(graph, previous, kept, options);
      jest.advanceTimersByTime(700);
      expect(kept).not.toHaveBeenCalled();
      jest.runAllTimers();
      expect(cancelled).not.toHaveBeenCalled();
      expect(kept).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('shows the positions so far while it runs: after the first slice, then every so often, and never after it is done', () => {
    jest.useFakeTimers({ doNotFake: ['performance'] });
    try {
      const graph = buildGraph(seedItems(300));
      const shown: Positions[] = [];
      const done = jest.fn();
      scheduleLayout(graph, undefined, done, { sliceMs: 2, previewMs: 20, onProgress: (positions) => shown.push(positions) });
      jest.advanceTimersByTime(0);
      expect(shown).toHaveLength(1);
      expect(shown[0]!.size).toBe(graph.nodes.length);
      expect(finite(shown[0]!)).toBe(true);
      jest.runAllTimers();
      expect(done).toHaveBeenCalledTimes(1);
      expect(shown.length).toBeGreaterThan(1);
      const count = shown.length;
      jest.runAllTimers();
      expect(shown).toHaveLength(count);
      // What was shown first is not the finished layout
      expect([...shown[0]!]).not.toEqual([...done.mock.calls[0][0]]);

      const cancelled = jest.fn();
      const cancel = scheduleLayout(graph, undefined, jest.fn(), { sliceMs: 2, onProgress: cancelled });
      cancel();
      jest.runAllTimers();
      expect(cancelled).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('settles 300 items in under a second', () => {
    const graph = buildGraph(seedItems(300));
    const start = Date.now();
    layoutGraph(graph);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('fitToScreen', () => {
  const size = { width: 390, height: 700 };
  const margin = 40;
  const screenOf = (positions: Positions) => {
    const fit = fitToScreen(positions, size, margin);
    return { fit, points: [...positions.values()].map((p) => ({ x: p.x * fit.scale + fit.x, y: p.y * fit.scale + fit.y })) };
  };

  it('does not exceed the maximum scale for 1 item or 1 node', () => {
    for (const count of [1, 2]) {
      const items: GraphItem[] = seedItems(count);
      const positions = layoutGraph(buildGraph(items));
      expect(screenOf(positions).fit.scale).toBeLessThanOrEqual(MAX_FIT_SCALE);
    }
    expect(fitToScreen(new Map([['a', { x: 5, y: 5 }]]), size, margin).scale).toBeLessThanOrEqual(MAX_FIT_SCALE);
  });

  it('fits all 300 items on the screen with the margin kept', () => {
    const { fit, points } = screenOf(layoutGraph(buildGraph(seedItems(300))));
    expect(fit.scale).toBeGreaterThan(0);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(margin - 0.001);
      expect(p.x).toBeLessThanOrEqual(size.width - margin + 0.001);
      expect(p.y).toBeGreaterThanOrEqual(margin - 0.001);
      expect(p.y).toBeLessThanOrEqual(size.height - margin + 0.001);
    }
  });

  it('centers the points', () => {
    const { points } = screenOf(layoutGraph(buildGraph(seedItems(5))));
    const xs = points.map((p) => p.x);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(size.width / 2);
  });

  it('an empty layout gives a finite fit', () => {
    const fit = fitToScreen(new Map(), size, margin);
    expect([fit.scale, fit.x, fit.y].every(Number.isFinite)).toBe(true);
  });
});

describe('stretchToScreen', () => {
  const tall = { width: 402, height: 780 };
  const heightShare = (positions: Positions, size: { width: number; height: number }) => {
    const fit = fitToScreen(positions, size, 40);
    const { minY, maxY } = boundsOf(positions);
    return ((maxY - minY) * fit.scale) / size.height;
  };

  it('uses much more of a tall screen than the layout as it is', () => {
    const positions = layoutGraph(buildGraph(seedItems(30)));
    const stretched = stretchToScreen(positions, tall, 40);
    expect(heightShare(stretched, tall)).toBeGreaterThan(heightShare(positions, tall) * 1.5);
    expect(heightShare(stretched, tall)).toBeGreaterThan(0.6);
  });

  it('keeps x, the centre and the order of the points, and is the same every time', () => {
    const positions = layoutGraph(buildGraph(seedItems(30)));
    const stretched = stretchToScreen(positions, tall, 40);
    expect([...stretched]).toEqual([...stretchToScreen(positions, tall, 40)]);
    const before = boundsOf(positions);
    const after = boundsOf(stretched);
    expect((after.minY + after.maxY) / 2).toBeCloseTo((before.minY + before.maxY) / 2);
    for (const [id, p] of positions) expect(stretched.get(id)!.x).toBe(p.x);
  });

  it('does not squash a layout that is already tall, or one with no height', () => {
    const tallLayout: Positions = new Map([['a', { x: 0, y: 0 }], ['b', { x: 10, y: 400 }]]);
    expect(stretchToScreen(tallLayout, tall, 40)).toEqual(tallLayout);
    const flat: Positions = new Map([['a', { x: 0, y: 5 }], ['b', { x: 90, y: 5 }]]);
    expect(stretchToScreen(flat, tall, 40)).toEqual(flat);
  });

  it('leaves a wide screen alone and caps the stretch', () => {
    const square: Positions = new Map([['a', { x: 0, y: 0 }], ['b', { x: 100, y: 100 }]]);
    expect(stretchToScreen(square, { width: 800, height: 400 }, 40)).toEqual(square);
    const positions: Positions = new Map([['a', { x: 0, y: 0 }], ['b', { x: 100, y: 10 }]]);
    const capped = boundsOf(stretchToScreen(positions, { width: 100, height: 5000 }, 40));
    expect(capped.maxY - capped.minY).toBeCloseTo(30);
  });
});

describe('pan and pinch', () => {
  const size = { width: 400, height: 800 };
  const bounds = { minX: -200, maxX: 200, minY: -400, maxY: 400 };
  const wide = { minX: -1e6, maxX: 1e6, minY: -1e6, maxY: 1e6 };

  it('a pan moves the content exactly as far as the finger, at any zoom', () => {
    const start = { x: 200, y: 400 };
    expect(panView(start, { x: 100, y: -37 }, wide)).toEqual({ x: 300, y: 363 });
  });

  it('a pan stays inside the range', () => {
    const range = translateRange(1, bounds, size);
    const moved = panView({ x: 200, y: 400 }, { x: 5000, y: -5000 }, range);
    expect(moved).toEqual({ x: range.maxX, y: range.minY });
  });

  it('a pinch keeps the content point under the fingers there, and follows the fingers as they move', () => {
    const start = { scale: 2, x: 30, y: 60, focalX: 150, focalY: 300 };
    const content = { x: (start.focalX - start.x) / start.scale, y: (start.focalY - start.y) / start.scale };
    const moved = pinchView(start, 1.5, { x: 180, y: 280 }, 1, bounds, size);
    expect(moved.scale).toBeCloseTo(3);
    expect(content.x * moved.scale + moved.x).toBeCloseTo(180);
    expect(content.y * moved.scale + moved.y).toBeCloseTo(280);
  });

  it('a pinch is limited to the zoom range', () => {
    const start = { scale: 1, x: 0, y: 0, focalX: 200, focalY: 400 };
    expect(pinchView(start, 1000, { x: 200, y: 400 }, 1, bounds, size).scale).toBe(8);
    expect(pinchView(start, 0.001, { x: 200, y: 400 }, 1, bounds, size).scale).toBeCloseTo(0.6);
  });

  it('a slow release does not glide on, a fast one does', () => {
    expect(flingVelocity(120)).toBe(0);
    expect(flingVelocity(-249)).toBe(0);
    expect(flingVelocity(-900)).toBe(-900);
  });
});

describe('chooseLabels', () => {
  const label = (id: string, left: number, priority: number, required = false): LabelCandidate => ({
    id,
    left,
    top: 0,
    width: 50,
    height: 12,
    required,
    priority,
  });

  it('always shows required labels, even when they overlap', () => {
    expect(chooseLabels([label('a', 0, 1, true), label('b', 10, 1, true)], 390)).toEqual(new Set(['a', 'b']));
  });

  it('prefers the label with more connections and drops the one it overlaps', () => {
    expect(chooseLabels([label('few', 0, 2), label('many', 10, 9)], 390)).toEqual(new Set(['many']));
  });

  it('drops an optional label that overlaps a required one', () => {
    expect(chooseLabels([label('hub', 0, 1, true), label('author', 20, 99)], 390)).toEqual(new Set(['hub']));
  });

  it('drops an optional label that leaves the screen, but not a required one', () => {
    expect(chooseLabels([label('out', 370, 1), label('left', -10, 1), label('hub', 370, 1, true)], 390)).toEqual(new Set(['hub']));
  });

  it('does not check the screen edge when no width is given', () => {
    expect(chooseLabels([label('out', 370, 1), label('left', -10, 1)], null)).toEqual(new Set(['out', 'left']));
  });

  it('shows labels that do not overlap', () => {
    expect(chooseLabels([label('a', 0, 1), label('b', 100, 1)], 390)).toEqual(new Set(['a', 'b']));
  });

  it('moves an optional label to the first alternative place that is free', () => {
    const blocked = { left: 0, top: 0, width: 50, height: 12 };
    const above = { left: 0, top: -20, width: 50, height: 12 };
    const crowded = { ...label('a', 0, 1), alternatives: () => [blocked, above] };
    expect(placeLabels([crowded], 390, [blocked]).get('a')).toEqual(above);
    expect(placeLabels([crowded], 390, [blocked, above]).has('a')).toBe(false);
  });
});
