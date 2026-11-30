import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { Item } from '../db';
import { strings } from '../i18n';
import { siteLabel } from '../lib/site';
import { displayTitle } from '../lib/title';
import { thumbnailUri } from '../meta/thumbnails';
import { cardThumbnailSize, fontSize, radius, spacing, palette } from '../theme';
import { PlatformIcon } from './PlatformIcon';

/** A small card for the item picked in the graph. Tapping it opens the original post. */
export function ItemCard({ item, onOpen }: { item: Item; onOpen: (url: string) => void }) {
  const title = displayTitle(item);
  const site = siteLabel(item);
  return (
    <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.wrapper} pointerEvents="box-none">
      <Pressable
        onPress={() => onOpen(item.url)}
        accessibilityRole="button"
        accessibilityLabel={strings.joinLabel([title, item.author, site].filter((part) => part !== ''))}
        style={({ pressed }) => [
          styles.card,
          { backgroundColor: palette.line, borderColor: palette.line },
          pressed && styles.pressed,
        ]}>
        <View style={[styles.thumbnail, { backgroundColor: palette.paper }]}>
          {item.thumbnail !== '' ? (
            <Image source={{ uri: thumbnailUri(item.thumbnail) }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <PlatformIcon platform={item.platform} size={20} color={palette.textSecondary} />
          )}
        </View>
        <View style={styles.body}>
          <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
            {title}
          </Text>
          <View style={styles.meta}>
            <PlatformIcon platform={item.platform} size={12} color={palette.textSecondary} />
            <Text numberOfLines={1} style={[styles.author, { color: palette.textSecondary }]}>
              {item.author !== '' ? item.author : site}
            </Text>
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: spacing.large, right: spacing.large, bottom: spacing.large },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.large,
    padding: spacing.medium + spacing.small,
    borderRadius: radius.memo,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pressed: { opacity: 0.6 },
  thumbnail: {
    width: cardThumbnailSize,
    height: cardThumbnailSize,
    borderRadius: radius.memo - spacing.medium,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.small },
  title: { fontSize: fontSize.photoTitle, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium },
  author: { flexShrink: 1, fontSize: fontSize.caption },
});
