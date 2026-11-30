import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { useTranslation } from '@shared/lib/i18n';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker';
import { PaperGrain } from '@shared/ui/paper-grain';
import { ThemedText } from '@shared/ui/themed-text';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { HeroPolaroidDatePicker } from './HeroPolaroidDatePicker';

type Props = {
  date: string;
  initial?: { title: string; time?: string };
  colors: { paper: string; ink: string; rule: string };
  onCancel: () => void;
  onSave: (date: string, event: { title: string; time?: string }) => void;
  onLayout?: () => void;
};

export function CalendarEventEditor({ date, initial, colors, onCancel, onSave, onLayout }: Props) {
  const { locale, t } = useTranslation();
  const [selectedDate, setSelectedDate] = useState(date);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [time, setTime] = useState(initial?.time);
  const [choosingDate, setChoosingDate] = useState(false);
  const [choosingTime, setChoosingTime] = useState(false);
  const saved = useRef(false);
  const text = { color: colors.ink };
  const border = { borderColor: colors.rule };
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
    onSave(selectedDate, { title: trimmed, time });
  };

  return <View testID="calendar-event-editor" onLayout={onLayout} style={[styles.card, { backgroundColor: colors.paper }, border]}>
    <PaperGrain />
    <View style={styles.row}>
      <ThemedText accessibilityRole="header" style={[styles.heading, text]}>{heading}</ThemedText>
      {!initial && <Pressable testID="calendar-event-date" accessibilityRole="button" accessibilityLabel={t('polaroid.editor.choose_date') + ', ' + dateLabel}
        onPress={() => { Keyboard.dismiss(); setChoosingDate(true); }} style={[styles.pill, border]}>
        <ThemedText style={[styles.label, text]}>{dateLabel} ⌄</ThemedText>
      </Pressable>}
    </View>
    <ThemedTextInput testID="calendar-event-title" accessibilityLabel={t('canvas.event.title')} placeholder={t('canvas.event.title')}
      value={title} onChangeText={setTitle} multiline returnKeyType="done" submitBehavior="submit" onSubmitEditing={save} placeholderTextColor={colors.ink + '99'} style={[styles.input, text, border]} />
    {choosingTime && <NativeHhmmWheelPicker valueHhmm={time ?? '09:00'} onChangeHhmm={setTime}
      ink={colors.ink} textColor={colors.ink} surface={colors.paper} accessibilityLabelPrefix={t('canvas.event.addTime')} />}
    <View style={styles.row}>
      <View style={styles.row}>
        <Pressable testID="calendar-event-time" accessibilityRole="button" accessibilityState={{ expanded: choosingTime }}
          onPress={() => { Keyboard.dismiss(); setTime(value => value ?? '09:00'); setChoosingTime(value => !value); }} style={styles.button}>
          <ThemedText style={[styles.label, text]}>{time ?? t('canvas.event.addTime')}</ThemedText>
        </Pressable>
        {time && <Pressable accessibilityRole="button" accessibilityLabel={t('canvas.event.removeTime')}
          onPress={() => { setTime(undefined); setChoosingTime(false); }} style={styles.button}><ThemedText style={text}>×</ThemedText></Pressable>}
      </View>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); onCancel(); }} style={styles.button}>
          <ThemedText style={[styles.label, text]}>{t('common.cancel')}</ThemedText>
        </Pressable>
        <Pressable testID="calendar-event-save" accessibilityRole="button" disabled={!title.trim()} onPress={save}
          style={[styles.pill, border, !title.trim() && styles.disabled]}>
          <ThemedText style={[styles.label, text]}>{t('common.save')}</ThemedText>
        </Pressable>
      </View>
    </View>
    {choosingDate && <HeroPolaroidDatePicker date={selectedDate} showDate title={t('polaroid.editor.choose_date')}
      onClose={() => setChoosingDate(false)} onSelect={value => {
        const next = parseLocalDateKeyToDate(value.replace(/\.\s*/g, '-'));
        if (next) setSelectedDate(getLocalDateKey(next));
        setChoosingDate(false);
      }} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 8, overflow: 'hidden' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 8 },
  heading: { flexShrink: 1, fontSize: 16, lineHeight: 24 },
  label: { fontSize: 13, lineHeight: 19 },
  pill: { minHeight: 44, justifyContent: 'center', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  button: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 3 },
  input: { minHeight: 44, fontSize: 16, lineHeight: 24, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 8 },
  disabled: { opacity: .45 },
});
