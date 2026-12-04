import { Canvas, Circle, Line as SkLine, Paragraph, PaintStyle, Skia, StrokeJoin, TextAlign, type SkParagraph } from '@shopify/react-native-skia';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import type { Target, ViewTransform } from '../graph/pick';
import { hitTest } from '../graph/pick';
import { strings } from '../i18n';
import { circlesAsOf, type TaggedItem } from '../interest/circles';
import { lineKey, hitSegment, LINE_WIDTH, MIN_LINE_HIT_HALF_WIDTH, opacityOfWeight, type Segment } from '../interest/lineDraw';
import { linesAsOf, type Line } from '../interest/lines';
import { labelBox, LABEL_FONT_SIZE, placeCircles, radiusOf, type Size } from '../interest/place';
import { fontSize, palette, spacing } from '../theme';

/** A touch target is at least this wide, in points */
const MIN_TOUCH_RADIUS = 22;
const SELECTED_WIDTH = 3;
/** Width of the paper-coloured halo around a label, so that a line passing behind it stays clear of the letters */
const HALO_WIDTH = 4;
const IDENTITY: ViewTransform = { scale: 1, x: 0, y: 0 };

type Props = {
  /** Every tagged item. The positions are fixed from all of them; `asOf` only changes the sizes. */
  items: readonly TaggedItem[];
  /** Unix milliseconds: the map shows the items saved up to then */
  asOf: number;
  /** The topic whose sheet is open */
  selected: string | null;
  /** A circle was tapped. The map itself does not change. */
  onOpen: (topic: string) => void;
  /** A line was tapped (where no circle is). The map itself does not change. */
  onOpenLine?: (line: Line) => void;
  /** The map was tapped where there is no circle */
  onBackground?: () => void;
  /** While tagging goes on, the one-line legend row shows this instead of the legend. */
  progress?: string | null;
  /** Drawn over the bottom of the map area, above the legend row; it does not change the map */
  children?: ReactNode;
};

type Drawn = {
  topic: string;
  count: number;
  x: number;
  y: number;
  r: number;
  paragraph: SkParagraph;
  halo: SkParagraph;
  labelLeft: number;
  labelTop: number;
  labelWidth: number;
};

const LABEL_STYLE = { fontSize: LABEL_FONT_SIZE, fontFamilies: ['Helvetica Neue'], fontStyle: { weight: 600 as const } };

function paragraphOf(text: string, width: number, halo: boolean): SkParagraph {
  const builder = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Center, maxLines: 1, ellipsis: '…' });
  if (halo) {
    const paint = Skia.Paint();
    paint.setColor(Skia.Color(palette.paper));
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeWidth(HALO_WIDTH);
    paint.setStrokeJoin(StrokeJoin.Round);
    builder.pushStyle(LABEL_STYLE, paint);
  } else {
    builder.pushStyle({ ...LABEL_STYLE, color: Skia.Color(palette.text) });
  }
  const paragraph = builder.addText(text).pop().build();
  paragraph.layout(width);
  return paragraph;
}

/**
 * The interest map: one plain circle per topic, sized by the number of cards, with the topic's name under it and a one-line
 * legend below. Tapping a circle only reports it; the map never moves or zooms.
 */
export function InterestMap({ items, asOf, selected, onOpen, onOpenLine, onBackground, progress, children }: Props) {
  const [size, setSize] = useState<Size | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  const lines = useMemo(() => linesAsOf(items, asOf), [items, asOf]);

  return (
    <View style={styles.container}>
      <View style={styles.map} onLayout={onLayout}>
        {size && <MapCanvas items={items} asOf={asOf} selected={selected} onOpen={onOpen} onOpenLine={onOpenLine} onBackground={onBackground} size={size} lines={lines} />}
        {children}
      </View>
      <Text style={styles.legend} numberOfLines={1}>
        {progress ?? (lines.length > 0 ? strings.interestLegendWithLines : strings.interestLegend)}
      </Text>
    </View>
  );
}

