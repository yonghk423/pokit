import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';

const bubble = 'M17 7 C12 4 3 6 2 13 Q1 17 5 20 L4 24 L10 21 Q22 23 22 14 Q22 11 20 10';
const smile = 'M9 16 Q12 19 15 16';
const sparkle = 'M21 0 Q21 5 26 6 Q21 7 21 12 Q20 7 16 6 Q20 5 21 0Z';
const lettering = 'M2 15Q4.5 8 7 3Q9.8 8 12 15M4 10.5l6.4-.1M15 3.1l5.5-.1m-2.7.2.1 11.7M15 15l5.8-.1';

export function AssistantMark({ badge = false, showBackground = true, color = '#000000', outlineColor }: {
  badge?: boolean;
  showBackground?: boolean;
  color?: string;
  outlineColor?: string;
}) {
  const ink = color;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: badge ? 5 : 3, paddingHorizontal: badge ? 7 : 0,
    borderRadius: 14, backgroundColor: badge && showBackground ? 'rgba(232, 226, 216, 0.12)' : 'transparent' }}>
    <Svg width={badge ? 24 : 19} height={badge ? 24 : 19} viewBox={outlineColor ? '-1 -1 28 28' : '0 0 26 26'} accessible={false}>
      {outlineColor && <G stroke={outlineColor} strokeLinecap="round" strokeLinejoin="round">
        <Path d={bubble} fill="none" strokeWidth={3.6} />
        <Path d={smile} fill="none" strokeWidth={3.3} />
        <Circle cx={8} cy={13} r={2} fill={outlineColor} stroke="none" />
        <Circle cx={15} cy={13} r={2} fill={outlineColor} stroke="none" />
        <Path d={sparkle} fill={outlineColor} strokeWidth={2} />
      </G>}
      <Path d={bubble} fill="none" stroke={ink} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={8} cy={13} r={1} fill={ink} /><Circle cx={15} cy={13} r={1} fill={ink} />
      <Path d={smile} fill="none" stroke={ink} strokeWidth={1.3} strokeLinecap="round" />
      <Path d={sparkle} fill={ink} />
    </Svg>
    {outlineColor ? <Svg width={17} height={14} viewBox="0 0 23 18" accessible={false}>
      <G fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Path d={lettering} stroke={outlineColor} strokeWidth={3.6} />
        <Path d={lettering} stroke={ink} strokeWidth={1.7} />
      </G>
    </Svg> : <ThemedText style={{ color: ink, fontSize: badge ? 17 : 13, lineHeight: badge ? 22 : 18 }}>{badge ? 'with AI' : 'AI'}</ThemedText>}
  </View>;
}
