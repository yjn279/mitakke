import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getRealDb, searchItems, type Item } from '../db';
import { lang, strings } from '../i18n';
import { importInbox } from '../inbox/import';
import { cardLook } from '../lib/card';
import { pagesFor } from '../lib/links';
import { nextStep, shouldImportAfterShare, type TutorialEvent, type TutorialStep } from '../lib/tutorial';
import { thumbnailRatio } from '../meta/imageRatio';
import { DotGrid } from './DotGrid';
import { ItemRow } from './ItemRow';
import { Shadowed } from './Shadowed';
import { TutorialSetup } from './TutorialSetup';
import { font, fontSize, layout, palette, radius, shadow, spacing, tilt } from '../theme';

const APP_ICON = require('../../assets/icon/icon-light.png');

/** The first-run tutorial: intro, a real share that is saved once, and a done screen. `onDone` is called when it ends. */
export function Tutorial({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<TutorialStep>('intro');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Item | null>(null);
  const [now] = useState(() => Date.now());
  const t = strings.tutorial;

  const go = (event: TutorialEvent) => {
    const next = nextStep(step, event);
    if (next === null) onDone();
    else setStep(next);
  };

  // Shares the support page with the system share sheet. The import is not left to the home screen,
  // because the app stays in front while the share extension saves.
  const tryShare = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await Share.share({ url: pagesFor(lang).support });
      if (shouldImportAfterShare(result)) {
        const report = await importInbox(await getRealDb());
        if (report.failures.length > 0) setError(report.failures.map(strings.importFailed).join('\n'));
        // The newest item is the one just saved; the done screen shows it.
        if (report.imported >= 1) setSaved((await searchItems(await getRealDb(), ''))[0] ?? null);
        go({ type: 'imported', count: report.imported });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (step === 'setup1' || step === 'setup2' || step === 'setup3') {
    return <TutorialSetup step={step} onNext={() => go({ type: 'next' })} onSkip={() => go({ type: 'skip' })} />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: palette.paper }]}>
      <DotGrid />
      <SafeAreaView style={styles.screen}>
        <View style={styles.body}>
          {step === 'intro' && (
            <>
              <View style={styles.row}>
                <Sticker size={120} rotate={-4}>
                  <Image source={APP_ICON} style={styles.icon} />
                </Sticker>
                <Sticker size={64} rotate={6}>
                  <SymbolView name="square.and.arrow.up" size={28} tintColor={palette.text} />
                </Sticker>
              </View>
              <Text style={[styles.title, { fontSize: fontSize.intro }]}>{t.introTitle}</Text>
              <Text style={styles.note}>{t.introNote}</Text>
            </>
          )}
          {step === 'try' && (
            <>
              <View style={styles.row}>
                <Sticker size={72} rotate={-3}>
                  <SymbolView name="square.and.arrow.up" size={30} tintColor={palette.text} />
                </Sticker>
                <SymbolView name="arrow.right" size={22} tintColor={palette.textSecondary} />
                <Sticker size={72} rotate={4}>
                  <Image source={APP_ICON} style={styles.smallIcon} />
                </Sticker>
              </View>
              <Text style={styles.note}>{t.tryFlow}</Text>
              <Shadowed layers={shadow.label} borderRadius={radius.pill} backgroundColor={palette.platform.youtube}>
                <View style={[styles.tag, { transform: [{ rotate: `${-tilt.tag}deg` }] }]}>
                  <Text style={styles.tagText}>{t.tryTag}</Text>
                </View>
              </Shadowed>
              <Text style={[styles.title, { fontSize: fontSize.introLong }]}>{t.tryTitle}</Text>
              {error && <Text style={[styles.error, { color: palette.danger }]}>{error}</Text>}
            </>
          )}
          {step === 'done' && (
            <>
              <Confetti />
              {saved && (
                <View style={styles.saved} pointerEvents="none">
                  <ItemRow
                    item={saved}
                    index={0}
                    look={cardLook(saved, thumbnailRatio(saved.thumbnail))}
                    now={now}
                    query=""
                    onOpen={() => {}}
                    onDelete={() => {}}
                  />
                </View>
              )}
              <Text style={[styles.title, { fontSize: fontSize.done }]}>{t.doneTitle}</Text>
              <Text style={styles.note}>{t.doneNote}</Text>
            </>
          )}
        </View>
        <View style={styles.footer}>
          {step === 'intro' && (
            <>
              <Button label={t.start} onPress={() => go({ type: 'start' })} />
              <Later label={t.later} onPress={() => go({ type: 'later' })} />
            </>
          )}
          {step === 'try' && (
            <>
              <Button label={t.tryButton} onPress={tryShare} />
              <Later label={t.later} onPress={() => go({ type: 'later' })} />
            </>
          )}
          {step === 'done' && <Button label={t.home} onPress={() => go({ type: 'home' })} />}
        </View>
      </SafeAreaView>
    </View>
  );
}