function MapCanvas({ items, asOf, selected, onOpen, onOpenLine, onBackground, size, lines }: Omit<Props, 'children'> & { size: Size; lines: Line[] }) {
  // Where the circles sit comes from all the items; the slider's date never enters here.
  const placement = useMemo(
    () => placeCircles(circlesAsOf(items, Infinity).map(({ topic, count }) => ({ topic, count })), size),
    [items, size],
  );
  const circles = useMemo(() => circlesAsOf(items, asOf), [items, asOf]);

  const drawn = useMemo<Drawn[]>(
    () =>
      circles.map(({ topic, count }) => {
        const at = placement.positions.get(topic)!;
        const r = radiusOf(count, placement.unit);
        const box = labelBox(topic, at, r);
        return { topic, count, x: at.x, y: at.y, r, paragraph: paragraphOf(topic, box.width, false), halo: paragraphOf(topic, box.width, true), labelLeft: box.left, labelTop: box.top, labelWidth: box.width };
      }),
    [circles, placement],
  );

  // Each line runs between the centres of its two circles, so it also exists exactly when both circles do.
  const segments = useMemo(
    () =>
      lines.map((line) => {
        const a = placement.positions.get(line.a)!;
        const b = placement.positions.get(line.b)!;
        return { line, segment: { key: lineKey(line), ax: a.x, ay: a.y, bx: b.x, by: b.y } as Segment };
      }),
    [lines, placement],
  );
  const hittable = useMemo(() => segments.map((s) => s.segment), [segments]);

  // A touch inside a circle opens that circle. A touch just outside a small one still reaches it, so it can be hit by a finger.
  const exact = useMemo<Target[]>(() => drawn.map((c) => ({ id: c.topic, x: c.x, y: c.y, radius: c.r })), [drawn]);
  const reach = useMemo<Target[]>(() => drawn.map((c) => ({ id: c.topic, x: c.x, y: c.y, radius: Math.max(c.r, MIN_TOUCH_RADIUS) })), [drawn]);
  const onTap = useCallback(
    (x: number, y: number) => {
      const topic = hitTest(exact, x, y, IDENTITY, 0) ?? hitTest(reach, x, y, IDENTITY, 0);
      if (topic !== null) {
        onOpen(topic);
        return;
      }
      // Circles win over lines; a line is reached from a finger's width away.
      const key = hitSegment(hittable, x, y, MIN_LINE_HIT_HALF_WIDTH);
      const hit = segments.find((s) => s.segment.key === key);
      if (hit) onOpenLine?.(hit.line);
      else onBackground?.();
    },
    [exact, reach, hittable, segments, onOpen, onOpenLine, onBackground],
  );
  const tap = useTapGesture({
    onDeactivate: (event) => {
      if (event.canceled) return;
      scheduleOnRN(onTap, event.x, event.y);
    },
  });

  return (
    <GestureDetector gesture={tap}>
      <View style={styles.canvas} accessibilityLabel={strings.interestMap}>
        <Canvas style={styles.canvas}>
          {segments.map(({ line, segment: s }) => (
            <SkLine key={s.key} p1={{ x: s.ax, y: s.ay }} p2={{ x: s.bx, y: s.by }} color={palette.text} strokeWidth={LINE_WIDTH} opacity={opacityOfWeight(line.weight)} />
          ))}
          {drawn.map((c) => (
            <Paragraph key={`halo:${c.topic}`} paragraph={c.halo} x={c.labelLeft} y={c.labelTop} width={c.labelWidth} />
          ))}
          {drawn.map((c) => (
            <Circle key={c.topic} cx={c.x} cy={c.y} r={c.r} color={palette.mock} />
          ))}
          {drawn.map((c) => (
            <Circle
              key={`edge:${c.topic}`}
              cx={c.x}
              cy={c.y}
              r={c.topic === selected ? c.r - SELECTED_WIDTH / 2 : c.r - 0.5}
              color={c.topic === selected ? palette.text : palette.muted}
              style="stroke"
              strokeWidth={c.topic === selected ? SELECTED_WIDTH : 1}
            />
          ))}
          {drawn.map((c) => (
            <Paragraph key={`label:${c.topic}`} paragraph={c.paragraph} x={c.labelLeft} y={c.labelTop} width={c.labelWidth} />
          ))}
        </Canvas>
        {segments.map(({ line, segment: s }) => {
          const length = Math.hypot(s.bx - s.ax, s.by - s.ay);
          return (
            <View
              key={`a11y:${s.key}`}
              style={{
                position: 'absolute',
                left: (s.ax + s.bx) / 2 - length / 2,
                top: (s.ay + s.by) / 2 - MIN_LINE_HIT_HALF_WIDTH,
                width: length,
                height: 2 * MIN_LINE_HIT_HALF_WIDTH,
                transform: [{ rotate: `${Math.atan2(s.by - s.ay, s.bx - s.ax)}rad` }],
              }}
              accessible
              accessibilityRole="button"
              accessibilityLabel={strings.interestLine(line.a, line.b, line.weight)}
              onAccessibilityTap={() => onOpenLine?.(line)}
            />
          );
        })}
        {drawn.map((c) => (
          <View
            key={`a11y:${c.topic}`}
            style={{ position: 'absolute', left: c.x - Math.max(c.r, MIN_TOUCH_RADIUS), top: c.y - Math.max(c.r, MIN_TOUCH_RADIUS), width: 2 * Math.max(c.r, MIN_TOUCH_RADIUS), height: 2 * Math.max(c.r, MIN_TOUCH_RADIUS) }}
            accessible
            accessibilityRole="button"
            accessibilityLabel={strings.interestCircle(c.topic, c.count)}
            accessibilityState={{ selected: c.topic === selected }}
            onAccessibilityTap={() => onOpen(c.topic)}
          />
        ))}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  canvas: { flex: 1 },
  legend: { fontSize: fontSize.caption, color: palette.textSecondary, textAlign: 'center', paddingVertical: spacing.medium },
});

