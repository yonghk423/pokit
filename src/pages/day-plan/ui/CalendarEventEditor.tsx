import { useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { useTranslation } from '@shared/lib/i18n';
import { scaleTypeSize, useAppFontSizeScale } from '@shared/lib/ui-font';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker';
import { EditorPaperFrame, editorPaper } from '@shared/ui/editor-paper';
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

const maxLines = 5;

export function CalendarEventEditor({ date, initial, allowImportant = false, colors, onCancel, onSave }: Props) {
  const { locale, t } = useTranslation();
  const { fontScale } = useWindowDimensions();
  const appScale = useAppFontSizeScale();
  const lineHeight = Math.ceil(scaleTypeSize(27, appScale) * fontScale);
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
    <EditorPaperFrame ink={colors.ink} paper={colors.paper} card />
    <View style={styles.header}>
      <ThemedText accessibilityRole="header" style={[styles.heading, text]}>{heading}</ThemedText>
      {!initial && <Pressable testID="calendar-event-date" accessibilityRole="button" accessibilityLabel={t('polaroid.editor.choose_date') + ', ' + dateLabel}
        onPress={() => { Keyboard.dismiss(); setChoosingDate(true); }} style={styles.pill}>
        <EditorPaperFrame ink={colors.ink} />
        <ThemedText style={[styles.label, text]}>{dateLabel} ⌄</ThemedText>
      </Pressable>}
      {allowImportant && <ImportantEventStar testID="calendar-event-important" eventId={eventId} active={important} ink={colors.ink}
        onPress={() => setImportant(value => !value)} />}
    </View>
    <View style={styles.writingArea}>
      <View pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill}>
        {Array.from({ length: maxLines }, (_, index) => (
          <View key={index} style={{ height: lineHeight, justifyContent: 'flex-end' }}>
            <Svg accessible={false} width="100%" height={3} viewBox="0 0 400 3" preserveAspectRatio="none">
              <Path d="M0 1.3 Q108 0.5 206 1.7 T400 1" fill="none" stroke={colors.ink} strokeOpacity={0.24}
                strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
            </Svg>
          </View>
        ))}
      </View>
      <ThemedTextInput testID="calendar-event-title" accessibilityLabel={t('canvas.event.title')} placeholder={t('canvas.event.titlePlaceholder')}
        value={title} onChangeText={setTitle} multiline submitBehavior="newline" textAlignVertical="top"
        allowFontScaling={false} typographyScale={1} placeholderTextColor={colors.ink + '99'}
        style={[styles.input, text, { fontSize: Math.round(scaleTypeSize(15, appScale) * fontScale),
          lineHeight, minHeight: lineHeight * 2, maxHeight: lineHeight * maxLines }]} />
    </View>
    <CalendarEventReveal open={choosingTime}>{Platform.OS === 'web'
      ? <NativeHhmmWheelPicker valueHhmm={time ?? '09:00'} onChangeHhmm={setTime}
        ink={colors.ink} textColor={colors.ink} surface={colors.paper} accessibilityLabelPrefix={t('canvas.event.addTime')} />
      : <CalendarEventTimeWheel value={time ?? '09:00'} onChange={setTime} />}
    </CalendarEventReveal>
    <View style={[styles.row, styles.footer]}>
      <View style={styles.eventOptions}>
        <Pressable testID="calendar-event-time" accessibilityRole="button" accessibilityState={{ expanded: choosingTime }}
          onPress={() => { tapHaptic(); Keyboard.dismiss(); setTime(value => value ?? '09:00'); setChoosingTime(value => !value); }}
          style={editorPaper.footerButton}>
          <EditorPaperFrame ink={colors.ink} />
          <Svg accessible={false} width={17} height={17} viewBox="0 0 24 24">
            <Path d="M12 2.5 C25 2 24.5 22 12 21.5 C-1 22 -1 3 12 2.5 Z M12 6.5 L12 12 L16 14"
              fill="none" stroke={colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
          <ThemedText style={[editorPaper.footerLabel, text]}>{time ?? t('canvas.event.addTime')}</ThemedText>
        </Pressable>
        {time && <Pressable accessibilityRole="button" accessibilityLabel={t('canvas.event.removeTime')}
          onPress={() => { setTime(undefined); setChoosingTime(false); }} style={styles.removeTime}>
          <ThemedText style={[styles.removeTimeLabel, text]}>×</ThemedText>
        </Pressable>}
      </View>
      <View style={editorPaper.footerActions}>
        <Pressable testID="calendar-event-cancel" accessibilityRole="button" onPress={() => { tapHaptic(); Keyboard.dismiss(); onCancel(); }}
          style={editorPaper.footerButton}>
          <EditorPaperFrame ink={colors.ink} />
          <ThemedText style={[editorPaper.footerLabel, text]}>{t('common.cancel')}</ThemedText>
        </Pressable>
        <Animated.View style={saveStyle}>
          <Pressable testID="calendar-event-save" accessibilityRole="button" disabled={!canSave} onPress={save}
            style={editorPaper.footerButton}>
            <EditorPaperFrame ink="#29483E" paper="#D2EDDF" />
            <ThemedText style={[editorPaper.footerLabel, editorPaper.saveLabel]}>{t('common.save')}</ThemedText>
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
  card: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 16, margin: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  heading: { flex: 1, fontSize: 17, lineHeight: 24 },
  label: { fontSize: 13, lineHeight: 19 },
  pill: { flexShrink: 1, minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 },
  removeTime: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeTimeLabel: { fontSize: 26, lineHeight: 32 },
  footer: { gap: 8, marginTop: 14 },
  eventOptions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
  writingArea: { marginTop: 6, overflow: 'hidden' },
  input: { padding: 0, includeFontPadding: false },
});
