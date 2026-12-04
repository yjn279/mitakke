import Constants from 'expo-constants';
import { SymbolView } from 'expo-symbols';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { lang, strings } from '../i18n';
import { lab } from '../labGate';
import { pagesFor } from '../lib/links';
import { border, font, fontSize, layout, palette, radius, shadow, spacing } from '../theme';
import { DotGrid } from './DotGrid';
import { Shadowed } from './Shadowed';
import { useTutorial } from './TutorialContext';

const VERSION = Constants.expoConfig?.version;
if (!VERSION) throw new Error('version is missing from the app config');

/** The colours of the numbered badges, one per step */
const STEP_COLORS = [palette.platform.youtube, palette.platform.x, palette.platform.tiktok];

/** How to add the app to Share, the entrance to the tutorial, the policy and support links, and the version. */
export function AboutSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const pages = pagesFor(lang);
  const about = strings.about;
  const tutorial = useTutorial();

  const link = (label: string, url: string) => (
    <Pressable
      onPress={() => Linking.openURL(url)}
      accessibilityRole="link"
      style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
      <Text style={[styles.linkLabel, { color: palette.text }]}>{label}</Text>
      <SymbolView name="arrow.up.right" size={14} weight="bold" tintColor={palette.textSecondary} />
    </Pressable>
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.sheet, { backgroundColor: palette.paper }]}>
        <DotGrid />
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
              {about.title}
            </Text>
            <Shadowed layers={shadow.paper} borderRadius={radius.pill}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={strings.close}
                style={styles.close}>
                <SymbolView name="xmark" size={16} weight="heavy" tintColor={palette.text} />
              </Pressable>
            </Shadowed>
          </View>
          <Shadowed layers={shadow.paper} borderRadius={radius.panel}>
            <View style={styles.panel}>
              <Text style={[styles.heading, { color: palette.text }]}>{about.shareHeading}</Text>
              {about.steps.map((step, index) => (
                <View key={step} style={styles.step}>
                  <Shadowed
                    layers={shadow.label}
                    borderRadius={radius.pill}
                    backgroundColor={STEP_COLORS[index]}
                    style={styles.badge}>
                    <Text style={[styles.badgeLabel, { color: palette.text }]}>{index + 1}</Text>
                  </Shadowed>
                  <Text style={[styles.stepText, { color: palette.text }]}>{step}</Text>
                </View>
              ))}
              <Shadowed layers={shadow.paper} borderRadius={radius.pill} backgroundColor={palette.accent}>
                <Pressable onPress={tutorial.open} accessibilityRole="button" style={styles.replay}>
                  <Text style={[styles.replayLabel, { color: palette.onAccent }]}>{about.replay}</Text>
                </Pressable>
              </Shadowed>
            </View>
          </Shadowed>
          <Shadowed layers={shadow.paper} borderRadius={radius.panel}>
            <View style={styles.links}>
              {link(about.privacy, pages.privacy)}
              <View style={[styles.divider, { backgroundColor: palette.line }]} />
              {link(about.support, pages.support)}
            </View>
          </Shadowed>
          <Text style={[styles.version, { color: palette.textSecondary }]}>{`${about.version} ${VERSION}`}</Text>
          {lab && <lab.LabPanel />}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { paddingHorizontal: layout.fieldMargin + 4, paddingTop: spacing.large, paddingBottom: spacing.xlarge, gap: spacing.large },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: spacing.small },
  title: { fontFamily: font.round, fontSize: fontSize.appName },
  close: { width: layout.infoButton, height: layout.infoButton, alignItems: 'center', justifyContent: 'center' },
  panel: { padding: layout.memoPadding.horizontal, gap: spacing.large },
  heading: { fontFamily: font.round, fontSize: fontSize.memoTitle, paddingLeft: spacing.medium },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium + spacing.small },
  badge: {
    width: layout.stepBadge,
    height: layout.stepBadge,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: border.tag,
    borderColor: palette.paper,
  },
  badgeLabel: { fontSize: fontSize.caption, fontWeight: '800' },
  stepText: { flex: 1, fontFamily: font.round, fontSize: fontSize.sheetButton },
  replay: { height: layout.sheetButtonHeight, alignItems: 'center', justifyContent: 'center' },
  replayLabel: { fontSize: fontSize.sheetButton, fontWeight: '700' },
  links: { overflow: 'hidden', borderRadius: radius.panel },
  linkRow: {
    height: layout.linkRowHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.memoPadding.horizontal,
  },
  pressed: { opacity: 0.6 },
  linkLabel: { fontFamily: font.round, fontSize: fontSize.photoTitle },
  divider: { height: 1 },
  version: { fontSize: fontSize.caption, textAlign: 'center' },
});
