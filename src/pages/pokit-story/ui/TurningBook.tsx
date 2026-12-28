import { memo, useEffect, useMemo } from 'react';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

import { VILLAGE_PAPER_COLOR as paper } from '../config/villageTheme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const arc = Array.from({ length: 19 }, (_, i) => i / 18);
const points = Array.from({ length: 7 }, (_, i) => i / 6);

// Same projection, page curl and camera as pokit-web's daylight-book icon.
function project(x: number, y: number, z: number) {
  const side = 0.98 * x - 0.198 * z;
  const depth = 0.198 * x + 0.98 * z;
  const k = 870 / (870 - depth * 0.81 - y * 0.585);
  return (211 + side * k).toFixed(1) + ',' + (119 + (0.585 * depth - 0.81 * y) * k).toFixed(1);
}

function leaf(turn: number, u: number, z: number, offset = 0) {
  const curl = Math.sin(turn * Math.PI);
  const angle = Math.PI * (turn + curl * (0.132 * (1 - u) + 0.055 * z / 78));
  const r = 126 * u;
  return project(
    r * Math.cos(angle),
    offset + 10 + 11 * Math.sin(Math.PI * u) + u * 4 + Math.sin(angle) * r,
    z,
  );
}

function page(turn: number) {
  const front = points.map(t => leaf(turn, t, -78));
  const back = points.map(t => leaf(turn, 1 - t, 78));
  const print = [1, 4, 7, 10, 13].map(i => {
    const end = i === 13 ? 0.63 : 0.88;
    return 'M' + points.map(t => leaf(turn, 0.14 + t * (end - 0.14), -55 + i * 8)).join(' ');
  }).join('');
  return { outline: 'M' + [...front, ...back].join(' ') + 'Z', print };
}

function Spread({ side }: { side: 0 | 1 }) {
  const x = side === 0 ? 135 : -135;
  const cover = [project(0, -4, -85), project(x, 2, -85), project(x, 2, 85), project(0, -4, 85)];
  const stack = [...arc.map(u => leaf(side, u, 78)), ...arc.map(u => leaf(side, 1 - u, 78, -12))];
  const face = page(side);
  return (
    <G>
      <Path fill="currentColor" d={'M' + cover.join(' ') + 'Z'} />
      <Path fill={paper} d={'M' + stack.join(' ') + 'Z'} />
      {[-4, -8, -10].map(h => (
        <Path key={h} strokeWidth={0.92} d={'M' + arc.map(t => leaf(side, t, 78, h)).join(' ')} />
      ))}
      <Path d={face.outline} fill={paper} strokeWidth={5} />
      <Path d={face.print} strokeWidth={3} />
      <Path d={'M' + leaf(side, 0.49, 68) + ' ' + leaf(side, 0.56, 68)} />
    </G>
  );
}

function TurningPage() {
  // Calculate the paths once. Only the UI thread advances them during WebView startup.
  const frames = useMemo(() => Array.from({ length: 32 }, (_, i) =>
    page((1 - Math.cos(Math.PI * ((i + 8) % 32) / 32)) / 2)
  ), []);
  const turn = useSharedValue(0);
  useEffect(() => {
    turn.set(withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1));
    return () => cancelAnimation(turn);
  }, [turn]);
  const sheet = useAnimatedProps(() => ({ d: frames[Math.floor(turn.value * 32) % 32].outline }));
  const lines = useAnimatedProps(() => ({ d: frames[Math.floor(turn.value * 32) % 32].print }));
  return (
    <G>
      <AnimatedPath fill={paper} strokeWidth={5} animatedProps={sheet} />
      <AnimatedPath strokeWidth={3} animatedProps={lines} />
    </G>
  );
}

export const TurningBook = memo(function TurningBook({ ink }: { ink: string }) {
  const reducedMotion = useReducedMotion();
  const ribbon = [
    leaf(1, 0.14, 76, -7), leaf(1, 0.25, 76, -7),
    project(-35, 1, 116), project(-28, 1, 111), project(-21, 1, 118),
  ];
  return (
    <Svg width={96} height={96 * 260 / 340} viewBox="42 -52 340 260" accessible={false}
      color={ink} fill="none" stroke={ink} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
      <Spread side={1} />
      <Spread side={0} />
      <Path d={'M' + ribbon.join(' ') + 'Z'} fill="#e7a65b" />
      {!reducedMotion && <TurningPage />}
    </Svg>
  );
});
