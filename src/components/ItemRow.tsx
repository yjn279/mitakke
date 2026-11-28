import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Item } from '../db';
import { lang, strings } from '../i18n';
import { formatSavedDate } from '../lib/date';
import { displayTitle } from '../lib/title';
import { thumbnailUri } from '../meta/thumbnails';
import { fontSize, radius, spacing, thumbnailSize, usePalette } from '../theme';
import { PlatformIcon } from './PlatformIcon';

/** Width of the Delete action revealed by swiping left */
const ACTION_WIDTH = 88;
/** How far past the action the row may be dragged */
const OVERSCROLL = 1.4;
const SLIDE_MS = 200;
const REMOVE_MS = 220;

type Props = {
  item: Item;
  /** The device's current time, for the date */
  now: number;
  /** Whether the Delete action is revealed. Only one row is open at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpen: (url: string) => void;
  onDelete: (id: string) => void;
};

/** One saved item: thumbnail, title, author, platform and date. Swipe left to delete. */
export function ItemRow({ item, now, open, onOpenChange, onOpen, onDelete }: Props) {
  const palette = usePalette();
  const x = useSharedValue(0);
  const startX = useSharedValue(0);
  const progress = useSharedValue(1);
  const measuredHeight = useSharedValue(0);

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
  const collapse = useAnimatedStyle(() =>
    progress.get() === 1 ? {} : { height: measuredHeight.get() * progress.get(), opacity: progress.get() },
  );

  const remove = () => {
    progress.set(
      withTiming(0, { duration: REMOVE_MS }, (finished) => {
        if (finished) scheduleOnRN(onDelete, item.id);
      }),
    );
  };

  const title = displayTitle(item);
  const date = formatSavedDate(item.savedAt, now, lang);
  const fetchNote = item.status === 'failed' ? strings.fetchFailed : item.status === 'retry' ? strings.fetchRetry : '';
  const label = strings.joinLabel(
    [title, item.author, strings.platform[item.platform], date, fetchNote].filter(
      (part) => part !== '',
    ),
  );

  return (
    <Animated.View style={[styles.container, collapse]}>
      <View
        style={[styles.actionLayer, { backgroundColor: palette.destructive }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants">
        <Pressable onPress={remove} style={styles.action}>
          <Text style={[styles.actionLabel, { color: palette.onDestructive }]}>{strings.delete}</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View
          style={[{ backgroundColor: palette.background }, slide]}
          onLayout={(event) => {
            if (progress.get() === 1) measuredHeight.set(event.nativeEvent.layout.height);
          }}>
          <Pressable
            onPress={() => (open ? onOpenChange(false) : onOpen(item.url))}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityActions={[{ name: 'delete', label: strings.delete }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'delete') remove();
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View
              style={[styles.thumbnail, { backgroundColor: palette.surface }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants">
              {item.thumbnail !== '' ? (
                <Image
                  source={{ uri: thumbnailUri(item.thumbnail) }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  transition={150}
                />
              ) : item.status === 'pending' ? (
                <ActivityIndicator color={palette.textSecondary} />
              ) : (
                <PlatformIcon platform={item.platform} size={24} color={palette.textSecondary} />
              )}
            </View>
            <View style={styles.body}>
              <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
                {title}
              </Text>
              <View style={styles.meta}>
                <PlatformIcon platform={item.platform} size={12} color={palette.textSecondary} />
                {item.author !== '' && (
                  <Text numberOfLines={1} style={[styles.metaText, styles.author, { color: palette.textSecondary }]}>
                    {item.author}
                  </Text>
                )}
                <Text style={[styles.metaText, { color: palette.textSecondary }]}>
                  {item.author !== '' ? `· ${date}` : date}
                </Text>
              </View>
              {fetchNote !== '' && (
                <View style={styles.meta}>
                  <SymbolView name="exclamationmark.circle" size={12} tintColor={palette.textSecondary} />
                  <Text numberOfLines={1} style={[styles.metaText, { color: palette.textSecondary }]}>
                    {fetchNote}
                  </Text>
                </View>
              )}
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden' },
  actionLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: ACTION_WIDTH * OVERSCROLL,
    alignItems: 'flex-end',
  },
  action: { width: ACTION_WIDTH, height: '100%', alignItems: 'center', justifyContent: 'center' },
  actionLabel: { fontSize: fontSize.body, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.large,
    paddingHorizontal: spacing.large,
    paddingVertical: spacing.medium + spacing.small,
  },
  pressed: { opacity: 0.6 },
  thumbnail: {
    width: thumbnailSize,
    height: thumbnailSize,
    borderRadius: radius,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.small },
  title: { fontSize: fontSize.body, lineHeight: 22, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium },
  metaText: { fontSize: fontSize.small },
  author: { flexShrink: 1 },
});
