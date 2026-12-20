import { diaryItemSize, flatDiaryClipSize } from '../model/diaryItemSize';
import { LinkedCalendarList, type CalendarFilter } from './LinkedCalendarList';
import { scheduleIdleTask } from '@shared/lib/scheduleIdleTask';
import { HeroContentSkeleton } from './HeroContentSkeleton';
import { ImportantEventStar } from './EventStar';
import { useWritingPromptsEnabled } from '@shared/lib/writingPromptPreferences';
import { AppWallpaperBackground } from '@shared/ui/app-wallpaper';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { savedRecommendationUrl } from '../../../../supabase/functions/daily-recommendation/venueSearch';
import { isPublicRecommendationUrl } from '../../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { InlineStoryText } from './InlineStoryText';
import { HeroInlineNote, type HeroInlineNoteHandle } from './HeroInlineNote';
import { DiaryWritingGuide } from './DiaryWritingGuide';
import { finishDiaryWritingGuideStep, readDiaryWritingGuide, subscribeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { noteColorIllustrationSources } from '@shared/ui/icon-symbol/noteColorIllustrationSources';
import { routineIllustrationSources } from '@shared/ui/icon-symbol/routineIllustrationSources';
import { ROUTINE_ILLUSTRATIONS, routineIllustrationLabel } from '@shared/lib/routineIllustrationCatalog';
import { controlIllustrationArtwork } from '@shared/ui/icon-symbol/controlIllustrationSources';
import { PaperGrain } from '@shared/ui/paper-grain';
import { DiaryNoteColorPalette } from './DiaryNoteColorPalette';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';
import { HeroMiniMemo } from './HeroMiniMemo';
import { useDiaryTheme } from '../model/diaryTheme';
import { HeroMovablePocket } from './HeroMovablePocket';
import { useAppliedDiaryImage } from '../lib/useAppliedDiaryImage';
import { HeroTrashIcon } from './HeroTrashIcon';
import { CalendarEventEditor } from './CalendarEventEditor';
import { AppModal } from '@shared/ui/app-modal';
import { AppAlert } from '@shared/lib/app-alert';
import { DIARY_CLIP_IMAGES, useHeroDiaryClip } from '../model/heroDiaryClip';
import { Image } from 'expo-image';
import { createCanvasEventId, appendCanvasEvent, readCanvasEvents, canvasMonthDateKeys, useRangeCanvasEvents, saveCanvasEvents, toggleCanvasEventStar, type CanvasEvent as OwnCanvasEvent } from '../model/heroCanvasEvents';
import { parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { t as translate, useTranslation } from '@shared/lib/i18n';
import { EventTitleField } from './EventTitleField';
import type { WebView } from 'react-native-webview';
import { Image as NativeImage, Text, Animated, PanResponder, FlatList, SectionList, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ThemedText } from '@shared/ui/themed-text';
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { NativeHhmmWheelPicker } from '@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker';
import { HanddrawnControl } from '@shared/ui/icon-symbol/handdrawnControls';
import type { StoryDay } from '../lib/heroNoteArchive';
import { setMonthlyCanvasExpanded } from '../model/monthlyCanvasExpansion';


const promptPastels = ['#DC9EA9', '#E6AB91', '#DBBB79', '#B7C98C', '#94C4A7',
  '#89C3BE', '#97B9D7', '#A9ABDA', '#C1A6D5', '#DDAAC8'];

type NoteColor = 'pen' | 'paper';
const graphiteSources = { ...controlIllustrationArtwork, ...routineIllustrationSources };
const noteIllustrations = Object.keys(graphiteSources);
const noteIllustrationSources: Record<string, number> = { ...graphiteSources, ...noteColorIllustrationSources };
const noteIllustrationLabels = new Map(ROUTINE_ILLUSTRATIONS.map(item => [item.id as string, item.labels]));


function paperInk(paper: string) {
  const [red, green, blue] = [1, 3, 5].map(start => parseInt(paper.slice(start, start + 2), 16) / 255);
  return 0.299 * red + 0.587 * green + 0.114 * blue < 0.52 ? '#FFFFFF' : '#302D2A';
}

const storyDayKey = (entry: StoryDay) => entry.date;

const StoryDayRow = memo(function StoryDayRow({ entry, dateFormat, ink, onSelect }: {
  entry: StoryDay; dateFormat: Intl.DateTimeFormat; ink: string; onSelect: (date: string) => void;
}) {
  return <Pressable accessibilityRole="button" onPress={() => onSelect(entry.date)}
    style={{ paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: ink + '44' }}>
    <ThemedText style={{ color: ink, opacity: 0.72, fontSize: 13 }}>{dateFormat.format(parseLocalDateKeyToDate(entry.date)!)}</ThemedText>
    <InlineStoryText document={entry} ink={ink} sources={noteIllustrationSources} />
  </Pressable>;
});

type CanvasColors = Partial<Record<NoteColor, string>>;
const CanvasEventRow = memo(function CanvasEventRow({ date, event, ink, onDelete, onEdit, onToggleImportant }: {
  date: string; event: OwnCanvasEvent; ink: string; onDelete: (date: string, id: string) => void; onEdit: (date: string, event: OwnCanvasEvent) => void; onToggleImportant?: (date: string, id: string) => void;
}) {
  const { t } = useTranslation();
  return <View style={{ paddingVertical: 8, flexDirection: 'row', gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: `${ink}33` }}>
    {event.recommendation ? <Pressable accessibilityRole="button" style={{ flex: 1, minHeight: 44, justifyContent: 'center' }} onPress={() => {
      const saved = event.recommendation!;
      AppAlert.alert(saved.name, saved.description, [
        { text: t('common.close'), style: 'cancel' },
        { text: t(saved.linkLabel), onPress: async () => {
          const url = savedRecommendationUrl(saved);
          if (!isPublicRecommendationUrl(url) || !await openWebLink(url)) AppAlert.alert(t('assistant.name'), t('alert.retry'));
        } },
      ]);
    }}>
      <ThemedText style={{ color: ink, fontSize: 17 }}>{event.time ? event.time + '  ' : ''}{event.title} ›</ThemedText>
    </Pressable> : <ThemedText style={{ flex: 1, color: ink, fontSize: 17, lineHeight: 31 }}>
      {event.time ? event.time + '  ' : ''}
      {(event.inlineTitle ?? ('\uFFFC'.repeat(event.illustrations?.length ?? (event.illustration ? 1 : 0)) + event.title)).split('\uFFFC').map((part,index)=>{
        const id = index ? (event.illustrations ?? [event.illustration])[index-1] : undefined;
        return <Text key={index}>{id && noteIllustrationSources[id] ? <NativeImage source={noteIllustrationSources[id]} style={{width:28,height:28}} /> : null}{part}</Text>;
      })}
    </ThemedText>}
    {onToggleImportant && <ImportantEventStar eventId={event.id} active={event.important === true} ink={ink} onPress={() => onToggleImportant(date, event.id)} />}
    <Pressable testID={`hero-event-edit-${event.id}`} accessibilityRole="button" accessibilityLabel={t('canvas.event.edit')}
      onPress={() => onEdit(date, event)} style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <HanddrawnControl name="pencil" size={21} color={ink} />
    </Pressable>
    <Pressable testID={`hero-event-delete-${event.id}`} accessibilityRole="button" accessibilityLabel={t('common.delete')} onPress={() => onDelete(date, event.id)} style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><HeroTrashIcon size={23} color={ink} /></Pressable>
  </View>;
});

function deleteEvent(ownerDate: string, id: string) {
  AppAlert.alert(translate('canvas.event.deleteTitle'), translate('canvas.event.deleteMessage'), [
    { text: translate('common.cancel'), style: 'cancel' },
    { text: translate('common.delete'), style: 'destructive', onPress: () => saveCanvasEvents(ownerDate, readCanvasEvents(ownerDate).filter(item => item.id !== id)) },
  ]);
}

const CanvasEventList = memo(function CanvasEventList({ date, showMonth, dateFormat, ink, onEdit, onDelete, onToggleImportant }: {
  date: string; showMonth: boolean; dateFormat: Intl.DateTimeFormat; ink: string;
  onEdit: (date: string, event: OwnCanvasEvent) => void; onDelete: (date: string, id: string) => void;
  onToggleImportant?: (date: string, id: string) => void;
}) {
  const dates = useMemo(() => {
    if (!showMonth) return [date];
    const day = parseLocalDateKeyToDate(date)!;
    const month = canvasMonthDateKeys(day.getFullYear(), day.getMonth());
    return [date, ...month.filter(key => key !== date)];
  }, [date, showMonth]);
  const entries = useRangeCanvasEvents(dates);
  const sections = useMemo(() => {
    const byDate = new Map<string, OwnCanvasEvent[]>();
    for (const { date, event } of entries) {
      const group = byDate.get(date);
      if (group) group.push(event);
      else byDate.set(date, [event]);
    }
    return Array.from(byDate, ([key, data]) => ({
      key, data: showMonth ? data.sort((a, b) => (a.time || '24:00').localeCompare(b.time || '24:00')) : data,
    }));
  }, [entries, showMonth]);

  return <SectionList testID="hero-canvas-event-list" sections={sections} keyExtractor={event => event.id}
    showsVerticalScrollIndicator={false}
    renderItem={({ item, section }) => <CanvasEventRow date={section.key} event={item} ink={ink}
      onEdit={onEdit} onDelete={onDelete} onToggleImportant={onToggleImportant} />}
    renderSectionHeader={showMonth ? ({ section }) => <ThemedText accessibilityRole="header"
      style={{ color: ink, opacity: 0.72, fontSize: 13, paddingTop: 8 }}>{dateFormat.format(parseLocalDateKeyToDate(section.key)!)}</ThemedText> : undefined}
    stickySectionHeadersEnabled={false} removeClippedSubviews={false} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
    keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 6 }} style={{ flex: 1, minHeight: 0 }} />;
});

