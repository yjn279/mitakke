import {
  Canvas,
  Group,
  Paragraph,
  Path,
  Points,
  RoundedRect,
  Skia,
  TextAlign,
  vec,
  type SkParagraph,
  type SkPath,
  type SkPoint,
} from '@shopify/react-native-skia';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Keyboard, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDecay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Item } from '../db';
import type { Graph } from '../graph/build';
import type { Positions } from '../graph/layout';
import {
  boundsOf,
  fitToScreen,
  flingVelocity,
  panView,
  pinchView,
  stretchToScreen,
  translateRange,
  type Bounds,
  type Fit,
  type Size,
} from '../graph/fit';
import { chooseLabels, type LabelCandidate } from '../graph/labels';
import { emphasiseHub, emphasiseItems, hitTest, itemNodeId, type Target } from '../graph/pick';
import { strings } from '../i18n';
import { usePalette } from '../theme';
import { ItemCard } from './ItemCard';
import type { Laid } from './useGraphLayout';

/** Free space kept around the graph at first, in points */
const MARGIN = 40;
/** Sizes in points on screen, whatever the zoom */
const ITEM_DIAMETER = 6.4;
const PLATFORM_HUB_DIAMETER = 16;
const HUB_DIAMETER = 11;
const HALO_FACTOR = 2.6;
const HALO_OPACITY = 0.14;
const EDGE_WIDTH = 0.8;
/** How much beyond a dot a touch still counts, in points */
const TOUCH_SLOP = 14;
/** Opacity of what is not emphasised */
const DIMMED = 0.14;
const LABEL_FONT_SIZE = 12;
const LABEL_MAX_WIDTH = 150;
const LABEL_GAP = 4;
const LABEL_PAD = 3;
const FADE_MS = 700;
const DECELERATION = 0.996;

const NO_BOUNDS: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

type Hub = Extract<Graph['nodes'][number], { kind: 'hub' }>;
type Label = LabelCandidate & { paragraph: SkParagraph; x: number; y: number; offset: number };
type DotGroup = { key: string; color: string; diameter: number; opacity: number; points: SkPoint[] };

const dismissKeyboard = () => Keyboard.dismiss();

const hubDiameter = (hub: Hub) => (hub.hubKind === 'platform' ? PLATFORM_HUB_DIAMETER : HUB_DIAMETER);

/** Dots that keep their size on screen: the stroke width is divided by the live zoom. */
function Dots({ group, scale }: { group: DotGroup; scale: SharedValue<number> }) {
  const { diameter } = group;
  const strokeWidth = useDerivedValue(() => diameter / scale.get());
  return (
    <Points
      points={group.points}
      mode="points"
      style="stroke"
      strokeCap="round"
      strokeWidth={strokeWidth}
      color={group.color}
      opacity={group.opacity}
    />
  );
}

function Edges({ path, color, opacity, scale }: { path: SkPath; color: string; opacity: number; scale: SharedValue<number> }) {
  const strokeWidth = useDerivedValue(() => EDGE_WIDTH / scale.get());
  return <Path path={path} style="stroke" strokeWidth={strokeWidth} color={color} opacity={opacity} />;
}

/** A label under its hub. It follows the live view, so it moves with the dots during a gesture. */
function LabelView({
  label,
  backdrop,
  scale,
  x,
  y,
}: {
  label: Label;
  backdrop: string;
  scale: SharedValue<number>;
  x: SharedValue<number>;
  y: SharedValue<number>;
}) {
  const { x: at, y: below, offset } = label;
  const transform = useDerivedValue(() => [
    { translateX: at * scale.get() + x.get() - LABEL_MAX_WIDTH / 2 },
    { translateY: below * scale.get() + y.get() + offset },
  ]);
  return (
    <Group transform={transform}>
      {/* Edges run under the label, so the text gets a backdrop in the screen's colour */}
      <RoundedRect
        x={(LABEL_MAX_WIDTH - label.width) / 2 - LABEL_PAD}
        y={-LABEL_PAD / 2}
        width={label.width + LABEL_PAD * 2}
        height={label.height + LABEL_PAD}
        r={4}
        color={backdrop}
        opacity={0.85}
      />
      <Paragraph paragraph={label.paragraph} x={0} y={0} width={LABEL_MAX_WIDTH} />
    </Group>
  );
}

