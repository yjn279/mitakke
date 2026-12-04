import { Canvas, Circle, Paragraph, Skia, TextAlign, type SkParagraph } from '@shopify/react-native-skia';
import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useTapGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';

import type { Target, ViewTransform } from '../graph/pick';
import { hitTest } from '../graph/pick';
import { strings } from '../i18n';
import { circlesAsOf, type TaggedItem } from '../interest/circles';
import { labelBox, LABEL_FONT_SIZE, placeCircles, radiusOf, type Size } from '../interest/place';
import { fontSize, palette, spacing } from '../theme';

/** A touch target is at least this wide, in points */
const MIN_TOUCH_RADIUS = 22;
const SELECTED_WIDTH = 3;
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
  /** The map was tapped where there is no circle */
  onBackground?: () => void;
};

type Drawn = { topic: string; count: number; x: number; y: number; r: number; paragraph: SkParagraph; labelLeft: number; labelTop: number; labelWidth: number };

function paragraphOf(text: string, width: number): SkParagraph {
  const paragraph = Skia.ParagraphBuilder.Make({ textAlign: TextAlign.Center, maxLines: 1, ellipsis: '…' })
    .pushStyle({ color: Skia.Color(palette.text), fontSize: LABEL_FONT_SIZE, fontFamilies: ['Helvetica Neue'], fontStyle: { weight: 600 } })
    .addText(text)
    .pop()
    .build();
  paragraph.layout(width);
  return paragraph;
}

/**
 * The interest map: one plain circle per topic, sized by the number of cards, with the topic's name under it and a one-line
 * legend below. Tapping a circle only reports it; the map never moves or zooms.
 */
export function InterestMap({ items, asOf, selected, onOpen, onBackground }: Props) {
  const [size, setSize] = useState<Size | null>(null);
  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current && current.width === width && current.height === height ? current : { width, height }));
  };

  return (
    <View style={styles.container}>
      <View style={styles.map} onLayout={onLayout}>
        {size && <MapCanvas items={items} asOf={asOf} selected={selected} onOpen={onOpen} onBackground={onBackground} size={size} />}
      </View>
      <Text style={styles.legend} numberOfLines={1}>
        {strings.interestLegend}
      </Text>
    </View>
  );
}

function MapCanvas({ items, asOf, selected, onOpen, onBackground, size }: Props & { size: Size }) {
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
        return { topic, count, x: at.x, y: at.y, r, paragraph: paragraphOf(topic, box.width), labelLeft: box.left, labelTop: box.top, labelWidth: box.width };
      }),
    [circles, placement],
  );

  // A touch inside a circle opens that circle. A touch just outside a small one still reaches it, so it can be hit by a finger.
  const exact = useMemo<Target[]>(() => drawn.map((c) => ({ id: c.topic, x: c.x, y: c.y, radius: c.r })), [drawn]);
  const reach = useMemo<Target[]>(() => drawn.map((c) => ({ id: c.topic, x: c.x, y: c.y, radius: Math.max(c.r, MIN_TOUCH_RADIUS) })), [drawn]);
  const onTap = useCallback(
    (x: number, y: number) => {
      const topic = hitTest(exact, x, y, IDENTITY, 0) ?? hitTest(reach, x, y, IDENTITY, 0);
      if (topic !== null) onOpen(topic);
      else onBackground?.();
    },
    [exact, reach, onOpen, onBackground],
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

