import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getDb } from '../db';
import { lang, strings } from '../i18n';
import { importInbox } from '../inbox/import';
import { pagesFor } from '../lib/links';
import { nextStep, shouldImportAfterShare, type TutorialEvent, type TutorialStep } from '../lib/tutorial';
import { DotGrid } from './DotGrid';
import { Shadowed } from './Shadowed';
import { font, fontSize, layout, palette, radius, shadow, spacing, tilt } from '../theme';

const APP_ICON = require('../../assets/icon/icon-light.png');

/** The first-run tutorial: intro, a real share that is saved once, and a done screen. `onDone` is called when it ends. */
export function Tutorial({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<TutorialStep>('intro');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
        const report = await importInbox(await getDb());
        if (report.failures.length > 0) setError(report.failures.map(strings.importFailed).join('\n'));
        go({ type: 'imported', count: report.imported });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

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
