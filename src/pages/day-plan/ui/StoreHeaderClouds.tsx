import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, G, LinearGradient, Mask, Path, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation, Easing, Extrapolation, interpolate, ReduceMotion, useAnimatedProps, useReducedMotion,
  useSharedValue, withTiming, type SharedValue,
} from 'react-native-reanimated';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const clouds = [
  { fill: '#DCE8ED', darkFill: '#354550', offset: -110, start: 0,
    outline: 'M-30 47 Q-18 24 14 25 Q30 3 65 16 Q90 -2 119 17 Q152 12 169 37 Q187 39 194 57 Q154 72 93 65 Q28 79 -30 62Z' },
  { fill: '#E1E9EF', darkFill: '#364753', offset: 95, start: 0.09,
    outline: 'M222 72 Q235 51 265 53 Q276 26 308 35 Q331 12 367 31 Q396 20 415 47 Q448 45 463 67 L469 98 Q396 110 341 98 Q278 108 222 88Z' },
  { fill: '#EFF2EF', darkFill: '#303B3C', offset: -48, start: 0.16,
    outline: 'M88 108 Q104 87 132 90 Q156 60 191 75 Q216 62 242 81 Q281 75 301 97 Q321 98 338 118 Q251 131 194 122 Q144 133 88 122Z' },
];

let cloudsStarted = false;

function StoreCloud({ cloud, progress, isDark }: { cloud: typeof clouds[number]; progress: SharedValue<number>; isDark: boolean }) {
  const { offset, start } = cloud;
  const animatedProps = useAnimatedProps(() => {
    const arrival = interpolate(progress.value, [start, 1], [0, 1], Extrapolation.CLAMP);
    return { opacity: arrival, matrix: [1, 0, 0, 1, offset * (1 - arrival), 0] };
  });
  return <AnimatedPath d={cloud.outline} fill={isDark ? cloud.darkFill : cloud.fill} animatedProps={animatedProps} />;
}

export function StoreHeaderClouds({ isDark }: { isDark: boolean }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(cloudsStarted || reduceMotion ? 1 : 0);
  useFocusEffect(useCallback(() => {
    if (cloudsStarted || reduceMotion) {
      cloudsStarted = true;
      progress.set(1);
      return;
    }
    cloudsStarted = true;
    progress.set(withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.quad), reduceMotion: ReduceMotion.System }));
    return () => {
      cancelAnimation(progress);
      progress.set(1);
    };
  }, [progress, reduceMotion]));

  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    <Svg width="100%" height="100%" viewBox="0 0 440 135" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="storeCloudFade" x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="63%" stopColor="white" />
          <Stop offset="100%" stopColor="white" stopOpacity={0} />
        </LinearGradient>
        <Mask id="storeCloudMask" x={0} y={0} width={440} height={135} maskUnits="userSpaceOnUse">
          <Rect width={440} height={135} fill="url(#storeCloudFade)" />
        </Mask>
      </Defs>
      <G mask="url(#storeCloudMask)">
        {clouds.map(cloud => <StoreCloud key={cloud.outline} cloud={cloud} progress={progress} isDark={isDark} />)}
      </G>
    </Svg>
  </View>;
}
