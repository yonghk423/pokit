import { diarySheetBackground } from '@shared/config/theme';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { EventStar } from './EventStar';
import { ThemedText } from '@shared/ui/themed-text';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppModal } from '@shared/ui/app-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@shared/lib/i18n';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { usePlannerEvents } from '../model/linkedEventStars';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { formatPlannerAgendaRange, type PlannerControls } from '../model/illustrationPlanner';

type Props = { linkedEvents?: DeviceEvent[]; controls: PlannerControls; today: Date; bottom?: number; accent: string; onAdd?: () => void };

export function CalendarAddIcon({ ink, ring = ink }: { ink: string; ring?: string }) {
  return <Svg accessible={false} width={26} height={26} viewBox="0 0 26 26">
    <Circle cx={13} cy={13} r={12.5} fill="none" stroke={ring} />
    <Path d="M6.5 13h13 M13 6.5v13" stroke={ink} strokeWidth={1.15} strokeLinecap="round" />
  </Svg>;
}

function AgendaListIcon({ color }: { color: string }) {
  return <Svg accessible={false} width={18} height={20} viewBox="0 0 22 24" fill="none">
    <Rect x={1.5} y={1.5} width={19} height={21} rx={1.7} stroke={color} strokeWidth={1.3} />
    <Path d="M2 8h18 M9 5.8l2-2 2 2 M8.5 12.7h8 M8.5 17.4h8" stroke={color} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
    <Circle cx={5.3} cy={12.7} r={0.8} fill={color} />
    <Circle cx={5.3} cy={17.4} r={0.8} fill={color} />
  </Svg>;
}

export function CalendarAgendaSummary({ controls, today, bottom, onAdd, linkedEvents = [] }: Props) {
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const buttonPalette = controls.agendaSummaryTheme ?? { ink: '#574E43', rule: '#E5E2DE', accent: '#8B6A54' };
  const palette = {
    paper: diarySheetBackground[dark ? 'dark' : 'light'],
    ink: dark ? '#F2EFE7' : '#574E43',
    rule: dark ? '#F2EFE755' : '#574E4326',
  };
  const buttonText = { color: buttonPalette.ink };
  const textColor = { color: palette.ink };
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);

  const days = useMemo(() => buildWeekCalendarRow(today), [today]);
  const { agenda: events } = usePlannerEvents(days, linkedEvents);
  const todayKey = getLocalDateKey(today);
  const newestFirst = open ? [...events].sort((a, b) => b.date.localeCompare(a.date)) : [];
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
          accessibilityLabel={range + ' · ' + title} style={styles.summaryContent} onPress={() => events.length ? setOpen(true) : openDay(todayKey)}>
          <AgendaListIcon color={buttonPalette.ink} />
          <ThemedText testID="calendar-agenda-range" numberOfLines={1} adjustsFontSizeToFit style={[styles.count, styles.range, buttonText]}>{range}</ThemedText>
          <ThemedText numberOfLines={1} style={[styles.count, buttonText]}>{t('calendar.range.compactCount', { count: events.length })}</ThemedText>
        </Pressable>
        {onAdd && <Pressable testID="calendar-quick-add" accessibilityRole="button" accessibilityLabel={t('calendar.range.add')} onPress={onAdd} style={styles.close}>
          <CalendarAddIcon ink={buttonPalette.ink} ring={buttonPalette.accent} />
        </Pressable>}
    </View>
    {open && <AppModal visible transparent nativeAnimation="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.paper, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.heading}><View style={styles.headingLabel}><AgendaListIcon color={palette.ink} /><ThemedText accessibilityRole="header" style={[styles.title, textColor]}>{range} · {title}</ThemedText></View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={styles.close}><ThemedText style={[styles.title, textColor]}>×</ThemedText></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {newestFirst.map(({ date, event, linked }) => <Pressable accessibilityRole="button" key={date + event.id} testID={`calendar-agenda-item-${event.id}`} onPress={() => openDay(date, linked)} style={[styles.event, { borderColor: palette.rule }]}>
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
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12 },
  heading: { marginBottom: 6, gap: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headingLabel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, fontSize: 19, fontWeight: '600' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  event: { minHeight: 48, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: 14, alignItems: 'center' },
});
