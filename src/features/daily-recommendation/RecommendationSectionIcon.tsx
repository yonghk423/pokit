import { useEffect } from 'react';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const icons = {
  plans: {
    accent: '#E99683',
    face: 'M10 36 Q34 33 52 27 L52 34 Q32 42 12 44Z',
    outline: 'M9 29 Q23 24 43 19 L52 27 Q33 34 10 36Z M10 36 L12 44 Q32 42 52 34 L52 27 M13 39 Q25 38 35 34 T49 30 M6 47 Q27 49 55 37 M30 24 Q27 16 34 16 Q40 17 36 22 Q34 25 30 24Z M33 16 Q32 11 38 9',
  },
  outing: {
    accent: '#88C8AE',
    face: 'M22 12 L36 17 L39 47 L24 42Z',
    outline: 'M8 18 L22 12 L36 17 L50 11 L54 40 L39 47 L24 42 L11 49Z M22 13 L24 41 M36 18 L39 46 M13 36 Q18 27 22 30 M26 31 Q31 35 35 28 M42 25 Q37 20 41 17 Q47 14 47 20 Q47 22 42 25Z',
  },
  writing: {
    accent: '#E6BD64',
    face: 'M17 29 L36 12 L43 20 L24 37Z',
    outline: 'M13 39 L17 29 L39 9 Q41 7 44 10 L47 13 Q48 15 46 17 L24 37Z M17 29 L24 37 M36 12 L43 20 M19 31 L38 14 M13 39 L16 34 M8 46 Q17 46 25 41 Q31 39 29 43 Q27 46 36 43 T51 42',
  },
  reading: {
    accent: '#82B6D6',
    face: 'M29 18 Q40 11 52 12 L53 39 Q41 38 31 45Z',
    outline: 'M7 16 Q18 11 29 18 Q40 11 52 12 L53 39 Q41 38 31 45 Q20 39 9 43Z M29 18 L31 44 M12 46 Q21 43 31 48 Q42 42 55 42 M36 15 L37 26 L40 23 L43 25 L42 14 M13 21 Q19 19 24 22 M14 25 Q19 24 23 26',
  },
  exhibitions: {
    accent: '#BA99CD',
    face: 'M37 15 L49 12 Q52 11 53 14 L54 21 Q48 23 50 27 Q51 30 56 29 L57 36 L43 39Z',
    outline: 'M7 20 L49 12 Q52 11 53 14 L54 21 Q48 23 50 27 Q51 30 56 29 L57 36 L13 46 Q10 47 10 44 L9 38 Q15 35 13 31 Q12 28 8 29Z M38 18 L39 21 M40 25 L41 28 M42 32 L43 36 M18 24 L31 21 M19 29 L28 27 M20 34 L31 31',
  },
} as const;

type Props = { section: keyof typeof icons; color: string; active: boolean };

export function RecommendationSectionIcon({ section, color, active }: Props) {
  const icon = icons[section];
  const opacity = useSharedValue(active ? 1 : 0);
  useEffect(() => {
    opacity.value = withTiming(active ? 1 : 0, { duration: 300 });
  }, [active, opacity]);
  const animatedProps = useAnimatedProps(() => ({ fillOpacity: opacity.value }));

  return <Svg accessible={false} width={37} height={37} viewBox="3 3 56 53">
    <AnimatedPath d={icon.face} fill={icon.accent} animatedProps={animatedProps} />
    <Path d={icon.outline} fill="none" stroke={color} strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
