import { View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { contrastingForeground } from '@shared/lib/colorMath';
import { useCurrentPlanWeek } from './planSources';

const glass = 'M11.4 27.3C11.4 24.1 6.5 22.1 6.6 15.8C6.7 10.8 10.7 6.8 16.1 6.8C21.6 6.8 25.6 11 25.4 16.1C25.3 22.4 20.6 24.3 20.5 27.3Z';
const filament = 'M14.4 27.1Q14.2 23.8 14.6 20.1C14.9 16.6 11.7 16.1 11.7 18.3C11.7 20.1 14.2 20.2 16 20.2C17.9 20.2 20.2 20.1 20.2 18.2C20.2 16.1 17 16.6 17.4 20.1L17.7 27.1';
const socket = 'M11.4 27.4Q10.9 28.6 11.7 29.9Q11.1 31.3 12.3 32.1C12.8 35.2 19.1 35.1 19.6 32.1Q20.7 31.5 20.2 30Q21 28.8 20.5 27.4ZM11.7 29.9L20.2 30M12.3 32.1L19.6 32.1';

export function AssistantMark({ badge = false, showBackground = true, color = '#000000', outlineColor }: {
  badge?: boolean;
  showBackground?: boolean;
  color?: string;
  outlineColor?: string;
}) {
  const { agenda } = useCurrentPlanWeek();
  const lit = agenda.length > 0;
  const size = badge ? 29 : 26;
  // A light calendar ink needs a dark filament against the yellow glass.
  const innerInk = lit ? contrastingForeground(color, color, '#302417') : color;
  return (
    <View style={badge && showBackground ? { paddingHorizontal: 7, borderRadius: 15, backgroundColor: 'rgba(232, 226, 216, 0.12)' } : undefined}>
      <Svg width={size} height={size} viewBox="0 2.6 32 36" accessible={false}>
        <G fill="none" strokeLinecap="round" strokeLinejoin="round">
          {outlineColor && (
            <G stroke={outlineColor} strokeWidth={3.2}>
              <Path d={glass} />
              <Path d={socket} />
              {!lit && <Path d={filament} />}
            </G>
          )}
          <Path d={glass} stroke={color} strokeWidth={1.55} fill={lit ? '#FFE394' : 'none'} />
          <Path d={filament} stroke={innerInk} strokeWidth={1.35} />
          <Path d={socket} stroke={color} strokeWidth={1.5} />
        </G>
      </Svg>
    </View>
  );
}
