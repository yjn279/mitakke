import { Canvas, FillType, Path, Skia } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { strings } from '../i18n';
import { holeOf, holesOf, type Hole, type Rect } from '../lib/spotlight';
import { SETUP_STEPS, type SetupStep } from '../lib/tutorial';
import { font, fontSize, palette, radius, shadow, spacing, spotlight } from '../theme';
import { Shadowed } from './Shadowed';

const APP_ICON = require('../../assets/icon/icon-light.png');

type Target = { key: string; pad?: number; round?: boolean };

/** The places to press on each setup screen. Each key names a view of the sample that reports its own position. */
const TARGETS: Record<SetupStep, Target[]> = {
  setup1: [{ key: 'more' }],
  setup2: [{ key: 'edit', round: true }],
  setup3: [{ key: 'plus', pad: 4 }, { key: 'check', round: true }],
};

/** Top of the guide card, in reference points: below the highlighted place, with the place left free */
const CARD_TOP: Record<SetupStep, number> = { setup1: 236, setup2: 384, setup3: 384 };

/**
 * The three setup screens: a simplified sample of the system's share screens, a dark curtain with holes over the places to press,
 * and a card with one sentence. The holes follow the measured positions of the sample, so they always sit exactly on it.
 */
export function TutorialSetup({ step, onNext, onSkip }: { step: SetupStep; onNext: () => void; onSkip: () => void }) {
  const { width, height } = useWindowDimensions();
  const u = width / spotlight.referenceWidth;
  const p = (n: number) => n * u;
  const t = strings.tutorial;

  const [rects, setRects] = useState<Record<string, Rect>>({});
  const measure = (key: string) => (e: LayoutChangeEvent) => {
    const { x, y, width: w, height: h } = e.nativeEvent.layout;
    setRects((all) => ({ ...all, [key]: { x, y, width: w, height: h } }));
  };

  const targets = TARGETS[step];
  const measured = targets.every(({ key }) => rects[key] !== undefined);
  const holes: Hole[] = measured
    ? targets.map(({ key, pad, round }) => holeOf(rects[key], pad ?? spotlight.pad, round ?? false, spotlight.radius))
    : [];

  // Moves the holes to the places of this step; the first time they appear in place.
  const animated = useSharedValue<number[]>(new Array(10).fill(0));
  const placed = useRef(false);
  const target = measured ? holesOf(holes[0], holes[1]) : null;
  const targetKey = target?.join(',');
  useEffect(() => {
    if (!target) return;
    animated.value = placed.current ? withTiming(target, { duration: spotlight.moveMs }) : target;
    placed.current = true;
    // `target` is rebuilt every render; `targetKey` tells when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  const curtain = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make();
    path.addRect(Skia.XYWHRect(0, 0, width, height));
    for (let i = 0; i < 10; i += 5) {
      const [x, y, w, h, r] = animated.value.slice(i, i + 5);
      path.addRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r));
    }
    path.setFillType(FillType.EvenOdd);
    return path.build();
  });
  // The rim lies outside the hole, so the hole keeps the full size of the place.
  const rim = useDerivedValue(() => {
    const path = Skia.PathBuilder.Make();
    const half = spotlight.rim / 2;
    for (let i = 0; i < 10; i += 5) {
      const [x, y, w, h, r] = animated.value.slice(i, i + 5);
      if (w < 1) continue;
      path.addRRect(Skia.RRectXY(Skia.XYWHRect(x - half, y - half, w + 2 * half, h + 2 * half), r + half, r + half));
    }
    return path.build();
  });

  const number = spotlight.numberSize;
  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.line }]}>
        {step === 'setup1' && <ShareSample p={p} onMeasure={measure('more')} />}
        {step !== 'setup1' && <AppsSample step={step} p={p} measure={measure} />}
        <View
          style={[
            styles.sampleTag,
            step === 'setup1' ? { left: p(21), top: p(62) } : { left: p(24), top: p(760) },
          ]}>
          <Text style={styles.sampleTagText}>{t.sampleTag}</Text>
        </View>
      </View>
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path path={curtain} color={palette.scrim} />
        <Path path={rim} color={palette.accent} style="stroke" strokeWidth={spotlight.rim} />
      </Canvas>
      {holes.map(([x, y, w, h, r], i) => (
        <Pressable
          key={targets[i].key}
          onPress={onNext}
          accessibilityRole="button"
          accessibilityLabel={t.next}
          style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: r }}
        />
      ))}
      {step === 'setup3' &&
        holes.map(([x, y], i) => (
          <View
            key={targets[i].key}
            pointerEvents="none"
            style={[styles.number, { left: x - number / 2 + 4, top: y - number / 2 + 4, width: number, height: number, borderRadius: number / 2 }]}>
            <Text style={styles.numberText}>{i + 1}</Text>
          </View>
        ))}
      <View style={[styles.guideWrapper, { top: p(CARD_TOP[step]) }]}>
        <Shadowed layers={shadow.guide} borderRadius={radius.guide}>
          <View style={styles.guide}>
            <View style={styles.progress}>
              {SETUP_STEPS.map((s, i) => (
                <View
                  key={s}
                  style={[styles.bar, { backgroundColor: i <= SETUP_STEPS.indexOf(step) ? palette.accent : palette.line }]}
                />
              ))}
              <Text style={styles.count}>{`${SETUP_STEPS.indexOf(step) + 1} / ${SETUP_STEPS.length}`}</Text>
            </View>
            <Text style={styles.sentence}>{t.setup[SETUP_STEPS.indexOf(step)]}</Text>
            <View style={styles.actions}>
              <Pressable onPress={onSkip} accessibilityRole="button" style={styles.skip}>
                <Text style={styles.skipText}>{t.skip}</Text>
              </Pressable>
              <Pressable onPress={onNext} accessibilityRole="button" style={styles.next}>
                <Text style={styles.nextText}>{t.next}</Text>
              </Pressable>
            </View>
          </View>
        </Shadowed>
      </View>
    </View>
  );
}

