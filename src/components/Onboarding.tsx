import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { strings } from '../i18n';
import { fontSize, radius, spacing, usePalette } from '../theme';

const ICONS = ['square.and.arrow.up', 'magnifyingglass', 'arrow.up.right'] as const;

/** Three quiet pages shown on first launch. The last one holds the only button. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const palette = usePalette();
  const { width } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const { pages, shareHint, start } = strings.onboarding;
  const last = page === pages.length - 1;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={styles.pager}
      >
        {pages.map((text, i) => (
          <View key={text} style={[styles.page, { width }]}>
            <SymbolView name={ICONS[i]} size={36} tintColor={palette.accent} />
            <Text style={[styles.title, { color: palette.text }]}>{text}</Text>
            {i === 0 && <Text style={[styles.hint, { color: palette.textSecondary }]}>{shareHint}</Text>}
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {pages.map((text, i) => (
          <View
            key={text}
            style={[styles.dot, { backgroundColor: i === page ? palette.text : palette.separator }]}
          />
        ))}
      </View>
      <View style={styles.footer}>
        {last && (
          <Pressable
            accessibilityRole="button"
            onPress={onDone}
            style={[styles.button, { backgroundColor: palette.accent }]}
          >
            <Text style={[styles.buttonText, { color: palette.onAccent }]}>{start}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pager: { flex: 1 },
  page: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.large,
    paddingHorizontal: spacing.xxlarge,
  },
  title: { fontSize: fontSize.title, lineHeight: 36, fontWeight: '600', textAlign: 'center' },
  hint: { fontSize: fontSize.body, lineHeight: 24, textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.medium, paddingVertical: spacing.large },
  dot: { width: 8, height: 8, borderRadius: 4 },
  footer: { height: 88, paddingHorizontal: spacing.xlarge, justifyContent: 'flex-start' },
  button: { height: 52, borderRadius: radius, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: fontSize.body, fontWeight: '600' },
});