function createClipGesture(
  expansion: Animated.Value, travel: number, hiddenTravel: number, monthly: boolean,
  settlePanel: (state: boolean | 'hidden', position: number) => void,
) {
  let start = 0;
  let position = 0;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dy) > 4,
    onPanResponderGrant: () => expansion.stopAnimation(value => { start = value; position = value; }),
    onPanResponderMove: (_, gesture) => {
      const offset = gesture.dy - start * (start < 0 ? hiddenTravel : travel);
      position = Math.max(-1, Math.min(1, -offset / (offset > 0 ? hiddenTravel : travel)));
      if (monthly) setMonthlyCanvasExpanded(position > 0.03);
      expansion.setValue(position);
    },
    onPanResponderRelease: (_, { dx, dy }) => {
      if (Math.abs(dy) < 5 && Math.abs(dx) < 5) {
        settlePanel(start < 0.5, position);
      } else if (dy >= 12 && (start <= 0 || position < -0.4)) {
        settlePanel('hidden', position);
      } else {
        // Ignore the small reverse velocity that often occurs on finger lift.
        settlePanel(Math.abs(dy) >= 12 ? dy < 0 && start >= 0 : start >= 0.5, position);
      }
    },
    onPanResponderTerminate: () => settlePanel(position < -0.4 ? 'hidden' : position >= 0.5, position),
    onPanResponderTerminationRequest: () => false,
  });
}

