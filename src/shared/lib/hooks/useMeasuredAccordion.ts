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

export function useMeasuredAccordion(expanded: boolean, liftPx = 6, openDuration = defaultTiming.duration, naturalHeightAfterOpen = false, fade = true) {
  const progress = useSharedValue(0);
  const panelHeight = useSharedValue(0);
  const naturalHeight = useSharedValue(false);
  const contentHeight = useRef(0);
  const transition = useRef(0);
  const [mounted, setMounted] = useState(expanded);

  const finishClosing = useCallback((id: number) => {
    if (transition.current === id) setMounted(false);
  }, []);

  const animateOpen = useCallback((height: number) => {
    const timing = { ...defaultTiming, duration: openDuration };
    panelHeight.set(withTiming(height, timing, finished => {
      if (finished && naturalHeightAfterOpen) naturalHeight.set(true);
    }));
    progress.set(withTiming(1, timing));
  }, [naturalHeight, naturalHeightAfterOpen, openDuration, panelHeight, progress]);

  if (expanded && !mounted) setMounted(true);
  useEffect(() => {
    const id = ++transition.current;
    if (expanded) {
      if (contentHeight.current > 0) {
        animateOpen(contentHeight.current);
      }
      return;
    }
    if (naturalHeight.value) {
      panelHeight.set(contentHeight.current);
      naturalHeight.set(false);
    }
    progress.set(withTiming(0, closeTiming));
    panelHeight.set(withTiming(0, closeTiming, finished => {
      if (finished) runOnJS(finishClosing)(id);
    }));
  }, [animateOpen, expanded, finishClosing, naturalHeight, panelHeight, progress]);

  const panelStyle = useAnimatedStyle(() => ({
    opacity: fade ? progress.value : 1,
    height: naturalHeight.value ? 'auto' as const : panelHeight.value,
    overflow: 'hidden' as const,
    transform: [{ translateY: (1 - progress.value) * -liftPx }],
  }));
  const contentPosition = useAnimatedStyle(() => ({
    position: naturalHeight.value ? 'relative' as const : 'absolute' as const,
  }));

  const onContentLayout = useCallback((height: number) => {
    if (height <= 0 || Math.abs(height - contentHeight.current) <= 0.5) return;
    contentHeight.current = height;
    if (expanded && !naturalHeight.value) animateOpen(height);
  }, [animateOpen, expanded, naturalHeight]);

  return { mounted, panelStyle, contentPosition, onContentLayout };
}
