import { WinterCafeLight } from './WinterCafeLight';
import { winterCafeColors } from '../model/winterCafe';
import Svg, { Path } from 'react-native-svg';
import { AgendaEventFields } from './AgendaEventFields';
import { PosterCalendarDateMark, type PosterDateStyle } from './PosterCalendarDateMark';
import { ImportantEventStar } from './EventStar';
import { CalendarEventEditor } from './CalendarEventEditor';
import { CalendarEventReveal } from './CalendarEventReveal';
import { appendCanvasEvent, useRangeCanvasEvents } from '../model/heroCanvasEvents';
import { WeeklyAgendaTabs } from './WeeklyAgendaTabs';
import { CalendarAgendaReveal } from './CalendarAgendaReveal';
import { CalendarAgendaSummary, CalendarQuickAddButton, useCalendarIntro } from './CalendarAgendaSummary';
import { finishCalendarIntroStep } from '@shared/lib/storage/diaryWritingGuideStorage';
import { CalendarPeriodGuide, DiaryWritingGuide } from './DiaryWritingGuide';
import { ThemedText } from '@shared/ui/themed-text';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { agendaToggleWidth, CalendarAgendaToggleButton } from './CalendarAgendaToggle';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { type DeviceEvent, eventsOnDay } from '@features/apple-calendar/calendarDates';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { groupCalendarDiaries } from '../lib/heroCalendar';
import type { ComicDiary } from '../lib/heroDiaryStorage';
import { resolveHeroArtworkUri } from '../lib/heroArtworkUri';
import { togglePlannerEventStar, usePlannerEvents, type PlannerCalendarTab } from '../model/linkedEventStars';
import { fitPlannerPhoto, formatPlannerAgendaRange, plannerPeriods, plannerWeeks, weekPlanBands, type PlannerControls } from '../model/illustrationPlanner';
import { markerColor, PlanAccentContext, PlanContext } from './CalendarRangePlans';
import { calendarPhotoFrame, HeroCalendarPhoto } from './HeroCalendarPhoto';
import { HeroContentSkeleton } from './HeroContentSkeleton';

const periodMotion = { duration: 260, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.System };

const weekdays = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const serif = Platform.OS === 'ios' ? 'Baskerville' : 'serif';
type Props = {
  controls: PlannerControls;
  anchor: Date;
  today: Date;
  diaries: ComicDiary[];
  linkedEvents: DeviceEvent[];
  agendaLinkedEvents?: DeviceEvent[];
  width: number;
  ink: string;
  tabAccent?: string;
  gridRule?: string;
  preview?: boolean;
  village?: boolean;
  cafe?: boolean;
  winterCafe?: boolean;
  onCafeSpace?: (height: number | null) => void;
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

function CafePeriodCup() {
  return <View testID="cafe-period-cup" style={{ position: 'absolute', left: -9, top: -6 }}>
    <Svg width={56} height={40} viewBox="0 0 56 40" fill="#F8F5EB" stroke="#000000" strokeWidth={1.05} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M10 25C3 26 2 30 4 34C7 40 42 40 50 35C56 31 51 25 44 24Z" />
      <Path d="M18 30L19 34Q27 35 37 34L38 30Z" />
      <Path d="M6 8C6 16 10 26 14 30Q16 33 23 32.5L37 32Q41 32 43 27L50 9Z" />
      <Path d="M48 14C59 11 55 25 47 26Q44 27 42 24" fill="none" strokeWidth={1.45} />
      <Path d="M6 8C5 2 14 1 23 1.3C36 1.6 51 2 50 9C49 14 8 15 6 8Z" />
      <Path d="M8 9C10 5 25 6 30 6Q46 6 48 10C44 13 11 15 8 9Z" fill="#000000" />
      <Path d="M11 9L20 7.6M15 10L30 8M23 11L35 9M34 7.8L44 9M38 11L42 10" fill="none" stroke="#F8F5EB" strokeWidth={.52} />
      <Path d="M6 10Q7 21 13 29M14 37Q26 40 39 38M48 14Q53 13 54 15" fill="none" strokeWidth={1.25} />
    </Svg>
  </View>;
}

// Most layout passes finish in a frame. Only hint at longer waits, without
// moving the previous agenda or delaying the new one.
function AgendaLayoutHint({ ink }: { ink: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 120);
    return () => clearTimeout(timer);
  }, []);
  if (!visible) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ position: 'absolute', alignSelf: 'center', top: -12, opacity: 0.55 }}>
    <HeroContentSkeleton testID="planner-layout-skeleton" ink={ink} />
  </View>;
}

