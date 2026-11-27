import { Canvas, Circle, Group, Paragraph, Path, Skia, TextAlign, type SkParagraph } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { buildGraph, graphSignature, type Graph, type GraphItem } from '../graph/build';
import { fitToScreen, type Size } from '../graph/fit';
import { chooseLabels, type LabelCandidate } from '../graph/labels';
import { layoutGraph, type Positions } from '../graph/layout';
import { strings } from '../i18n';
import { usePalette } from '../theme';

/** Free space kept around the graph, in points */
const MARGIN = 40;
/** Sizes in points on screen. They are divided by the scale so that they stay the same as the graph is fitted. */
const ITEM_RADIUS = 3.2;
const PLATFORM_HUB_RADIUS = 8;
const HUB_RADIUS = 5.5;
const HALO_FACTOR = 2.6;
const HALO_OPACITY = 0.14;
const EDGE_WIDTH = 0.8;
const LABEL_FONT_SIZE = 12;
const LABEL_MAX_WIDTH = 150;
const LABEL_GAP = 4;
const FADE_MS = 700;

type Laid = { graph: Graph; positions: Positions };

type Label = LabelCandidate & { paragraph: SkParagraph; x: number; y: number };

function hubRadius(node: Graph['nodes'][number]): number {
  return node.kind === 'hub' && node.hubKind === 'platform' ? PLATFORM_HUB_RADIUS : HUB_RADIUS;
}

/** The connection graph: items as small dots, hubs as larger ones with a label. Lays out only when the structure changes. */
export function GraphView({ items }: { items: GraphItem[] }) {
  const palette = usePalette();
  const [size, setSize] = useState<Size | null>(null);
  const [laid, setLaid] = useState<Laid | null>(null);
  const laidSignature = useRef<string | null>(null);
  const laidPositions = useRef<Positions | undefined>(undefined);
  const fade = useSharedValue(0);

  const graph = useMemo(() => buildGraph(items), [items]);

  // Settle the layout only when the structure changes, starting from the previous positions.
  useEffect(() => {
    const signature = graphSignature(graph);
    if (laidSignature.current === signature) return;
    // Yield first so that the screen can respond before the computation.
    const timer = setTimeout(() => {
      const positions = layoutGraph(graph, laidPositions.current);
      const first = laidPositions.current === undefined;
      laidSignature.current = signature;
      laidPositions.current = positions;
      setLaid({ graph, positions });
      if (first) fade.set(withTiming(1, { duration: FADE_MS }));
    }, 0);
    return () => clearTimeout(timer);
  }, [graph, fade]);

  const fit = useMemo(() => (laid && size ? fitToScreen(laid.positions, size, MARGIN) : null), [laid, size]);

  const edgePath = useMemo(() => {
    const builder = Skia.PathBuilder.Make();
    if (!laid) return builder.build();
    for (const edge of laid.graph.edges) {
      const from = laid.positions.get(laid.graph.nodes[edge.source].id)!;
      const to = laid.positions.get(laid.graph.nodes[edge.target].id)!;
      builder.moveTo(from.x, from.y).lineTo(to.x, to.y);
    }
    return builder.build();
  }, [laid]);

  // Labels are drawn in screen space and chosen so that none overlap. Skia's Paragraph falls back to other
  // system fonts per character, which keeps Japanese names readable.
  const labels = useMemo(() => {
    if (!laid || !fit) return [];
    const make = (text: string, color: string, weight: 400 | 600): SkParagraph => {
      const paragraph = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Center, maxLines: 1, ellipsis: '…' })
        .pushStyle({
          color: Skia.Color(color),
          fontSize: LABEL_FONT_SIZE,
          fontFamilies: ['Helvetica Neue'],
          fontStyle: { weight },
        })
        .addText(text)
        .pop()
        .build();
      paragraph.layout(LABEL_MAX_WIDTH);
      return paragraph;
    };
    const candidates: Label[] = [];
    for (const node of laid.graph.nodes) {
      if (node.kind !== 'hub') continue;
      const at = laid.positions.get(node.id)!;
      const isPlatform = node.hubKind === 'platform';
      const paragraph = make(
        isPlatform ? strings.platform[node.platform] : node.label,
        isPlatform ? palette.text : palette.textSecondary,
        isPlatform ? 600 : 400,
      );
      const width = paragraph.getLongestLine();
      const height = paragraph.getHeight();
      const cx = at.x * fit.scale + fit.x;
      const top = at.y * fit.scale + fit.y + hubRadius(node) + LABEL_GAP;
      candidates.push({
        id: node.id,
        left: cx - width / 2,
        top,
        width,
        height,
        required: isPlatform,
        priority: node.degree,
        paragraph,
        x: cx - LABEL_MAX_WIDTH / 2,
        y: top,
      });
    }
    const shown = chooseLabels(candidates);
    return candidates.filter((candidate) => shown.has(candidate.id));
  }, [laid, fit, palette.text, palette.textSecondary]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  const unit = fit ? 1 / fit.scale : 1;

  return (
    <View style={styles.container} onLayout={onLayout}>
      {laid && fit && size && (
        <Canvas style={styles.canvas} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Group opacity={fade}>
            <Group transform={[{ translateX: fit.x }, { translateY: fit.y }, { scale: fit.scale }]}>
              <Path path={edgePath} style="stroke" strokeWidth={EDGE_WIDTH * unit} color={palette.graphEdge} />
              {laid.graph.nodes.map((node) => {
                if (node.kind !== 'hub') return null;
                const at = laid.positions.get(node.id)!;
                return (
                  <Circle
                    key={`halo:${node.id}`}
                    cx={at.x}
                    cy={at.y}
                    r={hubRadius(node) * HALO_FACTOR * unit}
                    color={palette.graphNode[node.platform]}
                    opacity={HALO_OPACITY}
                  />
                );
              })}
              {laid.graph.nodes.map((node) => {
                const at = laid.positions.get(node.id)!;
                const radius = node.kind === 'hub' ? hubRadius(node) : ITEM_RADIUS;
                return <Circle key={node.id} cx={at.x} cy={at.y} r={radius * unit} color={palette.graphNode[node.platform]} />;
              })}
            </Group>
            {labels.map((label) => (
              <Paragraph key={label.id} paragraph={label.paragraph} x={label.x} y={label.y} width={LABEL_MAX_WIDTH} />
            ))}
          </Group>
        </Canvas>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  canvas: { flex: 1 },
});
