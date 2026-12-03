import { EventStar } from './EventStar';
import { ThemedText } from '@shared/ui/themed-text';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppModal } from '@shared/ui/app-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@shared/lib/i18n';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { usePlannerEvents } from '../model/linkedEventStars';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { formatPlannerAgendaRange, plannerAgendaDays, type PlannerControls } from '../model/illustrationPlanner';

type Props = { linkedEvents?: DeviceEvent[]; controls: PlannerControls; anchor: Date; today: Date; bottom?: number; accent: string; onAdd?: () => void };

export function CalendarAgendaSummary({ controls, anchor, today, bottom, onAdd, linkedEvents = [] }: Props) {
  const { t } = useTranslation();
  const palette = { paper: '#FFFFFF', ink: '#574E43', rule: '#E5E2DE', accent: '#8B6A54' };
  const buttonPalette = palette;
  const buttonText = { color: buttonPalette.ink };
  const textColor = { color: palette.ink };
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const focusKey = controls.period === 1 ? getLocalDateKey(anchor) : controls.selectedDate;
  const days = useMemo(() => plannerAgendaDays(anchor, controls.period, focusKey), [anchor, controls.period, focusKey]);
  const { agenda: events } = usePlannerEvents(days, linkedEvents);
  const todayKey = getLocalDateKey(today);
  const next = events.find(item => item.date >= todayKey) ?? events[events.length - 1];
  const range = formatPlannerAgendaRange(days);
  const title = t('calendar.range.agendaCount', { count: events.length });
  const openDay = (date: string, linked = false) => {
    setOpen(false);
    if (linked) controls.onOpenEvents(date, 'calendar');
    else controls.onOpenEvents(date);
  };
  const formatDay = (date: string) => Number(date.slice(5, 7)) + '/' + Number(date.slice(8));
  return <>
    <View
      style={[styles.summary, { borderColor: buttonPalette.rule }, bottom !== undefined && { position: 'absolute', left: 16, right: 16, bottom }]}>

        <Pressable testID="calendar-agenda-summary" accessibilityRole="button" accessibilityState={{ expanded: open }}
          accessibilityLabel={range + ' · ' + title} style={styles.summaryContent} onPress={() => next ? setOpen(true) : openDay(focusKey)}>
          <ThemedText style={{ color: buttonPalette.accent }}>★</ThemedText>
          <ThemedText testID="calendar-agenda-range" numberOfLines={1} adjustsFontSizeToFit style={[styles.count, styles.range, buttonText]}>{range}</ThemedText>
          <ThemedText numberOfLines={1} style={[styles.count, buttonText]}>{t('calendar.range.compactCount', { count: events.length })}</ThemedText>
        </Pressable>
        {onAdd && <Pressable testID="calendar-quick-add" accessibilityRole="button" accessibilityLabel={t('calendar.range.add')} onPress={onAdd} style={styles.close}>
          <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: buttonPalette.accent, alignItems: 'center', justifyContent: 'center' }}><ThemedText style={[styles.title, buttonText]}>+</ThemedText></View>
        </Pressable>}
    </View>
    {open && <AppModal visible transparent nativeAnimation="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.paper, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.heading}><ThemedText accessibilityRole="header" style={[styles.title, textColor]}>{range} · {title}</ThemedText>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={styles.close}><ThemedText style={[styles.title, textColor]}>×</ThemedText></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {events.map(({ date, event, linked }) => <Pressable accessibilityRole="button" key={date + event.id} testID={`calendar-agenda-item-${event.id}`} onPress={() => openDay(date, linked)} style={[styles.event, { borderColor: palette.rule }]}>
              <ThemedText style={[styles.count, textColor]}>{formatDay(date)}</ThemedText>
              {event.important && <EventStar eventId={event.id} ink={palette.ink} important size={16} />}
              <ThemedText style={[styles.preview, textColor]}>{event.title}</ThemedText>
              {!!event.time && <ThemedText style={[styles.count, textColor]}>{event.time}</ThemedText>}
            </Pressable>)}
          </ScrollView>
        </View>
      </View>
    </AppModal>}
  </>;
}

const styles = StyleSheet.create({
  summary: { minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  summaryContent: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 16 },
  range: { flexShrink: 1 },
  count: { fontSize: 14, fontWeight: '600' },
  preview: { flex: 1, fontSize: 15 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(28,26,22,.20)' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12 },
  heading: { marginBottom: 6, gap: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { flexShrink: 1, fontSize: 19, fontWeight: '600' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  event: { minHeight: 48, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 14, alignItems: 'center' },
});
