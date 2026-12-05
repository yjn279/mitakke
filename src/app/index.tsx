import Constants from 'expo-constants';
import type { SQLiteDatabase } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AboutSheet } from '../components/AboutSheet';
import { DotGrid } from '../components/DotGrid';
import { EmptyState, NoMatches } from '../components/EmptyState';
import { GraphView } from '../components/GraphView';
import { InterestView } from '../components/InterestView';
import { ItemList } from '../components/ItemList';
import { Shadowed } from '../components/Shadowed';
import { SiteFilter } from '../components/SiteFilter';
import { useGraphLayout } from '../components/useGraphLayout';
import { deleteItem, getDb, getRealDb, saveItem, searchItems, taggedItems, tagProgressNow, type Item } from '../db';
import { buildGraph } from '../graph/build';
import { lang, strings } from '../i18n';
import type { TaggedItem } from '../interest/circles';
import { connectionsView } from '../interest/view';
import { lab } from '../labGate';
import { importInbox } from '../inbox/import';
import { loadRatios } from '../meta/imageRatio';
import { fetchPending } from '../meta/run';
import { getModelAvailability, type ModelState } from '../tagging/model';
import type { TagProgress } from '../tagging/progress';
import { createTagQueue, type TagQueue } from '../tagging/queue';
import { urlFromInput } from '../lib/url';
import { listErrors, replaceErrors, type ErrorSource, type ErrorState } from '../lib/errors';
import { SAMPLE_URLS, shouldSeed } from '../lib/sample';
import { filterBySite, resolveSite, siteOptions } from '../lib/siteFilter';
import { sortItems, type SortOrder } from '../lib/sort';
import { newId } from '../lib/uuid';
import { border, font, fontSize, layout, palette, radius, shadow, spacing } from '../theme';

const VIEWS = [
  { key: 'list', label: strings.viewCards },
  { key: 'graph', label: strings.viewConnections },
] as const;

/** How long after opening a page further opens are ignored, in milliseconds */
const OPEN_COOLDOWN_MS = 1500;

