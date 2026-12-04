import { useEffect, useMemo, useRef, useState } from 'react';

import { graphSignature, type Graph } from '../graph/build';
import { scheduleLayout, type Positions } from '../graph/layout';
import { lab } from '../labGate';

export type Laid = {
  /** The graph as it is now. The layout is kept while only labels change, so this can be newer than the layout. */
  graph: Graph;
  positions: Positions;
  /** False while the very first layout is still being computed and `positions` are only where the nodes are so far */
  settled: boolean;
};

type Stored = { signature: string; graph: Graph; positions: Positions; settled: boolean };

/**
 * The layout of `graph`. It is recomputed only when the structure changes and has stopped changing for a moment,
 * starting from the previous positions, and only while `enabled`. The computation runs in short slices so that the
 * screen keeps responding (`scheduleLayout`). The previous positions outlive the view that shows them.
 * While a new layout is computed, the latest finished one is returned. When there is none yet (the first time),
 * the positions so far are returned, `settled` false, so that the nodes can be drawn at once.
 */
export function useGraphLayout(graph: Graph, enabled: boolean): Laid | null {
  const [stored, setStored] = useState<Stored | null>(null);
  const signature = useMemo(() => graphSignature(graph), [graph]);
  const graphRef = useRef(graph);
  const settledSignatureRef = useRef<string | null>(null);
  const positionsRef = useRef<Positions | undefined>(undefined);

  useEffect(() => {
    graphRef.current = graph;
  });

  useEffect(() => {
    if (!enabled || settledSignatureRef.current === signature) return;
    const target = graphRef.current;
    return scheduleLayout(
      target,
      positionsRef.current,
      (positions) => {
        lab?.metrics.layoutFinished();
        settledSignatureRef.current = signature;
        positionsRef.current = positions;
        setStored({ signature, graph: target, positions, settled: true });
      },
      {
        onStart: () => lab?.metrics.layoutStarted(target.nodes.filter((node) => node.kind === 'item').length),
        // Only the first layout is shown while it runs; later ones keep showing the finished one.
        onProgress: positionsRef.current ? undefined : (positions) => setStored({ signature, graph: target, positions, settled: false }),
      },
    );
  }, [signature, enabled]);

  return useMemo(() => {
    if (!stored) return null;
    // The nodes of a layout are those of its signature. When the structure is the same, the current graph has the
    // newest labels; otherwise the graph the layout was made for.
    return { graph: stored.signature === signature ? graph : stored.graph, positions: stored.positions, settled: stored.settled };
  }, [stored, signature, graph]);
}
