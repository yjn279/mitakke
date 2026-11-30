import { ActionSheetIOS, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SymbolView } from 'expo-symbols';

import type { Item } from '../db';
import { strings } from '../i18n';
import type { SiteOption } from '../lib/siteFilter';
import { SORT_ORDERS, type SortOrder } from '../lib/sort';
import { fontSize, layout, palette, radius, shadow, spacing } from '../theme';
import { siteColor } from '../theme/site';
import { Shadowed } from './Shadowed';

type Props = {
  options: SiteOption<Item>[];
  /** The key of the chosen site, or null for all */
  selected: string | null;
  onSelect: (key: string | null) => void;
  order: SortOrder;
  onOrder: (order: SortOrder) => void;
};

const ORDER_LABELS: Record<SortOrder, string> = {
  newest: strings.sortNewest,
  oldest: strings.sortOldest,
  title: strings.sortTitle,
};

/** The chosen order is marked with a check. */
function chooseOrder(order: SortOrder, onOrder: (order: SortOrder) => void) {
  ActionSheetIOS.showActionSheetWithOptions(
    {
      options: [...SORT_ORDERS.map((o) => `${o === order ? '\u2713 ' : ''}${ORDER_LABELS[o]}`), strings.cancel],
      cancelButtonIndex: SORT_ORDERS.length,
    },
    (choice) => {
      if (choice < SORT_ORDERS.length) onOrder(SORT_ORDERS[choice]);
    },
  );
}

/** A row of site tags to filter by, scrolling sideways: All first, then each site. One is chosen at a time. The sort button sits at the right end, outside the scrolling. */
export function SiteFilter({ options, selected, onSelect, order, onOrder }: Props) {
  const tags = [
    { key: null, label: strings.siteAll, color: null },
    ...options.map((option) => ({ key: option.key, label: option.name, color: siteColor(option.newest) })),
  ];
  return (
    <View style={styles.bar}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        accessibilityLabel={strings.siteFilterLabel}
        style={styles.row}
        contentContainerStyle={styles.content}>
        {tags.map(({ key, label, color }) => {
          const isSelected = selected === key;
          return (
            <Shadowed
              key={key ?? 'all'}
              layers={shadow.paper}
              borderRadius={radius.pill}
              backgroundColor={isSelected ? palette.accent : palette.paper}>
              <Pressable
                onPress={() => onSelect(key)}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={styles.tag}>
                {color !== null && <View style={[styles.dot, { backgroundColor: color }]} />}
                <Text
                  numberOfLines={1}
                  style={[styles.label, { color: isSelected ? palette.onAccent : palette.text }]}>
                  {label}
                </Text>
              </Pressable>
            </Shadowed>
          );
        })}
      </ScrollView>
      <View style={styles.sort}>
        <Shadowed layers={shadow.paper} borderRadius={radius.pill}>
          <Pressable
            onPress={() => chooseOrder(order, onOrder)}
            accessibilityRole="button"
            accessibilityLabel={strings.sortLabel}
            style={styles.sortButton}>
            <SymbolView name="arrow.up.arrow.down" size={14} tintColor={palette.text} />
          </Pressable>
        </Shadowed>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Flat on its own height, so the shadows of the tags are not cut off by the scrolling area
  bar: { flexDirection: 'row', alignItems: 'center' },
  row: { flex: 1 },
  sort: { paddingLeft: spacing.medium, paddingRight: layout.fieldMargin, paddingVertical: spacing.medium },
  sortButton: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  content: {
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: layout.fieldMargin,
    paddingVertical: spacing.medium,
  },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    maxWidth: 200,
    paddingHorizontal: 12,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  label: { flexShrink: 1, fontSize: fontSize.switch, fontWeight: '700' },
});
