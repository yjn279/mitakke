import { memo, useMemo, useState, type ReactNode } from 'react';
import { type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Item } from '../db';
import { cardFetchNote, cardLook } from '../lib/card';
import { assignColumns, columnWidth, estimateHeight } from '../lib/masonry';
import { displayTitle } from '../lib/title';
import { layCards, visibleCards, windowBounds } from '../lib/window';
import { thumbnailRatio } from '../meta/imageRatio';
import { layout } from '../theme';
import { ItemRow } from './ItemRow';

type Props = {
  items: Item[];
  now: number;
  /** The search term, whose matches are marked in the titles */
  query: string;
  onOpen: (url: string) => void;
  onDelete: (id: string) => void;
  /** False while the list is hidden behind another view; it is then left as it is, and keeps its scroll position */
  active: boolean;
  bottomInset: number;
  /** Shown instead of the cards when there are none */
  empty: ReactNode;
};

/**
 * The cards in two columns of varying height, scrolling. Each card goes to the lower column, in the shown order.
 * Every card has a fixed position from its estimated height, and only the cards near the screen are drawn.
 */
function ItemListView({ items, now, query, onOpen, onDelete, bottomInset, empty }: Props) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [offset, setOffset] = useState(0);
  const width = columnWidth(screenWidth);
  const laid = useMemo(() => {
    const heights = items.map((item) =>
      estimateHeight(
        { ...cardLook(item, thumbnailRatio(item.thumbnail)), title: displayTitle(item), note: cardFetchNote(item) },
        width,
      ),
    );
    return layCards(assignColumns(heights), heights);
  }, [items, width]);

  // Only the start of the window is kept, so that scrolling re-renders the list only when the drawn cards change.
  const bounds = windowBounds(offset, screenHeight);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { start } = windowBounds(event.nativeEvent.contentOffset.y, screenHeight);
    setOffset(start + screenHeight);
  };

  return (
    <ScrollView
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={items.length > 0 ? onScroll : undefined}
      contentContainerStyle={[items.length === 0 && styles.emptyList, { paddingBottom: bottomInset }]}>
      {items.length > 0 ? (
        <View style={[styles.canvas, { height: laid.total }]}>
          {visibleCards(laid, bounds).map(({ index, column, top }) => {
            const item = items[index];
            return (
              <View key={item.id} style={[styles.card, { top, left: column * (width + layout.columnGap), width }]}>
                <ItemRow
                  item={item}
                  index={index}
                  look={cardLook(item, thumbnailRatio(item.thumbnail))}
                  now={now}
                  query={query}
                  onOpen={onOpen}
                  onDelete={onDelete}
                />
              </View>
            );
          })}
        </View>
      ) : (
        empty
      )}
    </ScrollView>
  );
}

/** While hidden, the list is not updated or drawn again. It is drawn again as soon as it is shown. */
export const ItemList = memo(ItemListView, (before, after) => !before.active && !after.active);

const styles = StyleSheet.create({
  emptyList: { flexGrow: 1 },
  canvas: { marginHorizontal: layout.cardMargin },
  card: { position: 'absolute' },
});