/** Quiet celebration: a few small stickers pop in around the card, once. */
const CONFETTI = [
  { left: 0.46, top: 0.16, size: 12, color: palette.platform.instagram, round: true },
  { left: 0.8, top: 0.2, size: 18, color: palette.platform.x, round: true },
  { left: 0.12, top: 0.24, size: 22, color: palette.platform.youtube, round: true },
  { left: 0.06, top: 0.6, size: 16, color: palette.platform.web, round: true },
  { left: 0.9, top: 0.58, size: 16, color: palette.platform.youtube, round: true },
  { left: 0.18, top: 0.68, size: 20, color: palette.platform.x, round: false },
  { left: 0.76, top: 0.7, size: 20, color: palette.platform.tiktok, round: false },
];

function Confetti() {
  const { width, height } = useWindowDimensions();
  return (
    <>
      {CONFETTI.map((c, i) => (
        <Animated.View
          key={i}
          entering={ZoomIn.delay(200 + i * 70).springify()}
          pointerEvents="none"
          style={{ position: 'absolute', left: c.left * width, top: c.top * height, transform: [{ rotate: `${(i % 2 ? 1 : -1) * 8}deg` }] }}>
          <Shadowed layers={shadow.label} borderRadius={c.round ? c.size / 2 : 5} backgroundColor={c.color}>
            <View style={{ width: c.size, height: c.size, borderRadius: c.round ? c.size / 2 : 5, borderWidth: 2, borderColor: palette.paper }} />
          </Shadowed>
        </Animated.View>
      ))}
    </>
  );
}

function Sticker({ size, rotate, children }: { size: number; rotate: number; children: React.ReactNode }) {
  return (
    <Shadowed layers={shadow.paper} borderRadius={radius.photoSticker} style={{ transform: [{ rotate: `${rotate}deg` }] }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>{children}</View>
    </Shadowed>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Shadowed layers={shadow.paper} borderRadius={radius.pill} backgroundColor={palette.accent}>
      <Pressable onPress={onPress} accessibilityRole="button" style={styles.button}>
        <Text style={styles.buttonText}>{label}</Text>
      </Pressable>
    </Shadowed>
  );
}

function Later({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.later}>
      <Text style={styles.laterText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.large, paddingHorizontal: spacing.xlarge },
  saved: { width: '76%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.large, marginBottom: spacing.xlarge },
  icon: { width: 96, height: 96, borderRadius: 22 },
  smallIcon: { width: 52, height: 52, borderRadius: 12 },
  title: { fontFamily: font.round, color: palette.text, textAlign: 'center', lineHeight: 36 },
  note: { fontFamily: font.round, fontSize: fontSize.photoTitle, color: palette.textSecondary, textAlign: 'center', lineHeight: 24 },
  tag: { paddingHorizontal: spacing.large, paddingVertical: 6 },
  tagText: { fontSize: fontSize.tag, fontWeight: '700', color: palette.onAccent },
  error: { fontSize: fontSize.caption, textAlign: 'center' },
  footer: { paddingHorizontal: layout.fieldMargin + spacing.medium, paddingBottom: spacing.large, gap: spacing.small },
  button: { height: layout.buttonHeight, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: fontSize.button, fontWeight: '700', color: palette.onAccent },
  later: { height: layout.sheetButtonHeight, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: fontSize.sheetButton, color: palette.textSecondary },
});
