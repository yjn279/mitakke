import { useCallback, useEffect } from 'react';
import { useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { drawn, frameSample, rendered, screenShown, type Screen } from './metrics';

/**
 * Reports the UI thread's frame intervals while `screen` is shown.
 * The worklet only forwards each interval to the JS thread; it holds no state and calls no JS function directly.
 */
function useFrames(screen: Screen) {
  useEffect(() => {
    screenShown(screen);
  }, [screen]);
  const sample = useCallback((interval: number) => frameSample(interval), []);
  useFrameCallback((info) => {
    'worklet';
    if (info.timeSincePreviousFrame === null) return;
    scheduleOnRN(sample, info.timeSincePreviousFrame);
  });
}

/** Measures the frame intervals of the card list. */
export function CardsProbe() {
  useFrames('cards');
  return null;
}

/** Measures the graph: what it draws, how often it renders, and the frame intervals. */
export function Probe({ dots, stickers, labels }: { dots: number; stickers: number; labels: number }) {
  useFrames('graph');
  useEffect(() => {
    drawn({ dots, stickers, labels });
  }, [dots, stickers, labels]);
  useEffect(() => {
    rendered();
  });
  return null;
}
