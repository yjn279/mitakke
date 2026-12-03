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
import { HUB_TABLE, hubDiameter, labelPriority, specOf } from '../graph/hubs';
import { emphasiseHub, emphasiseItems, hitTest, itemNodeId, type Target } from '../graph/pick';
import { HUB_TAG_RADIUS, pickHubTags, pickStickers, STICKER_SIZE } from '../graph/stickers';
import { strings } from '../i18n';
import { lab } from '../labGate';
import { palette } from '../theme';
import { colorOfSite, siteColor } from '../theme/site';
import { GraphStickers, type StickerSpec, type TagSpec } from './GraphStickers';
import { ItemCard } from './ItemCard';
import type { Laid } from './useGraphLayout';

/** Free space kept around the graph at first, in points */
const MARGIN = 40;
/** Sizes in points on screen, whatever the zoom */
const ITEM_DIAMETER = 6.4;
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
const FADE_MS = 200;
const DECELERATION = 0.996;

const NO_BOUNDS: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

type Hub = Extract<Graph['nodes'][number], { kind: 'hub' }>;
type ViewState = { scale: number; x: number; y: number };
type Label = LabelCandidate & { paragraph: SkParagraph; x: number; y: number; offset: number };
type DotGroup = { key: string; color: string; diameter: number; opacity: number; points: SkPoint[] };

const dismissKeyboard = () => Keyboard.dismiss();

