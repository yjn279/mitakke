import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'react';

import { palette, spacing } from '../theme';
import { DIAG_MARKER, getTagDiag, subscribeTagDiag, type DiagCard } from './tagDiag';

const MAX_CARDS = 10;
const TITLE_LENGTH = 14;

const shortTitle = (title: string) => (title === '' ? '(no title)' : title.length > TITLE_LENGTH ? `${title.slice(0, TITLE_LENGTH)}…` : title);

function cardLines(card: DiagCard): string[] {
  const head = `${shortTitle(card.title)}  ${card.end.toUpperCase()}`;
  const backfill = card.backfillMs === null ? null : `fetch ${card.backfillMs}ms${card.backfillError ? ` ERR ${card.backfillError}` : ''}`;
  const calls = card.calls.map((call, i) => `call${i + 1} ${call.ms}ms${call.error ? ` ERR ${call.error}` : ''}`);
  const parts = [backfill, ...calls].filter((part): part is string => part !== null);
  return [head, ...(parts.length > 0 ? [`  ${parts.join(' | ')}`] : []), ...(card.failure && !calls.some((c) => c.includes(card.failure!)) ? [`  ${card.failure}`] : [])];
}

/** The internal (lab) build's panel on the Connections tab: one screenshot shows how the on-device tagging went this session. */
export function TagDiagPanel() {
  const { availability, cards } = useSyncExternalStore(subscribeTagDiag, getTagDiag);
  const shown = cards.slice(0, MAX_CARDS);
  return (
    <View style={styles.panel} pointerEvents="none">
      <Text style={styles.heading}>{DIAG_MARKER} ・ iOS {Platform.Version} ・ model {availability ?? 'not read yet'}</Text>
      {shown.length === 0 ? <Text style={styles.line}>no card tagged yet this session</Text> : shown.flatMap((card) => cardLines(card).map((line, i) => (
        <Text key={`${card.id}-${i}`} style={[styles.line, i === 0 && styles.first]} numberOfLines={3}>{line}</Text>
      )))}
      {cards.length > MAX_CARDS && <Text style={styles.line}>+{cards.length - MAX_CARDS} more</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: spacing.large, paddingVertical: spacing.small, backgroundColor: palette.paper },
  heading: { fontSize: 11, fontWeight: '700', color: palette.text },
  line: { fontSize: 10, color: palette.textSecondary },
  first: { color: palette.text, fontWeight: '600', marginTop: 2 },
});