type Scale = (n: number) => number;

/** Step 1: the page behind and the share screen with its row of apps; More is at the right end. */
function ShareSample({ p, onMeasure }: { p: Scale; onMeasure: (e: LayoutChangeEvent) => void }) {
  const circle = (cx: number, top: number, d: number, key: string) => (
    <View key={key} style={[abs(p, cx - d / 2, top, d, d), { borderRadius: p(d / 2), backgroundColor: palette.mock }]} />
  );
  const bar = (cx: number, top: number, w: number, key: string) => (
    <View key={key} style={[abs(p, cx - w / 2, top, w, 8), { borderRadius: p(4), backgroundColor: palette.mock }]} />
  );
  const centres = [68, 157, 245];
  return (
    <>
      <View style={[abs(p, 24, 104, 150, 13), styles.pill]} />
      <View style={[abs(p, 24, 136, 354, 150), { borderRadius: p(24), backgroundColor: palette.mock }]} />
      <View style={[abs(p, 10, 479, 382, 420), { borderTopLeftRadius: p(36), borderTopRightRadius: p(36), backgroundColor: palette.paper }]} />
      <View style={[abs(p, 34, 503, 64, 64), { borderRadius: p(14), backgroundColor: palette.mock }]} />
      <View style={[abs(p, 106, 508, 130, 12), styles.pill]} />
      <View style={[abs(p, 106, 531, 100, 10), styles.pill]} />
      <View style={[abs(p, 32, 605, 338, 1), { backgroundColor: palette.line }]} />
      {centres.map((cx) => circle(cx, 620, 66, `a${cx}`))}
      {centres.map((cx) => bar(cx, 697, 44, `l${cx}`))}
      <View onLayout={onMeasure} style={[abs(p, 300, 620, 68, 92), styles.moreTile]}>
        <View style={[styles.moreCircle, { width: p(66), height: p(66), borderRadius: p(33), gap: p(5) }]}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ width: p(9), height: p(9), borderRadius: p(4.5), backgroundColor: palette.text }} />
          ))}
        </View>
        <Text style={[styles.mockLabel, { fontSize: p(13) }]}>{strings.tutorial.mock.more}</Text>
      </View>
      <View style={[abs(p, 32, 727, 338, 1), { backgroundColor: palette.line }]} />
      {[68, 157, 245, 334].map((cx) => circle(cx, 750, 58, `b${cx}`))}
      {[68, 157, 245, 334].map((cx) => bar(cx, 820, 44, `m${cx}`))}
    </>
  );
}

