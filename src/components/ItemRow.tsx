import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { ActionSheetIOS, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Item } from '../db';
import { lang, strings } from '../i18n';
import { highlightSegments } from '../lib/highlight';
import { cardCaption, cardFetchNote, cardTilt, type CardLook } from '../lib/card';
import { siteLabel } from '../lib/site';
import { displayTitle } from '../lib/title';
import { thumbnailUri } from '../meta/thumbnails';
import { border, font, fontSize, layout, lineHeight, palette, radius, shadow, spacing, tilt } from '../theme';
import { siteColor } from '../theme/site';
import { Shadowed } from './Shadowed';

type Props = {
  item: Item;
  /** Position in the shown order (across both columns), which decides the tilt */
  index: number;
  /** A photo sticker (with the photo's ratio) or a white memo */
  look: CardLook;
  /** The device's current time, for the date */
  now: number;
  /** The search term; where it occurs in the title, the title is marked */
  query: string;
  onOpen: (url: string) => void;
  onDelete: (id: string) => void;
};

/** One saved item as a card, filling the width of its column: a photo sticker with a thumbnail, otherwise a white memo. Press and hold to choose Delete. */
export function ItemRow({ item, index, look, now, query, onOpen, onDelete }: Props) {
  // Choosing Delete removes the item at once.
  const remove = () => onDelete(item.id);
  const confirmRemove = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options: [strings.delete, strings.cancel],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (choice) => {
        if (choice === 0) remove();
      },
    );

  const title = displayTitle(item);
  const { source, date } = cardCaption(item, now, lang);
  const kind = look.kind;
  const titleStyle = kind === 'photo' ? styles.photoTitle : styles.memoTitle;
  const titleSize = kind === 'photo' ? fontSize.photoTitle : fontSize.memoTitle;
  const site = siteLabel(item);
  const fetchNote = cardFetchNote(item);
  const label = strings.joinLabel(
    [title, item.author, site, date, fetchNote].filter(
      (part) => part !== '',
    ),
  );

  return (
    <View style={styles.container}>
      <View style={{ transform: [{ rotate: `${cardTilt(index)}deg` }] }}>
        <Shadowed
          layers={shadow.paper}
          borderRadius={kind === 'photo' ? radius.photoSticker : radius.memo}>
          <Pressable
            onPress={() => onOpen(item.url)}
            onLongPress={confirmRemove}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityActions={[{ name: 'delete', label: strings.delete }]}
            onAccessibilityAction={(event) => {
              if (event.nativeEvent.actionName === 'delete') remove();
            }}
            style={({ pressed }) => [kind === 'photo' ? styles.photoCard : styles.memoCard, pressed && styles.pressed]}>
            {look.kind === 'photo' && (
              <Image
                source={{ uri: thumbnailUri(item.thumbnail) }}
                style={[styles.photo, { aspectRatio: look.ratio }]}
                contentFit="cover"
                enforceEarlyResizing
                transition={150}
                accessibilityElementsHidden
              />
            )}
            <View style={kind === 'photo' ? styles.photoCaption : undefined}>
              <Text numberOfLines={layout.titleLines[kind]} style={[titleStyle, { color: palette.text }]}>
                {highlightSegments(title, query).map(({ text, match }, i) =>
                  match ? (
                    // A marker band over the lower part of the letters, as drawn on paper. An inline view sits on the baseline, so it is moved down by the descent.
                    <View key={i} style={{ transform: [{ translateY: titleSize * 0.25 }] }}>
                      <View style={styles.markerBand} />
                      <Text style={[titleStyle, { color: palette.text }]}>{text}</Text>
                    </View>
                  ) : (
                    <Text key={i}>{text}</Text>
                  ),
                )}
              </Text>
              <View style={styles.captionRow}>
                {source !== '' && (
                  <Text numberOfLines={1} style={[styles.caption, styles.source, { color: palette.textSecondary }]}>
                    {source}
                  </Text>
                )}
                <Text numberOfLines={1} style={[styles.caption, styles.date, { color: palette.textSecondary }]}>
                  {source !== '' ? ` \u00b7 ${date}` : date}
                </Text>
              </View>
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
    </View>
  );
}

const styles = StyleSheet.create({
  // The space above holds the card gap and the half of the tag that sticks out of the card.
  container: { paddingTop: layout.cardGap },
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
  markerBand: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '18%',
    height: '38%',
    backgroundColor: palette.accent,
  },
  captionRow: { flexDirection: 'row', marginTop: 6 },
  caption: { fontSize: fontSize.caption },
  source: { flexShrink: 1 },
  date: { flexShrink: 0 },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.small, marginTop: 6 },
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
