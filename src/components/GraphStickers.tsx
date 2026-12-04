import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import type { Item } from '../db';
import { stickerScale, stickerTilt, STICKER_SIZE } from '../graph/stickers';
import { strings } from '../i18n';
import { coverBox } from '../lib/masonry';
import type { Platform } from '../lib/url';
import { thumbnailRatio } from '../meta/imageRatio';
import { thumbnailUri } from '../meta/thumbnails';
import { border, fontSize, palette, radius, shadow, spacing } from '../theme';
import { Shadowed } from './Shadowed';

/** Opacity of a sticker or tag that is not emphasised: lower than 1 but still readable */
const DIMMED_OPACITY = 0.3;

/** The box a sticker or tag is laid out in, larger than any of them */
const ANCHOR_SIZE = { width: 400, height: 200 };

/** The live view of the graph: a point is drawn at (x * scale + tx, y * scale + ty) */
export type LiveView = { scale: SharedValue<number>; x: SharedValue<number>; y: SharedValue<number> };

/**
 * Puts its content centred on the layout point (x, y) and tilts it. It follows the live view on the UI thread, so it
 * moves with the dots during a gesture. Below 1:1 it shrinks with the zoom (`stickerScale`) and never grows.
 */
function Placed({ x, y, shift = 0, tilt, view, children }: { x: number; y: number; shift?: number; tilt: number; view: LiveView; children: ReactNode }) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x * view.scale.get() + view.x.get() },
      { translateY: y * view.scale.get() + view.y.get() + shift },
      { scale: stickerScale(view.scale.get()) },
      { rotate: `${tilt}deg` },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.anchor, style]}>
      {children}
    </Animated.View>
  );
}

export type StickerSpec = {
  id: string;
  x: number;
  y: number;
  item: Item | undefined;
  /** The colour of the item's site, for the lines of a memo */
  color: string;
  dimmed: boolean;
  picked: boolean;
};

/**
 * An item as a sticker: its photo with a white border, or a white memo with two lines in the site's colour.
 * The photo is loaded at the sticker's size (`enforceEarlyResizing`), never at full size. It is laid out to fill the face
 * (`coverBox`) because it is decoded to fit inside its view, which would otherwise leave the short side soft.
 */
function Sticker({ spec, view }: { spec: StickerSpec; view: LiveView }) {
  const { item, color, picked } = spec;
  return (
    <Placed x={spec.x} y={spec.y} tilt={stickerTilt(spec.id)} view={view}>
      <View style={{ opacity: spec.dimmed ? DIMMED_OPACITY : 1 }}>
        <Shadowed
          layers={picked ? shadow.picked : shadow.label}
          borderRadius={radius.graphSticker}
          backgroundColor={picked ? palette.text : palette.paper}
          style={styles.sticker}>
          <View style={styles.face}>
            {item && item.thumbnail !== '' ? (
              <Image
                source={{ uri: thumbnailUri(item.thumbnail) }}
                style={coverBox(thumbnailRatio(item.thumbnail) ?? 1, STICKER_SIZE - 2 * border.graphSticker)}
                contentFit="cover"
                enforceEarlyResizing
                recyclingKey={item.id}
              />
            ) : (
              <View style={styles.lines}>
                <View style={[styles.line, styles.lineLong, { backgroundColor: color }]} />
                <View style={[styles.line, styles.lineShort, { backgroundColor: color }]} />
              </View>
            )}
          </View>
        </Shadowed>
      </View>
    </Placed>
  );
}

export type TagSpec = {
  id: string;
  x: number;
  y: number;
  /** A platform hub is a filled pill with the platform's name; any other hub is a white pill with a dot and its name */
  platform: Platform | null;
  name: string;
  /** How far down it is moved off its hub, in points on screen */
  shift: number;
  color: string;
  dimmed: boolean;
  picked: boolean;
};

/** A hub as a name tag. */
function Tag({ spec, view }: { spec: TagSpec; view: LiveView }) {
  const { platform, picked } = spec;
  return (
    <Placed x={spec.x} y={spec.y} shift={spec.shift} tilt={stickerTilt(spec.id)} view={view}>
      <View style={{ opacity: spec.dimmed ? DIMMED_OPACITY : 1 }}>
        <Shadowed
          layers={picked ? shadow.picked : shadow.label}
          borderRadius={radius.pill}
          backgroundColor={picked ? palette.text : palette.paper}
          style={{ padding: platform ? border.tag : 0 }}>
          {platform ? (
            <View style={[styles.platformTag, { backgroundColor: spec.color }]}>
              <Text numberOfLines={1} style={[styles.platformName, { color: palette.text }]}>
                {strings.platform[platform]}
              </Text>
            </View>
          ) : (
            <View style={[styles.siteTag, { backgroundColor: picked ? palette.accent : palette.paper }]}>
              <View style={[styles.dot, { backgroundColor: spec.color }]} />
              <Text numberOfLines={1} style={[styles.siteName, { color: palette.text }]}>
                {spec.name}
              </Text>
            </View>
          )}
        </Shadowed>
      </View>
    </Placed>
  );
}

/** The stickers and tags drawn over the canvas of the graph. They never take touches: the graph's gestures do. */
export function GraphStickers({ stickers, tags, view }: { stickers: StickerSpec[]; tags: TagSpec[]; view: LiveView }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {tags.map((spec) => (
        <Tag key={spec.id} spec={spec} view={view} />
      ))}
      {stickers.map((spec) => (
        <Sticker key={spec.id} spec={spec} view={view} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // A box centred on the point (0, 0) with the content centred in it. It is larger than any sticker or tag: a box
  // with no size would squeeze a tag's text away.
  anchor: {
    position: 'absolute',
    left: -ANCHOR_SIZE.width / 2,
    top: -ANCHOR_SIZE.height / 2,
    ...ANCHOR_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sticker: { width: STICKER_SIZE, height: STICKER_SIZE, padding: border.graphSticker },
  face: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: radius.graphSticker - border.graphSticker,
    backgroundColor: palette.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lines: { gap: spacing.small, alignItems: 'center', transform: [{ rotate: '-6deg' }] },
  line: { height: 3.5, borderRadius: radius.pill },
  lineLong: { width: 20 },
  lineShort: { width: 13 },
  platformTag: { paddingHorizontal: 18, paddingVertical: 7, borderRadius: radius.pill },
  platformName: { fontSize: fontSize.button, fontWeight: '800' },
  siteTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: 170,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  siteName: { flexShrink: 1, fontSize: fontSize.switch, fontWeight: '700' },
});
