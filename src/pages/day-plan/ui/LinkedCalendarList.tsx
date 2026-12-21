import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { calendarDaySections, type DeviceEvent } from '@features/apple-calendar/calendarDates';
import { calendarSourceLabel } from '@features/apple-calendar/calendarSourceLabel';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { useTranslation } from '@shared/lib/i18n';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { ThemedText } from '@shared/ui/themed-text';
import { linkedEventKey, toggleLinkedEventStar, useLinkedEventStars } from '../model/linkedEventStars';
import { ImportantEventStar } from './EventStar';
import { CalendarLoadingHint } from './HeroContentSkeleton';

export type CalendarFilter = 'all' | 'Google' | 'Apple';

function providerName(event: DeviceEvent) {
  const label = calendarSourceLabel(event.sourceName, event.sourceType, false);
  if (label === 'Google Calendar') return 'Google';
  if (label.startsWith('Apple Calendar')) return 'Apple';
  return label;
}

export function LinkedCalendarList({ date, showMonth, filter, onFilterChange, ink, dateFormat, enableImportant }: {
  date: string; showMonth: boolean; filter: CalendarFilter; onFilterChange: (value: CalendarFilter) => void;
  ink: string; dateFormat: Intl.DateTimeFormat; enableImportant: boolean;
}) {
  const { locale, t } = useTranslation();
  const day = parseLocalDateKeyToDate(date)!;
  const year = day.getFullYear(), month = day.getMonth(), dayOfMonth = day.getDate();
  const linked = useDeviceEvents(year, month, locale === 'ko');
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { await linked.refresh(); } finally { setRefreshing(false); }
  };
  const linkedStars = useLinkedEventStars();
  const sections = useMemo(() => {
    const events = filter === 'all' ? linked.events : linked.events.filter(event => providerName(event) === filter);
    const start = new Date(year, month, showMonth ? 1 : dayOfMonth);
    const end = showMonth ? new Date(year, month + 1, 1) : new Date(year, month, dayOfMonth + 1);
    return calendarDaySections(events, start, end);
  }, [linked.events, filter, year, month, dayOfMonth, showMonth]);
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }), [locale]);

  return <SectionList testID="hero-canvas-calendar-events" sections={sections}
    keyExtractor={event => JSON.stringify([event.calendarId, event.id, event.startDate])}
    stickySectionHeadersEnabled={false} initialNumToRender={10} maxToRenderPerBatch={8} windowSize={5}
    nestedScrollEnabled keyboardShouldPersistTaps="handled"
    style={{ position: 'absolute', left: 28, right: 28, top: 8, bottom: 0 }} contentContainerStyle={{ paddingBottom: 24 }}
    ListHeaderComponent={<>
      {linked.connected ? <Pressable accessibilityRole="button" accessibilityLabel={translateUiText("캘린더 일정 새로고침")}
        accessibilityState={{ busy: linked.loading || refreshing }} disabled={linked.loading || refreshing} onPress={refresh}
        style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', paddingRight: 12 }}>
        <ThemedText style={{ color: ink, fontSize: 13 }}>{refreshing ? translateUiText("일정 확인 중…") : translateUiText("일정 새로고침")}</ThemedText>
      </Pressable> : null}
      {linked.error ? <ThemedText style={{ color: ink, fontSize: 14 }}>{linked.error}</ThemedText> : !linked.connected ? <ThemedText style={{ color: ink, fontSize: 14 }}>{translateUiText("설정에서 캘린더를 연결해주세요.")}</ThemedText> : null}
      <View style={{ alignSelf: 'flex-start', flexDirection: 'row', borderRadius: 10, borderWidth: 1, borderColor: `${ink}66`, marginVertical: 4 }}>
        {(['all', 'Google', 'Apple'] as const).map(value => {
          const selected = filter === value;
          const label = value === 'all' ? t('diary.calendar.filterAll') : value;
          return <Pressable key={value} testID={`calendar-filter-${value}`} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
            onPress={() => {
              void Haptics.selectionAsync();
              onFilterChange(value);
            }}
            style={{ minHeight: 32, minWidth: 64, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center',
              borderLeftWidth: value === 'all' ? 0 : StyleSheet.hairlineWidth, borderColor: `${ink}66` }}>
            <ThemedText style={{ color: ink, fontSize: 15, textDecorationLine: selected ? 'underline' : 'none' }}>{label}</ThemedText>
          </Pressable>;
        })}
      </View>
    </>}
    ListEmptyComponent={linked.loading ? <CalendarLoadingHint ink={ink} testID="hero-calendar-skeleton" />
      : linked.connected && !linked.error ? <ThemedText style={{ color: ink, opacity: 0.65, fontSize: 13 }}>
        {showMonth ? t('diary.calendar.emptyMonth') : translateUiText("이날의 일정이 없어요.")}
      </ThemedText> : null}
    renderSectionHeader={showMonth ? ({ section }) => <ThemedText accessibilityRole="header"
      style={{ color: ink, opacity: 0.72, fontSize: 13, paddingTop: 8 }}>{dateFormat.format(section.day)}</ThemedText> : undefined}
    renderItem={({ item: event, index, section }) => {
      const start = new Date(event.startDate);
      const time = event.allDay ? translateUiText("종일") : getLocalDateKey(start) === section.key
        ? timeFormat.format(start) : t('diary.calendar.continued');
      const starKey = linkedEventKey(event);
      return <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, paddingVertical: 9,
        borderBottomWidth: index < section.data.length - 1 ? StyleSheet.hairlineWidth : 0,
        borderStyle: 'dotted', borderColor: `${ink}55` }}>
        <ThemedText style={{ color: ink, fontSize: 14, minWidth: 44 }}>{time}</ThemedText>
        <ThemedText style={{ flex: 1, color: ink, fontSize: 16 }}>{event.title?.trim() || translateUiText("제목 없는 일정")}</ThemedText>
        <ThemedText style={{ color: ink, opacity: 0.65, fontSize: 13, maxWidth: '32%', textAlign: 'right' }}>
          {providerName(event)}{event.calendarId.startsWith('google-task:') ? ' · ' + translateUiText("할 일") : ''}
        </ThemedText>
        {enableImportant && <ImportantEventStar eventId={starKey} active={linkedStars.has(starKey)} ink={ink}
          onPress={() => toggleLinkedEventStar(event)} />}
      </View>;
    }} />;
}
