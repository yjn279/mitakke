import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { strings } from '../i18n';
import { useTutorial } from './TutorialContext';
import { fontSize, layout, palette, radius, spacing } from '../theme';

/** The quiet guide shown when nothing is saved yet. */
export function EmptyState() {
  const tutorial = useTutorial();
  return (
    <View style={styles.container}>
      <SymbolView name="square.and.arrow.up" size={28} tintColor={palette.textSecondary} />
      <Text style={[styles.text, { color: palette.text }]}>{strings.emptyShare}</Text>
      <Pressable
        onPress={tutorial.open}
        accessibilityRole="button"
        style={[styles.button, { backgroundColor: palette.accent }]}>
        <Text style={[styles.buttonText, { color: palette.onAccent }]}>{strings.emptyHowTo}</Text>
      </Pressable>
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
  button: { height: layout.sheetButtonHeight, paddingHorizontal: spacing.xlarge, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: fontSize.sheetButton, fontWeight: '700' },
  text: { fontSize: fontSize.photoTitle, lineHeight: 24, textAlign: 'center' },
});
