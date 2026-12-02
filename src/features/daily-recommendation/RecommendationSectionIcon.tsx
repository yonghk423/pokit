import Svg, { Path } from 'react-native-svg';

// Each outline shares the rounded, slightly irregular pen strokes of AssistantMark.
const outlines = {
  exhibitions: 'M5 13 Q5 10 8 10 L34 9 Q37 9 37 12 L37 16 Q32 17 32 21 Q32 25 37 26 L37 30 Q37 33 34 33 L8 34 Q5 34 5 31 L5 27 Q10 26 10 22 Q10 18 5 17 Z M23 14 L23 17 M23 21 L23 24 M23 28 L23 30 M15 18 L19 18 M15 23 L19 23 M15 28 L18 28',
  plans: 'M4 19 C8 16 17 13 26 11 C30 12 33 16 35 19 C26 22 14 23 5 22 Z M5 22 L7 32 C17 33 29 31 35 28 L35 19 M7 26 C11 29 12 23 16 26 C20 28 21 23 25 25 C28 26 31 22 34 23 M2 34 C11 38 31 35 39 30 M22 13 A3 3 0 1 1 16 13 A3 3 0 1 1 22 13 M19 10 Q19 6 24 4',
  outing: 'M3 12 L14 7 L26 12 L36 8 L39 30 L28 35 L15 30 L4 35 Z M14 8 L15 16 M16 25 L16 30 M26 13 L27 19 M8 25 Q14 18 19 21 M21 23 Q27 27 29 22 M32 15 Q32 19 35 19 Q32 20 32 23 Q31 20 28 20 Q31 19 32 15Z',
  writing: 'M6 29 L9 21 L25 5 Q28 2 32 8 Q31 11 15 27 L6 30 Z M10 21 Q14 23 15 26 M22 9 L28 14 M5 34 C12 34 19 29 22 31 C25 34 18 35 21 36 C24 38 31 32 37 34',
  reading: 'M3 9 Q12 6 20 12 Q28 6 37 8 L38 29 Q28 27 21 33 Q12 27 3 31 Z M20 12 L21 32 M7 34 Q16 32 21 36 Q30 31 39 32 M28 9 L28 18 L31 15 L33 17 L33 8',
} as const;

export function RecommendationSectionIcon({ section, color }: { section: keyof typeof outlines; color: string }) {
  return <Svg accessible={false} width={37} height={37} viewBox="0 0 42 42">
    <Path d={outlines[section]} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
