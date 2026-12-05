import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

export function RecommendationSkeleton({ testID, style, children, animate = true }: {
  testID: string;
  style: StyleProp<ViewStyle>;
  children?: ReactNode;
  animate?: boolean;
}) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (!animate) {
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(
      withTiming(0.45, { duration: 850, easing: Easing.inOut(Easing.sin) }),
      -1, true, undefined, ReduceMotion.System,
    );
    return () => cancelAnimation(opacity);
  }, [animate, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View testID={testID} accessible={false} accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[style, pulse]}>
    {children}
  </Animated.View>;
}
