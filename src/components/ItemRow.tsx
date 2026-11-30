import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Item } from '../db';
import { lang, strings } from '../i18n';
import { cardCaption, cardFetchNote, cardKind, cardTilt } from '../lib/card';
import { siteLabel } from '../lib/site';
import { displayTitle } from '../lib/title';
import { thumbnailUri } from '../meta/thumbnails';
import { border, font, fontSize, layout, lineHeight, palette, radius, shadow, spacing, tilt } from '../theme';
import { siteColor } from '../theme/site';
import { Shadowed } from './Shadowed';

/** How far the card slides left to reveal Delete */
const ACTION_WIDTH = 76;
/** Width of the Delete button itself */
const BUTTON_WIDTH = 64;
/** How far past the action the card may be dragged */
const OVERSCROLL = 1.4;
const SLIDE_MS = 200;

type Props = {
  item: Item;
  /** Position in the shown order (across both columns), which decides the tilt */
  index: number;
  /** Width / height of the photo, when the item has a thumbnail */
  ratio: number;
  /** The device's current time, for the date */
  now: number;
  /** Whether the Delete action is revealed. Only one card is open at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpen: (url: string) => void;
  onDelete: (id: string) => void;
};

/** One saved item as a card, filling the width of its column: a photo sticker with a thumbnail, otherwise a white memo. Swipe left to delete. */
export function ItemRow({ item, index, ratio, now, open, onOpenChange, onOpen, onDelete }: Props) {
  const x = useSharedValue(0);
  const startX = useSharedValue(0);

  useEffect(() => {
    x.set(withTiming(open ? -ACTION_WIDTH : 0, { duration: SLIDE_MS }));
  }, [open, x]);

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-10, 10],
    onActivate: () => {
      startX.set(x.get());
    },
    onUpdate: (event) => {
      x.set(Math.min(0, Math.max(-ACTION_WIDTH * OVERSCROLL, startX.get() + event.translationX)));
    },
    onDeactivate: (event) => {
      const target = x.get() + event.velocityX * 0.15 < -ACTION_WIDTH / 2 ? -ACTION_WIDTH : 0;
      x.set(withTiming(target, { duration: SLIDE_MS }));
      scheduleOnRN(onOpenChange, target !== 0);
    },
  });

  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // Nothing is clipped while the card rests, so its shadow and tag stay whole; Delete is simply hidden until the card moves.
  const actionStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.get(), [-ACTION_WIDTH / 3, 0], [1, 0], 'clamp') }));

  // Deleting must not wait for an animation: the list can be unmounted at any moment.
  const remove = () => onDelete(item.id);

  const title = displayTitle(item);
  const { date, line } = cardCaption(item, now, lang);
  const kind = cardKind(item);
  const site = siteLabel(item);
  const fetchNote = cardFetchNote(item);
  const label = strings.joinLabel(
    [title, item.author, site, date, fetchNote].filter(
      (part) => part !== '',
    ),
  );

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.actionLayer, actionStyle]}
        pointerEvents={open ? 'auto' : 'none'}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Pressable onPress={remove} style={[styles.action, { backgroundColor: palette.danger }]}>
          <Text style={[styles.actionLabel, { color: palette.onDanger }]}>{strings.delete}</Text>
        </Pressable>
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={slide}>
          <View style={{ transform: [{ rotate: `${cardTilt(index)}deg` }] }}>
            <Shadowed
              layers={shadow.paper}
              borderRadius={kind === 'photo' ? radius.photoSticker : radius.memo}>
              <Pressable
                onPress={() => (open ? onOpenChange(false) : onOpen(item.url))}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityActions={[{ name: 'delete', label: strings.delete }]}
                onAccessibilityAction={(event) => {
                  if (event.nativeEvent.actionName === 'delete') remove();
                }}
                style={({ pressed }) => [kind === 'photo' ? styles.photoCard : styles.memoCard, pressed && styles.pressed]}>
                {kind === 'photo' && (
                  <Image
                    source={{ uri: thumbnailUri(item.thumbnail) }}
                    style={[styles.photo, { aspectRatio: ratio }]}
                    contentFit="cover"
                    enforceEarlyResizing
                    transition={150}
                    accessibilityElementsHidden
                  />
                )}
                <View style={kind === 'photo' ? styles.photoCaption : undefined}>
                  <Text
                    numberOfLines={layout.titleLines[kind]}
                    style={[kind === 'photo' ? styles.photoTitle : styles.memoTitle, { color: palette.text }]}>
                    {title}
                  </Text>
                  <Text numberOfLines={1} style={[styles.caption, { color: palette.textSecondary }]}>
                    {line}
                  </Text>
                  {fetchNote !== '' && (
                    <View style={styles.note}>
                      <SymbolView name="exclamationmark.circle" size={12} tintColor={palette.textSecondary} />
                      <Text style={[styles.caption, styles.noteText, { color: palette.textSecondary }]}>{fetchNote}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            </Shadowed>
            <View
              style={styles.tagPosition}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              pointerEvents="none">
              <Shadowed layers={shadow.label} borderRadius={radius.pill} backgroundColor={siteColor(item)} style={styles.tag}>
                <Text numberOfLines={1} style={[styles.tagLabel, { color: palette.text }]}>{site}</Text>
              </Shadowed>
            </View>
          </View>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  // The space above holds the card gap and the half of the tag that sticks out of the card.
  container: { paddingTop: layout.cardGap },
  actionLayer: { position: 'absolute', top: layout.cardGap, right: 0, bottom: 0, justifyContent: 'center' },
  action: {
    width: BUTTON_WIDTH,
    height: '100%',
    borderRadius: radius.memo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { fontSize: fontSize.sheetButton, fontWeight: '700' },
  pressed: { opacity: 0.6 },
  photoCard: { padding: border.photoSticker },
  photo: { width: '100%', borderRadius: radius.photo },
  photoCaption: { paddingHorizontal: spacing.medium, paddingTop: 10, paddingBottom: 6 },
  photoTitle: {
    fontFamily: font.round,
    fontSize: fontSize.photoTitle,
    lineHeight: fontSize.photoTitle * lineHeight.photoTitle,
  },
  memoCard: {
    paddingTop: layout.memoPadding.top,
    paddingHorizontal: layout.memoPadding.horizontal,
    paddingBottom: layout.memoPadding.bottom,
  },
  memoTitle: {
    fontFamily: font.round,
    fontSize: fontSize.memoTitle,
    lineHeight: fontSize.memoTitle * lineHeight.memoTitle,
  },
  caption: { fontSize: fontSize.caption, marginTop: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  noteText: { flexShrink: 1 },
  tagPosition: { position: 'absolute', top: -10, right: 16, maxWidth: '75%' },
  tag: {
    paddingVertical: 3,
    paddingHorizontal: 11,
    borderWidth: border.tag,
    borderColor: palette.paper,
    transform: [{ rotate: `${tilt.tag}deg` }],
  },
  tagLabel: { fontSize: fontSize.tag, fontWeight: '700' },
});