const specOfHub = (hub: Hub) => specOf(HUB_TABLE, hub.hubKind);
const diameterOfHub = (hub: Hub) => hubDiameter(specOfHub(hub), hub.degree);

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
  // What was picked belongs to the search term it was picked under: typing a new term clears it.
  const [pickedState, setPickedState] = useState<{ id: string | null; query: string }>({ id: null, query });
  const picked = pickedState.query === query ? pickedState.id : null;
  const fade = useSharedValue(0);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }));

  // The live view: a point is drawn at (x * scale + tx, y * scale + ty). The gestures change it on the UI thread.
  const scale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  // The view the labels and stickers are chosen for: where the last gesture ended, or the overview of the current fit.
  const [settled, setSettled] = useState<{ fit: Fit | null; view: ViewState }>({ fit: null, view: { scale: 1, x: 0, y: 0 } });
  // Once a finger has moved the view, the positions still coming in while the layout runs do not take it back.
  const touched = useSharedValue(false);

  // The layout is stretched to the screen's shape, and everything below uses these positions.
  const positions = useMemo<Positions>(() => stretchToScreen(laid.positions, size, MARGIN), [laid.positions, size]);
  const fit = useMemo(() => fitToScreen(positions, size, MARGIN), [positions, size]);
  const bounds = useMemo(() => (positions.size > 0 ? boundsOf(positions) : NO_BOUNDS), [positions]);

  const settledView = useMemo<ViewState>(
    () => (settled.fit === fit ? settled.view : { scale: fit.scale, x: fit.x, y: fit.y }),
    [settled, fit],
  );
  const labelScale = settledView.scale;

  // A new layout or screen size starts from the overview, unless a finger has moved the view while the first layout
  // was still running. The first appearance fades in.
  const isSettled = laid.settled;
  useEffect(() => {
    if (isSettled || !touched.get()) {
      scale.set(fit.scale);
      tx.set(fit.x);
      ty.set(fit.y);
      touched.set(false);
    }
    fade.set(withTiming(1, { duration: FADE_MS }));
  }, [fit, isSettled, scale, tx, ty, fade, touched]);

  const nodeById = useMemo(() => new Map(laid.graph.nodes.map((node) => [node.id, node])), [laid.graph]);
  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
  const pickedNode = picked ? nodeById.get(picked) : undefined;

  /** The ids to show strongly. Null when everything is shown equally. */
  const emphasised = useMemo(() => {
    if (pickedNode?.kind === 'hub') return emphasiseHub(laid.graph, pickedNode.id);
    if (pickedNode) return emphasiseItems(laid.graph, new Set([pickedNode.id]));
    if (matched) return emphasiseItems(laid.graph, new Set([...matched].map(itemNodeId)));
    return null;
  }, [laid.graph, pickedNode, matched]);

  const cardItem = useMemo(
    () => (pickedNode?.kind === 'item' ? items.find((item) => item.id === pickedNode.itemId) : undefined),
    [pickedNode, items],
  );

  // The items drawn as stickers (and the hubs as tags) are chosen for the view where the last gesture ended, once the
  // layout is done. Everything else is a dot.
  const stickerIds = useMemo(() => {
    if (!laid.settled) return [];
    const points = laid.graph.nodes.filter((node) => node.kind === 'item').map((node) => ({ id: node.id, ...positions.get(node.id)! }));
    return pickStickers(points, settledView, size);
  }, [laid.settled, laid.graph, positions, settledView, size]);
  const tagIds = useMemo(() => {
    if (stickerIds.length === 0) return [];
    const points = laid.graph.nodes.filter((node) => node.kind === 'hub').map((node) => ({ id: node.id, ...positions.get(node.id)! }));
    return pickHubTags(points, settledView, size);
  }, [laid.graph, positions, settledView, size, stickerIds]);
  const stickerSet = useMemo(() => new Set(stickerIds), [stickerIds]);
  const tagSet = useMemo(() => new Set(tagIds), [tagIds]);

  // Where a touch lands. A sticker or a tag is as big as it is drawn.
  const targets = useMemo<Target[]>(() => {
    return laid.graph.nodes.map((node) => {
      const at = positions.get(node.id)!;
      if (stickerSet.has(node.id)) return { id: node.id, x: at.x, y: at.y, radius: STICKER_SIZE / 2, shrinks: true };
      if (tagSet.has(node.id)) return { id: node.id, x: at.x, y: at.y, radius: HUB_TAG_RADIUS, shrinks: true };
      return { id: node.id, x: at.x, y: at.y, radius: (node.kind === 'hub' ? diameterOfHub(node) : ITEM_DIAMETER) / 2 };
    });
  }, [laid.graph, positions, stickerSet, tagSet]);

  const onTap = useCallback(
    (x: number, y: number, viewScale: number, viewX: number, viewY: number) => {
      setPickedState({ id: hitTest(targets, x, y, { scale: viewScale, x: viewX, y: viewY }, TOUCH_SLOP), query });
    },
    [targets, query],
  );

  const settleView = useCallback((scale: number, x: number, y: number) => setSettled({ fit, view: { scale, x, y } }), [fit]);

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
      touched.set(true);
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
      // When the view has stopped, the stickers are chosen again for where it is
      const stopped = (finished?: boolean) => {
        'worklet';
        if (finished) scheduleOnRN(settleView, scale.get(), tx.get(), ty.get());
      };
      tx.set(withDecay({ velocity: flingVelocity(event.velocityX), deceleration: DECELERATION, clamp: [range.minX, range.maxX] }, stopped));
      ty.set(withDecay({ velocity: flingVelocity(event.velocityY), deceleration: DECELERATION, clamp: [range.minY, range.maxY] }, stopped));
    },
  });

  const pinch = usePinchGesture({
    onActivate: (event) => {
      pinching.set(true);
      touched.set(true);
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
      scheduleOnRN(settleView, scale.get(), tx.get(), ty.get());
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
  }, [laid.graph, positions, isDimmed]);

  /** The colour of a node: its site's, so that dots, tags and cards of one site match */
  const colorOf = useCallback(
    (node: Graph['nodes'][number]) => {
      if (node.kind === 'item') {
        const item = itemById.get(node.itemId);
        return item ? siteColor(item) : palette.platform[node.platform];
      }
      return specOfHub(node).color === 'site' ? colorOfSite(node.platform, node.label) : palette.platform[node.platform];
    },
    [itemById],
  );

  // Dots of one colour, size and strength share one draw call: halos of the hubs first, then every node.
  // What is drawn as a sticker or a tag is not drawn as a dot.
  const dotGroups = useMemo(() => {
    const groups = new Map<string, DotGroup>();
    const add = (layer: string, node: Graph['nodes'][number], diameter: number, opacity: number) => {
      const at = positions.get(node.id)!;
      const dimmed = isDimmed(node.id);
      const strength = dimmed ? DIMMED * opacity : opacity;
      const color = colorOf(node);
      const key = `${layer}:${color}:${diameter}:${strength}`;
      const group = groups.get(key) ?? { key, color, diameter, opacity: strength, points: [] };
      group.points.push(vec(at.x, at.y));
      groups.set(key, group);
    };
    for (const node of laid.graph.nodes) {
      if (node.kind === 'hub' && !tagSet.has(node.id)) add('halo', node, diameterOfHub(node) * HALO_FACTOR, HALO_OPACITY);
    }
    for (const node of laid.graph.nodes) {
      if (stickerSet.has(node.id) || tagSet.has(node.id)) continue;
      add('dot', node, node.kind === 'hub' ? diameterOfHub(node) : ITEM_DIAMETER, 1);
    }
    return [...groups.values()];
  }, [laid.graph, positions, isDimmed, colorOf, stickerSet, tagSet]);

  // Label text is made once per layout. Skia's Paragraph falls back to other system fonts per character,
  // which keeps Japanese names readable.
  const paragraphs = useMemo(() => {
    const result = new Map<string, SkParagraph>();
    if (!isSettled) return result;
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
    for (const node of laid.graph.nodes) {
      if (node.kind !== 'hub') continue;
      const isPlatform = specOfHub(node).byPlatform;
      result.set(
        node.id,
        make(isPlatform ? strings.platform[node.platform] : node.label, isPlatform ? palette.text : palette.textSecondary, isPlatform ? 600 : 400),
      );
    }
    return result;
  }, [laid.graph, isSettled]);

  // Labels are chosen for the zoom the last pinch ended at: a hub gets its label when there is room for it, so
  // zooming in shows more. Panning does not change the choice.
  const labels = useMemo(() => {
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const candidates: Label[] = [];
    for (const node of laid.graph.nodes) {
      if (node.kind !== 'hub' || isDimmed(node.id) || tagSet.has(node.id)) continue;
      const paragraph = paragraphs.get(node.id);
      if (!paragraph) continue;
      const at = positions.get(node.id)!;
      const width = paragraph.getLongestLine();
      const height = paragraph.getHeight();
      const spec = specOfHub(node);
      const offset = diameterOfHub(node) / 2 + LABEL_GAP;
      const cx = (at.x - centerX) * labelScale + size.width / 2;
      const top = (at.y - centerY) * labelScale + size.height / 2 + offset;
      candidates.push({
        id: node.id,
        left: cx - width / 2,
        top,
        width,
        height,
        required: spec.required,
        priority: labelPriority(spec, node.degree),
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
  }, [laid.graph, positions, size, bounds, labelScale, fit, paragraphs, isDimmed, tagSet]);

  const stickers = useMemo<StickerSpec[]>(
    () =>
      stickerIds.map((id) => {
        const node = nodeById.get(id)!;
        const at = positions.get(id)!;
        const item = node.kind === 'item' ? itemById.get(node.itemId) : undefined;
        return { id, x: at.x, y: at.y, item, color: colorOf(node), dimmed: isDimmed(id), picked: id === picked };
      }),
    [stickerIds, nodeById, positions, itemById, colorOf, isDimmed, picked],
  );
  const tags = useMemo<TagSpec[]>(
    () =>
      tagIds.map((id) => {
        const node = nodeById.get(id) as Hub;
        const at = positions.get(id)!;
        return {
          id,
          x: at.x,
          y: at.y,
          platform: specOfHub(node).byPlatform ? node.platform : null,
          name: node.label,
          color: colorOf(node),
          dimmed: isDimmed(id),
          picked: id === picked,
        };
      }),
    [tagIds, nodeById, positions, colorOf, isDimmed, picked],
  );
  const liveView = useMemo(() => ({ scale, x: tx, y: ty }), [scale, tx, ty]);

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
              <Edges path={edgePaths.faint} color={palette.muted} opacity={emphasised ? DIMMED : 1} scale={scale} />
              <Edges path={edgePaths.strong} color={palette.muted} opacity={1} scale={scale} />
              {dotGroups.map((group) => (
                <Dots key={group.key} group={group} scale={scale} />
              ))}
            </Group>
            {labels.map((label) => (
              <LabelView key={label.id} label={label} backdrop={palette.paper} scale={scale} x={tx} y={ty} />
            ))}
          </Canvas>
          <GraphStickers stickers={stickers} tags={tags} view={liveView} />
        </Animated.View>
      </GestureDetector>
      {lab && (
        <lab.Probe
          dots={dotGroups.reduce((sum, group) => sum + group.points.length, 0)}
          stickers={stickers.length}
          labels={labels.length}
        />
      )}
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
