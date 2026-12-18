import { useState } from 'react';
import { Platform, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';

const pastels = [
  '#FFE673', '#FFBD87', '#FFAFA2', '#FFB1D2', '#D4B4FF',
  '#AFBFFF', '#95D6FF', '#89E3DE', '#99E6B3', '#C7ED84',
];

// Keep the same marker when the list is reordered or reopened.
function markerColor(id: string) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return pastels[(hash >>> 0) % pastels.length];
}

type Line = { x: number; y: number; width: number; height: number };

export function PlanTitle({ id, title, dark, style }: {
  id: string; title: string; dark: boolean; style: TextStyle;
}) {
  const [lines, setLines] = useState<Line[]>([]);
  const color = markerColor(id);
  const ink = color + (dark ? '45' : '99');
  if (Platform.OS === 'web') {
    const marker = { backgroundImage: `linear-gradient(transparent 50%, ${ink} 50% 90%, transparent 90%)` };
    return <View style={{ flexShrink: 1 }}>
      <ThemedText style={style}><ThemedText style={[style, marker as TextStyle]}>{title}</ThemedText></ThemedText>
    </View>;
  }
  return <View style={{ flexShrink: 1, minWidth: 0 }}>
    {lines.map(({ x, y, width, height }, index) => (
      <Svg key={index} accessible={false} pointerEvents="none" testID="plan-title-marker"
        style={{ position: 'absolute', left: x - 3, top: y + height * 0.49 }}
        width={width + 6} height={height * 0.4} viewBox="0 0 200 10" preserveAspectRatio="none">
        <Path fill={ink} d="M0 8L3 1Q38 0 74 1T143 0.8L200 0L197 8.7Q163 10 119 9T44 9.5L2 10Z" />
        <Path fill={color} opacity={dark ? 0.08 : 0.16} d="M2 7Q58 5 102 7T198 6L196 9L3 9.5Z" />
      </Svg>
    ))}
    <ThemedText style={style} onTextLayout={({ nativeEvent }) => {
      setLines(nativeEvent.lines.filter(line => line.width > 0).map(({ x, y, width, height }) => ({ x, y, width, height })));
    }}>{title}</ThemedText>
  </View>;
}
