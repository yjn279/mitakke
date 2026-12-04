import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  FlatList,
  findNodeHandle,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Item } from '../db';
import { strings } from '../i18n';
import type { Circle } from '../interest/circles';
import { sheetData } from '../interest/sheet';
import { layCards, visibleCards, windowBounds } from '../lib/window';
import { font, fontSize, graphCard, iconButtonSize, palette, radius, shadow, spacing } from '../theme';
import { ItemCard } from './ItemCard';

/** The sheet's height, as a share of the screen */
const HEIGHT_SHARE = 0.46;
/** Dragging down further than this closes the sheet, in points */
const CLOSE_DRAG = 70;
/** One card's slot in the list: the card, then a gap. Every card has the same height, so each position is known without drawing it. */
const CARD_HEIGHT = graphCard.thumbnail + 2 * (spacing.medium + spacing.small);
const SLOT = CARD_HEIGHT + spacing.medium;

type Props = {
  /** Identifies what the sheet shows (a topic, or a line); a different one starts from the top */
  topic: string;
  /** The heading, when it is not the topic itself (a line shows "A × B") */
  title?: string;
  /** The topic's circle as of the slider's date, or undefined while it has no card yet. The cards follow it. */
  circle: Circle | undefined;
  /** The saved items by id, to draw the cards */
  byId: ReadonlyMap<string, Item>;
  onOpen: (url: string) => void;
  onClose: () => void;
};

/**
 * The sheet of a tapped circle: the topic's concrete names as chips (one at a time) and its cards. It sits over the bottom of the
 * screen and leaves the map as it is. Only the cards near the screen are drawn.
 */
export function InterestSheet({ topic, title: heading = topic, circle, byId, onOpen, onClose }: Props) {
  const { height: screenHeight } = useWindowDimensions();
  // The chosen name belongs to one topic; another circle starts from all of its cards.
  const [chosen, setChosen] = useState<{ topic: string; name: string | null }>({ topic, name: null });
  const name = chosen.topic === topic ? chosen.name : null;
  const [offset, setOffset] = useState(0);
  const [bodyHeight, setBodyHeight] = useState(screenHeight * HEIGHT_SHARE);
  const data = useMemo(() => sheetData(circle, name), [circle, name]);

  // The screen reader starts at the sheet's title.
  const title = useRef<ComponentRef<typeof Text>>(null);
  useEffect(() => {
    const node = findNodeHandle(title.current);
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [topic]);

  const drag = useSharedValue(0);
  const pan = usePanGesture({
    onUpdate: (event) => {
      drag.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      if (event.translationY > CLOSE_DRAG) scheduleOnRN(onClose);
      else drag.set(withTiming(0, { duration: 160 }));
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: drag.get() }] }));

  const total = data.cards.length * SLOT;
  const laid = useMemo(() => {
    const positions = data.cards.map((_, index) => index);
    return layCards([positions, []], positions.map(() => SLOT));
  }, [data.cards]);
  const bounds = windowBounds(offset, bodyHeight);
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setOffset(windowBounds(event.nativeEvent.contentOffset.y, bodyHeight).start + bodyHeight);
  };
  const onBodyLayout = (event: LayoutChangeEvent) => setBodyHeight(event.nativeEvent.layout.height);

  const choose = (chip: string) => {
    setChosen({ topic, name: data.name === chip ? null : chip });
    setOffset(0);
  };

  return (
    <Animated.View
      style={[styles.sheet, { maxHeight: screenHeight * HEIGHT_SHARE }, moved]}
      accessibilityViewIsModal={false}
      onAccessibilityEscape={onClose}>
      <GestureDetector gesture={pan}>
        <View style={styles.grab}>
          <View style={styles.grip} />
          <View style={styles.head}>
            <View style={styles.titles}>
              <Text ref={title} accessibilityRole="header" style={styles.title}>
                {heading}
              </Text>
              <Text style={styles.sub}>
                {strings.interestSheetCount(data.cards.length)}
                {data.chips.length > 0 ? ` ・ ${strings.interestChipsHint}` : ''}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={strings.close}
              hitSlop={4}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <SymbolView name="xmark" size={16} weight="bold" tintColor={palette.text} />
            </Pressable>
          </View>
        </View>
      </GestureDetector>
      {data.chips.length > 0 && (
        <FlatList
          horizontal
          data={data.chips}
          keyExtractor={(chip) => chip.name}
          showsHorizontalScrollIndicator={false}
          style={styles.chips}
          contentContainerStyle={styles.chipsContent}
          extraData={data.name}
          renderItem={({ item: chip }) => {
            const selected = chip.name === data.name;
            return (
              <Pressable
                onPress={() => choose(chip.name)}
                accessibilityRole="button"
                accessibilityLabel={strings.interestChip(chip.name, chip.count, selected)}
                accessibilityState={{ selected }}
                style={[styles.chip, selected && styles.chipSelected]}>
                <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                  {chip.name}
                  {chip.count > 1 ? ` ${chip.count}` : ''}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
      <ScrollView
        key={`${topic}/${data.name ?? ''}`}
        style={styles.body}
        onLayout={onBodyLayout}
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={{ paddingHorizontal: spacing.large, paddingTop: spacing.small, paddingBottom: spacing.large }}>
        <View style={{ height: total }}>
          {visibleCards(laid, bounds).map(({ index, top }) => {
            const item = byId.get(data.cards[index].id);
            return item ? (
              <View key={item.id} style={[styles.slot, { top }]}>
                <ItemCard item={item} onOpen={onOpen} inline />
              </View>
            ) : null;
          })}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: palette.paper,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    ...shadow.sheet[0],
  },
  grab: { paddingHorizontal: spacing.large, paddingTop: spacing.medium, paddingBottom: spacing.medium },
  grip: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: palette.muted, marginBottom: spacing.medium },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.medium },
  titles: { flex: 1 },
  title: { fontFamily: font.round, fontSize: fontSize.guide, color: palette.text },
  sub: { fontSize: fontSize.caption, color: palette.textSecondary, marginTop: 2 },
  close: { width: iconButtonSize, height: iconButtonSize, borderRadius: iconButtonSize / 2, backgroundColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  chips: { flexGrow: 0, flexShrink: 0 },
  chipsContent: { paddingHorizontal: spacing.large, paddingBottom: spacing.medium, gap: spacing.medium },
  chip: { minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: palette.muted, backgroundColor: palette.line, justifyContent: 'center' },
  chipSelected: { backgroundColor: palette.text, borderColor: palette.text },
  chipLabel: { fontSize: fontSize.switch, color: palette.text },
  chipLabelSelected: { color: palette.paper },
  body: { flexShrink: 1 },
  slot: { position: 'absolute', left: 0, right: 0, height: CARD_HEIGHT },
});
