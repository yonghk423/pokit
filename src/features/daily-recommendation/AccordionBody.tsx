import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useMeasuredAccordion } from '@shared/lib/hooks';

const openDuration = 360;
const timing = { easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System };

export function AccordionBody({ open, children }: { open: boolean; children: () => ReactNode }) {
  const { mounted, panelStyle, onContentLayout } = useMeasuredAccordion(open, 0, openDuration);
  if (!mounted) return null;
  return <Animated.View style={panelStyle} accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
    <View style={styles.content} onLayout={(e) => onContentLayout(e.nativeEvent.layout.height)}>
      {children()}
    </View>
  </Animated.View>;
}

export function AccordionToggle({ open, size, color }: { open: boolean; size: number; color: string }) {
  const turn = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = withTiming(open ? 1 : 0, { ...timing, duration: open ? openDuration : 220 });
  }, [open, turn]);
  const vertical = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value * 90}deg` }] }));
  const bar = { backgroundColor: color, borderRadius: 1 };
  return <View style={{ width: size, height: size }}>
    <View style={[styles.horizontal, bar, { top: size / 2 - 0.6 }]} />
    <Animated.View style={[styles.vertical, bar, { left: size / 2 - 0.6 }, vertical]} />
  </View>;
}

const styles = StyleSheet.create({
  content: { position: 'absolute', top: 0, left: 0, right: 0 },
  horizontal: { position: 'absolute', left: 1, right: 1, height: 1.2 },
  vertical: { position: 'absolute', top: 1, bottom: 1, width: 1.2 },
});
