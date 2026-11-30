import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Item } from '../db';
import { strings } from '../i18n';
import type { SiteOption } from '../lib/siteFilter';
import { fontSize, layout, palette, radius, shadow, spacing } from '../theme';
import { siteColor } from '../theme/site';
import { Shadowed } from './Shadowed';

type Props = {
  options: SiteOption<Item>[];
  /** The key of the chosen site, or null for all */
  selected: string | null;
  onSelect: (key: string | null) => void;
};

/** A row of site tags to filter by, scrolling sideways: All first, then each site. One is chosen at a time. */
export function SiteFilter({ options, selected, onSelect }: Props) {
  const tags = [
    { key: null, label: strings.siteAll, color: null },
    ...options.map((option) => ({ key: option.key, label: option.name, color: siteColor(option.newest) })),
  ];
  return (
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
  );
}

const styles = StyleSheet.create({
  // Flat on its own height, so the shadows of the tags are not cut off by the scrolling area
  row: { flexGrow: 0 },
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
