import type { ReactNode } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { useMeasuredAccordion } from '@shared/lib/hooks/useMeasuredAccordion';

export function CalendarEventReveal({ open, children, naturalHeightAfterOpen }: {
  open: boolean;
  children: ReactNode;
  naturalHeightAfterOpen?: boolean;
}) {
  const reveal = useMeasuredAccordion(open, 0, 260, naturalHeightAfterOpen, false);
  if (!reveal.mounted) return null;

  const measure = ({ nativeEvent }: LayoutChangeEvent) => {
    reveal.onContentLayout(nativeEvent.layout.height);
  };
  return <Animated.View style={reveal.panelStyle} pointerEvents={open ? 'auto' : 'none'}
    accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
    <Animated.View style={[styles.content, reveal.contentPosition]} onLayout={measure}>{children}</Animated.View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  content: { top: 0, left: 0, right: 0 },
});
