import { useId, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { useTranslation } from '@shared/lib/i18n';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker';
import { SURFACE_TEXTURE_SOURCES } from '@shared/ui/surface-texture/textureCache';
import { HanddrawnFrame } from '@shared/ui/handdrawn-frame';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { HeroPolaroidDatePicker } from './HeroPolaroidDatePicker';
import { CalendarEventTimeWheel } from './CalendarEventTimeWheel';
import { ImportantEventStar } from './EventStar';
import { CalendarEventReveal } from './CalendarEventReveal';

import { createCanvasEventId } from '../model/heroCanvasEvents';

type Props = {
  date: string;
  initial?: { id: string; title: string; time?: string; important?: boolean };
  allowImportant?: boolean;
  colors: { paper: string; ink: string; rule: string };
  onCancel: () => void;
  onSave: (date: string, event: { title: string; time?: string; important?: boolean }, eventId: string) => void;
};

function PenFrame({ ink, paper }: { ink: string; paper?: string }) {
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '') + '-paper';
  const outline = 'M2 2.5 Q108 0.5 209 2.5 Q313 3.5 418 2 L418.5 72 L417.5 142 Q312 141 211 143 Q106 142 2 143 L2.5 71Z';
  return <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
    {paper && <Svg width="100%" height="100%" viewBox="0 0 420 145" preserveAspectRatio="none">
        <Defs><ClipPath id={clipId}><Path d={outline} /></ClipPath></Defs>
        <Path d={outline} fill={paper} />
        <SvgImage href={SURFACE_TEXTURE_SOURCES.paper} width={420} height={145} preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${clipId})`} opacity={0.32} />
    </Svg>}
    <HanddrawnFrame color={ink} />
  </View>;
}

export function CalendarEventEditor({ date, initial, allowImportant = false, colors, onCancel, onSave }: Props) {
  const { locale, t } = useTranslation();
  const [eventId] = useState(() => initial?.id ?? createCanvasEventId());
  const [selectedDate, setSelectedDate] = useState(date);
  const [title, setTitle] = useState(initial?.title ?? '');
  const canSave = title.trim().length > 0;
  const saveStyle = useAnimatedStyle(() => ({
    opacity: withTiming(canSave ? 1 : 0.45, { duration: 200, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System }),
  }), [canSave]);
  const [time, setTime] = useState(initial?.time);
  const [important, setImportant] = useState(initial?.important === true);
  const [choosingDate, setChoosingDate] = useState(false);
  const [choosingTime, setChoosingTime] = useState(false);
  const saved = useRef(false);
  const text = { color: colors.ink };
  const dateLabel = parseLocalDateKeyToDate(selectedDate)?.toLocaleDateString(locale, {
    month: 'short', day: 'numeric', weekday: 'short',
    ...(selectedDate.slice(0, 4) !== date.slice(0, 4) ? { year: 'numeric' } : {}),
  });
  const heading = t(initial ? 'canvas.event.edit' : 'canvas.event.add');
  const save = () => {
    const trimmed = title.trim();
    if (!trimmed || saved.current) return;
    saved.current = true;
    Keyboard.dismiss();
    onSave(selectedDate, { title: trimmed, time, ...(allowImportant && (important || initial?.important) ? { important } : {}) }, eventId);
  };

  return <View testID="calendar-event-editor" style={styles.card}>
    <PenFrame ink={colors.ink} paper={colors.paper} />
    <View style={styles.row}>
      <ThemedText accessibilityRole="header" style={[styles.heading, text]}>{heading}</ThemedText>
      {!initial && <Pressable testID="calendar-event-date" accessibilityRole="button" accessibilityLabel={t('polaroid.editor.choose_date') + ', ' + dateLabel}
        onPress={() => { Keyboard.dismiss(); setChoosingDate(true); }} style={styles.pill}>
        <PenFrame ink={colors.ink} />
        <ThemedText style={[styles.label, text]}>{dateLabel} ⌄</ThemedText>
      </Pressable>}
    </View>
    <ThemedTextInput testID="calendar-event-title" accessibilityLabel={t('canvas.event.title')} placeholder={t('canvas.event.titlePlaceholder')}
      value={title} onChangeText={setTitle} multiline returnKeyType="done" submitBehavior="submit" onSubmitEditing={save} placeholderTextColor={colors.ink + '99'} style={[styles.input, text]} />
    <Svg accessible={false} width="100%" height={3} viewBox="0 0 400 3" preserveAspectRatio="none">
      <Path d="M0 1.3 Q108 0.5 206 1.7 T400 1" fill="none" stroke={colors.ink} strokeOpacity={0.28}
        strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
    </Svg>
    <CalendarEventReveal open={choosingTime}>{Platform.OS === 'web'
      ? <NativeHhmmWheelPicker valueHhmm={time ?? '09:00'} onChangeHhmm={setTime}
        ink={colors.ink} textColor={colors.ink} surface={colors.paper} accessibilityLabelPrefix={t('canvas.event.addTime')} />
      : <CalendarEventTimeWheel value={time ?? '09:00'} onChange={setTime} />}
    </CalendarEventReveal>
    <View style={[styles.row, styles.footer]}>
      <View style={styles.eventOptions}>
        {allowImportant && <ImportantEventStar testID="calendar-event-important" eventId={eventId} active={important} ink={colors.ink}
          onPress={() => setImportant(value => !value)} />}
        <Pressable testID="calendar-event-time" accessibilityRole="button" accessibilityState={{ expanded: choosingTime }}
          onPress={() => { tapHaptic(); Keyboard.dismiss(); setTime(value => value ?? '09:00'); setChoosingTime(value => !value); }}
          style={styles.footerButton}>
          <PenFrame ink={colors.ink} />
          <ThemedText style={[styles.footerLabel, text]}>{time ?? t('canvas.event.addTime')}</ThemedText>
        </Pressable>
        {time && <Pressable accessibilityRole="button" accessibilityLabel={t('canvas.event.removeTime')}
          onPress={() => { setTime(undefined); setChoosingTime(false); }} style={styles.removeTime}>
          <ThemedText style={[styles.removeTimeLabel, text]}>×</ThemedText>
        </Pressable>}
      </View>
      <View style={styles.footerActions}>
        <Pressable testID="calendar-event-cancel" accessibilityRole="button" onPress={() => { tapHaptic(); Keyboard.dismiss(); onCancel(); }}
          style={styles.footerButton}>
          <PenFrame ink={colors.ink} />
          <ThemedText style={[styles.footerLabel, text]}>{t('common.cancel')}</ThemedText>
        </Pressable>
        <Animated.View style={saveStyle}>
          <Pressable testID="calendar-event-save" accessibilityRole="button" disabled={!canSave} onPress={save}
            style={styles.footerButton}>
            <PenFrame ink={colors.ink} />
            <ThemedText style={[styles.footerLabel, text]}>{t('common.save')}</ThemedText>
          </Pressable>
        </Animated.View>
      </View>
    </View>
    <HeroPolaroidDatePicker visible={choosingDate} date={selectedDate} showDate title={t('polaroid.editor.choose_date')}
      onClose={() => setChoosingDate(false)} onSelect={value => {
        const next = parseLocalDateKeyToDate(value.replace(/\.\s*/g, '-'));
        if (next) setSelectedDate(getLocalDateKey(next));
        setChoosingDate(false);
      }} />
  </View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: 4, paddingHorizontal: 14, paddingVertical: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  heading: { flexShrink: 1, fontSize: 16, lineHeight: 24 },
  label: { fontSize: 13, lineHeight: 19 },
  pill: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  removeTime: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeTimeLabel: { fontSize: 26, lineHeight: 32 },
  footer: { gap: 8, marginTop: 6 },
  eventOptions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  footerActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginLeft: 'auto' },
  footerButton: { minWidth: 68, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8,
    alignItems: 'center', justifyContent: 'center' },
  footerLabel: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  input: { minHeight: 44, fontSize: 16, lineHeight: 24, paddingVertical: 8 },
});