/** Steps 2 and 3: the apps list. Step 2 has Edit at the top right; step 3 has the + and the ✓ after Edit was pressed. */
function AppsSample({ step, p, measure }: { step: SetupStep; p: Scale; measure: (key: string) => (e: LayoutChangeEvent) => void }) {
  const editing = step === 'setup3';
  const rows = [223, 275];
  const iconLeft = editing ? 82 : 37;
  const barLeft = editing ? 124 : 84;
  const widths = [96, 120];
  return (
    <>
      <View style={[abs(p, 0, 63, 402, 900), { borderTopLeftRadius: p(36), borderTopRightRadius: p(36), backgroundColor: palette.line }]} />
      <Text style={[styles.mockTitle, abs(p, 0, 88, 402, 44), { lineHeight: p(44), fontSize: p(17) }]}>{strings.tutorial.mock.apps}</Text>
      <View style={[abs(p, 16, 88, 44, 44), styles.check, { borderRadius: p(22), opacity: editing ? 0 : 1 }]}>
        <SymbolView name="checkmark" size={p(20)} weight="semibold" tintColor={palette.paper} />
      </View>
      {editing ? (
        <View onLayout={measure('check')} style={[abs(p, 343, 88, 44, 44), styles.check, { borderRadius: p(22) }]}>
          <SymbolView name="checkmark" size={p(20)} weight="semibold" tintColor={palette.paper} />
        </View>
      ) : (
        <View onLayout={measure('edit')} style={[abs(p, 323, 88, 64, 44), styles.editPill, { borderRadius: p(22) }]}>
          <Text style={{ fontSize: p(16), fontWeight: '600', color: palette.text }}>{strings.tutorial.mock.edit}</Text>
        </View>
      )}
      <View style={[abs(p, 36, 178, 40, 9), styles.pill]} />
      <View style={[abs(p, 20, 198, 363, 154), { borderRadius: p(22), backgroundColor: palette.paper }]} />
      {rows.map((cy, i) => (
        <View key={cy}>
          {editing && <Plus p={p} cx={52} cy={cy} />}
          <View style={[abs(p, iconLeft, cy - 16, 32, 32), { borderRadius: p(16), backgroundColor: palette.mock }]} />
          <View style={[abs(p, barLeft, cy - 5, widths[i], 10), styles.pill]} />
          <View style={[abs(p, 80, cy + 26, 290, 1), { backgroundColor: palette.line }]} />
        </View>
      ))}
      <View
        onLayout={editing ? measure('plus') : undefined}
        style={[abs(p, 28, 302, 190, 48), { flexDirection: 'row', alignItems: 'center' }, editing && styles.rowTarget]}>
        {editing && <Plus p={p} cx={24} cy={24} inline />}
        <Image source={APP_ICON} style={{ position: 'absolute', left: p(editing ? 54 : 9), top: p(8), width: p(32), height: p(32), borderRadius: p(8) }} />
        <Text style={[styles.mockName, { position: 'absolute', left: p(editing ? 96 : 51), top: 0, lineHeight: p(48), fontSize: p(16) }]}>{strings.name}</Text>
      </View>
    </>
  );
}

function Plus({ p, cx, cy, inline }: { p: Scale; cx: number; cy: number; inline?: boolean }) {
  return (
    <View style={[inline ? { position: 'absolute', left: p(cx - 15), top: p(cy - 15), width: p(30), height: p(30) } : abs(p, cx - 15, cy - 15, 30, 30), styles.plus, { borderRadius: p(15) }]}>
      <SymbolView name="plus" size={p(16)} weight="bold" tintColor={palette.paper} />
    </View>
  );
}

function abs(p: Scale, left: number, top: number, width: number, height: number) {
  return { position: 'absolute', left: p(left), top: p(top), width: p(width), height: p(height) } as const;
}

const styles = StyleSheet.create({
  pill: { borderRadius: 999, backgroundColor: palette.mock },
  moreTile: { alignItems: 'center', gap: 6 },
  moreCircle: { backgroundColor: palette.line, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  mockLabel: { color: palette.text },
  mockTitle: { textAlign: 'center', fontWeight: '700', color: palette.text },
  mockName: { color: palette.text },
  check: { backgroundColor: palette.mockBlue, alignItems: 'center', justifyContent: 'center' },
  editPill: { backgroundColor: palette.paper, alignItems: 'center', justifyContent: 'center' },
  plus: { backgroundColor: palette.mockGreen, alignItems: 'center', justifyContent: 'center' },
  rowTarget: { backgroundColor: palette.paper },
  sampleTag: {
    position: 'absolute',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: palette.textSecondary,
    backgroundColor: palette.line,
    transform: [{ rotate: '-3deg' }],
  },
  sampleTagText: { fontSize: fontSize.caption, fontWeight: '700', color: palette.textSecondary },
  number: { position: 'absolute', backgroundColor: palette.accent, borderWidth: 2.5, borderColor: palette.paper, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: fontSize.caption, fontWeight: '700', color: palette.onAccent },
  guideWrapper: { position: 'absolute', left: 20, right: 20 },
  guide: { padding: 20, gap: spacing.large },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bar: { width: 18, height: 6, borderRadius: 3 },
  count: { marginLeft: 6, fontSize: 14, fontWeight: '700', color: palette.textSecondary },
  sentence: { fontFamily: font.round, fontSize: fontSize.guide, lineHeight: 28, color: palette.text },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  skip: { paddingVertical: 10, paddingRight: 16 },
  skipText: { fontSize: fontSize.sheetButton, color: palette.textSecondary },
  next: { height: 40, paddingHorizontal: 26, borderRadius: radius.pill, backgroundColor: palette.accent, alignItems: 'center', justifyContent: 'center' },
  nextText: { fontSize: fontSize.sheetButton, fontWeight: '700', color: palette.onAccent },
});
