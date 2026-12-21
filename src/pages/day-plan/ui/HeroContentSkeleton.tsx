import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';

/** Fast calendar reads should finish before any loading indicator appears. */
export function CalendarLoadingHint({ ink, testID }: { ink: string; testID: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(timer);
  }, []);
  return <View style={{ height: 32 }} accessibilityState={{ busy: true }}>
    {visible && <HeroContentSkeleton ink={ink} testID={testID} />}
  </View>;
}

/** Quiet loading dots; opacity changes never move the editor's layout. */
export const HeroContentSkeleton = memo(function HeroContentSkeleton({ ink, testID = 'hero-content-skeleton' }: { ink: string; testID?: string }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduceMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    progress.setValue(0);
    if (reduceMotion) return;
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 3, duration: 1800, easing: Easing.linear, useNativeDriver: true,
      isInteraction: false,
    }));
    animation.start();
    return () => { animation.stop(); };
  }, [progress, reduceMotion]);

  return <View testID={testID} accessible={false} pointerEvents="none" style={{ flexDirection: 'row', gap: 4, paddingTop: 10, height: 25 }}>
    {[0, 1, 2].map(index => <Animated.View key={index} style={{
      width: 3.5, height: 3.5, borderRadius: 1.75, backgroundColor: ink,
      opacity: reduceMotion ? 0.35 : progress.interpolate({
        inputRange: [index, index + 0.5, index + 1],
        outputRange: [0.22, 0.48, 0.22], extrapolate: 'clamp',
      }),
    }} />)}
  </View>;
});
