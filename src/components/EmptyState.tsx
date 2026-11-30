import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { strings } from '../i18n';
import { border, font, fontSize, layout, lineHeight, palette, radius, shadow, spacing, tilt } from '../theme';
import { Shadowed } from './Shadowed';
import { useTutorial } from './TutorialContext';

const APP_ICON = require('../../assets/icon/icon-light.png');

/** A dashed empty frame with a coloured tag stuck on its top right */
function Frame({ width, height, rotate, tag }: { width: number; height: number; rotate: number; tag: string }) {
  return (
    <View style={{ width, height, transform: [{ rotate: `${rotate}deg` }] }}>
      <View style={[styles.frame, { borderColor: palette.muted }]} />
      <Shadowed
        layers={shadow.label}
        borderRadius={radius.pill}
        backgroundColor={tag}
        style={[styles.frameTag, { transform: [{ rotate: `${tilt.tag}deg` }] }]}>
        <View style={styles.frameTagBody} />
      </Shadowed>
    </View>
  );
}

/** A white tile of the flow picture with its name below */
function Tile({ rotate, name, children }: { rotate: number; name: string; children: React.ReactNode }) {
  return (
    <View style={styles.tileColumn}>
      <Shadowed layers={shadow.paper} borderRadius={radius.photoSticker} style={{ transform: [{ rotate: `${rotate}deg` }] }}>
        <View style={styles.tile}>{children}</View>
      </Shadowed>
      <Text style={[styles.tileName, { color: palette.text }]}>{name}</Text>
    </View>
  );
}

/** The guide shown when nothing is saved yet, in both the cards and the connections. */
export function EmptyState() {
  const tutorial = useTutorial();
  const [share, app] = strings.emptyFlow;
  return (
    <View style={styles.container}>
      <View style={styles.frames} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Frame width={216} height={110} rotate={-2} tag={palette.platform.youtube} />
        <Frame width={200} height={52} rotate={2} tag={palette.platform.x} />
      </View>
      <Text style={[styles.title, { color: palette.text }]}>{strings.emptyTitle}</Text>
      <View style={styles.flow} accessible accessibilityLabel={strings.emptyFlow.join(' → ')}>
        <Tile rotate={-tilt.guideMax / 2} name={share}>
          <SymbolView name="square.and.arrow.up" size={28} tintColor={palette.text} />
        </Tile>
        <SymbolView name="arrow.right" size={20} weight="semibold" tintColor={palette.textSecondary} style={styles.arrow} />
        <Tile rotate={tilt.guideMax / 2} name={app}>
          <Image source={APP_ICON} style={styles.icon} />
        </Tile>
      </View>
      <Shadowed layers={shadow.paper} borderRadius={radius.pill} backgroundColor={palette.accent}>
        <Pressable onPress={tutorial.open} accessibilityRole="button" style={styles.button}>
          <Text style={[styles.buttonText, { color: palette.onAccent }]}>{strings.emptyHowTo}</Text>
        </Pressable>
      </Shadowed>
      <Text style={[styles.note, { color: palette.textSecondary }]}>{strings.emptyPaste}</Text>
    </View>
  );
}

/** Shown when a search matches nothing. */
export function NoMatches() {
  return (
    <View style={styles.container}>
      <Text style={[styles.note, { color: palette.textSecondary }]}>{strings.noMatches}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xlarge,
    paddingHorizontal: spacing.xlarge,
    paddingBottom: spacing.xxlarge,
  },
  frames: { alignItems: 'center', gap: spacing.medium },
  frame: { ...StyleSheet.absoluteFill, borderWidth: 2, borderStyle: 'dashed', borderRadius: radius.panel },
  frameTag: { position: 'absolute', top: -10, right: 20, borderWidth: border.tag, borderColor: palette.paper },
  frameTagBody: { width: 40, height: 16 },
  title: {
    fontFamily: font.round,
    fontSize: fontSize.introLong,
    lineHeight: fontSize.introLong * lineHeight.memoTitle,
    textAlign: 'center',
  },
  flow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.large },
  tileColumn: { alignItems: 'center', gap: spacing.medium },
  tile: { width: 60, height: 60, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 52, height: 52, borderRadius: 12 },
  tileName: { fontSize: fontSize.switch, fontWeight: '700' },
  arrow: { marginTop: spacing.large + spacing.small },
  button: { height: layout.buttonHeight, paddingHorizontal: spacing.xlarge + spacing.large, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: fontSize.button, fontWeight: '700' },
  note: { fontSize: fontSize.switch, textAlign: 'center' },
});