type Props = {
  laid: Laid | null;
  /** Every saved item, to show the card of the one picked */
  items: Item[];
  /** Ids of the items that match the search term, or null when not searching */
  matched: ReadonlySet<string> | null;
  /** The search term. Picking is cleared when it changes. */
  query: string;
  onOpen: (url: string) => void;
};

type ReadyProps = Omit<Props, 'laid'> & {
  laid: Laid;
  /** The measured size of the screen area */
  size: Size;
};

/**
 * The graph once both the layout and the screen size are known. Everything that reads positions lives here,
 * so it never sees a state where either is missing.
 */
function ReadyGraph({ laid, size, items, matched, query, onOpen }: ReadyProps) {
  const palette = usePalette();
  // What was picked belongs to the search term it was picked under: typing a new term clears it.
  const [pickedState, setPickedState] = useState<{ id: string | null; query: string }>({ id: null, query });
  const picked = pickedState.query === query ? pickedState.id : null;
  const fade = useSharedValue(0);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  // The live view: a point is drawn at (x * scale + tx, y * scale + ty). The gestures change it on the UI thread.
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  // The zoom the labels are chosen for: where the last pinch ended, or the overview of the current fit.
  const [zoomState, setZoomState] = useState<{ fit: Fit | null; zoom: number }>({ fit: null, zoom: 1 });

  // The layout is stretched to the screen's shape, and everything below uses these positions.
  const positions = useMemo<Positions>(() => stretchToScreen(laid.positions, size, MARGIN), [laid, size]);
  const fit = useMemo(() => fitToScreen(positions, size, MARGIN), [positions, size]);
  const bounds = useMemo(() => (positions.size > 0 ? boundsOf(positions) : NO_BOUNDS), [positions]);

  const labelScale = zoomState.fit === fit ? zoomState.zoom : fit.scale;

  // A new layout or screen size starts from the overview. The first appearance fades in.
  useEffect(() => {
    scale.set(fit.scale);
    tx.set(fit.x);
    ty.set(fit.y);
    fade.set(withTiming(1, { duration: FADE_MS }));
  }, [fit, scale, tx, ty, fade]);

  const nodeById = useMemo(() => new Map(laid.graph.nodes.map((node) => [node.id, node])), [laid]);
  const pickedNode = picked ? nodeById.get(picked) : undefined;

  /** The ids to show strongly. Null when everything is shown equally. */
  const emphasised = useMemo(() => {
    if (pickedNode?.kind === 'hub') return emphasiseHub(laid.graph, pickedNode.id);
    if (pickedNode) return emphasiseItems(laid.graph, new Set([pickedNode.id]));
    if (matched) return emphasiseItems(laid.graph, new Set([...matched].map(itemNodeId)));
    return null;
  }, [laid, pickedNode, matched]);

  const cardItem = useMemo(
    () => (pickedNode?.kind === 'item' ? items.find((item) => item.id === pickedNode.itemId) : undefined),
    [pickedNode, items],
  );

  // Where a touch lands
  const targets = useMemo<Target[]>(() => {
    return laid.graph.nodes.map((node) => {
      const at = positions.get(node.id)!;
      return { id: node.id, x: at.x, y: at.y, radius: (node.kind === 'hub' ? hubDiameter(node) : ITEM_DIAMETER) / 2 };
    });
  }, [laid, positions]);

  const onTap = useCallback(
    (x: number, y: number, viewScale: number, viewX: number, viewY: number) => {
      setPickedState({ id: hitTest(targets, x, y, { scale: viewScale, x: viewX, y: viewY }, TOUCH_SLOP), query });
    },
    [targets, query],
  );

  const settleZoom = useCallback((zoom: number) => setZoomState({ fit, zoom }), [fit]);

  // Gestures run on the UI thread. Pinch moves the view around the fingers; pan takes over with one finger.
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);
  const pinchStart = useSharedValue({ scale: 1, x: 0, y: 0, focalX: 0, focalY: 0 });
  const pinching = useSharedValue(false);
  const fitScale = fit.scale;
  const viewSize = size;

  const pan = usePanGesture({
    maxPointers: 1,
    onBegin: () => {
      // A finger on the screen stops the view that is still gliding
      cancelAnimation(tx);
      cancelAnimation(ty);
      scheduleOnRN(dismissKeyboard);
    },
    onActivate: () => {
      // The translation counts from where the finger first touched, so the content follows it from the start
      panStartX.set(tx.get());
      panStartY.set(ty.get());
    },
    onUpdate: (event) => {
      if (pinching.get()) {
        // Keep the offset so that the finger left alone continues from where the view is
        panStartX.set(tx.get() - event.translationX);
        panStartY.set(ty.get() - event.translationY);
        return;
      }
      const range = translateRange(scale.get(), bounds, viewSize);
      const next = panView(
        { x: panStartX.get(), y: panStartY.get() },
        { x: event.translationX, y: event.translationY },
        range,
      );
      tx.set(next.x);
      ty.set(next.y);
    },
    onDeactivate: (event) => {
      if (pinching.get()) return;
      const range = translateRange(scale.get(), bounds, viewSize);
      tx.set(withDecay({ velocity: flingVelocity(event.velocityX), deceleration: DECELERATION, clamp: [range.minX, range.maxX] }));
      ty.set(withDecay({ velocity: flingVelocity(event.velocityY), deceleration: DECELERATION, clamp: [range.minY, range.maxY] }));
    },
  });

  const pinch = usePinchGesture({
    onActivate: (event) => {
      pinching.set(true);
      pinchStart.set({ scale: scale.get(), x: tx.get(), y: ty.get(), focalX: event.focalX, focalY: event.focalY });
    },
    onUpdate: (event) => {
      const start = pinchStart.get();
      const next = pinchView(start, event.scale, { x: event.focalX, y: event.focalY }, fitScale, bounds, viewSize);
      scale.set(next.scale);
      tx.set(next.x);
      ty.set(next.y);
    },
    onDeactivate: () => {
      pinching.set(false);
      scheduleOnRN(settleZoom, scale.get());
    },
    onFinalize: () => {
      pinching.set(false);
    },
  });

  const tap = useTapGesture({
    onDeactivate: (event) => {
      if (event.canceled) return;
      scheduleOnRN(onTap, event.x, event.y, scale.get(), tx.get(), ty.get());
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, tap);

  const isDimmed = useCallback((id: string) => emphasised !== null && !emphasised.has(id), [emphasised]);

  // Edges: strong ones between emphasised nodes, the rest faint. One path each.
  const edgePaths = useMemo(() => {
    const strong = Skia.PathBuilder.Make();
    const faint = Skia.PathBuilder.Make();
    for (const edge of laid.graph.edges) {
      const source = laid.graph.nodes[edge.source].id;
      const target = laid.graph.nodes[edge.target].id;
      const from = positions.get(source)!;
      const to = positions.get(target)!;
      const builder = isDimmed(source) || isDimmed(target) ? faint : strong;
      builder.moveTo(from.x, from.y).lineTo(to.x, to.y);
    }
    return { strong: strong.build(), faint: faint.build() };
  }, [laid, positions, isDimmed]);

  // Dots of one colour, size and strength share one draw call: halos of the hubs first, then every node.
  const dotGroups = useMemo(() => {
    const groups = new Map<string, DotGroup>();
    const add = (layer: string, id: string, platform: Hub['platform'], diameter: number, opacity: number) => {
      const at = positions.get(id)!;
      const dimmed = isDimmed(id);
      const strength = dimmed ? DIMMED * opacity : opacity;
      const key = `${layer}:${platform}:${diameter}:${strength}`;
      const group = groups.get(key) ?? { key, color: palette.graphNode[platform], diameter, opacity: strength, points: [] };
      group.points.push(vec(at.x, at.y));
      groups.set(key, group);
    };
    for (const node of laid.graph.nodes) {
      if (node.kind === 'hub') add('halo', node.id, node.platform, hubDiameter(node) * HALO_FACTOR, HALO_OPACITY);
    }
    for (const node of laid.graph.nodes) {
      add('dot', node.id, node.platform, node.kind === 'hub' ? hubDiameter(node) : ITEM_DIAMETER, 1);
    }
    return [...groups.values()];
  }, [laid, positions, palette, isDimmed]);

  // Label text is made once per layout. Skia's Paragraph falls back to other system fonts per character,
  // which keeps Japanese names readable.
  const paragraphs = useMemo(() => {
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
    const result = new Map<string, SkParagraph>();
    for (const node of laid.graph.nodes) {
      if (node.kind !== 'hub') continue;
      const isPlatform = node.hubKind === 'platform';
      result.set(
        node.id,
        make(isPlatform ? strings.platform[node.platform] : node.label, isPlatform ? palette.text : palette.textSecondary, isPlatform ? 600 : 400),
      );
    }
    return result;
  }, [laid, palette.text, palette.textSecondary]);

  // Labels are chosen for the zoom the last pinch ended at: a hub gets its label when there is room for it, so
  // zooming in shows more. Panning does not change the choice.
  const labels = useMemo(() => {
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const candidates: Label[] = [];
    for (const node of laid.graph.nodes) {
      if (node.kind !== 'hub' || isDimmed(node.id)) continue;
      const paragraph = paragraphs.get(node.id)!;
      const at = positions.get(node.id)!;
      const width = paragraph.getLongestLine();
      const height = paragraph.getHeight();
      const offset = hubDiameter(node) / 2 + LABEL_GAP;
      const cx = (at.x - centerX) * labelScale + size.width / 2;
      const top = (at.y - centerY) * labelScale + size.height / 2 + offset;
      candidates.push({
        id: node.id,
        left: cx - width / 2,
        top,
        width,
        height,
        required: node.hubKind === 'platform',
        priority: node.degree,
        paragraph,
        x: at.x,
        y: at.y,
        offset,
      });
    }
    // The overview is centered on the screen, so labels there must fit its width. Zoomed in, the screen shows a part.
    const overview = labelScale <= fit.scale * 1.01;
    const shown = chooseLabels(candidates, overview ? size.width : null);
    return candidates.filter((candidate) => shown.has(candidate.id));
  }, [laid, positions, size, bounds, labelScale, fit, paragraphs, isDimmed]);

  const transform = useDerivedValue(() => [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }]);

  return (
    <>
      <GestureDetector gesture={gesture}>
        <Animated.View
          style={[styles.canvas, fadeStyle]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={strings.viewConnections}>
          <Canvas style={styles.canvas}>
            <Group transform={transform}>
              <Edges path={edgePaths.faint} color={palette.graphEdge} opacity={emphasised ? DIMMED : 1} scale={scale} />
              <Edges path={edgePaths.strong} color={palette.graphEdge} opacity={1} scale={scale} />
              {dotGroups.map((group) => (
                <Dots key={group.key} group={group} scale={scale} />
              ))}
            </Group>
            {labels.map((label) => (
              <LabelView key={label.id} label={label} backdrop={palette.background} scale={scale} x={tx} y={ty} />
            ))}
          </Canvas>
        </Animated.View>
      </GestureDetector>
      {cardItem && <ItemCard key={cardItem.id} item={cardItem} onOpen={onOpen} />}
    </>
  );
}

/**
 * The connection graph. Drag to pan, pinch to zoom. Tap an item for its card, a hub to emphasise what it connects,
 * empty space to clear. A search term emphasises the matches. Nothing here changes the layout.
 * This measures the screen area and shows the graph only when the layout and the size are both there.
 */
export function GraphView({ laid, ...rest }: Props) {
  const [size, setSize] = useState<Size | null>(null);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  return (
    <View style={styles.container} onLayout={onLayout}>
      {laid && size && <ReadyGraph laid={laid} size={size} {...rest} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  canvas: { flex: 1 },
});
