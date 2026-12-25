import { useState, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useTranslation } from '@shared/lib/i18n';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { parseHHmmToMinutes } from '@shared/lib/time/parseHhmmToMinutes';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';

const hours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const pad = (value: number) => String(value).padStart(2, '0');
const minutes = Array.from({ length: 60 }, (_, index) => pad(index));

function TimeColumn({ label, values, selected, onSelect, rowHeight, ink, selectedInk, wrap = false }: {
  label: string;
  values: string[];
  selected: number;
  onSelect: (index: number) => void;
  rowHeight: number;
  ink: string;
  selectedInk: string;
  wrap?: boolean;
}) {
  const scroll = useRef<ScrollView>(null);
  const lastIndex = useRef(selected);
  const middle = wrap ? values.length : 0;
  const rows = wrap ? [...values, ...values, ...values] : values;
  const [initialOffset] = useState({ x: 0, y: (middle + selected) * rowHeight });
  const moveTo = (index: number) => {
    if (index === lastIndex.current) return;
    lastIndex.current = index;
    onSelect(index);
  };
  const select = (index: number) => {
    scroll.current?.scrollTo({ y: (middle + index) * rowHeight, animated: false });
    moveTo(index);
  };
  return <View style={styles.column} accessible accessibilityRole="adjustable" accessibilityLabel={label}
    accessibilityValue={{ text: values[selected] }} accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={({ nativeEvent }) => {
      const next = selected + (nativeEvent.actionName === 'increment' ? 1 : -1);
      if (wrap) select((next + values.length) % values.length);
      else if (next >= 0 && next < values.length) select(next);
    }}>
    <ScrollView ref={scroll} style={{ height: rowHeight * 5 }} contentOffset={initialOffset}
      contentContainerStyle={{ paddingVertical: rowHeight * 2 }}
      showsVerticalScrollIndicator={false} snapToInterval={rowHeight} decelerationRate="fast"
      bounces={false} overScrollMode="never" nestedScrollEnabled contentInsetAdjustmentBehavior="never"
      importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      scrollEventThrottle={16} onScroll={({ nativeEvent }) => {
        const index = Math.round(nativeEvent.contentOffset.y / rowHeight);
        if (index >= 0 && index < rows.length) moveTo(index % values.length);
      }} onMomentumScrollEnd={({ nativeEvent }) => {
        const index = Math.round(nativeEvent.contentOffset.y / rowHeight);
        if (wrap && (index < middle || index >= middle + values.length)) select(index % values.length);
      }}>
      {rows.map((value, index) => <Pressable key={index} accessible={false}
        onPress={() => select(index % values.length)} style={[styles.item, { height: rowHeight }]}>
        <Text style={[styles.digit, {
          color: index % values.length === selected ? selectedInk : ink,
          fontWeight: index % values.length === selected ? '600' : '400',
        }]}>{value}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}

export function CalendarEventTimeWheel({ value, onChange }: { value: string; onChange: (time: string) => void }) {
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const rowHeight = Math.ceil(36 * Math.max(1, useWindowDimensions().fontScale));
  const total = (parseHHmmToMinutes(value) ?? 9 * 60) % 1440;
  const hour = Math.floor(total / 60);
  const current = useRef({ hour, minute: total % 60 });
  const update = (parts: Partial<typeof current.current>) => {
    current.current = { ...current.current, ...parts };
    onChange(pad(current.current.hour) + ':' + pad(current.current.minute));
  };
  const palette = dark
    ? { ink: '#B5C0B5', selectedInk: '#DCE6DD', background: '#292E28', highlight: '#34483F', frame: '#8B998C' }
    : { ink: '#656B61', selectedInk: '#394239', background: '#FAF8F2', highlight: '#DCE8DF', frame: '#90A899' };
  return <View key={rowHeight} testID="calendar-event-time-wheel" style={[styles.wheel, { backgroundColor: palette.background }]}>
    <HanddrawnFrame color={palette.frame} />
    <View pointerEvents="none" style={[styles.highlight, {
      top: styles.wheel.paddingVertical + rowHeight * 2, height: rowHeight, backgroundColor: palette.highlight,
    }]}>
      <HanddrawnFrame color={palette.frame} />
    </View>
    <TimeColumn label={t('canvas.event.addTime')} values={[t('common.am'), t('common.pm')]}
      selected={Math.floor(hour / 12)} rowHeight={rowHeight} ink={palette.ink} selectedInk={palette.selectedInk}
      onSelect={period => update({ hour: current.current.hour % 12 + period * 12 })} />
    <TimeColumn label={t('common.hour')} values={hours} selected={(hour + 11) % 12}
      rowHeight={rowHeight} ink={palette.ink} selectedInk={palette.selectedInk} wrap
      onSelect={index => update({ hour: Math.floor(current.current.hour / 12) * 12 + (index + 1) % 12 })} />
    <TimeColumn label={t('common.minute')} values={minutes} selected={total % 60}
      rowHeight={rowHeight} ink={palette.ink} selectedInk={palette.selectedInk} wrap
      onSelect={minute => update({ minute })} />
  </View>;
}

const styles = StyleSheet.create({
  wheel: { flexDirection: 'row', marginVertical: 8, paddingVertical: 10, paddingHorizontal: 23, alignItems: 'center' },
  highlight: { position: 'absolute', left: 12, right: 12 },
  column: { flex: 1, minWidth: 0 },
  item: { alignItems: 'center', justifyContent: 'center' },
  digit: { fontSize: 22, fontVariant: ['tabular-nums'] },
});
