import { useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getDb, isTestDataActive, setTestDataActive } from '../db';
import { font, fontSize, palette, radius, spacing } from '../theme';
import { clearItems, COUNTS, loadItems } from './data';
import { dataChanged, getMetrics, subscribe } from './metrics';

/** Rows at the end of the info sheet of the internal build: load test items, clear them, and the latest measurements. */
export function LabPanel() {
  const metrics = useSyncExternalStore(subscribe, getMetrics);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [testData, setTestData] = useState(isTestDataActive);

  const run = async (label: string, work: (setProgress: (done: number) => void) => Promise<void>) => {
    setBusy(true);
    setStatus(`${label} ...`);
    try {
      await work((done) => setStatus(`${label} ${done}`));
      setStatus(`${label} done`);
    } catch (e) {
      setStatus(`${label} failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setTestData(isTestDataActive());
      dataChanged();
      setBusy(false);
    }
  };

  const value = (v: number | null, unit: string) => (v === null ? '-' : `${v}${unit}`);
  const lines = [
    `items ${value(metrics.items, '')}`,
    `layout ${value(metrics.layoutMs, ' ms')}`,
    `first draw ${value(metrics.firstDrawMs, ' ms')}`,
    `drawn dots ${value(metrics.dots, '')} / stickers ${value(metrics.stickers, '')} / labels ${value(metrics.labels, '')}`,
    `JS heap ${value(metrics.heapMB, ' MB')} / JS native ${value(metrics.jsNativeMB, ' MB')}`,
    `renders ${metrics.renders}`,
    metrics.frame
      ? `frame p50 ${metrics.frame.p50} / p95 ${metrics.frame.p95} / max ${metrics.frame.max} ms`
      : 'frame -',
    ...(metrics.error ? [`ERROR ${metrics.error}`] : []),
  ];

  return (
    <View style={styles.panel}>
      <Text style={[styles.heading, { color: palette.text }]}>Lab</Text>
      <Text style={[styles.active, { color: palette.text }]}>{testData ? 'Showing TEST DATA (not your real cards)' : 'Showing REAL DATA'}</Text>
      <View style={styles.row}>
        {COUNTS.map((count) => (
          <Pressable
            key={count}
            disabled={busy}
            accessibilityRole="button"
            onPress={() =>
              run(`Loading ${count}`, async (setProgress) => {
                const before = isTestDataActive();
                setTestDataActive(true);
                try {
                  await loadItems(await getDb(), count, setProgress);
                } catch (e) {
                  setTestDataActive(before);
                  throw e;
                }
              })
            }
            style={[styles.button, { backgroundColor: palette.accent, opacity: busy ? 0.5 : 1 }]}>
            <Text style={[styles.label, { color: palette.onAccent }]}>{`Load ${count.toLocaleString('en-US')}`}</Text>
          </Pressable>
        ))}
      </View>
      {testData && (
        <Pressable
          disabled={busy}
          accessibilityRole="button"
          onPress={() =>
            run('Going back to real data', async () => {
              await clearItems(await getDb());
              setTestDataActive(false);
            })
          }
          style={[styles.button, { backgroundColor: palette.muted, opacity: busy ? 0.5 : 1 }]}>
          <Text style={[styles.label, { color: palette.text }]}>Back to real data (clears test data)</Text>
        </Pressable>
      )}
      {status !== '' && <Text style={[styles.text, { color: palette.text }]}>{status}</Text>}
      {lines.map((line) => (
        <Text key={line} style={[styles.text, { color: palette.textSecondary }]}>
          {line}
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.medium },
  heading: { fontFamily: font.round, fontSize: fontSize.memoTitle },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  button: { height: 40, paddingHorizontal: spacing.large, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: fontSize.caption, fontWeight: '700' },
  active: { fontSize: fontSize.caption, fontWeight: '700' },
  text: { fontSize: fontSize.caption },
});
