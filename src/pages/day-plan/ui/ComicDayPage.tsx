import { ThemedText } from '@shared/ui/themed-text';
import { colorCalendar } from '../model/colorCalendars';
// AI 추천 일시 중지. 전구와 추천 시트를 함께 제외한다.
// import { AssistantMark } from '@features/daily-recommendation/AssistantMark';
// import { AssistantRecommendationSheet } from '@features/daily-recommendation/AssistantRecommendationSheet';
import { Image } from 'expo-image';
import { useDiaryTheme } from '../model/diaryTheme';
import type { CalendarFilter } from './LinkedCalendarList';
import { ProDiaryDecoration } from './ProDiaryDecoration';
import { CAMERA_PRINT_DURATION } from './HeroCameraPrintAnimation';
import { scheduleIdleTask } from '@shared/lib/scheduleIdleTask';
import { loadOtherStoryDays, type StoryDay } from '../lib/heroNoteArchive';
import { HeroCanvasNote, type CanvasTab } from './HeroCanvasNote';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shiftPlannerMonth, type PlannerPeriod } from '../model/illustrationPlanner';
import { addDaysToLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { setCalendarBackdropVisible, supportsCalendarPlanner, useHeroCalendarDesign } from '../model/heroCalendarDesign';
// import { calendarHeaderInk } from '../model/calendarHeaderInk';
import { HeroAppliedCalendarIcon } from './HeroAppliedCalendarIcon';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';
import { useWallpaperStore } from '@shared/lib/wallpaper/wallpaperStore';
import { DIARY_DATE_FONT_SIZE } from '@shared/lib/ui-font';
import { HeroCharacterPickerActionContext } from '../model/heroCharacterPickerAction';
import { getLocalDateKey } from '@entities/day-plan';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { RetroFlatColors } from '@shared/config/retroFlat';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
// import { Animated, useAnimatedValue } from 'react-native';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';

import {
  AnnouncementHomeOverlay,
  useAnnouncementHomeNudge,
} from '@features/announcement-home-nudge';

import { DayPlanHeaderCenterActionsContext, DayPlanShellBackgroundContext, DayPlanWeatherActionsContext, useDayPlanHeaderActions } from '../model/dayPlanHeaderActions';
// import { DayPlanSettingsActionsContext } from '../model/dayPlanHeaderActions';
import { useDayPlanTabBridge } from '../model/dayPlanTabBridge';
import { IndependentComicPlanner, type ComicDiaryHandle } from './IndependentHeroPlanner';

/** 하단 탭 — 오늘의 주인공(만화 일기) 전용 화면 */
export function ComicDayPage() {
  const diaryFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const [printingUri, setPrintingUri] = useState<string | null>(null);
  useEffect(() => {
    if (!printingUri) return;
    const timer = setTimeout(() => setPrintingUri(null), CAMERA_PRINT_DURATION);
    return () => clearTimeout(timer);
  }, [printingUri]);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const { generationJob, historyCreate, historyPhotoDate, historyEntry, diaryDate, calendarWidget, dailyReminder, assistantReminder } = useLocalSearchParams<{
    generationJob?: string; historyCreate?: string; historyPhotoDate?: string; historyEntry?: string;
    diaryDate?: string; calendarWidget?: string; dailyReminder?: string; assistantReminder?: string;
  }>();
  const isDark = useColorScheme() === 'dark';
  const today = useTodayDate();
  const todayKey = getLocalDateKey(today);
  const [carouselDay, setCarouselDay] = useState<string | null>(null);
  const overviewOpen = carouselDay !== todayKey;
  const setOverviewOpen = useCallback((open: boolean) => setCarouselDay(open ? null : todayKey), [todayKey]);
  const [chosenDate, setChosenDate] = useState<string | null>(null);
  const selectedDate = chosenDate ?? todayKey;
  const [gridAnchor, setGridAnchor] = useState<string | null>(null);
  const anchorDate = gridAnchor ?? selectedDate;
  const calendarMonth = useMemo(() => parseLocalDateKeyToDate(anchorDate)!, [anchorDate]);
  const calendarDesign = useHeroCalendarDesign();
  const hasPlanner = supportsCalendarPlanner(calendarDesign);
  const [period, setPeriod] = useState<PlannerPeriod>(14);
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('story');
  const monthlyStory = canvasTab === 'story';
  const calendarFilterState = useState<CalendarFilter>('all');
  const moveMonth = useCallback((delta: number) => {
    setGridAnchor(null);
    setChosenDate(current =>
      getLocalDateKey(shiftPlannerMonth(parseLocalDateKeyToDate(current ?? todayKey)!, delta)));
  }, [todayKey]);
  const movePeriod = (delta: number) => {
    setGridAnchor(null);
    setChosenDate(current =>
    addDaysToLocalDateKey(current ?? todayKey, delta * period));
  };
  const calendarSize = useRef({ width: 0, height: 0 });
  const calendarSurface = colorCalendar(calendarDesign)?.paper ?? (calendarDesign === 'basic-cream' ? '#F2EEE3' : '#FAFAF6');
  const setShellBackground = useContext(DayPlanShellBackgroundContext);
  const [calendarVisible, updateCalendarVisible] = useState(true);
  useLayoutEffect(() => { setCalendarBackdropVisible(true); }, []);
  const setCalendarVisible = useCallback((visible: boolean) => {
    setShellBackground?.(visible ? calendarSurface : isDark ? null : '#F7F6F4');
    setCalendarBackdropVisible(visible);
    updateCalendarVisible(visible);
  }, [calendarSurface, isDark, setShellBackground]);
  const [storyMonth, setStoryMonth] = useState<{ date: string; days: StoryDay[] } | null>(null);
  const storyVisible = !calendarVisible && diaryFocused;
  if (!storyVisible && storyMonth !== null) setStoryMonth(null);
  useEffect(() => {
    if (!storyVisible || !monthlyStory || storyMonth?.date === selectedDate) return;
    const task = scheduleIdleTask(() => setStoryMonth({ date: selectedDate, days: loadOtherStoryDays(selectedDate) }));
    return () => task.cancel();
  }, [storyVisible, monthlyStory, selectedDate, storyMonth?.date]);
  const storyDays = storyMonth?.date === selectedDate ? storyMonth.days : undefined;
  const extraNoteHeight = monthlyStory && storyDays?.length ? 52 : 0;
  const [photoActive, setPhotoActive] = useState(false);
  const onPhotoEntryChange = useCallback((active: boolean) => {
    setPhotoActive(active);
    if (active) setCarouselDay(null);
  }, []);
  const [headerCharacterList, setHeaderCharacterList] = useState<ReactNode>(null);
  const plannerRef = useRef<ComicDiaryHandle>(null);
  useFocusEffect(useCallback(() => {
    // Preserve an in-progress photo edit; open the calendar after it is dismissed.
    if (calendarWidget !== '1' || photoActive) return;
    Keyboard.dismiss();
    setCalendarVisible(true);
    router.setParams({ calendarWidget: undefined });
  }, [calendarWidget, photoActive, router, setCalendarVisible]));
  // 예전 알림 경로도 오늘의 메인 캘린더로 복귀한다. 사진 편집 중에는 종료까지 기다린다.
  useFocusEffect(useCallback(() => {
    if ((!dailyReminder && !assistantReminder) || photoActive) return;
    Keyboard.dismiss();
    setCalendarVisible(true);
    setGridAnchor(null);
    setChosenDate(null);
    setCanvasTab('story');
    router.setParams({ dailyReminder: undefined, assistantReminder: undefined });
  }, [dailyReminder, assistantReminder, photoActive, router, setCalendarVisible]));
  const selectCalendarDate = useCallback((date: string, openEvents: boolean | 'calendar' = false) => {
    setCanvasTab(openEvents === 'calendar' ? 'calendar' : openEvents ? 'event' : 'story');
    setOverviewOpen(true);
    setChosenDate(date);
    setCalendarVisible(false);
  }, [setCalendarVisible, setOverviewOpen]);
  const characterPicker = useContext(HeroCharacterPickerActionContext);
  useFocusEffect(useCallback(() => {
    if (!historyCreate) return;
    plannerRef.current?.openNewDiary();
    router.setParams({ historyCreate: undefined });
  }, [historyCreate, router]));
  useFocusEffect(useCallback(() => {
    if (!diaryDate || !/^\d{4}-\d{2}-\d{2}$/.test(diaryDate)) return;
    selectCalendarDate(diaryDate);
    router.setParams({ diaryDate: undefined });
  }, [diaryDate, router, selectCalendarDate]));
  useFocusEffect(useCallback(() => {
    if (!historyPhotoDate || !parseLocalDateKeyToDate(historyPhotoDate)) return;
    if (calendarVisible || selectedDate !== historyPhotoDate) {
      selectCalendarDate(historyPhotoDate);
      return;
    }
    // The planner is keyed by date. Open the album after the target day's planner mounts.
    plannerRef.current?.openNewDiary();
    router.setParams({ historyPhotoDate: undefined });
  }, [calendarVisible, historyPhotoDate, router, selectCalendarDate, selectedDate]));
  const registerPhoto = characterPicker?.registerPhoto;
  // Other tabs queue the camera intent before navigating. Consume it only
  // after the main screen has focus and its planner ref is mounted again.
  useFocusEffect(useCallback(() => {
    registerPhoto?.(() => plannerRef.current?.openCharacterPicker());
    return () => registerPhoto?.(null);
  }, [registerPhoto]));
  const registerHome = characterPicker?.register;
  useFocusEffect(useCallback(() => {
    registerHome?.(() => plannerRef.current?.openSceneEntry(true));
    return () => registerHome?.(null);
  }, [registerHome]));
  const setPhotoTabActive = characterPicker?.setPhotoActive;
  useLayoutEffect(() => { setPhotoTabActive?.(photoActive); return () => setPhotoTabActive?.(false); }, [photoActive, setPhotoTabActive]);
  const announcementHome = useAnnouncementHomeNudge();
  const registerHeaderActions = useDayPlanHeaderActions();
  const registerCenterActions = useContext(DayPlanHeaderCenterActionsContext);
  const registerWeatherActions = useContext(DayPlanWeatherActionsContext);
  const { registerComicDiaryLight, tabBarHeight } = useDayPlanTabBridge();

  const tone = isDark ? RetroFlatColors.dark : RetroFlatColors.light;
  const ink = tone.text;
  const muted = tone.textMuted;
  const hasWallpaper = useWallpaperStore(state => !!state.wallpaper);
  const drawnBackground = useDiaryTheme('background');
  const surface = hasWallpaper ? 'transparent' : isDark ? tone.bg : 'transparent';

  useLayoutEffect(() => {
    setShellBackground?.(calendarVisible ? calendarSurface : isDark ? null : '#F7F6F4');
    registerComicDiaryLight(!isDark);
    return () => {
      setShellBackground?.(null);
      registerComicDiaryLight(false);
    };
  }, [calendarVisible, calendarSurface, isDark, setShellBackground, registerComicDiaryLight]);

  const moveDiaryMonth = useCallback((delta: number) => {
    Keyboard.dismiss();
    tapHaptic('select');
    moveMonth(delta);
    setOverviewOpen(true);
  }, [moveMonth, setOverviewOpen]);

  const todayButton = useMemo(() => calendarVisible || photoActive ? null : <View style={styles.monthNavigation}>
    <Pressable testID="comic-previous-day" accessibilityRole="button" accessibilityLabel={t('comicCalendar.previous')} onPress={() => moveDiaryMonth(-1)} style={styles.monthArrow}><ThemedText style={{ color: ink, fontSize: 28 }}>‹</ThemedText></Pressable>
    <View testID="comic-date-navigation" style={styles.monthTitle}>
      {diaryFocused && <ProDiaryDecoration slot="date" style={{ left: 0, top: 0, width: '100%', height: 44 }} />}
      <ThemedText numberOfLines={1} adjustsFontSizeToFit style={{ color: ink, fontSize: DIARY_DATE_FONT_SIZE, lineHeight: 36, textAlign: 'center' }}>
        {selectedDate.slice(0, 7).replace(/-/g, '.')}
      </ThemedText>
    </View>
    <Pressable testID="comic-next-day" accessibilityRole="button" accessibilityLabel={t('comicCalendar.next')} onPress={() => moveDiaryMonth(1)} style={styles.monthArrow}><ThemedText style={{ color: ink, fontSize: 28 }}>›</ThemedText></Pressable>
  </View>, [ink, selectedDate, calendarVisible, photoActive, moveDiaryMonth, diaryFocused, t]);
  useLayoutEffect(() => { registerCenterActions?.(todayButton); return () => registerCenterActions?.(null); }, [registerCenterActions, todayButton, calendarVisible]);
  /* AI 추천 일시 중지
  const { locale } = useTranslation();
  const registerSettingsActions = useContext(DayPlanSettingsActionsContext);
  const [assistantOpen, setAssistantOpen] = useState<string | null>(null);
  const assistantScale = useAnimatedValue(1);
  const assistantAction = useMemo(() => calendarVisible && !photoActive ? (
      <Pressable testID="open-diary-assistant" accessibilityRole="button" accessibilityLabel={t('assistant.name')}
        onPress={() => { tapHaptic('select'); setAssistantOpen('calendar'); }}
        onPressIn={() => Animated.timing(assistantScale, { toValue: 0.9, duration: 80, useNativeDriver: true }).start()}
        onPressOut={() => Animated.spring(assistantScale, { toValue: 1, speed: 24, bounciness: 3, useNativeDriver: true }).start()}
        style={styles.assistantButton}>
        <Animated.View style={{ transform: [{ scale: assistantScale }] }}><AssistantMark {...calendarHeaderInk(calendarDesign)} /></Animated.View>
      </Pressable>
    ) : null, [assistantScale, calendarDesign, calendarVisible, photoActive, t]);
  useLayoutEffect(() => {
    registerSettingsActions?.(assistantAction);
    return () => registerSettingsActions?.(null);
  }, [assistantAction, registerSettingsActions]);
  */
  const leadingActions = useMemo(() => <View style={{ flexDirection: 'row', alignItems: 'center' }}>
    <Pressable disabled={photoActive || calendarVisible} pointerEvents={photoActive || calendarVisible ? "none" : "auto"} accessibilityElementsHidden={photoActive || calendarVisible} importantForAccessibility={photoActive || calendarVisible ? "no-hide-descendants" : "auto"} testID="comic-return-calendar" accessibilityRole="button" accessibilityLabel={t('comicCalendar.open')} accessibilityHint={t('comicCalendar.returnHint')} onPress={() => { tapHaptic('select'); Keyboard.dismiss(); setCalendarVisible(true); }} style={{ position: photoActive || calendarVisible ? "absolute" : "relative", opacity: photoActive || calendarVisible ? 0 : 1, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: -8 }] }}>
      <HeroAppliedCalendarIcon />
    </Pressable>
  </View>, [photoActive, calendarVisible, setCalendarVisible, t]);
  useLayoutEffect(() => { registerWeatherActions?.(leadingActions); return () => registerWeatherActions?.(null); }, [registerWeatherActions, leadingActions]);
  const header = useMemo(() => (
    <View style={styles.header}>
      {!registerCenterActions ? <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { top: 0, bottom: undefined, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 1 }]}>{todayButton}</View> : null}
      <View style={styles.headerMainRow}>
        <View style={styles.diaryTitleHit} />
        {!registerWeatherActions ? leadingActions : <View style={{ width: 42, height: 44 }} />}
      </View>
      {headerCharacterList ? <View style={styles.entryRow}>{headerCharacterList}</View> : null}
    </View>
  ), [headerCharacterList, registerCenterActions, todayButton, registerWeatherActions, leadingActions]);
  useLayoutEffect(() => {
    registerHeaderActions?.(header);
  }, [registerHeaderActions, header]);
  useLayoutEffect(() => () => registerHeaderActions?.(null), [registerHeaderActions]);

  return (
    <View style={[styles.root, { backgroundColor: surface }]} onLayout={event => setCanvasHeight(event.nativeEvent.layout.height)}>
      {!calendarVisible && !photoActive && drawnBackground ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><Image source={drawnBackground.source} style={StyleSheet.absoluteFill} contentFit="cover" /></View> : null}
      <AnnouncementHomeOverlay
        announcement={announcementHome.notice}
        onDismiss={announcementHome.dismiss}
        onUpdatePress={() => { void announcementHome.openStore(); }}
      />
      {/* {!registerSettingsActions ? assistantAction : null} */}
      {!registerHeaderActions ? header : null}
      <IndependentComicPlanner
        ref={plannerRef}
        extraNoteHeight={extraNoteHeight}
        showMonthPhotos={monthlyStory && !calendarVisible}
        pendingPrintUri={printingUri}
        homeCalendarVisible={calendarVisible}
        homeCalendar={diaries => <><HeroCalendarBackground
          focused={diaryFocused && !photoActive && !announcementHome.notice}
          lastVisibleSize={calendarSize} visible={calendarVisible}
          bottomInset={Math.max(tabBarHeight, 56 + Math.max(insets.bottom, 34) + 8) + 12}
          date={today} month={calendarMonth} selectedDate={selectedDate} isDark={isDark} diaries={diaries}
          planner={hasPlanner ? {
            period, selectedDate, onOpenEvents: (date, tab) => selectCalendarDate(date, tab ?? true),
            onPeriodChange: next => { setGridAnchor(null); setPeriod(next); }, onMovePeriod: movePeriod,
          } : undefined}
          onSelectDate={date => { setGridAnchor(anchorDate); selectCalendarDate(date); }} onPreviousMonth={() => moveMonth(-1)} onNextMonth={() => moveMonth(1)} />
          {!hasPlanner && <Pressable accessibilityRole="button" onPress={() => selectCalendarDate(selectedDate, true)}
            style={{ position: 'absolute', bottom: Math.max(tabBarHeight, 56 + Math.max(insets.bottom, 34) + 8) + 8, alignSelf: 'center', minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 22, backgroundColor: calendarSurface }}>
            <ThemedText style={{ color: '#302F2B' }}>{t('calendar.range.add')}</ThemedText>
          </Pressable>}
        </>}
        overviewOpen={overviewOpen}
        onOverviewChange={setOverviewOpen}
        onDiarySaved={uri => { setCalendarVisible(false); setOverviewOpen(true); setPrintingUri(uri); }}
        onPhotoEntryChange={onPhotoEntryChange}
        onHeaderCharacterListChange={setHeaderCharacterList}
        onOpenBag={() => router.push('/day-plan')}
        entryActionsInHeader
        hideCharacterHeading
        key={`${todayKey}:${generationJob ?? ''}:${historyEntry ?? ''}`}
        date={selectedDate}
        ink={ink}
        muted={muted}
        isDark={isDark}
      />
      {/* {assistantOpen && diaryFocused && <AssistantRecommendationSheet key={assistantOpen + locale} entry="calendar" onClose={() => setAssistantOpen(null)} />} */}
      {!calendarVisible && !photoActive && overviewOpen ? <HeroCanvasNote key={selectedDate} enableImportant showMonthEvents
        monthNavigation={todayButton} calendarFilterState={calendarFilterState} storyDays={storyDays} extraNoteHeight={extraNoteHeight}
        openEvents={canvasTab === 'calendar' ? 'calendar' : canvasTab === 'event'} onTabChange={setCanvasTab} onStoryDatePress={selectCalendarDate} initialHeight={canvasHeight} date={selectedDate} ink={ink} returnAction={leadingActions} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // assistantButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  monthNavigation: { width: '100%', maxWidth: 236, flexDirection: 'row', alignItems: 'center' },
  monthTitle: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  monthArrow: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  root: { flex: 1, minHeight: 0 },
  header: { minHeight: 44 },
  headerMainRow: { height: 44, flexDirection: 'row', alignItems: 'center' },
  diaryTitleHit: { minHeight: 44, flex: 1, minWidth: 0, justifyContent: 'center' },
  entryRow: { height: 26, flexDirection: 'row', alignItems: 'center', minWidth: 0 },
});
