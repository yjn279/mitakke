import { useCallback, useEffect } from 'react';
import { useFrameCallback } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { drawn, frameSample, rendered } from './metrics';

/**
 * Reports what the graph draws, how often it renders, and the UI thread's frame intervals.
 * The worklet only forwards each interval to the JS thread; it holds no state and calls no JS function directly.
 */
export function Probe({ dots, stickers, labels }: { dots: number; stickers: number; labels: number }) {
  useEffect(() => {
    drawn({ dots, stickers, labels });
  }, [dots, stickers, labels]);
  useEffect(() => {
    rendered();
  });

  const sample = useCallback((interval: number) => frameSample(interval), []);
  useFrameCallback((info) => {
    'worklet';
    if (info.timeSincePreviousFrame === null) return;
    scheduleOnRN(sample, info.timeSincePreviousFrame);
  });
  return null;
}
