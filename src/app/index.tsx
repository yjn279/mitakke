import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AboutSheet } from '../components/AboutSheet';
import { DotGrid } from '../components/DotGrid';
import { EmptyState, NoMatches } from '../components/EmptyState';
import { GraphView } from '../components/GraphView';
import { ItemRow } from '../components/ItemRow';
import { useGraphLayout } from '../components/useGraphLayout';
import { deleteItem, getDb, saveItem, searchItems, type Item } from '../db';
import { buildGraph } from '../graph/build';
import { strings } from '../i18n';
import { importInbox } from '../inbox/import';
import { fetchPending } from '../meta/run';
import { urlFromInput } from '../lib/url';
import { listErrors, replaceErrors, type ErrorSource, type ErrorState } from '../lib/errors';
import { newId } from '../lib/uuid';
import { fontSize, iconButtonSize, radius, spacing, palette } from '../theme';

/** How long after opening a page further opens are ignored, in milliseconds */
const OPEN_COOLDOWN_MS = 1500;

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export default function HomeScreen() {
  const [items, setItems] = useState<Item[]>([]);
  // Every saved item, regardless of the search term. The graph is built from these so that typing never relays it out.
  const [allItems, setAllItems] = useState<Item[]>([]);
  const [view, setView] = useState<'list' | 'graph'>('list');
  // The layout belongs to the screen so that it survives switching views and is not recomputed on return.
  const graph = useMemo(() => buildGraph(allItems), [allItems]);
  const laid = useGraphLayout(graph, view === 'graph' && allItems.length > 0);
  // Held per source, so that a result from one source never replaces another source's message.
  const [errors, setErrors] = useState<ErrorState>({});
  const setError = (source: ErrorSource, messages: string[]) =>
    setErrors((current) => replaceErrors(current, source, messages));

  const [now, setNow] = useState(() => Date.now());
  const [reloadCount, setReloadCount] = useState(0);
  const [version, setVersion] = useState(0);
  const [input, setInput] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  // A URL is something to save; anything else is a search term.
  const urlToSave = urlFromInput(input);
  const searchTerm = urlToSave ? '' : input;
  // The items that match the search term, for the graph to emphasise
  const matched = useMemo(
    () => (searchTerm.trim() === '' ? null : new Set(items.map((item) => item.id))),
    [items, searchTerm],
  );

  // Import again every time the app returns to the foreground.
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
      setError('import', messages);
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
        const db = await getDb();
        const everything = await searchItems(db, '');
        const loaded = searchTerm.trim() === '' ? everything : await searchItems(db, searchTerm);
        if (cancelled) return;
        setAllItems(everything);
        setItems(loaded);
        setLoaded(true);
        setNow(Date.now());
        setError('load', []);
      } catch (e) {
        if (!cancelled) setError('load', [describe(e)]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [version, searchTerm]);

  // Fetch pending items, reloading the list after each one. At launch and on returning to the foreground,
  // the items that stopped on a network failure or timeout are fetched again too.
  useEffect(() => {
    (async () => {
      try {
        await fetchPending(await getDb(), () => setVersion((n) => n + 1), true);
        setError('fetch', []);
      } catch (e) {
        setError('fetch', [describe(e)]);
      }
    })();
  }, [reloadCount]);

  useEffect(() => {
    (async () => {
      try {
        await fetchPending(await getDb(), () => setVersion((n) => n + 1), false);
        setError('fetch', []);
      } catch (e) {
        setError('fetch', [describe(e)]);
      }
    })();
  }, [version]);

  const save = async () => {
    if (!urlToSave) return;
    try {
      await saveItem(await getDb(), { id: newId(), url: urlToSave, text: '', savedAt: Date.now() });
      setInput('');
      setError('save', []);
      setVersion((n) => n + 1);
    } catch (e) {
      setError('save', [describe(e)]);
    }
  };

  const remove = async (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
    try {
      await deleteItem(await getDb(), id);
      setError('save', []);
    } catch (e) {
      setError('save', [describe(e)]);
    }
    setVersion((n) => n + 1);
  };

  // Taps while a page is being opened are ignored: a second request fails while the app is still leaving.
  // The lock outlasts a successful request by a moment, because the request resolves before the app has left.
  const opening = useRef(false);
  const open = async (url: string) => {
    if (opening.current) return;
    opening.current = true;
    try {
      await Linking.openURL(url);
      setError('open', []);
      setTimeout(() => (opening.current = false), OPEN_COOLDOWN_MS);
    } catch (e) {
      console.warn(`Could not open ${url}: ${describe(e)}`);
      setError('open', [strings.openFailed]);
      opening.current = false;
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.paper }]}>
      <DotGrid />
      <SafeAreaView style={styles.screen}>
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
            style={[styles.input, { backgroundColor: palette.line, color: palette.text }]}
          />
          {urlToSave && (
            <Pressable
              onPress={save}
              accessibilityRole="button"
              style={[styles.saveButton, { backgroundColor: palette.accent }]}>
              <Text style={[styles.saveLabel, { color: palette.onAccent }]}>{strings.save}</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => setView(view === 'list' ? 'graph' : 'list')}
            accessibilityRole="button"
            accessibilityLabel={view === 'list' ? strings.viewConnections : strings.viewList}
            style={styles.iconButton}>
            <SymbolView
              name={view === 'list' ? 'point.3.connected.trianglepath.dotted' : 'list.bullet'}
              size={22}
              tintColor={palette.textSecondary}
            />
          </Pressable>
          <Pressable
            onPress={() => setAboutOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={strings.about.title}
            style={styles.iconButton}>
            <SymbolView name="info.circle" size={22} tintColor={palette.textSecondary} />
          </Pressable>
        </View>
        <AboutSheet visible={aboutOpen} onClose={() => setAboutOpen(false)} />
        {listErrors(errors).map(({ key, message }) => (
          <Text key={key} style={[styles.error, { color: palette.danger }]}>
            {message}
          </Text>
        ))}
        {view === 'graph' ? (
          loaded && allItems.length === 0 ? (
            <EmptyState />
          ) : (
            <GraphView laid={laid} items={allItems} matched={matched} query={searchTerm} onOpen={open} />
          )
        ) : (
          <FlatList
            data={items}
            extraData={openId}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => setOpenId(null)}
            keyExtractor={(item) => item.id}
            contentContainerStyle={items.length === 0 ? styles.emptyList : undefined}
            ListEmptyComponent={loaded ? searchTerm.trim() !== '' ? <NoMatches /> : <EmptyState /> : undefined}
            renderItem={({ item, index }) => (
              <ItemRow
                item={item}
                index={index}
                now={now}
                open={openId === item.id}
                onOpenChange={(isOpen) => setOpenId(isOpen ? item.id : null)}
                onOpen={open}
                onDelete={remove}
              />
            )}
          />
        )}
      </SafeAreaView>
    </View>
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
    fontSize: fontSize.photoTitle,
    borderRadius: radius.memo,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium + spacing.small,
  },
  saveButton: {
    borderRadius: radius.memo,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium + spacing.small,
  },
  iconButton: { width: iconButtonSize, height: iconButtonSize, alignItems: 'center', justifyContent: 'center' },
  saveLabel: { fontSize: fontSize.photoTitle, fontWeight: '600' },
  emptyList: { flexGrow: 1 },
  error: { fontSize: fontSize.caption, paddingHorizontal: spacing.large, paddingBottom: spacing.medium },
});
