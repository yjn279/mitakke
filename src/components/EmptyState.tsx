import { SymbolView } from 'expo-symbols';
import { StyleSheet, Text, View } from 'react-native';

import { strings } from '../i18n';
import { fontSize, spacing, palette } from '../theme';

/** The quiet guide shown when nothing is saved yet. */
export function EmptyState() {
  return (
    <View style={styles.container}>
      <SymbolView name="square.and.arrow.up" size={28} tintColor={palette.textSecondary} />
      <Text style={[styles.text, { color: palette.text }]}>{strings.emptyShare}</Text>
      <Text style={[styles.text, { color: palette.textSecondary }]}>{strings.emptyPaste}</Text>
    </View>
  );
}

/** Shown when a search matches nothing. */
export function NoMatches() {
  return (
    <View style={styles.container}>
      <Text style={[styles.text, { color: palette.textSecondary }]}>{strings.noMatches}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.large,
    paddingHorizontal: spacing.xxlarge,
    paddingBottom: spacing.xxlarge,
  },
  text: { fontSize: fontSize.photoTitle, lineHeight: 24, textAlign: 'center' },
});
