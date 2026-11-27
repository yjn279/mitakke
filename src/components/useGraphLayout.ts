import { useEffect, useMemo, useRef, useState } from 'react';

import { graphSignature, type Graph } from '../graph/build';
import { scheduleLayout, type Positions } from '../graph/layout';

export type Laid = { graph: Graph; positions: Positions };

/**
 * The settled layout of `graph`. It is recomputed only when the structure changes and has stopped changing for a
 * moment, starting from the previous positions, and only while `enabled`. The computation runs in short slices so that the
 * screen keeps responding (`scheduleLayout`). The previous positions outlive the view that shows them.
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
    return scheduleLayout(target, positionsRef.current, (positions) => {
      laidSignatureRef.current = signature;
      positionsRef.current = positions;
      setLaid({ graph: target, positions });
    });
  }, [signature, enabled]);

  return laid;
}
