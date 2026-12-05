import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { Item } from '../db';
import { strings } from '../i18n';
import { circlesAsOf, type TaggedItem } from '../interest/circles';
import { lineCircle, lineKey } from '../interest/lineDraw';
import { linesAsOf } from '../interest/lines';
import { asOfOfDay, canSlide, dateOfDay, sliderRange } from '../interest/slider';
import { emptyRow, tagRow, type EmptyRow, type TagProgress } from '../tagging/progress';
import { fontSize, palette, spacing } from '../theme';
import { InterestMap } from './InterestMap';
import { InterestSheet } from './InterestSheet';
import { TimeSlider } from './TimeSlider';

type Props = {
  /** The tagged items of the chosen site */
  tagged: readonly TaggedItem[];
  /** The chosen site's items by id, to draw the cards */
  byId: ReadonlyMap<string, Item>;
  now: number;
  onOpen: (url: string) => void;
  bottomInset: number;
  /** How far the tagging is; null when nothing waits or failed */
  progress: TagProgress | null;
  /** The tagging queue is running now */
  running: boolean;
  /** An item was left waiting in the run that is still going */
  stalled: boolean;
};

/** What the sheet shows: a topic, or a line (by its key) */
type Sheet = { kind: 'topic'; topic: string } | { kind: 'line'; key: string };

const DAY_MS = 86_400_000;

/** The interest map with its time slider and sheet, all of one date. With no tagged item yet, only the "organizing" row. */
export function InterestView({ tagged, byId, now, onOpen, bottomInset, progress, running, stalled }: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  // The chosen date (null: today, the right end), kept as a date so that it holds when older items are tagged and the range grows to the left.
  const [chosen, setChosen] = useState<number | null>(null);

  const range = useMemo(() => sliderRange(tagged, now), [tagged, now]);
  const slide = canSlide(range);
  const day = !slide ? 0 : chosen === null ? range.days : Math.min(range.days, Math.max(0, Math.round((chosen - range.first) / DAY_MS)));
  const asOf = slide ? asOfOfDay(range, day) : Infinity;

  const circles = useMemo(() => circlesAsOf(tagged, asOf), [tagged, asOf]);
  const lines = useMemo(() => linesAsOf(tagged, asOf), [tagged, asOf]);
  const target = useMemo(() => {
    if (sheet === null) return null;
    if (sheet.kind === 'topic') {
      const circle = circles.find((c) => c.topic === sheet.topic);
      return circle ? { id: sheet.topic, title: sheet.topic, circle } : null;
    }
    const line = lines.find((l) => lineKey(l) === sheet.key);
    return line ? { id: sheet.key, title: `${line.a} × ${line.b}`, circle: lineCircle(line, circles) } : null;
  }, [sheet, circles, lines]);

  // The sheet closes when its circle or line is not there at the chosen date.
  if (sheet !== null && target === null) setSheet(null);

  const rowText = (row: EmptyRow): string =>
    row.kind === 'running' ? strings.interestOrganizingProgress(row.done, row.total)
    : row.kind === 'waiting' ? strings.interestWaiting(row.waiting, row.failed)
    : row.kind === 'failed' ? strings.interestFailed(row.failed)
    : row.kind === 'skipped' ? strings.interestSkipped
    : strings.interestOrganizing;

  if (tagged.length === 0) {
    return (
      <View style={styles.organizing}>
        <Text style={styles.organizingText}>{rowText(emptyRow(progress, running, stalled))}</Text>
      </View>
    );
  }

  const row = tagRow(progress, running, stalled);
  const progressText = row === null ? null : rowText(row);

  return (
    <View style={styles.container}>
      <InterestMap
        items={tagged}
        asOf={asOf}
        selected={sheet?.kind === 'topic' ? sheet.topic : null}
        onOpen={(topic) => setSheet({ kind: 'topic', topic })}
        onOpenLine={(line) => setSheet({ kind: 'line', key: lineKey(line) })}
        onBackground={() => setSheet(null)}
        progress={progressText}>
        {target && (
          <InterestSheet topic={target.id} title={target.title} circle={target.circle} byId={byId} onOpen={onOpen} onClose={() => setSheet(null)} />
        )}
      </InterestMap>
      {slide && (
        <View style={{ paddingBottom: bottomInset }}>
          <TimeSlider range={range} day={day} onDay={(next) => setChosen(next >= range.days ? null : dateOfDay(range, next))} now={now} />
        </View>
      )}
      {!slide && <View style={{ height: bottomInset }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  organizing: { paddingVertical: spacing.large, alignItems: 'center' },
  organizingText: { fontSize: fontSize.caption, color: palette.textSecondary },
});
