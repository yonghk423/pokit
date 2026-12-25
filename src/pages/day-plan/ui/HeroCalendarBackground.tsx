import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { WINTER_CAFE } from '../model/winterCafe';
import { AgendaGuideEnabled } from './CalendarAgendaToggle';
import { colorCalendar, isPlainCalendar } from '../model/colorCalendars';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { IllustrationPlanner } from './IllustrationPlanner';
import type { PlannerControls, RenderCalendarRange } from '../model/illustrationPlanner';
import { CalendarPlansPanel, PlanAccentContext, PlanContext, readPlans } from './CalendarRangePlans';
import { freePhotoCalendar } from '../model/freePhotoCalendars';
import { FreePhotoCalendarPaper } from './FreePhotoCalendarPaper';
import { isPremiumPaper, isRaisedCalendar } from '../model/premiumCalendarPapers';
import { updateCalendarWidget } from '../model/calendarWidgetSnapshot';
import { CompactCalendarWidgetSync } from './CompactCalendarWidgetSync';
import { useCanvasEventDates } from '../model/heroCanvasEvents';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { calendarDaySections } from '@features/apple-calendar/calendarDates';
import { useTranslation } from '@shared/lib/i18n';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HeroIllustrationCalendar } from './HeroIllustrationCalendar';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { markCalendarPanelOpened, readCalendarGuide, subscribeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { CalendarNotesHint, calendarHintSpace } from './CalendarNotesHint';
import { HeroCalendarNote } from './HeroCalendarNote';
import { calendarNoteStyle } from '../model/calendarNoteStyle';
import { useCalendarPhotosHidden } from '@shared/lib/calendarLayoutPreferences';
import { Animated, Keyboard, type NativeScrollEvent, type NativeSyntheticEvent, Platform, ScrollView, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { CalendarPaper } from './HeroCalendarDesigns';
import { DayPlanCanvasContext } from '../model/dayPlanHeaderActions';
import { isIllustrationCalendarDesign, CITY_CALENDAR_THEMES, useHeroCalendarDesign } from '../model/heroCalendarDesign';
import type { ComicDiary } from '../lib/heroDiaryStorage';

/** Measure the available canvas before painting, avoiding a provisional calendar size. */
function rememberViewport(target: { current: { width: number; height: number } }, size: { width: number; height: number }) {
  target.current = size;
}

export function HeroCalendarBackground({ visible = true, focused = true, planner, lastVisibleSize, date, month, selectedDate, diaries, onSelectDate, onPreviousMonth, onNextMonth, bottomInset = 0 }: { planner?: PlannerControls; focused?: boolean; lastVisibleSize?: { current: { width: number; height: number } }; visible?: boolean; date: Date; month: Date; selectedDate?: string; isDark: boolean; diaries: ComicDiary[]; onSelectDate: (date: string) => void; bottomInset?: number; onPreviousMonth?: () => void; onNextMonth?: () => void }) {
  const { locale } = useTranslation();
  const [plans,setPlans]=useState(readPlans);
  const [plansOpen,setPlansOpen]=useState(false);
  useDraftReset([visible, focused], () => {
    if (visible && focused) setPlans(readPlans());
    else setPlansOpen(false);
  }, { onMount: false });
  const hidePhotos = useCalendarPhotosHidden();
  const displayDiaries = useMemo(() => hidePhotos
    ? diaries.map(diary => ({ ...diary, scenes: diary.scenes.map(scene => ({ ...scene, artworkUri: undefined })) }))
    : diaries, [diaries, hidePhotos]);
  const year = month.getFullYear(), monthIndex = month.getMonth();
  const linked = useDeviceEvents(year, monthIndex, locale === 'ko', true, true);
  const separateAgendaMonth = !!planner &&
    (month.getFullYear() !== date.getFullYear() || month.getMonth() !== date.getMonth());
  const agendaLinked = useDeviceEvents(date.getFullYear(), date.getMonth(), locale === 'ko', separateAgendaMonth, true);
  const agendaSource = separateAgendaMonth ? agendaLinked : linked;
  const agendaLinkedEvents = agendaSource.events;
  const localEventDates = useCanvasEventDates(year, monthIndex);
  const eventDates = useMemo(() => {
    const sections = calendarDaySections(linked.events, new Date(year, monthIndex, 1), new Date(year, monthIndex + 1, 1));
    return [...new Set([...localEventDates, ...sections.map(section => section.key)])];
  }, [localEventDates, linked.events, year, monthIndex]);
  const insets = useSafeAreaInsets();
  const design = useHeroCalendarDesign();
  useEffect(() => {
    if (visible && focused && !linked.loading) updateCalendarWidget({ design, month, today: date, diaries, eventDates });
  }, [visible, focused, design, month, date, diaries, eventDates, linked.loading]);
  const freePhoto = freePhotoCalendar(design);
  const illustrated = isIllustrationCalendarDesign(design);
  const themeId = CITY_CALENDAR_THEMES.find(theme => theme.design === design)?.themeId ?? '01-rush-hour-commute';
  const basicCream = isPlainCalendar(design);
  const paperDesign = basicCream || isPremiumPaper(design) || design === 'clipboard' || design === 'bold' || design === 'grid' || design === 'photo' || design === 'weather' ? design : 'bold';
  const [measuredSize, setPaperSize] = useState(() => lastVisibleSize?.current ?? { width: 0, height: 0 });
  const windowSize = useWindowDimensions();
  // The iOS home artwork fills the window behind the floating tab bar.
  // Its offscreen ScrollView must keep that same viewport on the diary.
  const fullWindowCalendar = Platform.OS === 'ios' && !!lastVisibleSize && (illustrated || !!freePhoto);
  const paperSize = fullWindowCalendar
    ? { width: windowSize.width, height: windowSize.height + (illustrated ? 0 : 24) }
    : measuredSize;
  const root = useRef<View>(null);
  const [rootTop, setRootTop] = useState(0);
  const shellCanvas = useContext(DayPlanCanvasContext);
  const headingClearance = shellCanvas
    ? Math.max(0, insets.top + ((shellCanvas.calendarHeaderHeight ?? shellCanvas.headerHeight) || 44) + 14 - rootTop)
    : 0;
  const [quickEditorActive, onQuickEditorActive] = useState(false);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    if (!visible) return;
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', event => {
      if (quickEditorActive) return;
      setKeyboardHeight(event.endCoordinates.height);
      setKeyboardTop(event.endCoordinates.screenY);
      root.current?.measureInWindow((_x, y) => setRootTop(y));
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => { setKeyboardHeight(0); setKeyboardTop(null); });
    return () => { show.remove(); hide.remove(); };
  }, [visible, quickEditorActive]);
  const paperWidth = paperSize.width;
  const scroll = useRef<ScrollView>(null);
  const userDrag = useRef(false);
  const notesDrag = useRef(false);
  const noteStyle = calendarNoteStyle(design);
  const noteTopClearance = Math.max(12, headingClearance, insets.top + 12 - rootTop);
  const noteHeight = keyboardHeight > 0
    ? Math.max(180, (keyboardTop === null ? paperSize.height - keyboardHeight : keyboardTop - rootTop) - insets.top - 12)
    : Math.max(0, paperSize.height - noteTopClearance);
  // The entire original viewport precedes the note, so nothing peeks out before a drag.
  const calendarHeight = paperSize.height;
  const panelHeight = Math.round(calendarHeight * .52);
  // Keep the nested iOS scroll edge below the status bar. The artwork can
  // still draw above it. Subtract the same inset from the preceding panel
  // so the calendar origin and both swipe distances stay unchanged.
  const scrollTop = fullWindowCalendar && design === WINTER_CAFE && parseInt(String(Platform.Version), 10) >= 26
    ? Math.max(0, insets.top - rootTop) : 0;
  const scrollStyle: ViewStyle = lastVisibleSize
    ? { position: 'absolute', top: scrollTop, left: 0, width: paperWidth, height: calendarHeight - scrollTop,
        ...(scrollTop > 0 && { overflow: 'visible' }) }
    : { flex: 1 };
  const calendarOffset = useMemo(() => ({ x: 0, y: panelHeight }), [panelHeight]);
  const [calendarCentered, setCalendarCentered] = useState(true);
  const [notesRevealed, setNotesRevealed] = useState(false);
  const [scrollY] = useState(() => new Animated.Value(0));
  useDraftReset([visible, panelHeight, scrollY], () => {
    if (!visible) {
      setKeyboardHeight(0);
      setKeyboardTop(null);
      setNotesRevealed(false);
    }
    setPlansOpen(false);
    setCalendarCentered(true);
  }, { onMount: false });
  useLayoutEffect(() => {
    userDrag.current = false;
    notesDrag.current = false;
    scrollY.setValue(panelHeight);
    scroll.current?.scrollTo({ y: panelHeight, animated: false });
  }, [visible, panelHeight, scrollY]);
  const expandedOffset = keyboardHeight > 0 ? calendarHeight - insets.top - 12 : noteHeight;
  const paperCenterProgress = useMemo(() => scrollY.interpolate({
    inputRange: [0, Math.max(1, panelHeight), Math.max(1, panelHeight) + Math.max(1, expandedOffset)],
    outputRange: [0, 1, 2],
    extrapolate: 'clamp',
  }), [scrollY, panelHeight, expandedOffset]);
  const hintEligible = visible && focused && paperWidth > 0 && calendarHeight > 0;
  const [agendaCollapsed, setAgendaCollapsed] = useState(false);
  const step = useSyncExternalStore(subscribeDiaryWritingGuide, readCalendarGuide, readCalendarGuide);
  const canGuide = hintEligible && keyboardHeight === 0 && !quickEditorActive;
  const agendaVisible = canGuide && calendarCentered && !plansOpen;
  const calendarIntro = planner && step !== 'notes' && step !== 'plans' ? step : undefined;
  const hintVisible = agendaVisible && step === 'notes';
  const plansHintVisible = agendaVisible && step === 'plans';
  const plansHintTop = illustrated || freePhoto ? Math.max(headingClearance, insets.top + 42 - rootTop, 0) : 0;
  // The calendar stays mounted behind the diary. Keep its measured grid
  // intact while only hiding the hint itself.
  const hintSpace = step === 'notes' && keyboardHeight === 0 ? calendarHintSpace : 0;
  const plansClearance = step === 'plans' && keyboardHeight === 0 ? plansHintTop + calendarHintSpace : 0;
  const openNotes = useCallback(() => {
    userDrag.current = false;
    setCalendarCentered(false);
    setNotesRevealed(true);
    markCalendarPanelOpened('notes');
    scroll.current?.scrollTo({ y: panelHeight + expandedOffset, animated: true });
  }, [panelHeight, expandedOffset]);
  const openPlans = useCallback(() => {
    userDrag.current = false;
    setCalendarCentered(false);
    markCalendarPanelOpened('plans');
    scroll.current?.scrollTo({ y: 0, animated: true });
  }, []);
  const returnFromPlans = useCallback(() => {
    userDrag.current = false;
    markCalendarPanelOpened('plans');
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: panelHeight, animated: true });
  }, [panelHeight]);
  useEffect(() => {
    if (!hintEligible) userDrag.current = false;
  }, [hintEligible]);
  const wasKeyboardVisible = useRef(false);
  useEffect(() => {
    const keyboardVisible = keyboardHeight > 0;
    const keyboardJustClosed = wasKeyboardVisible.current && !keyboardVisible;
    wasKeyboardVisible.current = keyboardVisible;
    if (visible && !plansOpen && (keyboardVisible || (keyboardJustClosed && notesRevealed))) {
      scroll.current?.scrollTo({ y: panelHeight + expandedOffset, animated: true });
    }
  }, [visible, keyboardHeight, panelHeight, expandedOffset, plansOpen, notesRevealed]);
  const onCalendarScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = event.nativeEvent.contentOffset.y;
    scrollY.setValue(y);
    setCalendarCentered(Math.abs(y - panelHeight) <= 4);
    setPlansOpen(y < panelHeight - 8);
    if (notesDrag.current && visible) setNotesRevealed(y > panelHeight + 4);
    if (!userDrag.current || !hintEligible || keyboardHeight > 0) return;
    if (y <= 4) {
      userDrag.current = false;
      markCalendarPanelOpened('plans');
    } else if (y >= panelHeight + expandedOffset - 4) {
      userDrag.current = false;
      markCalendarPanelOpened('notes');
    }
  }, [panelHeight, expandedOffset, scrollY, hintEligible, keyboardHeight, visible]);
  const onMovePeriod = planner?.onMovePeriod;
  const calendarSwipe = useMemo(() => Gesture.Pan()
    .enabled(Boolean(onMovePeriod || onPreviousMonth || onNextMonth))
    .maxPointers(1)
    .activeOffsetX([-18, 18])
    .failOffsetY([-16, 16])
    .runOnJS(true)
    .onEnd(({ translationX, translationY }, success) => {
      if (!success || Math.abs(translationX) < 45 || Math.abs(translationX) < Math.abs(translationY) * 1.5) return;
      if (onMovePeriod) onMovePeriod(translationX < 0 ? 1 : -1);
      else if (translationX < 0) onNextMonth?.();
      else onPreviousMonth?.();
    }), [onMovePeriod, onNextMonth, onPreviousMonth]);
  // Keep the paper and its navigation at the same coordinates in every period.
  const layoutKey = [design, paperWidth, calendarHeight, bottomInset, hintSpace, month.getTime()].join(':');
  const agendaTheme = { paper: noteStyle.headerPaper ?? noteStyle.paper, ink: noteStyle.headerInk ?? noteStyle.ink,
    rule: noteStyle.rule, accent: noteStyle.accent };
  const { paper, ink, rule, accent } = noteStyle;
  const toggleAgenda = useCallback(() => setAgendaCollapsed(value => !value), []);
  const agendaControl = planner ? { collapsed: agendaCollapsed, onToggle: toggleAgenda } : undefined;
  const photoSummaryThemes: Partial<Record<string, PlannerControls['agendaSummaryTheme']>> = {
    [WINTER_CAFE]: { ink, rule: 'transparent', accent },
    'jet-black-still-life': { paper, ink, rule: '#777777', accent },
    'mono-cafe': { ink: '#FAF3E7', rule: '#AAA49B', accent: '#DDD5C9' },
    'pink-vinyl': { ink: '#FFF7F0', rule: '#FFD5E3', accent: '#FFE1EB' },
    'daylight-cassette': { paper, ink, rule, accent: '#477F9B' },
    'mint-sneakers': { ink: '#42685E', rule: '#C9DCD1', accent: '#548978' },
  };
  const agendaSummaryTheme = photoSummaryThemes[design] ?? colorCalendar(design);
  const rangeControls = planner && { ...planner, agendaCollapsed, onToggleAgenda: toggleAgenda, agendaTheme, agendaSummaryTheme, agendaActionsTheme: { paper, ink, rule, accent }, layoutKey, onQuickEditorActive,
    linkedAgendaLoading: agendaSource.loading,
    googleWeekStart: agendaSource.googleConnected && !agendaSource.error
      ? buildWeekCalendarRow(date)[0].getTime() : undefined,
    calendarIntro: agendaVisible ? calendarIntro : undefined };
  // Non-illustrated papers extend 24pt below the shell. Measure tab clearance
  // from the shell edge even when the opening hint is dismissed.
  const paperBleed = illustrated || basicCream ? 0 : 24;
  const tabClearance = planner ? paperBleed : 0;
  // The home tab bar overlays artwork and photo themes. For paper themes it
  // already shortens the measured viewport, so only undo the paper bleed.
  const paperBottomInset = lastVisibleSize ? paperBleed
    : planner ? bottomInset + tabClearance
      : paperDesign === 'mint-planner' || paperDesign === 'spiral-plan' ? 24
        : isRaisedCalendar(paperDesign) ? bottomInset / 2
          : paperDesign === 'photo' ? Math.min(bottomInset, 72) : bottomInset;
  const tabAccent = noteStyle.id === 'city' ? undefined : noteStyle.accent;
  const renderRange: RenderCalendarRange | undefined = rangeControls ? (width, ink) => (
    <IllustrationPlanner village={design === 'basic-cream'} controls={rangeControls} anchor={month} today={date} diaries={displayDiaries}
      agendaSurface={design === 'kissing-shadows' ? { paper: '#FAEBCBD9', ink }
        : design === 'daylight-cassette' ? { paper, ink } : undefined}
      linkedEvents={linked.events} agendaLinkedEvents={agendaLinkedEvents} width={width} ink={ink} tabAccent={design === 'basic-cream' ? '#A78968' : tabAccent} gridRule={basicCream ? rule : undefined} onSelectDate={onSelectDate}
      onMove={basicCream ? delta => { tapHaptic('select'); if (delta < 0) onPreviousMonth?.(); else onNextMonth?.(); } : undefined} />
  ) : undefined;
  // Stay in the shell's normal flow: its measured header is the upper boundary.
  return <View ref={root} collapsable={false} testID="hero-calendar-applied-design" style={{ flex: 1, backgroundColor: basicCream || design === WINTER_CAFE ? paper : undefined, marginTop: illustrated || freePhoto ? 0 : 8, marginBottom: -paperBleed, alignItems: 'stretch', overflow: 'hidden' }}>
    {visible && <View testID="calendar-viewport-measure" collapsable={false} pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onLayout={({ nativeEvent: { layout } }) => {
      if (layout.width <= 0 || layout.height <= 0) return;
      const size = { width: layout.width, height: layout.height };
      root.current?.measureInWindow((_x, y) => setRootTop(y));
      if (lastVisibleSize) rememberViewport(lastVisibleSize, size);
      setPaperSize(previous => previous.width === size.width && previous.height === size.height ? previous : size);
    }} />}
    {lastVisibleSize && <CompactCalendarWidgetSync design={design} today={date} />}
    <AgendaGuideEnabled.Provider value={agendaVisible && !calendarIntro && !hintVisible && !plansHintVisible}>
    <PlanAccentContext.Provider value={noteStyle.accent}><PlanContext.Provider value={plans}>{paperWidth > 0 && paperSize.height > 0 ? <ScrollView key={lastVisibleSize ? panelHeight : undefined} ref={scroll} testID="calendar-note-scroll" contentOffset={calendarOffset} onScroll={onCalendarScroll} onScrollBeginDrag={event => {
        notesDrag.current = true;
        // A second drag can continue an unfinished swipe before the calendar snaps back.
        const y = event.nativeEvent.contentOffset.y;
        userDrag.current = y > 4 && y < panelHeight + expandedOffset - 4;
      }} scrollEventThrottle={16} style={scrollStyle} showsVerticalScrollIndicator={false} snapToOffsets={keyboardHeight > 0 ? undefined : [0, panelHeight, panelHeight + expandedOffset]} decelerationRate="fast" disableIntervalMomentum bounces={false} directionalLockEnabled keyboardShouldPersistTaps="handled" scrollEnabled={visible && keyboardHeight === 0} keyboardDismissMode="none" automaticallyAdjustKeyboardInsets={false} contentInsetAdjustmentBehavior="never">
    <CalendarPlansPanel theme={noteStyle} plans={plans} onSave={setPlans} month={month} open={plansOpen}
      onTutorialComplete={returnFromPlans} topInset={Math.max(0, insets.top + 42 - rootTop - scrollTop)} maxHeight={panelHeight - scrollTop}/>
    <GestureDetector gesture={calendarSwipe}>
      <View collapsable={false} style={{ width: paperWidth, height: calendarHeight, overflow: 'hidden' }}>
        <View style={{ width: paperWidth, height: paperSize.height, paddingTop: illustrated || freePhoto ? 0 : plansClearance }}>
          {freePhoto ? <FreePhotoCalendarPaper minimumHeadingTop={Math.max(headingClearance, plansClearance)}
            agendaControl={agendaControl} renderRange={renderRange} bottomInset={bottomInset + tabClearance}
            eventDates={eventDates} background design={design} width={paperWidth} height={Math.max(1, paperSize.height - hintSpace)}
            month={month} today={date} diaries={displayDiaries} onSelectDate={onSelectDate}
            onPreviousMonth={onPreviousMonth} onNextMonth={onNextMonth} />
          : illustrated ? <HeroIllustrationCalendar selectedDate={selectedDate} tabAccent={tabAccent} planner={rangeControls}
            linkedEvents={linked.events} agendaLinkedEvents={agendaLinkedEvents} bottomInset={bottomInset + hintSpace + tabClearance}
            themeId={themeId} onMoveMonth={delta => { if (delta < 0) onPreviousMonth?.(); else onNextMonth?.(); }}
            topInset={Math.max(insets.top, headingClearance - (design === WINTER_CAFE ? 14 : 0), plansClearance)} width={paperWidth} height={paperSize.height}
            month={month} today={date} diaries={displayDiaries} eventDates={eventDates} onSelectDate={onSelectDate} />
          : <CalendarPaper agendaControl={agendaControl} renderRange={renderRange} viewportHeight={calendarHeight}
            paperCenterProgress={paperCenterProgress} design={paperDesign} month={month} today={date} diaries={displayDiaries}
            eventDates={eventDates} onSelectDate={onSelectDate} layoutWidth={paperWidth}
            layoutHeight={Math.max(1, paperSize.height - hintSpace - plansClearance - paperBottomInset)}
            wallpaper onPreviousMonth={onPreviousMonth} onNextMonth={onNextMonth} />}
        </View>
        {plansHintVisible && <CalendarNotesHint edge="top" inset={plansHintTop} ink={noteStyle.ink} paper={noteStyle.paper} onOpen={openPlans} />}
        {hintVisible && <CalendarNotesHint inset={illustrated || freePhoto ? bottomInset + tabClearance : paperBottomInset}
          ink={noteStyle.ink} paper={noteStyle.paper} onOpen={openNotes} />}
      </View>
    </GestureDetector>
    <View style={!notesRevealed && { opacity: 0 }} pointerEvents={notesRevealed ? 'auto' : 'none'}
      accessibilityElementsHidden={!notesRevealed} importantForAccessibility={notesRevealed ? 'auto' : 'no-hide-descendants'}>
      <HeroCalendarNote design={design} active={notesRevealed && hintEligible} height={noteHeight}
        bottomInset={keyboardHeight > 0 ? 0 : bottomInset} keyboardVisible={keyboardHeight > 0} onFocus={openNotes} />
    </View>
    {keyboardHeight > 0 && <View pointerEvents="none" style={{ height: keyboardHeight + 56, backgroundColor: noteStyle.paper }} />}
    </ScrollView> : null}</PlanContext.Provider></PlanAccentContext.Provider>
    </AgendaGuideEnabled.Provider>
  </View>;
}
