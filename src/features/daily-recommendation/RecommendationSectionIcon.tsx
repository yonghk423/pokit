import { useEffect } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import Animated, { useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';

const AnimatedFill = Animated.createAnimatedComponent(G);
const footsteps = 'M16 28C11 26 10 19 11 14Q13 7 18 9C23 11 24 19 23 24L22 28Z M16 32L22 32Q23 39 19 38Q16 38 16 32Z M31 34C29 28 32 20 37 18Q43 16 42 24Q41 30 37 35Z M30 38L36 39Q34 46 30 44Q28 43 30 38Z';

const icons = {
  plans: {
    accent: '#E99683',
    face: 'M10 36 Q34 33 52 27 L52 34 Q32 42 12 44Z',
    outline: 'M9 29 Q23 24 43 19 L52 27 Q33 34 10 36Z M10 36 L12 44 Q32 42 52 34 L52 27 M13 39 Q25 38 35 34 T49 30 M6 47 Q27 49 55 37 M30 24 Q27 16 34 16 Q40 17 36 22 Q34 25 30 24Z M33 16 Q32 11 38 9',
  },
  outing: {
    accent: '#82A1BB',
    face: footsteps,
    outline: footsteps,
  },
  writing: {
    accent: '#E6BD64',
    face: 'M17 29 L36 12 L43 20 L24 37Z',
    outline: 'M13 39 L17 29 L39 9 Q41 7 44 10 L47 13 Q48 15 46 17 L24 37Z M17 29 L24 37 M36 12 L43 20 M19 31 L38 14 M13 39 L16 34 M8 46 Q17 46 25 41 Q31 39 29 43 Q27 46 36 43 T51 42',
  },
  reading: {
    accent: '#E8BAA5',
    face: 'M8 32 L12 30 L34 34 L32 44 L9 40 Q5 39 8 32Z',
    outline: 'M8 32 L29 23 L55 27 L34 36Z M8 32 Q5 35 7 40 L32 45 L56 35 Q53 31 55 27 M34 36 Q31 40 32 45 M11 21 L34 12 L53 15 L32 25Z M11 21 Q9 25 11 30 L32 34 L53 25 L53 15 M32 25 L32 34 M14 24 L14 27',
  },
  netflix: {
    accent: '#242424',
    face: 'M7 23 L52 23 L52 44 Q52 47 48 47 L11 47 Q7 47 7 43Z',
    hinge: 'M5 16 L49 6 L51 13 L7 23Z',
    stripes: 'M5 16 L17 13.27 L14 21.41 L7 23Z M28 10.77 L39 8.27 L36 16.41 L25 18.91Z',
    outline: 'M7 23 L52 23 L52 44 Q52 47 48 47 L11 47 Q7 47 7 43Z M7 23 L5 16 L49 6 L51 13Z M17 13.27 L14 21.41 M28 10.77 L25 18.91 M39 8.27 L36 16.41',
  },
  music: {
    accent: '#FF0033',
    face: 'M38 29 A8 8 0 1 1 22 29 A8 8 0 0 1 38 29Z',
    outline: 'M52 29 C52 42 41 51 29 51 C16 50 8 40 8 28 C8 16 18 7 30 7 C43 7 52 16 52 29Z M15 28 Q16 17 26 14 M45 30 Q43 41 33 44 M38 29 A8 8 0 1 1 22 29 A8 8 0 0 1 38 29Z M29 29h2',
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
  const animatedProps = useAnimatedProps(() => ({ opacity: opacity.value }));

  return <Svg accessible={false} width={37} height={37} viewBox="3 3 56 53">
    <AnimatedFill animatedProps={animatedProps}>
      {section === 'reading' ? <>
        <Path d="M8 32 L29 23 L55 27 Q53 31 56 35 L32 45 L7 40 Q5 36 8 32Z" fill="#FAF2DF" />
        <Path d={icon.face} fill={icon.accent} />
        <Path d="M11 21 L34 12 L53 15 L53 25 L32 34 L11 30 Q9 25 11 21Z" fill="#FFF6DE" />
        <Path d="M11 21 L34 12 L53 15 L32 25Z" fill="#EBDDAB" />
      </> : <Path d={icon.face} fill={icon.accent} />}
      {section === 'netflix' && <>
        <Path d={icons.netflix.hinge} fill="#FFFFFF" />
        <Path d={icons.netflix.stripes} fill={icons.netflix.accent} />
      </>}
    </AnimatedFill>
    <Path d={icon.outline} fill="none" stroke={color} strokeWidth={1.45} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
