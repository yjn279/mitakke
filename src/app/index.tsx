import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AppState, FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getDb, saveItem, searchItems, type Item } from '../db';
import { lang, strings } from '../i18n';
import { importInbox } from '../inbox/import';
import { fetchPending } from '../meta/run';
import { thumbnailUri } from '../meta/thumbnails';
import { formatSavedDate } from '../lib/date';
import { urlFromInput } from '../lib/url';
import { newId } from '../lib/uuid';
import { fontSize, radius, spacing, usePalette } from '../theme';

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function HomeScreen() {
  const palette = usePalette();
  const [items, setItems] = useState<Item[]>([]);
  const [errors, setErrors] = useState<string[]>([]);

  const [now, setNow] = useState(() => Date.now());
  const [reloadCount, setReloadCount] = useState(0);
  const [version, setVersion] = useState(0);
  const [input, setInput] = useState('');

  // URL ならば保存の対象、それ以外は検索語（D24）。
  const urlToSave = urlFromInput(input);
  const searchTerm = urlToSave ? '' : input;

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
      try {
        const db = await getDb();
        const report = await importInbox(db);
        messages.push(...report.failures.map(strings.importFailed));
      } catch (e) {
        messages.push(describe(e));
      }
      if (cancelled) return;
      setErrors(messages);
      setVersion((n) => n + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadCount]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const loaded = await searchItems(await getDb(), searchTerm);
        if (cancelled) return;
        setItems(loaded);
        setNow(Date.now());
      } catch (e) {
        if (!cancelled) setErrors([describe(e)]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version, searchTerm]);

  // 取得待ちの項目を取得する。1件終わるごとに一覧を読み直す。
  useEffect(() => {
    (async () => {
      try {
        await fetchPending(await getDb(), () => setVersion((n) => n + 1));
      } catch (e) {
        setErrors([describe(e)]);
      }
    })();
  }, [version]);

  const save = async () => {
    if (!urlToSave) return;
    try {
      await saveItem(await getDb(), { id: newId(), url: urlToSave, text: '', savedAt: Date.now() });
      setInput('');
      setErrors([]);
      setVersion((n) => n + 1);
    } catch (e) {
      setErrors([describe(e)]);
    }
  };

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
      <View style={styles.inputRow}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={save}
          placeholder={strings.searchPlaceholder}
          placeholderTextColor={palette.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
          returnKeyType={urlToSave ? 'done' : 'search'}
          style={[styles.input, { backgroundColor: palette.surface, color: palette.text }]}
        />
        {urlToSave && (
          <Pressable
            onPress={save}
            accessibilityRole="button"
            style={[styles.saveButton, { backgroundColor: palette.accent }]}>
            <Text style={[styles.saveLabel, { color: palette.onAccent }]}>{strings.save}</Text>
          </Pressable>
        )}
      </View>
      {searchTerm.trim() !== '' && items.length === 0 && (
        <Text style={[styles.empty, { color: palette.textSecondary }]}>{strings.noMatches}</Text>
      )}
      <FlatList
        data={items}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => open(item.url)}
            style={[styles.row, { borderBottomColor: palette.separator }]}>
            {item.thumbnail !== '' && (
              <Image source={{ uri: thumbnailUri(item.thumbnail) }} style={styles.thumbnail} contentFit="cover" />
            )}
            <View style={styles.rowBody}>
              <Text numberOfLines={2} style={[styles.url, { color: palette.text }]}>
                {item.title || item.url}
              </Text>
              {item.author !== '' && (
                <Text numberOfLines={1} style={[styles.meta, { color: palette.textSecondary }]}>
                  {item.author}
                </Text>
              )}
              {item.text !== '' && (
                <Text numberOfLines={2} style={[styles.meta, { color: palette.textSecondary }]}>
                  {item.text}
                </Text>
              )}
              {item.status === 'failed' && (
                <Text style={[styles.meta, { color: palette.error }]}>{strings.fetchFailed}</Text>
              )}
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                {formatSavedDate(item.savedAt, now, lang)}
              </Text>
            </View>
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium,
  },
  input: {
    flex: 1,
    fontSize: fontSize.body,
    borderRadius: radius,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium + spacing.small,
  },
  saveButton: {
    borderRadius: radius,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium + spacing.small,
  },
  saveLabel: { fontSize: fontSize.body, fontWeight: '600' },
  empty: { fontSize: fontSize.body, padding: spacing.large, textAlign: 'center' },
  error: { fontSize: fontSize.small, padding: spacing.large },
  row: {
    flexDirection: 'row',
    gap: spacing.large,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.large,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBody: { flex: 1, gap: spacing.small },
  thumbnail: { width: 64, height: 64, borderRadius: radius / 2 },
  url: { fontSize: fontSize.body },
  meta: { fontSize: fontSize.small },
});
