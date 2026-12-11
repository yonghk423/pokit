import { useState } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ThemedText } from '@shared/ui/themed-text';

const pastels = ['#D89991', '#DEA888', '#D5B677', '#B9BD86', '#95BC9A',
  '#88BAB2', '#91B9D0', '#A3A9D5', '#B8A1CE', '#D4A0B8'];

function pastelFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (Math.imul(hash, 31) + id.charCodeAt(i)) >>> 0;
  return pastels[hash % pastels.length];
}

type LabelStyle = StyleProp<TextStyle>;
type Props = {
  date: string; todayKey: string; event: { id: string; title: string; time?: string | null };
  dateStyle: LabelStyle; timeStyle: LabelStyle; titleStyle: LabelStyle;
};

function UnderlinedTitle({ title, style, color }: { title: string; style: LabelStyle; color: string }) {
  const [stroke, setStroke] = useState('');
  if (Platform.OS === 'web') {
    return <ThemedText style={[style, { textDecorationLine: 'underline', textDecorationColor: color }]}>{title}</ThemedText>;
  }
  return <View style={styles.title}>
    <ThemedText style={style} onTextLayout={({ nativeEvent }) => {
      setStroke(nativeEvent.lines.filter(line => line.width > 0).map(line => {
        const { x, width } = line;
        const y = line.y + line.height - 1.8;
        return `M${x + 0.5} ${y} Q${x + width * 0.42} ${y + 1.5} ${x + width - 0.5} ${y - 0.2}`;
      }).join(' '));
    }}>{title}</ThemedText>
    {stroke !== '' && <Svg accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%">
      <Path d={stroke} fill="none" stroke={color} strokeWidth={1.3} strokeLinecap="round" />
    </Svg>}
  </View>;
}

export function AgendaEventFields({ date, todayKey, event, dateStyle, timeStyle, titleStyle }: Props) {
  const mark = date === todayKey ? pastelFor(event.id) : undefined;
  const label = Number(date.slice(5, 7)) + '/' + Number(date.slice(8));
  return <>
    {mark ? <View style={{ minWidth: StyleSheet.flatten(dateStyle)?.minWidth }}>
      <View style={styles.dateLabel}>
        <ThemedText style={[dateStyle, { minWidth: 0 }]}>{label}</ThemedText>
        <View pointerEvents="none" style={styles.dateRing}>
          <Svg accessible={false} pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%"
            viewBox="0 0 50 28" preserveAspectRatio="none">
            <Path d="M31 2.4C19 .3 4 5 2.1 13.6C.4 21.6 11.6 26.8 25.2 25.6C39.9 25 49 20.2 48 12.6C47.2 6.4 39.2 2.1 29.5 2.1"
              fill="none" stroke={mark} strokeWidth={1.3} strokeLinecap="round" />
          </Svg>
        </View>
      </View>
    </View> : <ThemedText style={dateStyle}>{label}</ThemedText>}
    {!!event.time && <ThemedText style={timeStyle}>{event.time}</ThemedText>}
    {mark ? <UnderlinedTitle title={event.title} style={titleStyle} color={mark} />
      : <ThemedText style={titleStyle}>{event.title}</ThemedText>}
  </>;
}

const styles = StyleSheet.create({
  dateLabel: { alignSelf: 'flex-start' },
  dateRing: { position: 'absolute', left: -5, right: -5, top: -1, bottom: -1 },
  title: { flexShrink: 1, minWidth: 0 },
});
