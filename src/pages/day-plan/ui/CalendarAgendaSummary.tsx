import { WeeklyAgendaCount, WeeklyAgendaTabs, weeklyAgendaCounts } from './WeeklyAgendaTabs';
import { AgendaEventFields } from './AgendaEventFields';
import { diarySheetBackground } from '@shared/config/theme';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { ImportantEventStar } from './EventStar';
import { ThemedText } from '@shared/ui/themed-text';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppModal } from '@shared/ui/app-modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from '@shared/lib/i18n';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { togglePlannerEventStar, usePlannerEvents, type PlannerCalendarTab } from '../model/linkedEventStars';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { formatPlannerAgendaRange, type PlannerControls } from '../model/illustrationPlanner';

type Props = { linkedEvents?: DeviceEvent[]; controls: PlannerControls; today: Date; bottom?: number; accent: string; onAdd?: () => void; tab?: PlannerCalendarTab; onTabChange?: (tab: PlannerCalendarTab) => void };

export function CalendarAddIcon({ ink, ring = ink }: { ink: string; ring?: string }) {
  return <Svg accessible={false} width={26} height={26} viewBox="0 0 26 26">
    <Path d="M15.6 2.3C10.4 1.1 5.1 4.1 3.2 9.1C1.4 13.3 2.3 19 6.6 22.1C10.4 25 16 24.7 20.1 21.6C24.1 18.4 25 12.6 22.9 8.1C21.6 5.2 18.7 3.2 15.2 2.8" fill="none" stroke={ring} strokeWidth={1.25} strokeLinecap="round" />
    <Path d="M12.4 6.9Q12 6.4 11.8 7.3C11.6 10.5 12.3 15.4 12.1 19.1Q12.5 20.2 13.4 19.2C13.8 15.6 13.1 10.7 13.2 7.6Q13.1 7 12.4 6.9Z" fill={ink} />
    <Path d="M6.7 13.1Q6 13.6 6.9 14.1C10.4 14.3 15.6 13.4 19.3 13.4Q20.3 12.8 19.3 12.2C15.6 12 10.4 13 6.7 13.1Z" fill={ink} />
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

export function CalendarAgendaSummary({ controls, today, bottom, onAdd, accent, linkedEvents = [], tab, onTabChange }: Props) {
  const { t } = useTranslation();
  const dark = useColorScheme() === 'dark';
  const buttonPalette = controls.agendaSummaryTheme ?? { ink: '#574E43', rule: '#E5E2DE', accent: '#242321' };
  const palette = {
    paper: diarySheetBackground[dark ? 'dark' : 'light'],
    ink: dark ? '#F2EFE7' : '#574E43',
    rule: dark ? '#F2EFE755' : '#574E4326',
  };
  const highlight = controls.agendaSummaryTheme?.accent ?? controls.agendaActionsTheme?.accent ?? accent;
  const buttonText = { color: buttonPalette.ink };
  const textColor = { color: palette.ink };
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [localTab, setLocalTab] = useState<PlannerCalendarTab>();

  const days = useMemo(() => buildWeekCalendarRow(today), [today]);
  const { agenda: events } = usePlannerEvents(days, linkedEvents);
  const todayKey = getLocalDateKey(today);
  const orderedEvents = open ? [...events].sort((a, b) =>
    Number(b.date === todayKey) - Number(a.date === todayKey) || b.date.localeCompare(a.date),
  ) : [];
  const range = formatPlannerAgendaRange(days);
  const summaries = weeklyAgendaCounts(events, t);
  const summaryLabel = t('calendar.range.agendaTitle');
  const title = summaries.length ? summaries.map(({ label }) => label).join(' · ') : summaryLabel;
  const openDay = (date: string, linked = false) => {
    setOpen(false);
    if (linked) controls.onOpenEvents(date, 'calendar');
    else controls.onOpenEvents(date);
  };
  return <>
    <View
      style={[styles.summary, { borderColor: buttonPalette.rule, backgroundColor: controls.agendaSummaryTheme?.paper }, bottom !== undefined && { position: 'absolute', left: 16, right: 16, bottom }]}>

        <Pressable testID="calendar-agenda-summary" accessibilityRole="button" accessibilityState={{ expanded: open }}
          accessibilityLabel={range + ' · ' + title} style={styles.summaryContent} onPress={() => setOpen(true)}>
          <AgendaListIcon color={buttonPalette.ink} />
          <View style={styles.summaryLabels}>
            <View style={styles.range}>
              <Svg width="100%" height={9} viewBox="0 0 100 9" preserveAspectRatio="none" style={styles.marker}>
                <Path d="M2 5 Q49 1 98 4" stroke={highlight} strokeOpacity={0.34} strokeWidth={7} strokeLinecap="round" fill="none" />
              </Svg>
              <ThemedText testID="calendar-agenda-range" numberOfLines={1} adjustsFontSizeToFit style={[styles.count, buttonText]}>{range}</ThemedText>
            </View>
            {summaries.length ? summaries.map(item =>
              <WeeklyAgendaCount key={item.source} item={item} ink={buttonPalette.ink} textStyle={[styles.count, buttonText]}
                textTestID={`calendar-agenda-count-${item.source}`} />,
            ) : <ThemedText style={[styles.count, buttonText]}>{summaryLabel}</ThemedText>}
          </View>
        </Pressable>
        {onAdd && <Pressable testID="calendar-quick-add" accessibilityRole="button" accessibilityLabel={t('calendar.range.add')} onPress={onAdd} style={styles.close}>
          <CalendarAddIcon ink={buttonPalette.ink} ring={buttonPalette.accent} />
        </Pressable>}
    </View>
    {open && <AppModal visible transparent nativeAnimation="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.overlay}>
        <Pressable accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.paper, paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.heading}><View accessible accessibilityRole="header" accessibilityLabel={range + ' · ' + title} style={styles.headingLabel}>
            <AgendaListIcon color={palette.ink} />
            <View style={styles.summaryLabels}>
              <ThemedText style={[styles.title, textColor]}>{range} ·</ThemedText>
              {summaries.length ? summaries.map(item =>
                <WeeklyAgendaCount key={item.source} item={item} ink={palette.ink} textStyle={[styles.title, textColor]} />,
              ) : <ThemedText style={[styles.title, textColor]}>{summaryLabel}</ThemedText>}
            </View>
          </View>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={() => setOpen(false)} style={styles.close}><ThemedText style={[styles.title, textColor]}>×</ThemedText></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}>
            <WeeklyAgendaTabs entries={orderedEvents} tab={onTabChange ? tab : localTab} onTabChange={onTabChange ?? setLocalTab} beforeOpenSettings={() => setOpen(false)}
              ink={palette.ink} rule={palette.rule} renderEntry={({ date, event, linked }) => <View key={date + ':' + event.id} style={[styles.event, { borderColor: palette.rule }]}>
              <Pressable accessibilityRole="button" testID={`calendar-agenda-item-${event.id}`} onPress={() => openDay(date, linked)} style={styles.eventContent}>
                <AgendaEventFields date={date} todayKey={todayKey} event={event} dateStyle={[styles.count, textColor]}
                  timeStyle={[styles.count, textColor]} titleStyle={[styles.preview, textColor]} />
              </Pressable>
              {event.important === true && <ImportantEventStar testID={`calendar-agenda-star-${event.id}`} eventId={event.id}
                title={event.title} ink={palette.ink} active
                onPress={() => togglePlannerEventStar(date, event.id, linked)} />}
            </View>} />
          </ScrollView>
        </View>
      </View>
    </AppModal>}
  </>;
}

const styles = StyleSheet.create({
  summary: { minHeight: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  summaryContent: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4 },
  summaryLabels: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  range: { minWidth: 0, maxWidth: '100%' },
  marker: { position: 'absolute', bottom: 0, left: 0 },
  count: { fontSize: 14, fontWeight: '600' },
  preview: { flexShrink: 1, fontSize: 15 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '75%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 12 },
  heading: { marginHorizontal: 20, marginBottom: 6, gap: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  listContent: { paddingHorizontal: 20 },
  headingLabel: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, fontSize: 19, fontWeight: '600' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  event: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center' },
  eventContent: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 8, flexDirection: 'row', gap: 14, alignItems: 'center' },
});
