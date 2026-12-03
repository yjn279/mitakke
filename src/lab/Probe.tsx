import { useEffect } from 'react';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { drawn, frames } from './metrics';

/** Reports what the graph draws, and every second the UI thread's frame interval (median, 95th percentile, longest). */
export function Probe({ dots, stickers, labels }: { dots: number; stickers: number; labels: number }) {
  useEffect(() => {
    drawn({ dots, stickers, labels });
  }, [dots, stickers, labels]);

  const samples = useSharedValue<number[]>([]);
  const reportedAt = useSharedValue(0);
  useFrameCallback((info) => {
    'worklet';
    const interval = info.timeSincePreviousFrame;
    if (interval === null) return;
    samples.modify((list) => {
      'worklet';
      list.push(interval);
      return list;
    });
    if (info.timeSinceFirstFrame - reportedAt.get() < 1000) return;
    reportedAt.set(info.timeSinceFirstFrame);
    const sorted = [...samples.get()].sort((a, b) => a - b);
    samples.set([]);
    const at = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];
    scheduleOnRN(frames, at(0.5), at(0.95), sorted[sorted.length - 1], sorted.length);
  });
  return null;
}
