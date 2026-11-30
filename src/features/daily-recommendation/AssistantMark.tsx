import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';

export function AssistantMark({ badge = false, color = '#000000' }: { badge?: boolean; color?: string }) {
  const ink = color;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: badge ? 4 : 3, paddingHorizontal: badge ? 7 : 0,
    borderRadius: 14, backgroundColor: badge ? 'rgba(232, 226, 216, 0.12)' : 'transparent' }}>
    <Svg width={badge ? 18 : 19} height={badge ? 18 : 19} viewBox="0 0 26 26">
      <Path d="M17 7 C12 4 3 6 2 13 Q1 17 5 20 L4 24 L10 21 Q22 23 22 14 Q22 11 20 10" fill="none" stroke={ink} strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={8} cy={13} r={1} fill={ink} /><Circle cx={15} cy={13} r={1} fill={ink} />
      <Path d="M9 16 Q12 19 15 16" fill="none" stroke={ink} strokeWidth={1.3} strokeLinecap="round" />
      <Path d="M21 0 Q21 5 26 6 Q21 7 21 12 Q20 7 16 6 Q20 5 21 0Z" fill={ink} />
    </Svg>
    <ThemedText style={{ color: ink, fontSize: 13, ...(!badge && { lineHeight: 18 }) }}>AI</ThemedText>
  </View>;
}
