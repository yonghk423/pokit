import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { POSTER_COLLECTION_THEMES } from '../model/posterCollectionThemes';

export type PosterDateStyle = Pick<typeof POSTER_COLLECTION_THEMES[number], 'accent' | 'mark' | 'markFill'>;

export function PosterCalendarDateMark({ appearance, size, top }: { appearance: PosterDateStyle; size: number; top: number }) {
  return <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', zIndex: 1, top }}>
    <Svg testID="poster-calendar-selected-date" width={size * 2} height={size * 1.6} viewBox="0 0 32 28">
      <Path d={appearance.mark} stroke={appearance.accent} strokeWidth={1.15} strokeLinecap="round" strokeLinejoin="round" fill={appearance.markFill} />
    </Svg>
  </View>;
}
