import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import type { Item } from '../db';
import { lang, strings } from '../i18n';
import { cardCaption } from '../lib/card';
import { siteLabel } from '../lib/site';
import { displayTitle } from '../lib/title';
import { thumbnailUri } from '../meta/thumbnails';
import { border, font, fontSize, graphCard, palette, radius, shadow, spacing } from '../theme';
import { siteColor } from '../theme/site';
import { Shadowed } from './Shadowed';

/**
 * The card of the item picked in the graph: its photo, title, site tag and date. Tapping it opens the original post.
 * By default it floats at the bottom of the screen; `inline` leaves its place to the caller (a row of a list).
 */
export function ItemCard({ item, onOpen, inline = false }: { item: Item; onOpen: (url: string) => void; inline?: boolean }) {
  const title = displayTitle(item);
  const site = siteLabel(item);
  const [now] = useState(() => Date.now());
  const { source, date } = cardCaption(item, now, lang);
  return (
    <Animated.View
      entering={inline ? undefined : FadeIn.duration(160)}
      exiting={inline ? undefined : FadeOut.duration(120)}
      style={inline ? undefined : styles.wrapper}
      pointerEvents="box-none">
      <Shadowed layers={shadow.paper} borderRadius={graphCard.radius}>
        <Pressable
          onPress={() => onOpen(item.url)}
          accessibilityRole="button"
          accessibilityLabel={strings.joinLabel([title, item.author, site, date].filter((part) => part !== ''))}
          style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
          <View style={[styles.thumbnail, { backgroundColor: palette.line }]}>
            {item.thumbnail !== '' ? (
              <Image
                source={{ uri: thumbnailUri(item.thumbnail) }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                enforceEarlyResizing
              />
            ) : (
              <SymbolView name="doc.text" size={28} tintColor={palette.textSecondary} />
            )}
          </View>
          <View style={styles.body}>
            <Text numberOfLines={2} style={[styles.title, { color: palette.text }]}>
              {title}
            </Text>
            <View style={styles.meta}>
              <View style={[styles.tag, { backgroundColor: siteColor(item) }]}>
                <Text numberOfLines={1} style={[styles.tagLabel, { color: palette.text }]}>
                  {site}
                </Text>
              </View>
              {source !== '' && (
                <Text numberOfLines={1} style={[styles.caption, styles.source, { color: palette.textSecondary }]}>
                  {source}
                </Text>
              )}
              <Text numberOfLines={1} style={[styles.caption, styles.date, { color: palette.textSecondary }]}>
                {source !== '' ? `\u00b7 ${date}` : date}
              </Text>
            </View>
          </View>
          <View style={[styles.open, { backgroundColor: palette.accent }]} accessibilityElementsHidden>
            <SymbolView name="arrow.up.right" size={20} weight="bold" tintColor={palette.onAccent} />
          </View>
        </Pressable>
      </Shadowed>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: spacing.large, right: spacing.large, bottom: spacing.xlarge },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.large,
    padding: spacing.medium + spacing.small,
  },
  pressed: { opacity: 0.6 },
  thumbnail: {
    width: graphCard.thumbnail,
    height: graphCard.thumbnail,
    borderRadius: radius.photoSticker,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.medium },
  title: { fontFamily: font.round, fontSize: fontSize.guide },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  tag: { flexShrink: 0, maxWidth: '60%', paddingVertical: 3, paddingHorizontal: 11, borderRadius: radius.pill, borderWidth: border.tag, borderColor: palette.paper },
  tagLabel: { fontSize: fontSize.tag, fontWeight: '700' },
  caption: { fontSize: fontSize.caption },
  source: { flexShrink: 1 },
  date: { flexShrink: 0 },
  open: {
    width: graphCard.openButton,
    height: graphCard.openButton,
    borderRadius: graphCard.openButton / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
