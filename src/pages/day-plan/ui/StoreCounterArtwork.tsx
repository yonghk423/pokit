import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Svg, { Defs, G, Image, LinearGradient, Mask, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation, Easing, ReduceMotion, useAnimatedProps, useReducedMotion, useSharedValue, withTiming,
} from 'react-native-reanimated';

const width = 1040;
const height = 397;
const revealWidth = width + 240;
const inkArtwork = require('../../../../assets/store-previews/daylight-neighborhood-ink.webp');
const colorArtwork = require('../../../../assets/store-previews/daylight-neighborhood-color.webp');
const AnimatedRect = Animated.createAnimatedComponent(Rect);
// Shared across the Store galleries, including headers that are remounted on category changes.
let revealStarted = false;

export function StoreCounterArtwork({ maxHeight }: { maxHeight: number }) {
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
    edge.set(withTiming(0, {
      duration: 3000,
      easing: Easing.linear,
      reduceMotion: ReduceMotion.System,
    }));
    return () => {
      cancelAnimation(edge);
      edge.set(0);
    };
  }, [edge, reduceMotion]));

  return <View pointerEvents="none" style={{ width: '100%', maxWidth: maxHeight * width / height, aspectRatio: width / height }}>
    <Svg accessible={false} width="100%" height="100%" viewBox={`0 0 ${width} ${height}`}>
      <Defs>
        <LinearGradient id="storeCounterColorEdge" x1="0%" y1="0%" x2="100%" y2="0%">
          <Stop offset="80%" stopColor="white" stopOpacity={1} />
          <Stop offset="100%" stopColor="white" stopOpacity={0} />
        </LinearGradient>
        <Mask id="storeCounterColorMask" x={0} y={0} width={width} height={height} maskUnits="userSpaceOnUse">
          <AnimatedRect animatedProps={reveal} y={0} width={revealWidth} height={height} fill="url(#storeCounterColorEdge)" />
        </Mask>
      </Defs>
      <Image href={showColor ? colorArtwork : inkArtwork} width={width} height={height} />
      {!showColor && <G mask="url(#storeCounterColorMask)">
        <Image href={colorArtwork} width={width} height={height} />
      </G>}
    </Svg>
  </View>;
}
