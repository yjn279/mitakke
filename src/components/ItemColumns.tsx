import { useMemo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import type { Item } from '../db';
import { cardFetchNote, cardKind } from '../lib/card';
import { assignColumns, columnWidth, estimateHeight } from '../lib/masonry';
import { displayTitle } from '../lib/title';
import { thumbnailRatio } from '../meta/imageRatio';
import { layout } from '../theme';
import { ItemRow } from './ItemRow';

type Props = {
  items: Item[];
  now: number;
  /** The item whose Delete action is revealed. Only one card is open at a time. */
  openId: string | null;
  onOpenChange: (id: string | null) => void;
  onOpen: (url: string) => void;
  onDelete: (id: string) => void;
};

/** The cards in two columns of varying height. Each card goes to the lower column, in the shown order. */
export function ItemColumns({ items, now, openId, onOpenChange, onOpen, onDelete }: Props) {
  const { width: screenWidth } = useWindowDimensions();
  const columns = useMemo(() => {
    const width = columnWidth(screenWidth);
    return assignColumns(
      items.map((item) =>
        estimateHeight(
          {
            kind: cardKind(item),
            title: displayTitle(item),
            note: cardFetchNote(item),
            ratio: thumbnailRatio(item.thumbnail),
          },
          width,
        ),
      ),
    );
  }, [items, screenWidth]);

  return (
    <View style={styles.columns}>
      {columns.map((positions, side) => (
        <View key={side} style={styles.column}>
          {positions.map((position) => {
            const item = items[position];
            return (
              <ItemRow
                key={item.id}
                item={item}
                index={position}
                ratio={thumbnailRatio(item.thumbnail)}
                now={now}
                open={openId === item.id}
                onOpenChange={(isOpen) => onOpenChange(isOpen ? item.id : null)}
                onOpen={onOpen}
                onDelete={onDelete}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: layout.columnGap, paddingHorizontal: layout.cardMargin },
  column: { flex: 1 },
});
