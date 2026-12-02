import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Easing,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const defaultTiming = { duration: 280, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System };
const closeTiming = { ...defaultTiming, duration: 220 };

export function useMeasuredAccordion(expanded: boolean, liftPx = 6, openDuration = defaultTiming.duration) {
  const progress = useSharedValue(0);
  const panelHeight = useSharedValue(0);
  const contentHeight = useRef(0);
  const transition = useRef(0);
  const [mounted, setMounted] = useState(expanded);

  const finishClosing = useCallback((id: number) => {
    if (transition.current === id) setMounted(false);
  }, []);

  useEffect(() => {
    const id = ++transition.current;
    if (expanded) {
      setMounted(true);
      if (contentHeight.current > 0) {
        panelHeight.value = withTiming(contentHeight.current, { ...defaultTiming, duration: openDuration });
        progress.value = withTiming(1, { ...defaultTiming, duration: openDuration });
      }
      return;
    }
    progress.value = withTiming(0, closeTiming);
    panelHeight.value = withTiming(0, closeTiming, finished => {
      if (finished) runOnJS(finishClosing)(id);
    });
  }, [expanded, finishClosing, openDuration, panelHeight, progress]);

  const panelStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    height: panelHeight.value,
    overflow: 'hidden' as const,
    transform: [{ translateY: (1 - progress.value) * -liftPx }],
  }));

  const onContentLayout = useCallback((height: number) => {
    if (height <= 0 || Math.abs(height - contentHeight.current) <= 0.5) return;
    contentHeight.current = height;
    if (expanded) {
      panelHeight.value = withTiming(height, { ...defaultTiming, duration: openDuration });
      progress.value = withTiming(1, { ...defaultTiming, duration: openDuration });
    }
  }, [expanded, openDuration, panelHeight, progress]);

  return { mounted, panelStyle, onContentLayout };
}
