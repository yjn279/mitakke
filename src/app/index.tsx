import { useEffect, useState } from 'react';
import { AppState, FlatList, Linking, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getDb, listItems, type Item } from '../db';
import { lang, strings } from '../i18n';
import { importInbox } from '../inbox/import';
import { formatSavedDate } from '../lib/date';
import { fontSize, spacing, usePalette } from '../theme';

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function HomeScreen() {
  const palette = usePalette();
  const [items, setItems] = useState<Item[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  const [now, setNow] = useState(() => Date.now());
  const [reloadCount, setReloadCount] = useState(0);

  // アプリが前面に戻るたびに取り込み直す。
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') setReloadCount((n) => n + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const messages: string[] = [];
      let loaded: Item[] | null = null;
      try {
        const db = await getDb();
        try {
          const report = await importInbox(db);
          messages.push(...report.failures.map(strings.importFailed));
        } catch (e) {
          messages.push(describe(e));
        }
        loaded = await listItems(db);
      } catch (e) {
        messages.push(describe(e));
      }
      if (cancelled) return;
      if (loaded) setItems(loaded);
      setErrors(messages);
      setNow(Date.now());
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  const open = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch (e) {
      setErrors([strings.openFailed(describe(e))]);
    }
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.background }]}>
      {errors.map((message) => (
        <Text key={message} style={[styles.error, { color: palette.error }]}>
          {message}
        </Text>
      ))}
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item.url)}
            style={[styles.row, { borderBottomColor: palette.separator }]}>
            <Text numberOfLines={2} style={[styles.url, { color: palette.text }]}>
              {item.url}
            </Text>
            {item.text !== '' && (
              <Text numberOfLines={2} style={[styles.meta, { color: palette.textSecondary }]}>
                {item.text}
              </Text>
            )}
            <Text style={[styles.meta, { color: palette.textSecondary }]}>
              {formatSavedDate(item.savedAt, now, lang)}
            </Text>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  error: { fontSize: fontSize.small, padding: spacing.large },
  row: {
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.large,
    gap: spacing.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  url: { fontSize: fontSize.body },
  meta: { fontSize: fontSize.small },
});
