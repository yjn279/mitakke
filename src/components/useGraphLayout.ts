import { useEffect, useMemo, useRef, useState } from 'react';

import { graphSignature, type Graph } from '../graph/build';
import { startLayout, type Positions } from '../graph/layout';

export type Laid = { graph: Graph; positions: Positions };

/** How long the structure must stay unchanged before a new layout starts (the first layout starts at once). */
const SETTLE_MS = 800;
/** Time spent computing before yielding to the screen */
const SLICE_MS = 8;

/**
 * The settled layout of `graph`. It is recomputed only when the structure changes and has stopped changing for a
 * moment, starting from the previous positions, and only while `enabled`. The computation runs in short slices so that the
 * screen keeps responding. The previous positions outlive the view that shows them.
 * Until the first layout is ready, and while a new one is computed, the latest finished layout is returned.
 */
export function useGraphLayout(graph: Graph, enabled: boolean): Laid | null {
  const [laid, setLaid] = useState<Laid | null>(null);
  const signature = useMemo(() => graphSignature(graph), [graph]);
  const graphRef = useRef(graph);
  const laidSignatureRef = useRef<string | null>(null);
  const positionsRef = useRef<Positions | undefined>(undefined);

  useEffect(() => {
    graphRef.current = graph;
  });

  useEffect(() => {
    if (!enabled || laidSignatureRef.current === signature) return;
    const target = graphRef.current;
    let timer: ReturnType<typeof setTimeout>;
    const run = startLayout(target, positionsRef.current);
    const advance = () => {
      if (!run.step(SLICE_MS)) {
        timer = setTimeout(advance, 0);
        return;
      }
      const positions = run.positions();
      laidSignatureRef.current = signature;
      positionsRef.current = positions;
      setLaid({ graph: target, positions });
    };
    timer = setTimeout(advance, positionsRef.current ? SETTLE_MS : 0);
    return () => clearTimeout(timer);
  }, [signature, enabled]);

  return laid;
}
