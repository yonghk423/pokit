import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, Image, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';

const width = 920;
const height = 613;
const revealWidth = width + 240;
const inkArtwork = require('../../../../assets/store-previews/daylight-store-counter.webp');
const colorArtwork = require('../../../../assets/store-previews/daylight-store-counter-color.webp');
const AnimatedRect = Animated.createAnimatedComponent(Rect);
// Shared across the Store galleries, including headers that are remounted on category changes.
let revealStarted = false;

export function StoreCounterArtwork({ dark }: { dark: boolean }) {
  const reduceMotion = useReducedMotion();
  const [showColor, setShowColor] = useState(() => revealStarted || reduceMotion);
  const edge = useSharedValue(-revealWidth);
  const reveal = useAnimatedProps(() => ({ x: edge.value }));
  useFocusEffect(useCallback(() => {
    if (revealStarted || reduceMotion) {
      revealStarted = true;
      setShowColor(true);
      return;
    }
    revealStarted = true;
    edge.value = withTiming(0, {
      duration: 3000,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.System,
    });
    return () => {
      cancelAnimation(edge);
      edge.value = 0;
    };
  }, [edge, reduceMotion]));

  return <View pointerEvents="none" style={{ width: '100%', aspectRatio: width / height, mixBlendMode: dark ? 'normal' : 'multiply' }}>
    <ExpoImage accessible={false} source={showColor ? colorArtwork : inkArtwork} contentFit="contain" transition={0} style={{ width: '100%', height: '100%' }} />
    {!showColor && <Svg accessible={false} width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} style={{ position: 'absolute', inset: 0 }}>
      <Defs>
        <LinearGradient id="storeCounterColorEdge" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="80%" stopColor="white" stopOpacity={1} />
          <Stop offset="100%" stopColor="white" stopOpacity={0} />
        </LinearGradient>
        <Mask id="storeCounterColorMask" x={0} y={0} width={width} height={height} maskUnits="userSpaceOnUse">
          <AnimatedRect animatedProps={reveal} y={0} width={revealWidth} height={height} fill="url(#storeCounterColorEdge)" />
        </Mask>
      </Defs>
      <Image href={colorArtwork} width={width} height={height} mask="url(#storeCounterColorMask)" />
    </Svg>}
  </View>;
}
