import { useEffect, useRef, useState } from 'react';

import { graphSignature, type Graph } from '../graph/build';
import { layoutGraph, type Positions } from '../graph/layout';

export type Laid = { graph: Graph; positions: Positions };

/**
 * The settled layout of `graph`. It is recomputed only when the structure changes, starting from the previous
 * positions, and only while `enabled`. The previous positions outlive the view that shows them.
 * Until the first layout is ready, and while a new one is computed, the latest finished layout is returned.
 */
export function useGraphLayout(graph: Graph, enabled: boolean): Laid | null {
  const [laid, setLaid] = useState<Laid | null>(null);
  const signatureRef = useRef<string | null>(null);
  const positionsRef = useRef<Positions | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    const signature = graphSignature(graph);
    if (signatureRef.current === signature) return;
    // Yield first so that the screen can respond before the computation.
    const timer = setTimeout(() => {
      const positions = layoutGraph(graph, positionsRef.current);
      signatureRef.current = signature;
      positionsRef.current = positions;
      setLaid({ graph, positions });
    }, 0);
    return () => clearTimeout(timer);
  }, [graph, enabled]);

  return laid;
}
