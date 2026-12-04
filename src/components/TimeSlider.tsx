import { useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { lang, strings } from '../i18n';
import { formatSavedDate } from '../lib/date';
import { dateOfDay, dayOfFraction, type SliderRange } from '../interest/slider';
import { fontSize, iconButtonSize, palette, spacing } from '../theme';

const TRACK_HEIGHT = 4;
const KNOB = 28;

type Props = {
  range: SliderRange;
  /** The chosen day: 0 at the left end (the first day), `range.days` at the right end (today) */
  day: number;
  onDay: (day: number) => void;
  /** The device's current time, to leave out the year of this year's dates */
  now: number;
};

/** A slider over the days of `range`, with the chosen date beside it. Dragging or tapping the track chooses a day; a screen reader adjusts it by one day. */
export function TimeSlider({ range, day, onDay, now }: Props) {
  const [width, setWidth] = useState(0);
  const trackWidth = useSharedValue(0);
  const last = useSharedValue(day);
  last.set(day);

  const choose = (x: number) => {
    'worklet';
    const w = trackWidth.get();
    if (w <= 0) return;
    const next = dayOfFraction(range, (x - KNOB / 2) / (w - KNOB));
    if (next !== last.get()) {
      last.set(next);
      scheduleOnRN(onDay, next);
    }
  };
  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (event) => choose(event.x),
    onUpdate: (event) => choose(event.x),
  });

  const date = formatSavedDate(dateOfDay(range, day), now, lang);
  const left = range.days > 0 ? (day / range.days) * Math.max(0, width - KNOB) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Text style={styles.caption}>{strings.interestSlider}</Text>
        <Text style={styles.value} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {date}
        </Text>
      </View>
      <GestureDetector gesture={pan}>
        <View
          style={styles.hit}
          onLayout={(event: LayoutChangeEvent) => {
            trackWidth.set(event.nativeEvent.layout.width);
            setWidth(event.nativeEvent.layout.width);
          }}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={strings.interestSlider}
          accessibilityValue={{ min: 0, max: range.days, now: day, text: strings.interestSliderValue(date) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(event) => {
            const next = day + (event.nativeEvent.actionName === 'increment' ? 1 : -1);
            onDay(Math.min(range.days, Math.max(0, next)));
          }}>
          <View style={styles.track} />
          <View style={[styles.fill, { width: left + KNOB / 2 }]} />
          <View style={[styles.knob, { left }]} />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: spacing.large, paddingTop: spacing.small },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  caption: { fontSize: fontSize.caption, color: palette.textSecondary },
  value: { fontSize: fontSize.sheetButton, fontWeight: '700', color: palette.text },
  hit: { height: iconButtonSize, justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 0, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: palette.line },
  fill: { position: 'absolute', left: 0, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: palette.text },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: palette.paper, borderWidth: 2, borderColor: palette.text },
});
