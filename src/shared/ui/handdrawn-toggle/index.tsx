import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

const track = 'M15.8 4.5q-12-.3-12 11.6.1 11.9 12.1 11.4l22.4-.2Q50 27 49.8 15.8 49.6 4 38 4.5Z';
const canvas = { width: 54, height: 32, viewBox: '0 0 54 32', accessible: false, pointerEvents: 'none' } as const;
const offX = 16;
const travel = 20;

function Thumb({ x, ink }: { x: number; ink: string }) {
  return <>
    <Path d={`M${x} 7.3c-11-.5-11.8 17.2-.2 17.4 11.8.2 11.6-17.6.2-17.4Z`} fill="#FFFDF6" stroke={ink} strokeWidth={1.35} />
    <Path d={`M${x - 6.4} 14c.8-2.9 2.3-4.4 5.6-4.6M${x + 5.8} 18q-1 3.7-5.1 4.6`} stroke={ink} strokeWidth={0.45} fill="none" />
  </>;
}

function SlidingToggle({ checked, ink, offColor, checkedColor }: {
  checked: boolean; ink: string; offColor: string; checkedColor: string;
}) {
  const progress = useSharedValue(checked ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(checked ? 1 : 0, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [checked, progress]);

  const fillStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: travel * progress.value }] }));

  return (
    <View pointerEvents="none">
      <Svg {...canvas}>
        <Path d={track} fill={offColor} stroke={ink} strokeWidth={1.2} />
      </Svg>
      <Animated.View style={[StyleSheet.absoluteFill, fillStyle]}>
        <Svg {...canvas}>
          <Path d={track} fill={checkedColor} stroke={ink} strokeWidth={1.2} />
        </Svg>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, thumbStyle]}>
        <Svg {...canvas}>
          <Thumb x={offX} ink={ink} />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function HanddrawnToggle({
  checked, onChange, label, isDark = false, disabled = false, checkedColor = '#C9DCCD', animated = false,
}: {
  checked: boolean; onChange: (next: boolean) => void; label: string; isDark?: boolean;
  disabled?: boolean; checkedColor?: string; animated?: boolean;
}) {
  const ink = isDark ? '#ECEDE6' : '#414A42';
  const offColor = isDark ? '#444842' : '#F1F0E9';
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, ...(disabled ? { disabled: true } : {}) }}
      disabled={disabled}
      onPress={() => { if (!disabled) onChange(!checked); }}
      style={{ opacity: disabled ? 0.45 : 1, width: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      {animated ? (
        <SlidingToggle checked={checked} ink={ink} offColor={offColor} checkedColor={checkedColor} />
      ) : (
        <Svg {...canvas}>
          <Path d={track} fill={checked ? checkedColor : offColor} stroke={ink} strokeWidth={1.2} />
          <Thumb x={checked ? offX + travel : offX} ink={ink} />
        </Svg>
      )}
    </Pressable>
  );
}
