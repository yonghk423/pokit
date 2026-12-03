import { PosterCalendarDateMark, type PosterDateStyle } from './PosterCalendarDateMark';
import { EventStar } from './EventStar';
import { CalendarEventEditor } from './CalendarEventEditor';
import { appendCanvasEvent, useRangeCanvasEvents } from '../model/heroCanvasEvents';
import { CalendarAgendaReveal } from './CalendarAgendaReveal';
import { CalendarAgendaSummary } from './CalendarAgendaSummary';
import { ThemedText } from '@shared/ui/themed-text';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CalendarAgendaToggleButton } from './CalendarAgendaToggle';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { type DeviceEvent, eventsOnDay } from '@features/apple-calendar/calendarDates';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { groupCalendarDiaries } from '../lib/heroCalendar';
import type { ComicDiary } from '../lib/heroDiaryStorage';
import { resolveHeroArtworkUri } from '../lib/heroArtworkUri';
import { usePlannerEvents } from '../model/linkedEventStars';
import { fitPlannerPhoto, formatPlannerAgendaRange, plannerAgendaDays, plannerPeriods, plannerWeeks, weekPlanBands, type PlannerControls } from '../model/illustrationPlanner';
import { markerColor, PlanAccentContext, PlanContext } from './CalendarRangePlans';
import { HeroCalendarPhoto } from './HeroCalendarPhoto';

const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const serif = Platform.OS === 'ios' ? 'Baskerville' : 'serif';
type Props = {
  controls: PlannerControls;
  anchor: Date;
  today: Date;
  diaries: ComicDiary[];
  linkedEvents: DeviceEvent[];
  width: number;
  ink: string;
  tabAccent?: string;
  posterDateStyle?: PosterDateStyle;
  agendaSurface?: { paper: string; ink: string };
  onSelectDate: (date: string) => void;
  onMove?: (delta: number) => void;
};

function WeekBands({ days, height }: { days: Date[]; height: number }) {
  const plans = useContext(PlanContext);
  const accent = useContext(PlanAccentContext);
  const { bands, lanes } = useMemo(() => weekPlanBands(plans, days), [plans, days]);
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { height }]}>
    {bands.map(({ plan, first, end, lane }) => <View key={plan.id} style={{
      position: 'absolute', left: `${100 * first / days.length}%`, width: `${100 * (end - first) / days.length}%`,
      top: height * lane / lanes, height: height / lanes, opacity: .84,
      backgroundColor: markerColor(plan.color, accent),
    }} />)}
  </View>;
}

export function IllustrationPlanner(props: Props) {
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const controls = {
    ...props.controls,
    agendaCollapsed: props.controls.agendaCollapsed ?? localCollapsed,
    onToggleAgenda: props.controls.onToggleAgenda ?? (() => setLocalCollapsed(value => !value)),
  };
  return <PlannerPage key={controls.layoutKey ?? controls.period} {...props} controls={controls} />;
}