const SEEDED_KEY = 'seeded';

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** On Expo Go only, registers the sample URLs once into an empty list; metadata is fetched like any other item. */
async function seedSamples(db: Awaited<ReturnType<typeof getDb>>) {
  const [row] = await db.getAllAsync<{ count: number }>('SELECT COUNT(*) AS count FROM items');
  const seeded = Storage.getItemSync(SEEDED_KEY) === '1';
  if (!shouldSeed(Constants.executionEnvironment, seeded, row.count)) return;
  const now = Date.now();
  for (const [i, url] of SAMPLE_URLS.entries()) {
    await saveItem(db, { id: newId(), url, text: '', savedAt: now - i * 1000 });
  }
  Storage.setItemSync(SEEDED_KEY, '1');
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  // The items that match the search term
  const [found, setFound] = useState<Item[]>([]);
  // Every saved item, regardless of the search term.
  const [saved, setSaved] = useState<Item[]>([]);
  // The chosen site, by key; null is all sites. Loading sets it back to all when the site has no items left.
  const [chosenSite, setChosenSite] = useState<string | null>(null);
  const sites = useMemo(() => siteOptions(saved), [saved]);
  const site = resolveSite(chosenSite, sites);
  // What the cards and the graph show: the chosen site's items. The graph is built from every item of the site, not only those matching the search, so that typing never relays it out.
  // The order of the cards; the graph's layout does not depend on it. Newest first at every launch.
  const [order, setOrder] = useState<SortOrder>('newest');
  const items = useMemo(() => sortItems(filterBySite(found, site), order, lang), [found, site, order]);
  const allItems = useMemo(() => filterBySite(saved, site), [saved, site]);
  const [view, setView] = useState<'list' | 'graph'>('list');
  // The layout belongs to the screen so that it survives switching views and is not recomputed on return.
  const graph = useMemo(() => buildGraph(allItems), [allItems]);
  // What the device's model can do now; the interest map only where it is available. Checked at launch and on every return to the foreground.
  const [modelState, setModelState] = useState<ModelState | null>(null);
  const mapShown = connectionsView(modelState) === 'map';
  const laid = useGraphLayout(graph, view === 'graph' && !mapShown && allItems.length > 0);
  // The map is built from the chosen site's tagged items; the search term and the order do not apply.
  const [savedTags, setSavedTags] = useState<TaggedItem[]>([]);
  const [tagging, setTagging] = useState(true);
  const [stalled, setStalled] = useState(false);
  const [progress, setProgress] = useState<TagProgress | null>(null);
  const tagged = useMemo(() => {
    const ids = new Set(allItems.map((item) => item.id));
    return savedTags.filter((item) => ids.has(item.id));
  }, [savedTags, allItems]);
  const byId = useMemo(() => new Map(allItems.map((item) => [item.id, item])), [allItems]);
  // Held per source, so that a result from one source never replaces another source's message.
  const [errors, setErrors] = useState<ErrorState>({});
  const setError = (source: ErrorSource, messages: string[]) =>
    setErrors((current) => replaceErrors(current, source, messages));

  const [now, setNow] = useState(() => Date.now());
  const [reloadCount, setReloadCount] = useState(0);
  const tagQueue = useRef<{ db: SQLiteDatabase; queue: TagQueue } | null>(null);
  const [version, setVersion] = useState(0);
  const [input, setInput] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [focused, setFocused] = useState(false);

  // A URL is something to save; anything else is a search term.
  const urlToSave = urlFromInput(input);
  const searchTerm = urlToSave ? '' : input;
  // The items that match the search term, for the graph to emphasise
  const matched = useMemo(
    () => (searchTerm.trim() === '' ? null : new Set(items.map((item) => item.id))),
    [items, searchTerm],
  );

  // The internal (lab) build's panel changes the saved items.
  useEffect(() => lab?.metrics.onDataChanged(() => setVersion((n) => n + 1)), []);

  // Import again every time the app returns to the foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setStalled(false);
        setReloadCount((n) => n + 1);
      }
      else tagQueue.current?.queue.stop();
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const messages: string[] = [];
      try {
        const db = await getRealDb();
        const report = await importInbox(db);
        messages.push(...report.failures.map(strings.importFailed));
        await seedSamples(db);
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
    getModelAvailability().then(
      (availability) => {
        lab?.tagDiag.setAvailability(availability);
        if (cancelled) return;
        setModelState(availability.state);
        setError('model', []);
      },
      (e) => {
        if (e instanceof Error) lab?.tagDiag.setAvailability(e);
        if (!cancelled) setError('model', [describe(e)]);
      },
    );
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
        // The photos' sizes are known before the cards are laid out, so that no card moves when its photo loads.
        await loadRatios(everything.filter((item) => item.thumbnail !== '').map((item) => item.thumbnail));
        if (cancelled) return;
        setSaved(everything);
        setSavedTags(await taggedItems(db));
        setProgress(await tagProgressNow(db));
        setChosenSite((current) => resolveSite(current, siteOptions(everything)));
        setFound(loaded);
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

  // Tag the saved items while the app is in the foreground (on devices where the model is usable), reloading after each one.
  useEffect(() => {
    (async () => {
      try {
        if (AppState.currentState !== 'active') return;
        const db = await getDb();
        if (tagQueue.current?.db !== db) {
          tagQueue.current?.queue.stop();
          tagQueue.current = { db, queue: createTagQueue({
            db,
            onUpdated: () => setVersion((n) => n + 1),
            onStalled: () => setStalled(true),
            ...lab?.tagDiag.queueHooks(db),
          }) };
        }
        setTagging(true);
        await tagQueue.current.queue.start();
        setError('tag', []);
      } catch (e) {
        setError('tag', [describe(e)]);
      }
      setTagging(false);
    })();
  }, [version, reloadCount]);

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
    setFound((current) => current.filter((item) => item.id !== id));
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
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.name, { color: palette.text }]}>
            {strings.name}
          </Text>
          <Shadowed layers={shadow.paper} borderRadius={radius.pill}>
            <View style={styles.switch}>
              {VIEWS.map(({ key, label }) => {
                const selected = view === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => setView(key)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[styles.switchPart, selected && { backgroundColor: palette.accent }]}>
                    <Text style={[styles.switchLabel, { color: selected ? palette.onAccent : palette.textSecondary }]}>
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Shadowed>
          <Shadowed layers={shadow.paper} borderRadius={radius.pill}>
            <Pressable
              onPress={() => setAboutOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={strings.about.title}
              hitSlop={spacing.medium}
              style={styles.info}>
              <SymbolView name="info.circle" size={22} tintColor={palette.text} />
            </Pressable>
          </Shadowed>
        </View>
        <View style={styles.inputRow}>
          <View style={styles.fieldWrap}>
            <Shadowed layers={shadow.paper} borderRadius={radius.pill}>
              <View style={styles.field}>
                <SymbolView name="magnifyingglass" size={18} tintColor={palette.textSecondary} />
                <TextInput
                  value={input}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setFocused(false)}
                  onChangeText={setInput}
                  onSubmitEditing={save}
                  placeholder={strings.searchPlaceholder}
                  placeholderTextColor={palette.textSecondary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType={urlToSave ? 'done' : 'search'}
                  style={[styles.input, { color: palette.text }]}
                />
                {input !== '' && (
                  <Pressable
                    onPress={() => setInput('')}
                    accessibilityRole="button"
                    accessibilityLabel={strings.clear}
                    hitSlop={spacing.medium}
                    style={[styles.clear, { backgroundColor: palette.muted }]}>
                    <SymbolView name="xmark" size={11} weight="heavy" tintColor={palette.paper} />
                  </Pressable>
                )}
                {focused && (
                  <View
                    pointerEvents="none"
                    style={[styles.focusRing, { borderColor: palette.accent }]}
                  />
                )}
              </View>
            </Shadowed>
          </View>
          {urlToSave && (
            <Shadowed layers={shadow.paper} borderRadius={radius.pill} backgroundColor={palette.accent}>
              <Pressable onPress={save} accessibilityRole="button" style={styles.saveButton}>
                <Text style={[styles.saveLabel, { color: palette.onAccent }]}>{strings.save}</Text>
              </Pressable>
            </Shadowed>
          )}
        </View>
        {searchTerm.trim() !== '' && items.length > 0 && (
          <Text style={[styles.count, { color: palette.textSecondary }]}>{strings.searchCount(items.length)}</Text>
        )}
        <AboutSheet visible={aboutOpen} onClose={() => setAboutOpen(false)} />
        {listErrors(errors).map(({ key, message }) => (
          <Text key={key} style={[styles.error, { color: palette.danger }]}>
            {message}
          </Text>
        ))}
        {sites.length > 0 && <SiteFilter options={sites} selected={site} onSelect={setChosenSite} order={order} onOrder={setOrder} />}
        <View style={styles.screen}>
          {/* The list stays mounted while the graph is shown, so that it keeps its scroll position. */}
          <View
            style={[styles.screen, view === 'graph' && styles.hidden]}
            pointerEvents={view === 'graph' ? 'none' : 'auto'}
            accessibilityElementsHidden={view === 'graph'}
            importantForAccessibility={view === 'graph' ? 'no-hide-descendants' : 'auto'}>
            <ItemList
              items={items}
              now={now}
              query={searchTerm}
              onOpen={open}
              onDelete={remove}
              active={view !== 'graph'}
              bottomInset={insets.bottom}
              empty={loaded ? searchTerm.trim() !== '' ? <NoMatches /> : <EmptyState /> : null}
            />
            {lab && view === 'list' && <lab.CardsProbe />}
            <LinearGradient
              colors={[palette.paper, `${palette.paper}00`]}
              pointerEvents="none"
              style={styles.fade}
            />
          </View>
          {lab && view === 'graph' && <lab.TagDiagPanel />}
          {view === 'graph' &&
            (loaded && allItems.length === 0 ? (
              <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
                <EmptyState />
              </View>
            ) : mapShown ? (
              <InterestView tagged={tagged} byId={byId} now={now} onOpen={open} bottomInset={insets.bottom} progress={progress} running={tagging} stalled={stalled} />
            ) : (
              <GraphView laid={laid} items={allItems} matched={matched} query={searchTerm} onOpen={open} />
            ))}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    height: layout.titleRowHeight,
    marginTop: spacing.medium,
    paddingLeft: layout.titleMargin,
    paddingRight: layout.fieldMargin,
  },
  name: { flex: 1, fontFamily: font.round, fontSize: fontSize.appName, letterSpacing: 0.56 },
  switch: { flexDirection: 'row', gap: 2, padding: 3 },
  switchPart: { height: 30, justifyContent: 'center', paddingHorizontal: 12, borderRadius: radius.pill },
  switchLabel: { fontSize: fontSize.switch, fontWeight: '700' },
  info: { width: layout.infoButton, height: layout.infoButton, alignItems: 'center', justifyContent: 'center' },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    marginHorizontal: layout.fieldMargin,
    marginTop: spacing.medium,
    marginBottom: spacing.medium,
  },
  fieldWrap: { flex: 1 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: layout.fieldHeight,
    paddingLeft: 18,
    paddingRight: 14,
  },
  input: { flex: 1, height: layout.fieldHeight, fontFamily: font.round, fontSize: fontSize.field },
  clear: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  focusRing: { ...StyleSheet.absoluteFill, borderWidth: border.focus, borderRadius: radius.pill },
  count: {
    fontSize: fontSize.switch,
    fontWeight: '700',
    paddingHorizontal: layout.titleMargin,
    paddingBottom: spacing.medium,
  },
  saveButton: {
    height: layout.fieldHeight,
    paddingHorizontal: spacing.xlarge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveLabel: { fontSize: fontSize.sheetButton, fontWeight: '700' },
  fade: { position: 'absolute', top: 0, left: 0, right: 0, height: 20 },
  hidden: { ...StyleSheet.absoluteFill, opacity: 0 },
  error: { fontSize: fontSize.caption, paddingHorizontal: layout.fieldMargin, paddingBottom: spacing.medium },
});