export function IllustrationPlanner(props: Props) {
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const controls = {
    ...props.controls,
    calendarIntro: props.preview ? undefined : props.controls.calendarIntro,
    agendaCollapsed: props.controls.agendaCollapsed ?? localCollapsed,
    onToggleAgenda: props.controls.onToggleAgenda ?? (() => setLocalCollapsed(value => !value)),
  };
  return <PlannerPage key={controls.layoutKey} {...props} controls={controls} />;
}

function PlannerPage({ controls, anchor, today, diaries, linkedEvents, agendaLinkedEvents = linkedEvents, width, ink, tabAccent = ink, agendaSurface, posterDateStyle, gridRule, preview = false, onCafeSpace, cafe = false, winterCafe = false, village = false, onSelectDate, onMove }: Props) {
  const { period, onPeriodChange, onOpenEvents } = controls;
  const { t } = useTranslation();
  const weeks = useMemo(() => plannerWeeks(anchor, period), [anchor, period]);
  const days = useMemo(() => weeks.flat(), [weeks]);
  const keys = days.map(getLocalDateKey);
  const focusKey = controls.selectedDate;
  const todayKey = getLocalDateKey(today);
  const agendaDays = useMemo(() => buildWeekCalendarRow(today), [today]);
  const ownEvents = useRangeCanvasEvents(keys);
  const { agenda } = usePlannerEvents(agendaDays, agendaLinkedEvents);
  const [agendaTab, setAgendaTab] = useState<PlannerCalendarTab>();
  const agendaColors = agendaSurface ?? controls.agendaTheme;
  const agendaInk = agendaSurface?.ink ?? ink;
  const marked = new Set(ownEvents.map(({ date }) => date));
  for (const day of weeks.flat()) {
    if (eventsOnDay(linkedEvents, day).length) marked.add(getLocalDateKey(day));
  }
  const photos = useMemo(() => groupCalendarDiaries(diaries), [diaries]);
  const scroll = useRef<ScrollView>(null);
  const viewportHeight = useRef(0);
  const editorScrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editorTop = useRef(0);
  const [adding, setAdding] = useState(false);
  const periodIndex = plannerPeriods.findIndex(option => option.days === period);
  const tabPosition = useSharedValue(periodIndex);
  const gridHeight = useSharedValue(-1);
  const [tabWidth, setTabWidth] = useState(width / plannerPeriods.length);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (tabPosition.value + 0.5) * tabWidth - 19 }],
  }));
  const gridStyle = useAnimatedStyle(() => ({
    height: gridHeight.value < 0 ? undefined : gridHeight.value,
  }));
  useLayoutEffect(() => {
    tabPosition.value = withTiming(periodIndex, periodMotion);
  }, [periodIndex, tabPosition]);
  const agendaCollapsed = controls.agendaCollapsed ?? false;
  const { onQuickEditorActive } = controls;
  useEffect(() => {
    if (!adding) {
      const frame = requestAnimationFrame(() => scroll.current?.scrollTo({ y: 0, animated: true }));
      return () => cancelAnimationFrame(frame);
    }
    onQuickEditorActive?.(true);
    const keyboard = Keyboard.addListener('keyboardDidShow', () => {
      clearTimeout(editorScrollTimer.current);
      scroll.current?.scrollTo({ y: editorTop.current, animated: true });
    });
    return () => {
      clearTimeout(editorScrollTimer.current);
      keyboard.remove();
      onQuickEditorActive?.(false);
    };
  }, [adding, onQuickEditorActive]);
  const openEditor = () => {
    if (controls.calendarIntro === 'quickAdd') finishCalendarIntroStep('quickAdd');
    tapHaptic();
    setAdding(value => !value);
  };
  const positionEditor = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    editorTop.current = layout.y;
    if (!adding || !layout.height) return;
    // Let the reveal or time picker settle, then expose only the missing
    // part of the form. Rows below it never affect the scroll target.
    clearTimeout(editorScrollTimer.current);
    editorScrollTimer.current = setTimeout(() => {
      const bottom = layout.y + layout.height + styles.scrollContent.paddingBottom;
      const y = Keyboard.isVisible() ? layout.y : Math.min(layout.y, Math.max(0, bottom - viewportHeight.current));
      scroll.current?.scrollTo({ y, animated: true });
    }, 60);
  };
  const dateInk = (day: Date) => day.getDay() === 0 || day.getDay() === 6 ? posterDateStyle?.accent ?? ink : ink;
  const single = period === 1;
  const numberHeight = single ? 34 : 23;
  const dateSize = single ? 28 : 17;
  const gridStroke = gridRule ? { borderColor: gridRule, borderBottomWidth: StyleSheet.hairlineWidth } : undefined;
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
  const spaciousFourWeeks = !!gridRule && period === 28;
  // Reserve room for the compact agenda, grid padding, and week margins.
  const rowHeight = spaciousFourWeeks && bodyHeight > 0 && weekdayHeight > 0
    ? Math.max(42, Math.min(84, Math.floor((bodyHeight - 50 - weekdayHeight - 18) / weeks.length) - 4))
    : 42;
  const photoSize = spaciousFourWeeks && bodyHeight > 0 && weekdayHeight > 0
    ? Math.min(preferredPhotoSize, Math.max(12, rowHeight - numberHeight - 9))
    : fitPlannerPhoto(preferredPhotoSize, Math.max(0, bodyHeight - 50), weekdayHeight, weeks.length, photoWeeks, numberHeight);
  const agendaRange = formatPlannerAgendaRange(agendaDays);
  const openDate = (key: string) => { tapHaptic('select'); onSelectDate(key); };

  const gridKey = `${period}:${photoSize}:${rowHeight}`;
  const activeGrid = useRef(gridKey);
  useLayoutEffect(() => { activeGrid.current = gridKey; }, [gridKey]);
  const [gridLayout, setGridLayout] = useState<{
    key: string; period: typeof period; height: number; pinnedSummary?: boolean;
  }>();
  // Measure the header and entries separately. Opening the editor between
  // them must never switch a visible list to the compact summary.
  const [headerHeight, setHeaderHeight] = useState(0);
  const [entriesHeight, setEntriesHeight] = useState(0);
  const agendaHeight = headerHeight + entriesHeight;
  // While the next grid measures, keep the previous grid's agenda and café
  // artwork together. A pending measurement is not evidence of overflow.
  const canMeasureGrid = bodyHeight > 0 && weekdayHeight > 0;
  const measured = canMeasureGrid && !!gridLayout && entriesHeight > 0;
  const loadingAgenda = measured && gridLayout.key !== gridKey && !preview && !agendaCollapsed;
  const visiblePeriod = gridLayout?.period ?? period;
  const showSummary = preview || (winterCafe && visiblePeriod >= 21) || (!!gridRule && visiblePeriod === 28) ||
    (measured && (gridLayout.pinnedSummary ?? gridLayout.height + agendaHeight > bodyHeight + 1));
  const showInline = measured && !showSummary;
  const headerVisible = showInline && !agendaCollapsed;
  const agendaBackground = winterCafe && agenda.length > 0 ? 'rgba(6,12,24,.72)' : agendaSurface?.paper;
  const periodStep = controls.calendarIntro === 'period';
  const intro = useCalendarIntro((periodStep || (showInline && !agendaCollapsed)) && !adding ? controls.calendarIntro : undefined);
  const showPeriodGuide = intro === 'period';
  const guide = intro === 'period' ? undefined : intro;
  const cafeSpace = showSummary && measured ? Math.max(0, bodyHeight - gridLayout.height - 52) : null;
  useLayoutEffect(() => { onCafeSpace?.(cafeSpace); }, [onCafeSpace, cafeSpace]);
  const selectAgendaTab = (tab: PlannerCalendarTab) => {
    // A longer or shorter list should not close the current agenda when switching tabs.
    setGridLayout(layout => layout && { ...layout, pinnedSummary: showSummary });
    setAgendaTab(tab);
  };

  // A pinned footer covers the shoes in the full-screen café. Keep the same
  // agenda actions in the scroll content directly below the last date row.
  const compactAgenda = showSummary && <CalendarAgendaReveal collapsed={agendaCollapsed}><View style={styles.compactActions}>
    {loadingAgenda && <AgendaLayoutHint ink={agendaInk} />}
    <CalendarAgendaSummary controls={controls} today={today} linkedEvents={agendaLinkedEvents} accent={tabAccent} onAdd={openEditor} tab={agendaTab} onTabChange={selectAgendaTab} />
  </View></CalendarAgendaReveal>;

  // Match the agenda toggle's space on the opposite side, keeping the month over the middle tab.
  const centerMonth = (village || cafe || winterCafe) && !!controls.onToggleAgenda;
  const monthStyle = [styles.month, centerMonth && styles.villageMonth, { color: ink }];
  return <>
    {onMove && <View style={styles.heading}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('calendar.range.previous')} onPress={() => onMove(-1)} style={styles.arrow}>
        <Text style={[styles.arrowText, { color: ink }]}>‹</Text>
      </Pressable>
      {showPeriodGuide ? <View style={{ flex: 1 }}><CalendarPeriodGuide /></View>
        : gridRule || winterCafe ? <Text numberOfLines={1} adjustsFontSizeToFit={centerMonth} style={[monthStyle, styles.systemMonth]}>{months[anchor.getMonth()]} {anchor.getFullYear()}</Text>
        : <ThemedText useAppFontSize={false} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={centerMonth ? 0.65 : 0.8} style={monthStyle}>{months[anchor.getMonth()]} {anchor.getFullYear()}</ThemedText>}
      {controls.onToggleAgenda && <CalendarAgendaToggleButton control={{ collapsed: agendaCollapsed, onToggle: controls.onToggleAgenda }} color={ink} />}
      <Pressable accessibilityRole="button" accessibilityLabel={t('calendar.range.next')} onPress={() => onMove(1)} style={styles.arrow}>
        <Text style={[styles.arrowText, { color: ink }]}>›</Text>
      </Pressable>
    </View>}
    {!onMove && showPeriodGuide && <CalendarPeriodGuide />}
    <View accessibilityRole="tablist" style={styles.row} onLayout={event => setTabWidth(event.nativeEvent.layout.width / plannerPeriods.length)}>
      <Animated.View pointerEvents="none" style={[styles.indicator, { backgroundColor: cafe || winterCafe ? 'transparent' : tabAccent + '38' }, village && { backgroundColor: '#80D4C9', borderRadius: 4, borderWidth: 1.4, borderColor: ink }, indicatorStyle]}>
        {winterCafe ? <WinterCafeLight kind="period" /> : cafe ? <CafePeriodCup /> : village ? [8, 17, 26].map(left => <View key={left} style={{ position: 'absolute', top: -4, left, width: 3, height: 6, borderRadius: 2, backgroundColor: ink }} />) : <View style={[styles.underline, { backgroundColor: tabAccent }]} />}
      </Animated.View>
      {plannerPeriods.map(({ days, label }) => <Pressable key={label} accessibilityRole="tab" testID={`illustration-planner-period-${label}`}
        accessibilityState={{ selected: days === period }}
        accessibilityHint={showPeriodGuide ? t('comicDay.writingGuide.period') : undefined}
        onPress={() => {
          tapHaptic('select');
          if (periodStep) finishCalendarIntroStep('period');
          if (period === days) return;
          setAdding(false);
          scroll.current?.scrollTo({ y: 0, animated: false });
          onPeriodChange(days, focusKey);
        }}
        style={styles.periodTab}>
        <View style={styles.tabSurface}>
          <ThemedText useAppFontSize={false} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit style={[styles.tabText, { color: ink }, winterCafe && days === period && { color: winterCafeColors.lit, fontSize: 17 }, cafe && days === period && { color: '#000000', transform: [{ translateY: 2 }] }]}>{label}</ThemedText>
        </View>
        {showPeriodGuide && (days === 7 || days === 28) && <DiaryWritingGuide step="ring" />}
      </Pressable>)}
    </View>
    <View testID="planner-body" style={styles.body} onLayout={e => setBodyHeight(e.nativeEvent.layout.height)}>
      <ScrollView ref={scroll} testID="planner-scroll" scrollEnabled={adding || contentHeight > bodyHeight + 1}
        onLayout={e => { viewportHeight.current = e.nativeEvent.layout.height; }}
        onContentSizeChange={(_, height) => setContentHeight(height)} automaticallyAdjustKeyboardInsets nestedScrollEnabled bounces={false} showsVerticalScrollIndicator={false} style={styles.body}
        contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <Animated.View style={[styles.gridClip, gridStyle]}>
        <View testID="planner-date-grid" style={{ paddingBottom: 6 }}>
        {/* Remount only the measuring view, including for equal-height periods. */}
        {canMeasureGrid && <View key={gridKey} testID="planner-grid-measure" pointerEvents="none" style={StyleSheet.absoluteFill}
          onLayout={e => {
            const height = e.nativeEvent.layout.height;
            if (height <= 0 || activeGrid.current !== gridKey) return;
            // A newly expanded list must not slide up through the footer
            // from the previous compact grid's empty rows.
            const animate = gridLayout && (!showSummary || height > gridLayout.height);
            gridHeight.set(animate ? withTiming(height, periodMotion) : height);
            setGridLayout(previous => ({
              key: gridKey, period, height,
              pinnedSummary: previous?.period === period ? previous.pinnedSummary : undefined,
            }));
          }} />}
        <View testID="planner-weekdays" onLayout={e => setWeekdayHeight(e.nativeEvent.layout.height)} style={[styles.row, gridStroke]}>
          {weeks[0].map(day => <Text key={day.getDay()} style={[styles.weekday, { color: dateInk(day) }]}>{weekdays[day.getDay()]}</Text>)}
        </View>
        {weeks.map(week => <View key={getLocalDateKey(week[0])} style={[styles.week, single && styles.singleWeek, !single && gridStroke]}>
          <WeekBands days={week} height={numberHeight} />
          {week.map((day, column) => {
            const key = getLocalDateKey(day);
            const records = photos.get(key) ?? [];
            const photo = photoByDate.get(key);
            const isToday = key === todayKey;
            const showMonth = !single && (day.getDate() === 1 || (key === keys[0] && day.getMonth() !== anchor.getMonth()));
            const dateLabel = key + (records.length ? translateUiText(", 기록 있음") : '') + (marked.has(key) ? translateUiText(", 이벤트 또는 연동 일정 있음") : '');
            return <Pressable key={key} testID={`illustration-calendar-day-${key}`} accessibilityRole="button" accessibilityLabel={dateLabel} accessibilityState={{ selected: key === focusKey }}
              onPress={() => openDate(key)} style={[styles.day, spaciousFourWeeks && { minHeight: rowHeight }, gridRule && !single && column > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderColor: gridRule }]}>
              <View style={[styles.dateSurface, { height: numberHeight }, isToday && !posterDateStyle && styles.today, isToday && winterCafe && { borderColor: winterCafeColors.accent, minWidth: numberHeight }]}>
                {isToday && posterDateStyle && <PosterCalendarDateMark appearance={posterDateStyle} size={dateSize} top={(numberHeight - dateSize * 1.6) / 2} />}
                <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: winterCafe && isToday ? winterCafeColors.accent : dateInk(day), fontFamily: gridRule || winterCafe ? undefined : serif, fontSize: dateSize, ...(posterDateStyle ? { zIndex: 2 } : {}) }}>
                  {showMonth && <Text style={styles.monthMarker}>{months[day.getMonth()].slice(0, 3).toUpperCase()} </Text>}{day.getDate()}
                </Text>
              </View>
              <View style={styles.dotSpace}>{marked.has(key) && <View style={[styles.dot, winterCafe && { backgroundColor: winterCafeColors.accent }, posterDateStyle && { backgroundColor: posterDateStyle.accent }]} />}</View>
              {photo && <View style={[calendarPhotoFrame, { width: photoSize, height: photoSize }]}>
                <HeroCalendarPhoto uri={resolveHeroArtworkUri(photo)} skeletonColor={ink} />
                {village && <View pointerEvents="none" style={{ position: 'absolute', top: -1, right: 1, width: 10, height: 4, backgroundColor: '#F6CD68', borderColor: ink, borderWidth: 0.7, transform: [{ rotate: '23deg' }] }} />}
              </View>}
            </Pressable>;
          })}
        </View>)}
        </View>
        </Animated.View>
        {winterCafe && compactAgenda}
        <View testID="planner-agenda-header" onLayout={e => setHeaderHeight(e.nativeEvent.layout.height)}
          pointerEvents={headerVisible ? 'auto' : 'none'} accessibilityElementsHidden={!headerVisible}
          importantForAccessibility={headerVisible ? 'auto' : 'no-hide-descendants'}
          style={[!headerVisible && styles.hiddenAgenda, agendaColors && { paddingHorizontal: 16, paddingTop: 4 },
            agendaBackground && { backgroundColor: agendaBackground, borderTopLeftRadius: 16, borderTopRightRadius: 16 }]}>
          {loadingAgenda && headerVisible && <AgendaLayoutHint ink={agendaInk} />}
          <View style={styles.agendaHeader}>
            <ThemedText testID="planner-agenda-title" accessibilityRole="header"
              style={[styles.agendaTitle, { color: agendaInk }, guide && { opacity: 0 }]}>{agendaRange}</ThemedText>
            <CalendarQuickAddButton ink={agendaInk} onPress={openEditor} visible={headerVisible} guide={guide} />
          </View>
        </View>
        <View testID="planner-quick-editor" onLayout={positionEditor}
          style={headerVisible && { backgroundColor: agendaBackground }}>
          <CalendarEventReveal open={adding} naturalHeightAfterOpen>
            <CalendarEventEditor date={getLocalDateKey(today)} allowImportant
              colors={{ paper: (controls.agendaActionsTheme?.paper ?? '#FCFAF6') + 'CC', ink: controls.agendaActionsTheme?.ink ?? ink, rule: controls.agendaActionsTheme?.rule ?? '#B8C4BA' }}
              onCancel={() => setAdding(false)}
              onSave={(date, event, eventId) => {
                appendCanvasEvent(date, event, eventId);
                setAdding(false);
              }} />
          </CalendarEventReveal>
        </View>
        <View testID="planner-agenda-container" style={!showInline && styles.hiddenAgenda} pointerEvents={showInline ? 'auto' : 'none'}
          accessibilityElementsHidden={!showInline} importantForAccessibility={showInline ? 'auto' : 'no-hide-descendants'}>
        <CalendarAgendaReveal collapsed={agendaCollapsed}>
        <View testID="planner-agenda" onLayout={e => {
            const height = e.nativeEvent.layout.height;
            if (height > 0) setEntriesHeight(height);
          }}
          style={[agendaColors && { paddingHorizontal: 16, paddingBottom: 14 },
            agendaBackground && { backgroundColor: agendaBackground, borderBottomLeftRadius: 16, borderBottomRightRadius: 16 }]}>
          <WeeklyAgendaTabs winterCafe={winterCafe} village={village} entries={agenda} tab={agendaTab} onTabChange={selectAgendaTab} ink={agendaInk}
            linkedLoading={controls.linkedAgendaLoading} googleWeekStart={controls.googleWeekStart}
            guideConnections={guide === 'connect'}
            rule={controls.agendaTheme?.rule ?? '#92796A55'}
            renderEntry={({ date, event, linked }) => <View key={date + ':' + event.id}
              style={[styles.agendaRow, village && styles.villageEventPaper, controls.agendaTheme && { borderColor: controls.agendaTheme.rule }]}>
              <Pressable accessibilityRole="button" testID={`illustration-planner-event-${date}-${event.id}`}
                onPress={() => linked ? onOpenEvents(date, 'calendar') : onOpenEvents(date)} style={styles.agendaEvent}>
                <AgendaEventFields date={date} todayKey={todayKey} event={event}
                  dateStyle={[styles.agendaDate, { color: agendaInk }]} timeStyle={{ color: agendaInk, fontSize: 12 }}
                  titleStyle={[styles.agendaLabel, { color: agendaInk }]} />
              </Pressable>
              {event.important === true && <ImportantEventStar testID={`illustration-planner-star-${date}-${event.id}`} eventId={event.id}
                title={event.title} ink={agendaInk} active
                onPress={() => togglePlannerEventStar(date, event.id, linked)} />}
            </View>} />
        </View>
        </CalendarAgendaReveal>
        </View>
      </ScrollView>
      {!winterCafe && compactAgenda}
    </View>
  </>;
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  arrowText: { fontFamily: serif, fontSize: 27 },
  month: { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 22, lineHeight: 28 },
  villageMonth: { marginStart: agendaToggleWidth },
  systemMonth: { fontWeight: '500' },
  row: { flexDirection: 'row' },
  gridClip: { overflow: 'hidden' },
  indicator: { position: 'absolute', left: 0, top: 6, width: 38, height: 28, borderRadius: 14, alignItems: 'center' },
  periodTab: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  tabSurface: { minWidth: 38, paddingHorizontal: 8, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabText: { fontSize: 15, lineHeight: 20 },
  underline: { position: 'absolute', bottom: 2, width: 13, height: 1.5 },
  body: { flex: 1, minHeight: 0 },
  scrollContent: { paddingBottom: 12 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 10, paddingVertical: 5, letterSpacing: .5 },
  week: { flexDirection: 'row', marginVertical: 2 },
  singleWeek: { alignSelf: 'center', width: '45%' },
  day: { flex: 1, minWidth: 0, minHeight: 42, alignItems: 'center', paddingBottom: 2 },
  dateSurface: { justifyContent: 'center', borderRadius: 20, paddingHorizontal: 3, alignItems: 'center' },
  today: { borderWidth: 1, borderColor: '#A35E49' },
  monthMarker: { fontFamily: serif, fontSize: 9 },
  dotSpace: { height: 7, justifyContent: 'center' },
  dot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#A35E49' },
  compactActions: { paddingTop: 4, paddingBottom: 6 },
  hiddenAgenda: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0 },
  agendaHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  agendaTitle: { flex: 1, fontSize: 16, fontWeight: '600' },
  villageEventPaper: { backgroundColor: 'rgba(242, 238, 227, 0.76)' },
  agendaRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#92796A55' },
  agendaEvent: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
  agendaDate: { minWidth: 38, fontSize: 13, fontVariant: ['tabular-nums'] },
  agendaLabel: { flexShrink: 1, fontSize: 15 },
});