function PlannerPage({ controls, anchor, today, diaries, linkedEvents, width, ink, tabAccent = ink, agendaSurface, posterDateStyle, onSelectDate, onMove }: Props) {
  const { period, onPeriodChange, onOpenEvents } = controls;
  const { t } = useTranslation();
  const weeks = useMemo(() => plannerWeeks(anchor, period), [anchor, period]);
  const days = useMemo(() => weeks.flat(), [weeks]);
  const keys = days.map(getLocalDateKey);
  const focusKey = keys.includes(controls.selectedDate) ? controls.selectedDate : getLocalDateKey(anchor);
  const agendaDays = useMemo(() => plannerAgendaDays(anchor, period, focusKey), [anchor, period, focusKey]);
  const ownEvents = useRangeCanvasEvents(keys);
  const { agenda } = usePlannerEvents(agendaDays, linkedEvents);
  const agendaColors = agendaSurface ?? controls.agendaTheme;
  const agendaInk = ink;
  const marked = new Set(ownEvents.map(({ date }) => date));
  for (const day of weeks.flat()) {
    if (eventsOnDay(linkedEvents, day).length) marked.add(getLocalDateKey(day));
  }
  const photos = useMemo(() => groupCalendarDiaries(diaries), [diaries]);
  const scroll = useRef<ScrollView>(null);
  const [adding, setAdding] = useState(false);
  const agendaCollapsed = controls.agendaCollapsed ?? false;
  const { onQuickEditorActive } = controls;
  useEffect(() => {
    if (!adding) {
      const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: false }));
      return () => cancelAnimationFrame(frame);
    }
    onQuickEditorActive?.(true);
    const keyboard = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd({ animated: true }));
    return () => {
      keyboard.remove();
      onQuickEditorActive?.(false);
    };
  }, [adding, onQuickEditorActive]);
  const openEditor = () => setAdding(true);
  const dateInk = (day: Date) => day.getDay() === 0 || day.getDay() === 6 ? posterDateStyle?.accent ?? ink : ink;
  const single = period === 1;
  const numberHeight = single ? 34 : 23;
  const dateSize = single ? 28 : 17;
  const [bodyHeight, setBodyHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const [weekdayHeight, setWeekdayHeight] = useState(0);
  const photoByDate = useMemo(() => {
    const result = new Map<string, string>();
    for (const [date, records] of photos) {
      const uri = records.flatMap(record => record.scenes).find(scene => scene.artworkUri)?.artworkUri;
      if (uri) result.set(date, uri);
    }
    return result;
  }, [photos]);
  const photoWeeks = weeks.filter(week => week.some(day => photoByDate.has(getLocalDateKey(day)))).length;
  const preferredPhotoSize = single ? Math.min(100, width * .32) : Math.min(46, width / 7 - 7);
  const photoSize = fitPlannerPhoto(preferredPhotoSize, Math.max(0, bodyHeight - 50), weekdayHeight, weeks.length, photoWeeks, numberHeight);
  const periodTitle = formatPlannerAgendaRange(agendaDays) + ' · ' + t('calendar.range.agendaTitle');
  const openDate = (key: string) => { tapHaptic('select'); onSelectDate(key); };

  const [gridLayout, setGridLayout] = useState<{ photoSize: number; height: number }>();
  const [agendaHeight, setAgendaHeight] = useState(0);
  // Wait for the grid measured with its final thumbnail size.
  const layoutReady = bodyHeight > 0 && weekdayHeight > 0 && gridLayout?.photoSize === photoSize && agendaHeight > 0;
  const showSummary = !adding && layoutReady && gridLayout.height + agendaHeight > bodyHeight + 1;
  const showInline = !adding && layoutReady && !showSummary;

  return <>
    {onMove && <View style={styles.heading}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('calendar.range.previous')} onPress={() => onMove(-1)} style={styles.arrow}>
        <Text style={[styles.arrowText, { color: ink }]}>‹</Text>
      </Pressable>
      <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.month, { color: ink }]}>{months[anchor.getMonth()]} {anchor.getFullYear()}</Text>
      {controls.onToggleAgenda && <CalendarAgendaToggleButton control={{ collapsed: agendaCollapsed, onToggle: controls.onToggleAgenda }} color={ink} />}
      <Pressable accessibilityRole="button" accessibilityLabel={t('calendar.range.next')} onPress={() => onMove(1)} style={styles.arrow}>
        <Text style={[styles.arrowText, { color: ink }]}>›</Text>
      </Pressable>
    </View>}
    <View accessibilityRole="tablist" style={styles.row}>
      {plannerPeriods.map(({ days, label }) => <Pressable key={label} accessibilityRole="tab" testID={`illustration-planner-period-${label}`}
        accessibilityState={{ selected: days === period }} onPress={() => { tapHaptic('select'); if (period !== days) onPeriodChange(days, focusKey); }}
        style={styles.periodTab}>
        <View style={[styles.tabSurface, days === period && { backgroundColor: tabAccent + '38' }]}>
          <Text style={[styles.tabText, { color: ink }]}>{label}</Text>
          {days === period && <View style={[styles.underline, { backgroundColor: tabAccent }]} />}
        </View>
      </Pressable>)}
    </View>
    <View testID="planner-body" style={styles.body} onLayout={e => setBodyHeight(e.nativeEvent.layout.height)}>
      <ScrollView ref={scroll} testID="planner-scroll" scrollEnabled={adding || contentHeight > bodyHeight + 1}
        onContentSizeChange={(_, height) => setContentHeight(height)} automaticallyAdjustKeyboardInsets nestedScrollEnabled bounces={false} showsVerticalScrollIndicator={false} style={styles.body}
        contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View key={photoSize} testID="planner-date-grid" style={{ paddingBottom: 6 }}
          onLayout={e => setGridLayout({ photoSize, height: e.nativeEvent.layout.height })}>
        <View testID="planner-weekdays" onLayout={e => setWeekdayHeight(e.nativeEvent.layout.height)} style={styles.row}>
          {weeks[0].map(day => <Text key={day.getDay()} style={[styles.weekday, { color: dateInk(day) }]}>{weekdays[day.getDay()]}</Text>)}
        </View>
        {weeks.map(week => <View key={getLocalDateKey(week[0])} style={[styles.week, single && styles.singleWeek]}>
          <WeekBands days={week} height={numberHeight} />
          {week.map(day => {
            const key = getLocalDateKey(day);
            const records = photos.get(key) ?? [];
            const photo = photoByDate.get(key);
            const selected = key === focusKey;
            const showMonth = !single && (day.getDate() === 1 || (key === keys[0] && day.getMonth() !== anchor.getMonth()));
            const dateLabel = key + (records.length ? translateUiText(", 기록 있음") : '') + (marked.has(key) ? translateUiText(", 이벤트 또는 연동 일정 있음") : '');
            return <Pressable key={key} testID={`illustration-calendar-day-${key}`} accessibilityRole="button" accessibilityLabel={dateLabel} accessibilityState={{ selected }}
              onPress={() => openDate(key)} style={styles.day}>
              <View style={[styles.dateSurface, { height: numberHeight }, selected && !posterDateStyle && styles.selectedDate]}>
                {selected && posterDateStyle && <PosterCalendarDateMark appearance={posterDateStyle} size={dateSize} top={(numberHeight - dateSize * 1.6) / 2} />}
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: dateInk(day), fontFamily: serif, fontSize: dateSize, ...(posterDateStyle ? { zIndex: 2 } : {}) }}>
                  {showMonth && <Text style={styles.monthMarker}>{months[day.getMonth()].slice(0, 3).toUpperCase()} </Text>}{day.getDate()}
                </Text>
              </View>
              <View style={styles.dotSpace}>{marked.has(key) && <View style={[styles.dot, posterDateStyle && { backgroundColor: posterDateStyle.accent }]} />}</View>
              {photo && <View style={[styles.photo, { width: photoSize, height: photoSize }]}><HeroCalendarPhoto uri={resolveHeroArtworkUri(photo)} /></View>}
            </Pressable>;
          })}
        </View>)}
        </View>
        {adding && <CalendarEventEditor date={focusKey}
          colors={{ paper: (controls.agendaActionsTheme?.paper ?? '#FCFAF6') + 'CC', ink: controls.agendaActionsTheme?.ink ?? ink, rule: controls.agendaActionsTheme?.rule ?? '#B8C4BA' }}
          onLayout={() => scroll.current?.scrollToEnd({ animated: true })}
          onCancel={() => setAdding(false)}
          onSave={(date, event) => {
            appendCanvasEvent(date, event);
            setAdding(false);
          }} />}
        <View testID="planner-agenda-container" style={!showInline && styles.hiddenAgenda} pointerEvents={showInline ? 'auto' : 'none'}
          accessibilityElementsHidden={!showInline} importantForAccessibility={showInline ? 'auto' : 'no-hide-descendants'}>
        <CalendarAgendaReveal collapsed={agendaCollapsed}>
        <View testID="planner-agenda" onLayout={e => setAgendaHeight(e.nativeEvent.layout.height)}
          style={agendaColors && { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 14 }}>
        <View style={styles.agendaHeader}>

            <ThemedText accessibilityRole="header" style={[styles.agendaTitle, { color: agendaInk }]}>{periodTitle}</ThemedText>
            <Pressable testID={showInline ? "calendar-quick-add" : undefined} accessibilityRole="button" accessibilityLabel={t('calendar.range.add')} onPress={openEditor} style={styles.add}>
              <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: ink, alignItems: 'center', justifyContent: 'center' }}><ThemedText style={{ color: ink, fontSize: 19 }}>+</ThemedText></View>
            </Pressable>
        </View>
        {agenda.length === 0 && <ThemedText style={[styles.empty, { color: agendaInk }]}>{t('calendar.range.empty')}</ThemedText>}
        {agenda.map(({ date, event, linked }) => <Pressable key={date + ':' + event.id} accessibilityRole="button" testID={`illustration-planner-event-${date}-${event.id}`}
          onPress={() => linked ? onOpenEvents(date, 'calendar') : onOpenEvents(date)} style={[styles.agendaRow, controls.agendaTheme && { borderColor: controls.agendaTheme.rule }]}>
          <ThemedText style={[styles.agendaDate, { color: agendaInk }]}>{Number(date.slice(5, 7))}/{Number(date.slice(8))}</ThemedText>
          {event.important && <EventStar eventId={event.id} ink={agendaInk} important size={16} />}
          <ThemedText style={[styles.agendaLabel, { color: agendaInk }]}>{event.title}</ThemedText>
          {!!event.time && <ThemedText style={{ color: agendaInk, fontSize: 12 }}>{event.time}</ThemedText>}
        </Pressable>)}
        </View>
        </CalendarAgendaReveal>
        </View>
      </ScrollView>
        {showSummary && <CalendarAgendaReveal collapsed={agendaCollapsed}><View style={styles.compactActions}>
          <CalendarAgendaSummary controls={controls} anchor={anchor} today={today} linkedEvents={linkedEvents} accent={tabAccent} onAdd={openEditor} />
        </View></CalendarAgendaReveal>}
    </View>
  </>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontFamily: serif, fontSize: 27 },
  month: { flex: 1, textAlign: 'center', fontFamily: serif, fontSize: 22 },
  row: { flexDirection: 'row' },
  periodTab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  tabSurface: { minWidth: 38, paddingHorizontal: 8, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontFamily: serif, fontSize: 15 },
  underline: { position: 'absolute', bottom: 2, width: 13, height: 1.5 },
  body: { flex: 1, minHeight: 0 },
  scrollContent: { paddingBottom: 12 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 10, paddingVertical: 5, letterSpacing: .5 },
  week: { flexDirection: 'row', marginVertical: 2 },
  singleWeek: { alignSelf: 'center', width: '45%' },
  day: { flex: 1, minWidth: 0, minHeight: 42, alignItems: 'center', paddingBottom: 2 },
  dateSurface: { justifyContent: 'center', borderRadius: 20, paddingHorizontal: 3, alignItems: 'center' },
  selectedDate: { borderWidth: 1, borderColor: '#A35E49' },
  monthMarker: { fontFamily: serif, fontSize: 9 },
  dotSpace: { height: 7, justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#A35E49' },
  photo: { padding: 0.75, backgroundColor: '#fff9e9', shadowColor: '#251c14', shadowOpacity: .20, shadowRadius: 1, shadowOffset: { width: 0, height: 1 } },
  compactActions: { paddingTop: 4, paddingBottom: 6 },
  hiddenAgenda: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  agendaHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  agendaTitle: { flex: 1, fontSize: 16, fontWeight: '600' },
  add: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  empty: { opacity: .84, fontSize: 14, lineHeight: 21 },
  agendaRow: { flexDirection: 'row', gap: 8, alignItems: 'center', minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#92796A55', paddingVertical: 5 },
  agendaDate: { minWidth: 38, fontSize: 13, fontVariant: ['tabular-nums'] },
  agendaLabel: { flex: 1, fontSize: 15 },
});