export type CanvasTab = 'story' | 'calendar' | 'event';

type HeroCanvasNoteProps = {
  date: string;
  ink: string;
  initialHeight?: number;
  monthlyHeight?: number;
  keyboardVerticalOffset?: number;
  returnAction?: ReactNode;
  monthNavigation?: ReactNode;
  archiveView?: boolean;
  enableImportant?: boolean;
  openEvents?: boolean | 'calendar';
  showMonthEvents?: boolean;
  calendarFilterState?: [CalendarFilter, (value: CalendarFilter) => void];
  onStoryDatePress?: (date: string) => void;
  onTabChange?: (tab: CanvasTab) => void;
  storyDays?: StoryDay[];
  extraNoteHeight?: number;
};

/** An independent canvas annotation; it never changes the photo layout bounds. */
export function HeroCanvasNote({
  date, ink, initialHeight = 0, monthlyHeight, keyboardVerticalOffset = 0, returnAction, monthNavigation,
  archiveView = false, enableImportant = false, openEvents = false, showMonthEvents = false,
  calendarFilterState, onStoryDatePress, onTabChange, storyDays = [], extraNoteHeight = 0,
}: HeroCanvasNoteProps) {
  const { locale, t } = useTranslation();
  const writingPromptsEnabled = useWritingPromptsEnabled();
  const proClip = useDiaryTheme('clip');
  const bookmark = useDiaryTheme('mark');
  const diaryClip = useHeroDiaryClip();
  const appliedClip = useAppliedDiaryImage('clip-' + diaryClip, 'image', DIARY_CLIP_IMAGES[diaryClip]);
  const insets = useSafeAreaInsets();
  const ko = locale === 'ko';
  const [tab, setTab] = useState<CanvasTab>(openEvents === 'calendar' ? 'calendar' : openEvents ? 'event' : 'story');
  const [loadedEventDate, setLoadedEventDate] = useState<string | null>(null);
  useEffect(() => {
    if (tab !== 'event' || loadedEventDate === date) return;
    const task = scheduleIdleTask(() => setLoadedEventDate(date));
    return () => task.cancel();
  }, [tab, date, loadedEventDate]);
  const monthStory = !!onStoryDatePress && tab === 'story';
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'short' }), [locale]);
  const [promptColorIndex, setPromptColorIndex] = useState(() => Math.floor(Math.random() * promptPastels.length));
  const changePromptColor = useCallback(() => {
    const step = 1 + Math.floor(Math.random() * (promptPastels.length - 1));
    setPromptColorIndex(previous => (previous + step) % promptPastels.length);
  }, []);
  const monthly = monthlyHeight !== undefined;
  const day = parseLocalDateKeyToDate(date)!;
  const calendarTab = tab === 'calendar';
  const localFilterState = useState<CalendarFilter>('all');
  const [calendarFilter, setCalendarFilter] = calendarFilterState ?? localFilterState;
  const eventKey = `pokit:canvas-events:${date}`;
  const [eventToEdit, setEventToEdit] = useState<{ date: string; event: OwnCanvasEvent } | null>(null);
  const editEvent = useCallback((date: string, event: OwnCanvasEvent) => setEventToEdit({ date, event }), [setEventToEdit]);
  const [eventTitle, setEventTitle] = useState('');
  const [draftEventId, setDraftEventId] = useState(createCanvasEventId);
  const [draftImportant, setDraftImportant] = useState(false);
  const [eventIcons, setEventIcons] = useState<string[]>([]);
  const eventInput = useRef<WebView>(null);
  const [eventTime, setEventTime] = useState<string | undefined>(() => localStorageClient.getJson<string>(`${eventKey}:draft-time`) ?? undefined);
  const [showTime, setShowTime] = useState(false);
  const [draftKey, setDraftKey] = useState(eventKey);
  if (draftKey !== eventKey) {
    setDraftKey(eventKey);
    setEventToEdit(null);
    setDraftImportant(false); setEventIcons([]); setEventTitle(''); setEventTime(localStorageClient.getJson<string>(`${eventKey}:draft-time`) ?? undefined); setShowTime(false);
  }
  const addEvent = () => {
    const title = eventTitle.replace(/\uFFFC/g, '').trim();
    if (!title) return;
    appendCanvasEvent(date, { title, ...(enableImportant && draftImportant ? { important: true } : {}),
      inlineTitle: eventTitle, illustrations: eventIcons, time: eventTime }, draftEventId);
    setDraftEventId(createCanvasEventId());
    localStorageClient.removeItem(`${eventKey}:draft-time`);
    setDraftImportant(false); setEventIcons([]); setEventTitle(''); setEventTime(undefined); setShowTime(false); setEditing(false); Keyboard.dismiss();
  };
  const [editing, setEditing] = useState(false);
  const [canvasHeight, setCanvasHeight] = useState(initialHeight);
  const dark = useColorScheme() === 'dark';
  const canvasPaper = dark ? '#262B28' : '#F7F6F4';
  const [expanded, setExpanded] = useState(() => !!openEvents || localStorageClient.getJson<boolean>('pokit:canvas-panel-expanded') === true);
  useEffect(() => { if (monthly && !archiveView) setMonthlyCanvasExpanded(expanded); }, [monthly, expanded, archiveView]);
  const [lowered, setLowered] = useState(() => !openEvents && !archiveView && localStorageClient.getJson<boolean>('pokit:canvas-panel-lowered') === true);
  const [expansion] = useState(() => new Animated.Value(lowered ? -1 : expanded ? 1 : 0));
  const collapsedTop = archiveView ? 0 : Math.max(0, canvasHeight - (monthlyHeight ?? (218 + extraNoteHeight)));
  const headerHeight = insets.top + 54;
  const expandedTop = monthly || archiveView ? 0 : Math.min(collapsedTop, returnAction ? headerHeight : insets.top + 4);
  const isBookmark = bookmark || (!proClip && diaryClip === 'rose-pink-bookmark');
  const clipSize = isBookmark ? diaryItemSize.mark : proClip || diaryClip === 'cherry-binder' ? diaryItemSize.clip : flatDiaryClipSize;
  const clipHandleHeight = 44;
  // Bottom-align wide artwork so the image's letterboxing stays above the paper edge.
  const clipOffset = isBookmark ? (proClip ? 38 : 33) : proClip ? (clipHandleHeight + clipSize.height) / 2 - 2 : 30;
  const travel = Math.max(1, collapsedTop - expandedTop);
  const hiddenTop = Math.max(collapsedTop, canvasHeight - 60);
  const hiddenTravel = Math.max(1, hiddenTop - collapsedTop);
  const panelTop = expansion.interpolate({ inputRange: [-1, 0, 1], outputRange: [hiddenTop, collapsedTop, expandedTop], extrapolate: 'clamp' });
  const guideStep = useSyncExternalStore(subscribeDiaryWritingGuide, readDiaryWritingGuide, readDiaryWritingGuide);
  const dailyWritingGuide = !monthly && !archiveView && tab === 'story';
  const visibleExpansion = expansion.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' });
  const paperOpacity = editing || archiveView ? 1 : expansion.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1], extrapolate: 'clamp' });
  useEffect(() => () => expansion.stopAnimation(), [expansion]);
  const settlePanel = useCallback((state: boolean | 'hidden', position = 0) => {
    const open = state === true;
    if (open && dailyWritingGuide) finishDiaryWritingGuideStep('clip');
    if (open || (state === false && position < 0)) changePromptColor();
    setLowered(state === 'hidden');
    localStorageClient.setJson('pokit:canvas-panel-lowered', state === 'hidden');
    setExpanded(open);
    if (monthly) setMonthlyCanvasExpanded(open);
    localStorageClient.setJson('pokit:canvas-panel-expanded', open);
    Animated.spring(expansion, { toValue: state === 'hidden' ? -1 : open ? 1 : 0, stiffness: 240, damping: 28, mass: 1, useNativeDriver: false }).start();
  }, [changePromptColor, dailyWritingGuide, expansion, monthly]);
  const onPromptRolled = useCallback(() => {
    if (!dailyWritingGuide) return;
    const nextGuide = finishDiaryWritingGuideStep('dice');
    // The expanded writing panel covers the camera. Reveal it only on the first guided roll.
    if (expanded && nextGuide === 'photo') settlePanel(false);
  }, [dailyWritingGuide, expanded, settlePanel]);
  const clipGesture = useMemo(
    () => createClipGesture(expansion, travel, hiddenTravel, monthly, settlePanel),
    [expansion, travel, hiddenTravel, monthly, settlePanel],
  );

  useEffect(() => {
    if (tab !== 'story') return;
    const syncFocus = () => inlineNote.current?.reportFocus();
    const show = Keyboard.addListener('keyboardDidShow', syncFocus);
    const hide = Keyboard.addListener('keyboardDidHide', syncFocus);
    return () => { show.remove(); hide.remove(); };
  }, [tab]);
  const storageKey = monthly ? `pokit:monthly-album-note:${date.slice(0, 7)}` : `pokit:canvas-note:${date}`;
  const [picker, setPicker] = useState<NoteColor | null>(null);
  const [paletteProgress] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => {
    if (!picker) return;
    paletteProgress.setValue(0);
    const animation = Animated.timing(paletteProgress, { toValue: 1, duration: 180, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [picker, paletteProgress]);
  const colorKey = storageKey + ':colors';
  const [colors, setColors] = useState(() => localStorageClient.getJson<Partial<Record<NoteColor, string>>>(colorKey) ?? {});
  const eventColorKey = eventKey + ':colors';
  const [eventColors, setEventColors] = useState(() => localStorageClient.getJson<CanvasColors>(eventColorKey) ?? {});
  const palette = tab === 'event' ? eventColors : colors;
  function chooseColor(color?: string) {
    if (!picker) return;
    if (!selectIsPro(useSubscriptionStore.getState())) { router.push('/pro-preview'); return; }
    const next = { ...palette, [picker]: color };
    localStorageClient.setJson(tab === 'event' ? eventColorKey : colorKey, next);
    if (tab === 'event') setEventColors(next);
    else setColors(next);
    setPicker(null);
  }
  const notePaper = colors.paper;
  const panelPaper = tab === 'event' ? eventColors.paper : notePaper;
  const noteInk = colors.pen ?? (notePaper ? paperInk(notePaper) : ink);
  const eventInk = eventColors.pen ?? (eventColors.paper ? paperInk(eventColors.paper) : ink);
  const [illustrationMode, setIllustrationMode] = useState<'mono' | 'color'>('mono');
  const [illustrationsOpen, setIllustrationsOpen] = useState(false);
  if (!editing && (picker || illustrationsOpen)) {
    setPicker(null);
    setIllustrationsOpen(false);
  }
  const renderStoryDay = useCallback(({ item }: { item: StoryDay }) =>
    onStoryDatePress ? <StoryDayRow entry={item} dateFormat={dateFormat} ink={noteInk} onSelect={onStoryDatePress} /> : null,
  [dateFormat, noteInk, onStoryDatePress]);
  const inlineNote = useRef<HeroInlineNoteHandle>(null);
  const [recentIllustration, setRecentIllustration] = useState(() => {
    const saved = localStorageClient.getItemRaw('pokit:note-recent-illustration');
    return saved && noteIllustrationSources[saved] ? saved : 'checklist';
  });
  const rememberIllustration = useCallback((id: string) => {
    localStorageClient.setItemRaw('pokit:note-recent-illustration', id);
    setRecentIllustration(id);
  }, []);
  return <KeyboardAvoidingView enabled={editing} keyboardVerticalOffset={Platform.OS === 'ios' ? keyboardVerticalOffset : 0} pointerEvents="box-none" behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[StyleSheet.absoluteFill, { zIndex: editing ? 20 : 2 }]}>
    <View pointerEvents={editing ? 'auto' : 'box-none'} onLayout={({ nativeEvent: { layout } }) => setCanvasHeight(previous => previous === layout.height ? previous : layout.height)} style={{ flex: 1, backgroundColor: editing ? canvasPaper : 'transparent' }}>
      {monthly && !editing && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: canvasPaper, opacity: visibleExpansion }]}><AppWallpaperBackground /></Animated.View>}
      {!editing && !archiveView ? <Animated.View
        testID="hero-canvas-decoration-overlays"
        pointerEvents={expanded ? 'none' : 'box-none'}
        style={[StyleSheet.absoluteFill, { zIndex: 4, opacity: expansion.interpolate({ inputRange: [0, 0.72, 1], outputRange: [1, 0, 0], extrapolate: 'clamp' }) }]}
      >
        <HeroMiniMemo key={storageKey} storageKey={monthly ? `pokit:monthly-mini-memo:${date.slice(0, 7)}` : `pokit:mini-memo:${date}`} ko={ko} defaultTop={collapsedTop} />
        <Animated.View testID="hero-canvas-pocket-area" pointerEvents="box-none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: panelTop, overflow: 'hidden' }}>
          {/* Keep the drag bounds stable while the opening panel clips the decoration. */}
          <View pointerEvents="box-none" style={{ height: Math.max(0, collapsedTop - 6) }}>
            <HeroMovablePocket defaultTop={collapsedTop} ko={ko} />
          </View>
        </Animated.View>
      </Animated.View> : null}
      {/* Mask photos behind the bottom controls independently of the translucent note. */}
      <View testID="hero-canvas-bottom-background" pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: editing ? 64 : 52, backgroundColor: canvasPaper }} />
      <Animated.View onTouchStart={() => { if (illustrationsOpen) setIllustrationsOpen(false); }} testID="hero-canvas-reading-panel" pointerEvents={lowered && !editing ? 'none' : 'auto'} style={{ position: 'absolute', left: 0, right: 0, overflow: 'hidden', bottom: editing ? 64 : 52, top: editing ? (monthly || archiveView ? 0 : returnAction ? headerHeight : insets.top + 28) : panelTop }}>
        {panelPaper ? <Animated.View testID="hero-canvas-colored-paper" pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: panelPaper, opacity: paperOpacity }]}>
          <PaperGrain opacity={0.68} />
        </Animated.View> : null}
        {!editing && !monthly && !panelPaper && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: canvasPaper, opacity: paperOpacity, borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: 'hidden' }]}><AppWallpaperBackground /></Animated.View>}

      <View style={{ display: tab === 'story' && (!lowered || editing) ? 'flex' : 'none', position: 'absolute', left: 20, right: 28, top: editing ? 0 : 28, bottom: 0 }}>
        {monthStory && <ThemedText style={{ color: noteInk, opacity: 0.72, fontSize: 13, marginBottom: 3 }}>{dateFormat.format(day)}</ThemedText>}
        <View style={monthStory && storyDays.length > 0 && !editing ? { height: expanded ? 90 : 48 } : { flex: 1 }}>
          {(!onStoryDatePress || monthStory) && <HeroInlineNote previewBeforeEdit={monthStory} key={storageKey} ref={inlineNote} storageKey={storageKey} sources={noteIllustrationSources} ink={noteInk} onIllustrationInserted={rememberIllustration}
            promptColor={promptPastels[promptColorIndex]} randomPrompts={!monthly && writingPromptsEnabled}
            onPromptRolled={onPromptRolled}
            showDiceGuide={dailyWritingGuide && expanded && !editing && guideStep === 'dice'}
            placeholder={monthly ? (translateUiText("이달의 이야기를 적어보세요.")) : t('comicDay.memoHint')}
            onFocusChange={setEditing} />}
        </View>
        {onStoryDatePress && !editing && !lowered && storyDays.length > 0 && <FlatList
          showsVerticalScrollIndicator={false}
          testID="hero-month-story-entries" data={storyDays} keyExtractor={storyDayKey} renderItem={renderStoryDay}
          initialNumToRender={2} maxToRenderPerBatch={3} windowSize={5}
          style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }} />}
      </View>
      {!editing && calendarTab && !monthly && <LinkedCalendarList date={date} showMonth={showMonthEvents}
        filter={calendarFilter} onFilterChange={setCalendarFilter} ink={noteInk} dateFormat={dateFormat} enableImportant={enableImportant} />}
      {(tab === 'event' || loadedEventDate === date) ? <View testID="hero-canvas-own-events" style={{ display: tab === 'event' ? 'flex' : 'none', position: 'absolute', left: 28, right: 28, top: editing ? 0 : 28, bottom: 0 }}>
        {tab === 'event' && <>
        {showMonthEvents && <ThemedText style={{ color: eventInk, opacity: 0.72, fontSize: 13, marginBottom: 3 }}>{dateFormat.format(day)}</ThemedText>}
        <EventTitleField key={eventKey + ':' + draftEventId} webRef={eventInput} initialText={eventTitle} ids={eventIcons} sources={noteIllustrationSources}
          promptColor={promptPastels[promptColorIndex]} ink={eventInk} hint={t('canvas.event.placeholder')} label={translateUiText("이벤트 이름")} editing={editing}
          onFocus={() => { setEditing(true); setShowTime(false); }} onText={doc => { setEventTitle(doc.text); setEventIcons(doc.icons); }} />
        {editing ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 }}>
            {enableImportant && <ImportantEventStar eventId={draftEventId} active={draftImportant} ink={eventInk} onPress={() => setDraftImportant(value => !value)} />}
            <Pressable testID="hero-event-time" accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setEditing(true); setEventTime(value => value ?? '09:00'); setShowTime(value => !value); }} style={{ minHeight: 44, justifyContent: 'center' }}><ThemedText style={{ color: eventInk, fontSize: 17 }}>{eventTime ?? (translateUiText("+ 시간 추가"))}</ThemedText></Pressable>
            {enableImportant && <Pressable accessibilityRole="button" accessibilityLabel={t('canvas.event.starHelpTitle')}
              onPress={() => AppAlert.alert(t('canvas.event.starHelpTitle'), t('canvas.event.starHelpMessage'))}
              style={{ width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: eventInk, fontSize: 19 }}>ⓘ</Text>
            </Pressable>}
            {eventTime ? <Pressable accessibilityRole="button" onPress={() => { setEventTime(undefined); localStorageClient.removeItem(`${eventKey}:draft-time`); setShowTime(false); }} style={{ minHeight: 44, justifyContent: 'center' }}><ThemedText style={{ color: eventInk, opacity: 0.6 }}>{translateUiText("시간 없이")}</ThemedText></Pressable> : null}
          </View>
          {showTime ? <NativeHhmmWheelPicker valueHhmm={eventTime ?? '09:00'} onChangeHhmm={setEventTime} isDark={dark} ink={eventInk} textColor={eventInk} surface={panelPaper ?? canvasPaper} accessibilityLabelPrefix={translateUiText("이벤트 시간")} /> : null}
          {showTime ? <Pressable testID="hero-event-time-save" accessibilityRole="button" onPress={() => { localStorageClient.setJson(`${eventKey}:draft-time`, eventTime ?? '09:00'); setShowTime(false); eventInput.current?.injectJavaScript("window.note.focus();true;"); }} style={{ minHeight: 44, alignSelf: 'flex-end', justifyContent: 'center' }}><ThemedText style={{ color: eventInk }}>{translateUiText("시간 저장 후 글쓰기")}</ThemedText></Pressable> : null}
        </ScrollView> : null}
        </>}
        {!editing && !lowered && loadedEventDate !== date && <HeroContentSkeleton testID="hero-events-skeleton" ink={eventInk} />}
        {!editing && !lowered && loadedEventDate === date && <CanvasEventList date={date} showMonth={showMonthEvents} dateFormat={dateFormat} ink={eventInk}
          onEdit={editEvent} onDelete={deleteEvent} onToggleImportant={enableImportant ? toggleCanvasEventStar : undefined} />}
      </View> : null}
      </Animated.View>
      {!editing && !monthly ? <View accessibilityRole="tablist" style={{ position: 'absolute', left: 28, right: 28, bottom: 4, height: 44, flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        {(monthly ? ['story'] as const : ['story', 'calendar', 'event'] as const).map(value => <Pressable key={value} testID={`hero-canvas-tab-${value}`} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => {
          void Haptics.selectionAsync();
          Keyboard.dismiss();
          if (value !== tab) changePromptColor();
          setTab(value);
          startTransition(() => onTabChange?.(value));
        }} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><ThemedText style={{ color: ink, fontSize: 15, textAlign: 'center', opacity: tab === value ? 1 : 0.5, textDecorationLine: tab === value ? 'underline' : 'none' }}>{value === 'story' ? (monthly ? (translateUiText("월간 기록")) : (translateUiText("나의 이야기"))) : value === 'calendar' ? (translateUiText("캘린더")) : (translateUiText("이벤트"))}</ThemedText></Pressable>)}
      </View> : null}
      {(editing || expanded) && returnAction ? <View pointerEvents="auto" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: headerHeight, backgroundColor: canvasPaper, zIndex: 30 }}>
        <AppWallpaperBackground />
        {!editing && calendarTab && monthNavigation && <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top, alignItems: 'center' }}>{monthNavigation}</View>}
        <View testID={editing ? 'hero-canvas-recording-return' : 'hero-canvas-expanded-return'} style={{ position: 'absolute', right: 20, top: insets.top + 10, zIndex: 30 }}>{returnAction}</View>
      </View> : null}
      {!editing && !archiveView ? <Animated.View pointerEvents="box-none" style={{ position: 'absolute', left: 20, width: 76, height: clipHandleHeight, top: Animated.subtract(panelTop, clipOffset), zIndex: 31, elevation: 31 }}>
          {dailyWritingGuide && !expanded && collapsedTop >= 100 && guideStep === 'clip' && <DiaryWritingGuide step="clip" />}
          <View testID="hero-canvas-clip-handle"  {...clipGesture.panHandlers} accessible accessibilityRole="button" accessibilityLabel={translateUiText("내용 영역 펼치기 또는 접기")} accessibilityHint={translateUiText("위로 끌면 펼쳐지고 아래로 끌면 접힙니다")} accessibilityState={{ expanded }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => settlePanel(!expanded)} style={{ width: 76, height: clipHandleHeight, justifyContent: 'center', alignItems: 'center', zIndex: 1 }}>
            <Image testID="hero-canvas-blue-clip" source={bookmark?.source ?? proClip?.source ?? appliedClip} contentFit="contain" contentPosition={isBookmark ? 'center' : 'bottom'} transition={0} cachePolicy="memory-disk" useAppleWebpCodec={false} accessible={false} pointerEvents="none" style={clipSize} />
          </View>
      </Animated.View> : null}
      {editing && illustrationsOpen ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 54, height: 216, backgroundColor: dark ? '#323433' : '#F5F3F0' }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', justifyContent: 'flex-start', paddingLeft: 20 }}>
          {(['mono', 'color'] as const).map(mode => <Pressable key={mode} testID={`hero-illustration-tab-${mode}`} accessibilityRole="tab" accessibilityState={{ selected: mode === illustrationMode }} onPress={() => setIllustrationMode(mode)} style={{ minHeight: 44, minWidth: 58, alignItems: mode === 'mono' ? 'flex-start' : 'center', justifyContent: 'center' }}>
            <ThemedText style={{ color: dark ? '#F5F3F0' : '#30332D', fontSize: 15, opacity: mode === illustrationMode ? 1 : 0.6, textDecorationLine: mode === illustrationMode ? 'underline' : 'none' }}>{t(mode === 'mono' ? 'diary.icons.monochrome' : 'diary.icons.color')}</ThemedText>
          </Pressable>)}
        </View>
        <FlatList
        testID="hero-canvas-illustration-picker"
        data={noteIllustrations}
        numColumns={8}
        keyExtractor={id => id}
        keyboardShouldPersistTaps="always"
        initialNumToRender={40}
        maxToRenderPerBatch={40}
        windowSize={3}
        style={{ flex: 1 }}
        extraData={illustrationMode}
        contentContainerStyle={{ padding: 8 }}
        renderItem={({ item: baseId }) => {
          const id = illustrationMode === 'color' ? `color:${baseId}` : baseId;
          return <Pressable accessibilityRole="button" accessibilityLabel={`${translateUiText("이모티콘 추가")} ${routineIllustrationLabel(noteIllustrationLabels.get(baseId), locale) ?? baseId}`} onPress={() => { if (!selectIsPro(useSubscriptionStore.getState())) { router.push('/pro-preview'); return; }
            if (tab === 'event') {
              eventInput.current?.injectJavaScript('window.note.insert('+JSON.stringify({id})+');true;');
              rememberIllustration(id);
            } else {
              inlineNote.current?.insertIllustration(id);
            } }} style={{ width: '12.5%', height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={noteIllustrationSources[id]} contentFit="contain" style={{ width: 28, height: 28 }} />
        </Pressable>;
        }}
      /></View> : null}
      {editing && picker ? <Animated.ScrollView key={picker} keyboardShouldPersistTaps="always" style={{ position: 'absolute', left: 0, right: 0, bottom: 54, opacity: paletteProgress, transform: [{ translateY: paletteProgress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }], maxHeight: 188, backgroundColor: dark ? '#323433' : '#F5F3F0' }}>
        <DiaryNoteColorPalette isDark={dark} value={palette[picker]} onChange={chooseColor}
          label={picker === 'pen' ? translateUiText("글자색") : translateUiText("배경색")} />
      </Animated.ScrollView> : null}
      {editing && <View style={{ position: 'absolute', left: 20, right: 20, bottom: 0, height: 52, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: `${ink}33`, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable testID="hero-canvas-dismiss-keyboard" accessibilityRole="button" accessibilityLabel={translateUiText("키보드 내리기")} onPress={() => { inlineNote.current?.blur(); eventInput.current?.injectJavaScript("window.note.blur();true;"); Keyboard.dismiss(); setEditing(false); }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <HanddrawnControl name="keyboard.chevron.compact.down" size={26} color={ink} />
        </Pressable>
        {(['pen', 'paper'] as const).map(kind => <Pressable key={kind} accessibilityRole="button" onPress={() => {
          setIllustrationsOpen(false);
          setPicker(current => current === kind ? null : kind);
        }} style={{ minHeight: 44, justifyContent: 'center' }}>
          <ThemedText style={{ color: ink, fontSize: 15 }}>{kind === 'pen' ? (translateUiText("글자색")) : (translateUiText("배경색"))}</ThemedText>
        </Pressable>)}
        <Pressable testID="hero-canvas-illustrations" accessibilityRole="button" accessibilityLabel={translateUiText("이모티콘 모음")} accessibilityState={{ expanded: illustrationsOpen }} onPress={() => { setPicker(null); setIllustrationsOpen(value => !value); }} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <Image source={noteIllustrationSources[recentIllustration]} contentFit="contain" style={{ width: 28, height: 30 }} />
        </Pressable>
        <Pressable accessibilityRole="button" testID="hero-canvas-edit-done" accessibilityLabel={tab === 'event' ? translateUiText("이벤트 저장") : translateUiText("글쓰기 완료")} disabled={tab === 'event' && !showTime && !eventTitle.replace(/\uFFFC/g, '').trim()} onPress={() => { if (tab === 'event' && showTime) { localStorageClient.setJson(`${eventKey}:draft-time`, eventTime ?? '09:00'); setShowTime(false); eventInput.current?.injectJavaScript("window.note.focus();true;"); } else if (tab === 'event') { addEvent(); } else { inlineNote.current?.blur(); Keyboard.dismiss(); setEditing(false); } }} style={{ minWidth: 60, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <ThemedText style={{ color: ink, fontSize: 17, opacity: tab === 'event' && !showTime && !eventTitle.replace(/\uFFFC/g, '').trim() ? 0.35 : 1 }}>{tab === 'event' ? (showTime ? (translateUiText("시간 저장")) : (translateUiText("저장"))) : (translateUiText("완료"))}</ThemedText>
        </Pressable>
      </View>}
    </View>
    {eventToEdit && <AppModal visible transparent nativeAnimation="fade" onRequestClose={() => setEventToEdit(null)}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'center', backgroundColor: '#00000055', padding: 20 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}>
          <CalendarEventEditor date={eventToEdit.date} initial={eventToEdit.event} allowImportant={enableImportant}
            colors={{ paper: panelPaper ?? canvasPaper, ink: eventInk, rule: eventInk + '44' }}
            onCancel={() => setEventToEdit(null)} onSave={(_date, changes) => {
              const next = readCanvasEvents(eventToEdit.date).map(event => {
                if (event.id !== eventToEdit.event.id) return event;
                const markers = event.inlineTitle?.match(/\uFFFC/g)?.join('') ?? '';
                const inlineTitle = event.title === changes.title ? event.inlineTitle : markers ? markers + changes.title : undefined;
                return { ...event, ...changes, inlineTitle };
              });
              saveCanvasEvents(eventToEdit.date, next);
              setEventToEdit(null);
            }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </AppModal>}
  </KeyboardAvoidingView>;
}
