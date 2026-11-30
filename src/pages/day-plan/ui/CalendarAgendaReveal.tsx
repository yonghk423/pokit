import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

export function CalendarAgendaReveal({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  const [height, setHeight] = useState(0);
  const progress = useSharedValue(collapsed ? 0 : 1);
  useEffect(() => {
    progress.value = withTiming(collapsed ? 0 : 1, {
      duration: 240, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System,
    });
  }, [collapsed, progress]);
  const reveal = useAnimatedStyle(() => ({ height: height * progress.value, opacity: progress.value }));
  return <Animated.View style={[styles.clip, reveal]} pointerEvents={collapsed ? 'none' : 'auto'}
    accessibilityElementsHidden={collapsed} importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}>
    <View style={styles.content} onLayout={event => setHeight(event.nativeEvent.layout.height)}>{children}</View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  content: { position: 'absolute', top: 0, left: 0, right: 0 },
});
