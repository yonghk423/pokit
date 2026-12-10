import { diarySheetBackground } from '@shared/config/theme';
import { Image as ExpoImage } from 'expo-image';
import { chartLabels, useNetflixWatchlist } from './netflixWatchlist';
import { useRecommendationDay } from './recommendationDay';
import { seoulAttractions, seoulDistrict } from './seoulAttractions';
import { readGeneralPlaceRegion } from './placeRegion';
import { recommendationActivityKey, startRecommendationActivity, useRecommendationActivity } from './recommendationActivity';
import { PlanCardBody } from './PlanCardBody';
import type { PlanCard } from '../../../supabase/functions/daily-recommendation/planCardTypes';
import { planSignature, refreshPlansOnEntry, usePreparedPlans } from './planRefresh';
import { RecommendationThumbnail } from './RecommendationThumbnail';
import { RecommendationSkeleton } from './RecommendationSkeleton';
import { MusicRecommendationGallery } from './MusicRecommendationGallery';
import { useMusicChart } from './musicChart';
import { libraryBooksKey, type Book } from '@entities/day-plan/lib/libraryBooks';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { appleBookChartPosition, loadAppleBookCharts } from '../../../supabase/functions/daily-recommendation/appleBookCharts';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { canvasEventCreatedOn, saveRecommendationEvent, type SavedRecommendation } from '@pages/day-plan/model/heroCanvasEvents';
import { MonthDateGrid } from '@pages/day-plan/ui/HeroPolaroidDatePicker';
import { addDaysToLocalDateKey, getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { formatPlannerAgendaRange } from '@pages/day-plan/model/illustrationPlanner';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import Svg, { Rect, Circle, Path } from 'react-native-svg';
import { assistantLocationChoiceKey, readCachedDailyRecommendation, subscribeDailyRecommendationCache } from './cache';
import { readNearbyArea } from './nearbyArea';
import { parseAppleBookEdition, preferredAppleBookCover } from '@pages/pokit-story/config/appleBookEdition';
import { naverFoodLink } from './naverFoodLink';
import { japanFoodLink } from './japanFoodLink';
import { googleFoodLink } from './googleFoodLink';
import { loadExhibitions, neighborhoodKey, prefetchExhibitions, readExhibitionRegion, readExhibitions, rememberExhibitionRegion } from './exhibitions';
import { RecommendationSectionIcon } from './RecommendationSectionIcon';
import { AssistantMark } from './AssistantMark';
import { usePlannerEvents } from '@pages/day-plan/model/linkedEventStars';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState, Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { AccordionBody, AccordionToggle } from './AccordionBody';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { scaleTypeSize, useAppFontSizeScale } from '@shared/lib/ui-font';
import { useTranslation } from '@shared/lib/i18n';
import { openWebLink } from '@shared/lib/url/openWebLink';
import { AppModal } from '@shared/ui/app-modal';
import { IconSymbol } from '@shared/ui/icon-symbol';
import { ThemedText } from '@shared/ui/themed-text';
import { AppAlert } from '@shared/lib/app-alert';
import { isFoodPick, requestDailyRecommendation, requestNeighborhoodFood, type AssistantPick } from './requestDailyRecommendation';

const pendingLocationSettingsKey = 'pokit:diary-assistant:pending-location-settings';
const exhibitionEntities: Record<string, string> = {
  quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', ndash: '–', mdash: '—',
};

function exhibitionTitle(title: string) {
  return title.replace(/&(quot|apos|amp|lt|gt|ndash|mdash);/g, (_, entity: string) => exhibitionEntities[entity]);
}

function MarkedInstruction({ sentence, phrase, ink, circle = false }: {
  sentence: string; phrase: string; ink: string; circle?: boolean;
}) {
  const start = sentence.indexOf(phrase);
  const textStyle = [styles.reason, { color: ink }];
  if (start < 0) return <ThemedText style={textStyle}>{sentence}</ThemedText>;
  const words = (part: string) => part.match(/[^\s]+\s*|\s+/gu)?.map((word, index) =>
    <ThemedText key={index} style={textStyle}>{word}</ThemedText>);
  return <View accessible accessibilityLabel={sentence} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
    {words(sentence.slice(0, start))}
    <View style={{ paddingHorizontal: circle ? 3 : 0, paddingVertical: 2, maxWidth: '100%' }}>
      <ThemedText style={textStyle}>{phrase}</ThemedText>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 100 30" preserveAspectRatio="none">
          <Path d={circle ? 'M51 2 C24 0 2 5 2 15 C1 24 24 29 52 28 C79 29 98 23 98 15 C98 6 75 1 48 2' : 'M1 27 Q48 22 99 26'}
            fill="none" stroke={circle ? '#D86E57' : '#719367'} strokeWidth={circle ? 1.3 : 2.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </Svg>
      </View>
    </View>
    {words(sentence.slice(start + phrase.length))}
  </View>;
}

const galleryMint = '#B9E4CD';
const saveConfirmationFade = FadeIn.duration(200).reduceMotion(ReduceMotion.System);

const galleryEnter = FadeIn.duration(280).reduceMotion(ReduceMotion.System);
const galleryExit = FadeOut.duration(180).reduceMotion(ReduceMotion.System);

type SheetPick = AssistantPick & { createdOn?: string; eventTime?: string; plan?: { id: string; card?: PlanCard; failed: boolean } };

type Neighborhood = { area: string; picks: AssistantPick[]; history?: { name: string; url: string | null }[] };

const sourceLabels = {
  diary: 'assistant.fromDiary',
  next_book: 'assistant.nextRead',
  daily_prompt: 'assistant.dailyPrompt',
  season_idea: 'assistant.seasonIdea',
  season_book: 'assistant.seasonBook',
  nearby_place: 'assistant.nearbyPlace',
  restaurant: 'assistant.restaurant',
  cafe: 'assistant.cafe',
  performance: 'assistant.performance',
} as const;

const sections = [
  { key: 'plans', title: 'assistant.sectionPlans' },
  { key: 'outing', title: 'assistant.sectionOuting' },
  { key: 'writing', title: 'assistant.sectionWriting' },
  { key: 'reading', title: 'assistant.sectionReading' },
] as const;
type SectionKey = typeof sections[number]['key'];

function sectionOf(pick: AssistantPick): SectionKey {
  if ('event' in pick) return 'plans';
  if (pick.category === 'restaurant' || pick.category === 'cafe' || pick.category === 'nearby_place' || pick.category === 'performance') {
    return 'outing';
  }
  if (pick.category === 'next_book' || pick.category === 'season_book') return 'reading';
  return 'writing';
}

function SketchOutline({ ink }: { ink: string }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    <Svg accessible={false} width="100%" height="100%" viewBox="0 0 110 44" preserveAspectRatio="none">
      <Path d="M6 3 Q48 1.7 103 2.8 Q107.5 2.6 107.8 6.5 L107.1 37.5 Q107.4 41 103 41.2 Q55 42.2 6 40.9 Q2.4 41 2.5 37 L2 7 Q1.9 3.4 6 3 Z"
        fill="none" stroke={ink} strokeWidth={1} vectorEffect="non-scaling-stroke" />
    </Svg>
  </View>;
}

function ExhibitionPoster({ url, title }: { url?: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  if (!url || status === 'error') return <ThemedText style={styles.galleryText}>{title}</ThemedText>;

  return <View style={styles.galleryPoster}>
    {status === 'loading' && <RecommendationSkeleton testID="exhibition-poster-skeleton" style={styles.galleryPosterSkeleton} animate={false} />}
    <Image resizeMode="contain" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: status === 'loaded' ? 1 : 0 }]}
      source={{ uri: url }} onLoad={() => setStatus('loaded')} onError={() => setStatus('error')} />
  </View>;
}

export function AssistantRecommendationSheet({ onClose, promptForLocationOnOpen = true }: {
  onClose: () => void;
  promptForLocationOnOpen?: boolean;
}) {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#F2EFE7' : '#242522';
  const heading = dark ? '#F2EFE7' : '#171815';
  const muted = dark ? '#C4C4BA' : '#50514B';
  const rule = dark ? '#F2EFE755' : '#171815A8';
  const listScroll = useRef<ScrollView>(null);
  function showLocationSettings() {
    listScroll.current?.scrollTo({ y: 0, animated: false });
    setAskingLocation(true);
  }
  const mintInk = dark ? '#B3DAD3' : '#385F5A';
  const mintMarker = dark ? '#7FCBB088' : '#B9E4CD';
  const toggleSize = scaleTypeSize(18, useAppFontSizeScale());
  const [pending, setPending] = useState<SavedRecommendation | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveDate, setSaveDate] = useState(getLocalDateKey());
  const dateLabel = (key: string) => parseLocalDateKeyToDate(key)!.toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short' });
  function saveButton(recommendation: SavedRecommendation, label: 'assistant.compactSave' | 'assistant.saveToCalendar' = 'assistant.compactSave', inline = false, scheduleStyle = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={t('assistant.saveToCalendar')} style={[styles.cardAction, scheduleStyle && [styles.scheduleSaveAction, { borderColor: ink }]]} onPress={() => {
      setSaved(false);
      setSaveDate(getLocalDateKey());
      setPending(recommendation);
    }}>
      {!inline && !scheduleStyle && <SketchOutline ink="#EEE8AA" />}
      {!inline && <ThemedText style={[styles.actionLabel, { color: ink }]}>{t(label)}</ThemedText>}
      <Svg accessible={false} width={14} height={14} viewBox="0 0 20 20" fill="none" stroke={ink} strokeWidth={1.6}>
        <Rect x={2.5} y={4} width={15} height={13} rx={2} />
        <Path d="M6 2v4m8-4v4M3 8h14m-7 2v5m-2.5-2.5h5" />
      </Svg>
      {inline && <ThemedText style={[styles.actionLabel, { color: ink }]}>{t(label)}</ThemedText>}
    </Pressable>;
  }

  const [locationChoice, setLocationChoice] = useState<boolean | null>(() => localStorageClient.getJson<boolean>(assistantLocationChoiceKey));
  const dailyDay = useRecommendationDay();
  const [initialCache] = useState(() => readCachedDailyRecommendation(dailyDay, locale));
  const [generalPlaceRegion, setGeneralPlaceRegion] = useState(() => readGeneralPlaceRegion(locale));
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initialCache ? 'ready' : 'loading');
  const [dailyItems, setItems] = useState<AssistantPick[]>(initialCache?.recommendations.filter(pick => !generalPlaceRegion || initialCache.generalPlaceRegion === generalPlaceRegion || !(pick.category === 'nearby_place' || isFoodPick(pick))) ?? []);
  const [presented, setPresented] = useState(false);
  const [askingLocation, setAskingLocation] = useState(false);
  const showingLocationPrompt = askingLocation || (promptForLocationOnOpen && locationChoice === null);
  const storageKey = neighborhoodKey + ':' + locale;
  const [neighborhood, setNeighborhood] = useState(() => localStorageClient.getJson<Neighborhood>(storageKey));
  const [exhibitionArea, setExhibitionArea] = useState(() => readExhibitionRegion(locale));
  const [exhibitionAttempt, setExhibitionAttempt] = useState(0);
  const showExhibitionControls = locationChoice !== null && !askingLocation && !!exhibitionArea;
  const exhibitionDay = dailyDay;
  const [exhibitionRequest, setExhibitionRequest] = useState<{
    area: string; day: string; attempt: number; result: Awaited<ReturnType<typeof loadExhibitions>>;
  }>();
  const currentRequest = exhibitionRequest?.area === exhibitionArea && exhibitionRequest.day === exhibitionDay &&
    exhibitionRequest.attempt === exhibitionAttempt ? exhibitionRequest : undefined;
  const exhibitionResult = currentRequest?.result ?? readExhibitions(exhibitionArea, exhibitionDay);
  const exhibitionFailed = currentRequest?.result === null && !exhibitionResult;
  const exhibitions = (showExhibitionControls ? exhibitionResult?.exhibitions : undefined) ?? [];
  useEffect(() => {
    if (!showExhibitionControls) return;
    let active = true;
    void loadExhibitions(exhibitionArea, exhibitionDay).then(result => {
      if (active) setExhibitionRequest({ area: exhibitionArea, day: exhibitionDay, attempt: exhibitionAttempt, result });
    });
    return () => { active = false; };
  }, [showExhibitionControls, exhibitionArea, exhibitionDay, exhibitionAttempt]);
  const [gallery, setGallery] = useState(false);
  const [musicGallery, setMusicGallery] = useState(false);
  const [page, setPage] = useState(0);
  const posters = useRef<ScrollView>(null);
  const width = useWindowDimensions().width - 44;
  const step = Math.round(width * 0.74);
  const selected = Math.min(page, Math.max(0, exhibitions.length - 1));
  const exhibit = exhibitions[selected];
  const viewingGallery = gallery && showExhibitionControls && !pending;
  const viewingMusic = musicGallery && !pending;
  const music = useMusicChart(locale, presented || viewingMusic);
  const musicCount = music.chart?.picks.length ?? 0;
  const viewingRecommendationsGallery = viewingGallery || viewingMusic;
  const bottomPadding = Math.max(18, insets.bottom);
  function closePanel() {
    if (pending) setPending(null);
    else if (viewingMusic) setMusicGallery(false);
    else if (viewingGallery) setGallery(false);
    else onClose();
  }
  const [locationError, setLocationError] = useState<'assistant.locationUnavailable' | 'assistant.foodRefreshError' | null>(null);
  const [locating, setLocating] = useState(false);
  const locationInFlight = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<SectionKey | 'netflix' | null | undefined>(undefined);
  const today = getLocalDateKey(useTodayDate());
  const days = useMemo(() => buildWeekCalendarRow(parseLocalDateKeyToDate(today)!), [today]);
  const linked = useDeviceEvents(days[0].getFullYear(), days[0].getMonth(), locale === 'ko', true, true);
  const { agenda } = usePlannerEvents(days, linked.events);
  const prepared = usePreparedPlans(locale);
  const updatingPlans = useRecommendationActivity(recommendationActivityKey('plans', locale, today));
  const updatingDaily = useRecommendationActivity(recommendationActivityKey('daily', locale, dailyDay));
  const updatingFood = useRecommendationActivity(recommendationActivityKey('food', locale));
  const updatingExhibitions = useRecommendationActivity(recommendationActivityKey('exhibitions', exhibitionArea, exhibitionDay));
  const updatingMusic = useRecommendationActivity(recommendationActivityKey('music', locale));
  const dailyBusy = updatingDaily || (presented && state === 'loading');
  const updatingSections = {
    plans: updatingPlans,
    outing: dailyBusy || updatingFood,
    writing: dailyBusy,
    reading: dailyBusy,
  };
  function updatingLabel() {
    return <ThemedText accessibilityLiveRegion="polite" style={[styles.sectionCount, { color: muted }]}>{t('assistant.plansUpdating')}</ThemedText>;
  }
  const [planFailed, setPlanFailed] = useState(false);
  const linkedPlans = JSON.stringify(agenda.flatMap(({ date, event, linked, location, savedUrl }) =>
    linked && event.title ? [{ id: event.id, title: event.title, time: event.time ?? '', date, location, savedUrl }] : []));
  const agendaKey = JSON.stringify(agenda.map(({ date, event, location, savedUrl }) =>
    [event.id, planSignature(date, event.title, event.time, location, savedUrl ?? event.recommendation?.url)]));
  useEffect(() => {
    if (!presented) return;
    let active = true;
    void refreshPlansOnEntry(new Date(), undefined, JSON.parse(linkedPlans)).then(
      () => { if (active) setPlanFailed(false); },
      () => { if (active) setPlanFailed(true); },
    );
    return () => { active = false; };
  }, [presented, today, locale, agendaKey, linkedPlans]);
  const plans: SheetPick[] = agenda.map(({ date, event, linked, location, savedUrl }) => {
    const stored = prepared[event.id];
    const matches = stored?.signature === planSignature(date, event.title, event.time, location, savedUrl ?? event.recommendation?.url);
    return { category: 'event_prep', event: { date, title: event.title }, eventTime: event.time,
      createdOn: linked ? undefined : canvasEventCreatedOn(event), name: '', reason: '', url: null,
      plan: { id: event.id, card: matches ? stored.card : undefined, failed: matches && !stored.card } };
  });
  plans.sort((a, b) => (b.createdOn ?? '').localeCompare(a.createdOn ?? ''));
  const remaining = dailyItems.filter(pick => !('event' in pick));
  const localFood = locationChoice ? neighborhood?.picks ?? [] : [];
  const seoul = generalPlaceRegion === '서울';
  const items = [...plans, ...(seoul ? seoulAttractions(remaining, dailyDay) : []),
    ...remaining.filter(pick => !(seoul && pick.category === 'nearby_place') && !(locationChoice && neighborhood && isFoodPick(pick))), ...localFood];
  const grouped = sections.map(section => ({ ...section, picks: items.filter(pick => sectionOf(pick) === section.key) }));
  const availableSections = grouped.filter(section => section.picks.length > 0 || updatingSections[section.key] || (section.key === 'outing' && locationChoice !== null && !askingLocation));
  const onlySection = availableSections.length === 1 ? availableSections[0].key : null;
  const defaultSection = agenda.length === 0 ? 'plans' : onlySection === 'reading' ? null : onlySection;
  const openSection = expanded === undefined ? defaultSection : expanded;
  const [appleCharts, setAppleCharts] = useState<{
    day: string;
    locale: typeof locale;
    books: Awaited<ReturnType<typeof loadAppleBookCharts>>;
  }>();
  const currentAppleCharts = appleCharts?.locale === locale && appleCharts.day === dailyDay ? appleCharts.books : undefined;
  const needsAppleCharts = locale !== 'ko' && dailyItems.some(pick =>
    (pick.category === 'season_book' || pick.category === 'next_book') &&
    !pick.bookChartPosition && parseAppleBookEdition(pick.url)
  );
  useEffect(() => {
    if (openSection !== 'reading' || !needsAppleCharts || currentAppleCharts) return;
    let active = true;
    void loadAppleBookCharts(locale).then(books => {
      if (active) setAppleCharts({ day: dailyDay, locale, books });
    });
    return () => { active = false; };
  }, [openSection, needsAppleCharts, currentAppleCharts, locale, dailyDay]);
  const netflix = useNetflixWatchlist(presented);
  function toggleSection(key: SectionKey | 'netflix') {
    setExpanded(openSection === key ? null : key);
  }
  useEffect(() => {
    function showCached(day: string, language: string) {
      if (language !== locale || day !== dailyDay) return;
      const cached = readCachedDailyRecommendation(day, locale);
      if (!cached) {
        setItems([]);
        setState('loading');
        return;
      }
      setItems(cached.recommendations.filter(pick =>
        !(pick.category === 'nearby_place' || isFoodPick(pick)) || !generalPlaceRegion || cached.generalPlaceRegion === generalPlaceRegion
      ));
      setState('ready');
    }
    const unsubscribe = subscribeDailyRecommendationCache(showCached);
    showCached(dailyDay, locale);
    return unsubscribe;
  }, [locale, generalPlaceRegion, dailyDay]);

  useEffect(() => {
    if (!presented) return;
    const cached = readCachedDailyRecommendation(dailyDay, locale);
    if (cached) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const deadline = Date.now() + 90000;
    let finishPending: (() => void) | undefined;
    async function load() {
      try {
        const result = await requestDailyRecommendation(undefined, '', { day: dailyDay });
        if (!active) return;
        failures = 0;
        if ('status' in result) {
          if (Date.now() >= deadline) {
            finishPending?.();
            finishPending = undefined;
            if (!readCachedDailyRecommendation(dailyDay, locale)) setState('error');
          } else {
            finishPending ??= startRecommendationActivity(recommendationActivityKey('daily', locale, dailyDay));
            timer = setTimeout(load, 2000);
          }
        } else {
          finishPending?.();
          finishPending = undefined;
          setItems(result.recommendations);
          setState('ready');
        }
      } catch {
        if (active && !readCachedDailyRecommendation(dailyDay, locale) && Date.now() < deadline && failures < 2) {
          failures += 1;
          finishPending ??= startRecommendationActivity(recommendationActivityKey('daily', locale, dailyDay));
          timer = setTimeout(load, failures * 2000);
          return;
        }
        finishPending?.();
        finishPending = undefined;
        if (active && !readCachedDailyRecommendation(dailyDay, locale)) setState('error');
      }
    }
    void load();
    return () => {
      active = false;
      clearTimeout(timer);
      finishPending?.();
      finishPending = undefined;
    };
  }, [attempt, presented, locale, dailyDay, generalPlaceRegion]);
  function chooseLocation(allowed: boolean) {
    setAskingLocation(false);
    localStorageClient.setJson(assistantLocationChoiceKey, allowed);
    setLocationChoice(allowed);
    if (allowed) {
      setGeneralPlaceRegion(readGeneralPlaceRegion(locale));
      void refreshNeighborhood(true);
    }
    else {
      localStorageClient.removeItem(pendingLocationSettingsKey);
      setExhibitionArea(readExhibitionRegion(locale));
      prefetchExhibitions(locale, new Date());
    }
  }

  async function refreshNeighborhood(initializeRegion = false, requestPermission = true) {
    if (locationInFlight.current) return;
    locationInFlight.current = true;
    setLocating(true);
    setLocationError(null);
    try {
      const area = requestPermission
        ? await readNearbyArea(true, true, () => localStorageClient.setJson(pendingLocationSettingsKey, true))
        : await readNearbyArea(false, true);
      if (!area) {
        setLocationError('assistant.locationUnavailable');
        return;
      }
      if (localStorageClient.getJson<boolean>(assistantLocationChoiceKey) !== true) return;
      localStorageClient.removeItem(pendingLocationSettingsKey);
      if (initializeRegion || !generalPlaceRegion) {
        setExhibitionArea(rememberExhibitionRegion(area));
        setGeneralPlaceRegion(readGeneralPlaceRegion(locale));
        prefetchExhibitions(locale, new Date());
      }
      const previous = neighborhood?.area === area ? neighborhood : undefined;
      if (!previous) {
        const pendingArea: Neighborhood = { area, picks: [] };
        localStorageClient.setJson(storageKey, pendingArea);
        setNeighborhood(pendingArea);
      }
      const recent = [...(previous?.history ?? []), ...dailyItems.filter(isFoodPick), ...(neighborhood?.picks ?? [])]
        .slice(-48).map(({ name, url }) => ({ name, url }));
      const picks = await requestNeighborhoodFood(area, recent);
      if (picks.length < 3 || new Set(picks.map(pick => pick.category)).size < 2) {
        setLocationError('assistant.foodRefreshError');
        return;
      }
      const updated = { area, picks, history: recent };
      localStorageClient.setJson(storageKey, updated);
      setNeighborhood(updated);
    } catch {
      setLocationError('assistant.foodRefreshError');
    } finally {
      locationInFlight.current = false;
      setLocating(false);
    }
  }

  const refreshAfterLocationSettings = useEffectEvent(() => {
    if (locationChoice === true && localStorageClient.getJson<boolean>(pendingLocationSettingsKey) === true) {
      void refreshNeighborhood(true, false);
    }
  });
  useEffect(() => {
    if (!presented) return;
    // iOS can relaunch the app after a permission change in Settings.
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refreshAfterLocationSettings();
    });
    if (AppState.currentState === 'active') refreshAfterLocationSettings();
    return () => subscription.remove();
  }, [presented]);

  function open(pick: AssistantPick, url: string) {
    if (pick.category === 'next_book' && pick.source === 'shelf' && pick.bookId) {
      onClose();
      router.navigate({ pathname: '/(tabs)/library', params: { bookId: pick.bookId } });
    } else if (pick.category === 'season_book' || pick.category === 'next_book') {
      onClose();
      const appleBook = parseAppleBookEdition(url);
      router.navigate({ pathname: '/(tabs)/library', params: appleBook
        ? { recommendedBookTitle: pick.name, recommendedBookAuthor: pick.author, recommendedAppleBook: appleBook.link }
        : { recommendedBookTitle: pick.name } });
    } else if (isPublicRecommendationUrl(url)) {
      void openWebLink(url).then(ok => { if (!ok) AppAlert.alert(t('assistant.name'), t('alert.retry')); });
    }
  }
  function renderPick(pick: SheetPick, index: number) {
    if (pick.plan && 'event' in pick) {
      const plan = pick.plan;
      const date = parseLocalDateKeyToDate(pick.event.date);
      return <View key={plan.id} testID="plan-card" style={[styles.recommendation, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
        <View style={styles.titleWrap}>
          <View style={[styles.titleAccent, { backgroundColor: dark ? galleryMint : '#58977C' }]} />
          {date && <ThemedText style={[styles.eventDate, { color: muted }]}>{[`${date.getMonth() + 1}/${date.getDate()}`, pick.eventTime].filter(Boolean).join(' · ')}</ThemedText>}
          <ThemedText style={[styles.eventTitle, { color: heading, flexShrink: 1 }]}>{pick.event.title}</ThemedText>
        </View>
        <PlanCardBody card={plan.card} failed={plan.failed} busy={updatingPlans} ink={ink} muted={muted}
          open={url => open(pick, url)}
          save={(item, name) => item.url && saveButton({ name, description: item.detail, url: item.url, linkLabel: item.field === 'gift' ? 'assistant.viewProduct' : 'assistant.planOpen' }, 'assistant.compactSave', true)}
          request={clarification => { void refreshPlansOnEntry(new Date(), { id: plan.id, clarification }, JSON.parse(linkedPlans)).catch(() => setPlanFailed(true)); }} />
      </View>;
    }
    const source = 'event' in pick ? pick.event.title : t(sourceLabels[pick.category]);
    const japanLink = japanFoodLink(pick, locale);
    const naverUrl = japanLink ? null : naverFoodLink(pick, locale);
    const googleLink = japanLink || naverUrl ? null : googleFoodLink(pick, locale);
    const url = japanLink?.url ?? naverUrl ?? googleLink?.url ?? pick.url;
    const bookingUrl = googleLink?.bookingUrl;
    const inlineActions = 'event' in pick || isFoodPick(pick) || pick.category === 'nearby_place';
    const map = naverUrl || googleLink || japanLink?.label === 'assistant.viewGoogleMaps';
    const divider = <View accessible={false} style={{ width: StyleSheet.hairlineWidth, height: 16, alignSelf: 'center', backgroundColor: rule }} />;
    const venueSource = map && url !== pick.url && pick.url !== bookingUrl && isPublicRecommendationUrl(pick.url) ? pick.url : null;
    const savedVenueSource = (googleLink || japanLink?.label === 'assistant.viewGoogleMaps') ? null : venueSource;
    const shelfBook = pick.category === 'next_book' && pick.source === 'shelf' && !!pick.bookId;
    const link = japanLink?.label ?? (naverUrl ? 'assistant.viewNaverMap'
      : googleLink ? 'assistant.viewGoogleMaps'
      : pick.category === 'season_book' ? 'assistant.viewBook'
      : pick.category === 'next_book'
      ? pick.source === 'shelf' ? 'assistant.openShelf' : 'assistant.viewBook'
      : pick.category === 'friend_meal' ? 'assistant.viewVenueSource'
      : pick.category === 'anniversary' || pick.category === 'restaurant' ? 'assistant.viewRestaurant'
      : 'assistant.details');
    const fromEvent = 'event' in pick;
    const eventDate = 'event' in pick ? parseLocalDateKeyToDate(pick.event.date) : null;
    const district = seoul && pick.category === 'nearby_place' ? seoulDistrict(pick.nearbyArea) : undefined;
    const title = fromEvent ? source : district ? pick.name + ' · ' + district : pick.name;
    const subtitle = fromEvent ? pick.name : pick.category === 'nearby_place' && generalPlaceRegion ? t('assistant.neighborhoodBasis', { area: generalPlaceRegion }) : source;
    const portrait = sectionOf(pick) === 'reading';
    const chartPosition = pick.category === 'season_book' || pick.category === 'next_book'
      ? pick.bookChartPosition ?? (currentAppleCharts && appleBookChartPosition(currentAppleCharts, pick.url))
      : undefined;
    const shelfCover = shelfBook
      ? localStorageClient.getJson<Book[]>(libraryBooksKey)?.find(book => book.id === pick.bookId)?.cover
      : undefined;
    const cover = shelfCover || pick.imageUrl;
    const primaryCover = portrait && cover ? preferredAppleBookCover(cover) : cover;
    const area = 'nearbyArea' in pick ? pick.nearbyArea : undefined;
    // Work cards are complete when plan_refresh returns; use an included image if available.
    const lookupVenuePhoto = isFoodPick(pick) || ['anniversary', 'friend_meal', 'nearby_place'].includes(pick.category);
    const description = <>
      {!!subtitle && !district && !isFoodPick(pick) && <ThemedText style={[fromEvent ? styles.pickName : styles.context, { color: fromEvent ? heading : muted }]}>{subtitle}</ThemedText>}
      {!!pick.reason && <ThemedText style={[styles.reason, { color: muted }]}>{pick.reason}</ThemedText>}
    </>;

    return <View key={pick.category + ':' + pick.name + ':' + index} style={[styles.recommendation, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
      <View style={portrait ? styles.bookSummary : styles.cardSummary}>
        <View style={portrait ? styles.bookCopy : styles.cardCopy}>
          <View style={styles.titleWrap}>
            {isFoodPick(pick) ? (
              <Svg accessible={false} width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.4}>
                <Path d={pick.category === 'restaurant' ? 'M2 10h20c-1 9-6 10-10 10S3 19 2 10Zm6 11h8M8 7c2-2-1-3 1-5m5 5c2-2-1-3 1-5' : 'M3 9h14v5a7 7 0 0 1-14 0Zm14 1h2a3 3 0 0 1 0 6h-2M2 22h18M7 6c2-2-1-3 1-5m4 5c2-2-1-3 1-5'} />
              </Svg>
            ) : pick.category === 'nearby_place' ? (
              <ExpoImage accessible={false} source={require('./outing-arch.webp')} tintColor={ink} style={{ width: 24, height: 24 }} />
            ) : (
              <View style={[styles.titleAccent, { backgroundColor: dark ? galleryMint : '#58977C' }]} />
            )}
            {eventDate && <ThemedText style={[styles.eventDate, { color: muted }]}>
              {[`${eventDate.getMonth() + 1}/${eventDate.getDate()}`, pick.eventTime].filter(Boolean).join(' · ')}
            </ThemedText>}
            <ThemedText style={[fromEvent ? styles.eventTitle : styles.placeName, { color: heading, flexShrink: 1 }]}>{title}</ThemedText>
          </View>
          {chartPosition && <ThemedText style={[styles.context, { color: muted }]}>
            {t(chartPosition.appleChart === 'paid' ? 'assistant.applePaidBookRank'
              : chartPosition.appleChart === 'free' ? 'assistant.appleFreeBookRank'
              : 'assistant.bookFieldRank', { field: chartPosition.field, rank: chartPosition.rank })}
          </ThemedText>}
          {!portrait && description}
        </View>
        <RecommendationThumbnail key={pick.category + ':' + (area ?? '') + ':' + (url ?? '')}
          url={primaryCover} fallbackUrl={cover} portrait={portrait} showPlaceholder={portrait} locale={locale} ink={muted}
          request={pick.category === 'birthday' && isPublicRecommendationUrl(pick.url)
            ? { kind: 'product', url: pick.url }
            : lookupVenuePhoto && area ? { kind: 'place', name: pick.name, area }
            : portrait && !shelfBook && isPublicRecommendationUrl(pick.url)
              ? { kind: 'book', url: pick.url, name: pick.name } : undefined} />
        {portrait && <View style={styles.bookCopy}>{description}</View>}
      </View>
      {(shelfBook || isPublicRecommendationUrl(url)) && <View style={styles.actionRow}>
        <Pressable testID={'qa-'+pick.category} accessibilityRole="link" accessibilityLabel={t(link)}
          onPress={() => open(pick, url ?? '')} style={styles.cardAction}>
          {inlineActions ? <Svg accessible={false} width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.6}>
            <Path strokeLinecap="round" strokeLinejoin="round" d={pick.category === 'birthday' ? 'M3 8h18v4H3Zm2 4v9h14v-9M12 8v13M12 8C4 8 5 2 8 3c2 0 4 5 4 5Zm0 0s2-5 4-5c3-1 4 5-4 5Z'
              : map || pick.category === 'nearby_place' || pick.category === 'work_place' ? 'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z' : 'M3 9l3-6h12l3 6v3H3Zm2 3v9h14v-9'} />
          </Svg> : <SketchOutline ink={link === 'assistant.viewBook' ? (dark ? ink : '#000') : '#B1A0CD'} />}
          <ThemedText style={[styles.actionLabel, { color: ink }]}>{t(naverUrl ? 'assistant.compactMap' : link === 'assistant.viewGoogleMaps' ? 'assistant.compactGoogleMap' : link)}</ThemedText>
          {!inlineActions && <IconSymbol name="arrow.up.right.square" size={14} color={ink} />}
        </Pressable>
        {venueSource && divider}
        {venueSource && <Pressable accessibilityRole="link" accessibilityLabel={t('assistant.viewVenueSource')} style={styles.cardAction} onPress={() => open(pick, venueSource)}>
          <Svg accessible={false} width={16} height={16} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.6}><Path d="M3 9l3-6h12l3 6v2H3Zm2 2v10h14V11M9 21v-7h5v7" /></Svg>
          <ThemedText style={[styles.actionLabel, { color: ink }]}>{t('assistant.compactVenue')}</ThemedText>
        </Pressable>}
        {inlineActions && isPublicRecommendationUrl(url) && divider}
        {sectionOf(pick) !== 'reading' && isPublicRecommendationUrl(url) && saveButton({
          name: pick.name, description: pick.reason, url: savedVenueSource ?? url,
          linkLabel: savedVenueSource ? 'assistant.viewVenueSource' : pick.category === 'birthday' ? 'assistant.viewProduct' : link,
        }, 'assistant.compactSave', inlineActions)}
      </View>}
      {bookingUrl && <Pressable testID={'qa-reserve-' + pick.category} accessibilityRole="link"
        onPress={() => open(pick, bookingUrl)} style={styles.detail}>
        <View style={styles.detailContent}>
          <ThemedText style={[styles.detailText, { color: mintInk }]}>{t('assistant.reserveFood')}</ThemedText>
          <IconSymbol name="arrow.up.right.square" size={14} color={mintInk} />
        </View>
      </Pressable>}
    </View>;
  }

  const recommendationCount = items.length + exhibitions.length + (netflix.list?.picks.length ?? 0) + musicCount;
  function retryDaily() {
    setState('loading');
    setAttempt(value => value + 1);
  }
  return <AppModal transparent visible nativeAnimation="slide" onShow={() => setPresented(true)} onRequestClose={closePanel}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={closePanel} />
      <View testID="assistant-recommendation-sheet" accessibilityViewIsModal={!viewingRecommendationsGallery}
        pointerEvents={viewingRecommendationsGallery ? 'none' : 'auto'}
        accessibilityElementsHidden={viewingRecommendationsGallery}
        importantForAccessibility={viewingRecommendationsGallery ? 'no-hide-descendants' : 'auto'}
        style={[styles.sheet, !pending && grouped.length > 0 && styles.recommendationSheet, { backgroundColor: diarySheetBackground[dark ? 'dark' : 'light'], paddingBottom: bottomPadding }]}>
        <View style={styles.handle} />
        {pending ? <ScrollView contentContainerStyle={{ gap: 12, paddingVertical: 18 }}>
          <ThemedText accessibilityRole="header" style={[styles.placeName, { color: heading }]}>{t('assistant.saveDate')}</ThemedText>
          <ThemedText style={{ color: muted }}>{pending.name}</ThemedText>
          <View pointerEvents={saved ? 'none' : 'auto'} accessibilityElementsHidden={saved}
            importantForAccessibility={saved ? 'no-hide-descendants' : 'auto'}>
            <MonthDateGrid date={saveDate} ink={ink} highlight={mintMarker} selectedInk={heading}
              onSelect={value => setSaveDate(value.replace(/\.\s*/g, '-'))} />
          </View>
          <View style={styles.dateActions}>
            {saved ? <Animated.View testID="recommendation-saved" entering={saveConfirmationFade}
              accessibilityLiveRegion="polite" style={[styles.saveConfirmation, { borderColor: rule }]}>
              <ThemedText accessibilityRole="header" style={[styles.placeName, { color: heading }]}>
                {t('assistant.savedOn', { date: dateLabel(saveDate) })}
              </ThemedText>
              <ThemedText style={[styles.reason, { color: muted }]}>{t('assistant.findInEvents')}</ThemedText>
            </Animated.View> : <Pressable testID="confirm-recommendation-date" accessibilityRole="button"
              style={[styles.action, styles.dateAction, { backgroundColor: mintMarker }]} onPress={() => {
                saveRecommendationEvent(saveDate, pending);
                setSaved(true);
              }}>
              <ThemedText style={{ color: ink }}>{t('assistant.saveOn', { date: dateLabel(saveDate) })}</ThemedText>
            </Pressable>}
            <Pressable accessibilityRole="button" style={[styles.action, styles.dateAction]} onPress={() => setPending(null)}>
              <ThemedText style={{ color: ink }}>{t(saved ? 'common.confirm' : 'common.cancel')}</ThemedText>
            </Pressable>
          </View>
        </ScrollView> : null}
        <View style={pending ? styles.hidden : styles.list} accessibilityElementsHidden={!!pending}
          importantForAccessibility={pending ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.header}>
          <AssistantMark badge color={heading} />
          <View style={styles.headerActions}>
            {!showingLocationPrompt && (
              <Pressable testID="assistant-enable-location" accessibilityRole="button" accessibilityLabel={t('assistant.useArea')}
                onPress={showLocationSettings} style={styles.close}>
                <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={1.7}>
                  <Path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" />
                  <Circle cx={12} cy={10} r={2.5} />
                </Svg>
              </Pressable>
            )}
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} style={styles.close}>
            <ThemedText style={{ color: ink, fontSize: 24 }}>×</ThemedText>
          </Pressable>
          </View>
        </View>
        <ScrollView ref={listScroll} showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: state === 'ready' && items.length > 0 ? 0 : 14, paddingBottom: 12 }}>
          {showingLocationPrompt && <View style={[styles.item, state === 'ready' && items.length > 0 && styles.locationPromptSpacing]}>
            <ThemedText style={{ color: ink }}>{t('assistant.locationPrompt')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(true)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.useArea')}</ThemedText></Pressable>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(false)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.skipArea')}</ThemedText></Pressable>
          </View>}
          {state === 'error' && recommendationCount === 0 && <>
            <ThemedText style={{ color: ink }}>{t('assistant.loadError')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={retryDaily} style={styles.action}><ThemedText style={styles.actionText}>{t('common.retry')}</ThemedText></Pressable>
          </>}
          {recommendationCount > 0 && <ThemedText accessibilityRole="header"
            style={[styles.recommendations, { color: heading }]}>
            {`${t('assistant.weeklyRecommendations', { count: recommendationCount })} · ${formatPlannerAgendaRange(days)}`}
          </ThemedText>}
          {grouped.map(section => {
            const isOpen = openSection === section.key;
            const title = t(section.title);
            const updating = updatingSections[section.key];
            const count = section.picks.length;
            const emptyPlans = section.key === 'plans' && count === 0 && !updating;
            const countLabel = count > 0 ? String(count).padStart(2, '0') : null;
            return <View key={section.key} style={[styles.section, { borderColor: rule }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen, busy: updating }}
                accessibilityLabel={[title, countLabel, updating ? t('assistant.plansUpdating') : null].filter(value => value !== null).join(' ')}
                onPress={() => toggleSection(section.key)} style={styles.sectionHeader}>
                <RecommendationSectionIcon section={section.key} color={ink} active={isOpen} />
                <View style={[styles.sectionTitleRow, styles.sectionHeading]}>
                  <ThemedText style={[styles.sectionTitle, { color: heading }]}>{title}</ThemedText>
                  {updating && updatingLabel()}
                </View>
                {countLabel && <ThemedText style={[styles.sectionCount, { color: muted }]}>{countLabel}</ThemedText>}
                <AccordionToggle open={isOpen} size={toggleSize} color={muted} />
              </Pressable>
              <AccordionBody open={isOpen}>{() => <View style={styles.sectionBody}>
                {emptyPlans && !planFailed && <View style={{ gap: 8, paddingVertical: 8 }}>
                  <ThemedText style={[styles.reason, { color: ink }]}>{t('assistant.emptyPlansIntro')}</ThemedText>
                  <ThemedText style={{ color: heading, fontWeight: '700' }}>{t('assistant.addPlanHeading')}</ThemedText>
                  <MarkedInstruction sentence={t('assistant.addPlanByDate')} phrase={t('assistant.planDatePhrase')} ink={ink} circle />
                  <MarkedInstruction sentence={t('assistant.addPlanFromHome')} phrase={t('assistant.planButtonPhrase')} ink={ink} />
                </View>}
                {section.key === 'plans' && planFailed && !updating && <View style={styles.planRetry}>
                  {planFailed && <ThemedText accessibilityLiveRegion="polite" style={[styles.reason, { color: ink }]}>
                    {t('assistant.planRetryPrompt')}
                  </ThemedText>}
                  <Pressable accessibilityRole="button" onPress={() => { void refreshPlansOnEntry(new Date(), undefined, JSON.parse(linkedPlans)).then(() => setPlanFailed(false), () => setPlanFailed(true)); }}
                    hitSlop={6} style={({ pressed }) => [styles.planRetryButton, { opacity: pressed ? 0.75 : 1 }]}>
                    <ThemedText style={{ color: '#242522', fontSize: 13, lineHeight: 18, fontWeight: '600' }}>{t('assistant.planRetryAction')}</ThemedText>
                  </Pressable>
                </View>}
                {section.key !== 'plans' && state === 'error' && <Pressable accessibilityRole="button" onPress={retryDaily}><ThemedText style={styles.actionText}>{t('common.retry')}</ThemedText></Pressable>}
                {section.key !== 'plans' && section.picks.length === 0 && state === 'ready' && !updating &&
                  <ThemedText style={[styles.reason, { color: muted }]}>{t(section.key === 'reading' ? 'assistant.readingEmpty' : 'assistant.empty')}</ThemedText>}
                {section.key === 'outing' ? <>
                  {seoul && <ThemedText style={{ color: muted }}>{t('assistant.seoulBasis')}</ThemedText>}
                  {section.picks.filter(pick => !isFoodPick(pick)).map(renderPick)}
                  <View style={[styles.neighborhood, { borderColor: rule }]}>
                    <View style={styles.locationRow}>
                      <ThemedText accessibilityRole="header" style={[styles.foodHeading, { color: heading }]}>
                        {t('assistant.foodHeading')}
                      </ThemedText>
                    </View>
                    {locationChoice && neighborhood && <ThemedText style={{ color: muted }}>
                      {t('assistant.neighborhoodBasis', { area: neighborhood.area })}
                    </ThemedText>}
                    {locationError && <ThemedText accessibilityLiveRegion="polite" style={{ color: muted }}>
                      {t(locationError)}
                    </ThemedText>}
                  </View>
                  {(['restaurant', 'cafe'] as const).map(category => {
                    const picks = section.picks.filter(pick => pick.category === category);
                    if (!picks.length) return null;
                    return <View key={category}>
                      <ThemedText accessibilityRole="header" style={[styles.foodHeading, { color: heading }]}>{t(sourceLabels[category])}</ThemedText>
                      {picks.map(renderPick)}
                    </View>;
                  })}
                  <Pressable accessibilityRole="button" hitSlop={{ top: 6, bottom: 6 }} disabled={locating} accessibilityState={{ busy: locating }} onPress={() => locationChoice && !askingLocation ? void refreshNeighborhood() : showLocationSettings()}
                    style={({ pressed }) => [styles.locationRefreshButton, { borderColor: dark ? ink : '#000' }, pressed && styles.locationRefreshPressed]}>
                    <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
                      <Path d="M2 9.5 17 3l-6 15-1.9-6.9Z" fill={dark ? ink : '#000'} />
                    </Svg>
                    <ThemedText style={[styles.detailText, { color: dark ? ink : '#000', flexShrink: 1 }]}>{t(locating ? 'assistant.refreshingFood' : 'assistant.useCurrentLocation')}</ThemedText>
                  </Pressable>
                </> : section.picks.map(renderPick)}
              </View>}</AccordionBody>
            </View>;
          })}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: openSection === 'netflix', busy: netflix.updating }}
            onPress={() => toggleSection('netflix')} style={[styles.sectionHeader, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
            <RecommendationSectionIcon section="netflix" color={ink} active={openSection === 'netflix'} />
            <View style={[styles.sectionTitleRow, styles.sectionHeading]}>
              <ThemedText style={[styles.sectionTitle, { color: heading }]}>{t('assistant.netflixSection')}</ThemedText>
              {netflix.updating && updatingLabel()}
            </View>
            {!!netflix.list?.picks.length && <ThemedText style={[styles.sectionCount, { color: muted }]}>{String(netflix.list.picks.length).padStart(2, '0')}</ThemedText>}
            <AccordionToggle open={openSection === 'netflix'} size={toggleSize} color={muted} />
          </Pressable>
          <AccordionBody open={openSection === 'netflix'}>{() => <View style={styles.sectionBody}>
            {netflix.list && !netflix.list.picks.length ? <ThemedText style={{ color: muted }}>{t('assistant.empty')}</ThemedText> : netflix.list ? <>
              <ThemedText style={[styles.sectionCount, {color:muted}]}>{t('assistant.netflixPeriod', {
                range: formatPlannerAgendaRange([parseLocalDateKeyToDate(addDaysToLocalDateKey(netflix.list.week,-6))!, parseLocalDateKeyToDate(netflix.list.week)!]),
              })}</ThemedText>
              <View>
                {netflix.list.picks.map((pick, index) => <View key={pick.url} style={[styles.recommendation, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
                  <View style={styles.titleWrap}>
                    <View style={[styles.titleAccent, { backgroundColor: dark ? galleryMint : '#58977C' }]} />
                    <ThemedText style={[styles.placeName, { color: heading, flexShrink: 1 }]}>{pick.title}</ThemedText>
                  </View>
                  <ThemedText style={[styles.context, { color: muted }]}>{t(chartLabels[pick.category], { rank: pick.rank })}</ThemedText>
                  <ThemedText style={[styles.reason, { color: muted }]}>{pick.reason[locale]}</ThemedText>
                  <View style={styles.actionRow}>
                    <Pressable accessibilityRole="link" accessibilityLabel={t('assistant.netflixOpen')} style={styles.cardAction} onPress={() => void openWebLink(pick.url, { preferInstalledApp: true }).then(ok => { if (!ok) AppAlert.alert(t('assistant.name'), t('alert.retry')); })}>
                      <ThemedText style={[styles.actionLabel, { color: ink }]}>{t('assistant.netflixOpen')}</ThemedText>
                      <IconSymbol name="arrow.up.right.square" size={14} color={ink} />
                    </Pressable>
                    {saveButton({ name: pick.title, description: pick.reason[locale], url: pick.url, linkLabel: 'assistant.netflixOpen' }, 'assistant.compactSave', false, true)}
                  </View>
                </View>)}
              </View>
              <ThemedText style={[styles.sectionCount,{color:muted}]}>{t('assistant.netflixAvailability')}</ThemedText>
            </> : netflix.error ? <Pressable onPress={netflix.retry} accessibilityRole="button"><ThemedText style={{color:ink}}>{t('assistant.loadError')} · {t('common.retry')}</ThemedText></Pressable>
              : null}
          </View>}</AccordionBody>
          <Pressable testID="assistant-open-music" accessibilityRole="button" accessibilityLabel={t('assistant.musicHeading')}
            accessibilityState={{ busy: updatingMusic }}
            accessibilityValue={musicCount ? { text: String(musicCount).padStart(2, '0') } : undefined}
            style={[styles.sectionHeader, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}
            onPress={() => { music.checkDay(); setMusicGallery(true); }}>
            {({ pressed }) => <>
              <RecommendationSectionIcon section="music" color={ink} active={pressed || viewingMusic} />
              <View style={[styles.sectionTitleRow, styles.sectionHeading]}>
                <ThemedText style={[styles.sectionTitle, { color: heading }]}>{t('assistant.musicHeading')}</ThemedText>
                {updatingMusic && updatingLabel()}
              </View>
              {musicCount > 0 && <ThemedText style={[styles.sectionCount, { color: muted }]}>{String(musicCount).padStart(2, '0')}</ThemedText>}
              <Svg accessible={false} width={toggleSize} height={toggleSize} viewBox="0 0 18 18">
                <Path d="M6 3 L12 9 L6 15" fill="none" stroke={muted} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </>}
          </Pressable>
          {showExhibitionControls && <Pressable accessibilityRole="button" accessibilityState={{ busy: updatingExhibitions }} style={[styles.sectionHeader, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]} onPress={() => { setPage(0); setGallery(true); }}>
            {({ pressed }) => <>
              <RecommendationSectionIcon section="exhibitions" color={ink} active={pressed || viewingGallery} />
              <View style={[styles.sectionTitleRow, styles.sectionHeading]}>
                <ThemedText style={[styles.sectionTitle, { color: heading }]}>{t('assistant.exhibitionHeading')}</ThemedText>
                {updatingExhibitions && updatingLabel()}
              </View>
              {exhibitions.length > 0 && <ThemedText style={[styles.sectionCount, { color: muted }]}>{String(exhibitions.length).padStart(2, '0')}</ThemedText>}
              <Svg accessible={false} width={toggleSize} height={toggleSize} viewBox="0 0 18 18">
                <Path d="M6 3 L12 9 L6 15" fill="none" stroke={muted} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </>}
          </Pressable>}
        </ScrollView>
        </View>
      </View>
      {viewingRecommendationsGallery && <Animated.View testID="assistant-recommendation-gallery" accessibilityViewIsModal
        entering={galleryEnter} exiting={galleryExit}
        style={[styles.sheet, styles.recommendationSheet, styles.gallerySheet, { paddingBottom: bottomPadding }]}>
        <View style={styles.handle} />
        {viewingGallery ?
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 12 }}>
            <View style={styles.header}><AssistantMark badge showBackground={false} color="#fff" />
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} style={[styles.close, styles.headerActions]} onPress={closePanel}><ThemedText style={{ color: 'white', fontSize: 26 }}>×</ThemedText></Pressable>
            </View>
            <ThemedText accessibilityRole="header" style={styles.galleryHeading}>{t('assistant.exhibitionHeading')}</ThemedText>
            <ThemedText style={styles.galleryText}>{t('assistant.neighborhoodBasis', { area: exhibitionArea })}</ThemedText>
            {exhibit ? <>
              <View>
                <ScrollView horizontal ref={posters} snapToInterval={step} decelerationRate="fast" showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ paddingHorizontal: (width - step) / 2 }} onMomentumScrollEnd={e => setPage(Math.max(0, Math.round(e.nativeEvent.contentOffset.x / step)))}>
                  {exhibitions.map(item => <View key={item.url ?? item.title + item.venue} style={{ width: step, alignItems: 'center', justifyContent: 'center', height: step * 1.3 }}>
                    <ExhibitionPoster key={item.imageUrl} url={item.imageUrl} title={exhibitionTitle(item.title)} />
                  </View>)}
                </ScrollView>
                {[-1, 1].map(direction => {
                  const next = selected + direction;
                  if (!exhibitions[next]) return null;
                  return <Pressable key={direction} accessibilityRole="button" accessibilityLabel={exhibitionTitle(exhibitions[next].title)}
                    style={[styles.arrow, direction < 0 ? { left: 0 } : { right: 0 }]} onPress={() => { setPage(next); posters.current?.scrollTo({ x: next * step, animated: true }); }}>
                    <ThemedText style={styles.galleryArrowLabel}>{direction < 0 ? '‹' : '›'}</ThemedText></Pressable>;
                })}
              </View>
              <View style={styles.galleryDots}>
                {exhibitions.map((_, i) => <View key={i} style={[styles.galleryDot, i === selected && styles.galleryDotSelected]} />)}
              </View>
              <ThemedText style={styles.galleryHeading}>{exhibitionTitle(exhibit.title)}</ThemedText>
              <ThemedText style={styles.galleryText}>{[exhibit.venue, t('assistant.exhibitionEnds', { date: exhibit.end }), exhibit.admission].filter(Boolean).join(' · ')}</ThemedText>
              {isPublicRecommendationUrl(exhibit.url) && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Pressable accessibilityRole="link" style={styles.galleryButton} onPress={() => void openWebLink(exhibit.url!).then(ok => { if (!ok) AppAlert.alert(t('assistant.name'), t('alert.retry')); })}><ThemedText style={styles.galleryText}>{t('assistant.exhibitionDetails')}</ThemedText></Pressable>
                <Pressable accessibilityRole="button" style={[styles.galleryButton, styles.gallerySaveButton]} onPress={() => { setSaved(false); setSaveDate(getLocalDateKey()); setPending({ name: exhibitionTitle(exhibit.title), description: exhibit.venue, url: exhibit.url!, linkLabel: 'assistant.exhibitionDetails' }); }}><ThemedText style={[styles.galleryText, styles.gallerySaveLabel]}>{t('assistant.saveToCalendar')}</ThemedText></Pressable>
              </View>}
              <ThemedText style={styles.galleryText}>{t(exhibit.source === 'seoul' ? 'assistant.exhibitionSeoulSource' : 'assistant.exhibitionCultureSource')}</ThemedText>
            </> : <><ThemedText style={styles.galleryText}>{t(exhibitionFailed ? 'assistant.exhibitionLoadError' : exhibitionResult ? 'assistant.exhibitionEmpty' : 'assistant.plansUpdating')}</ThemedText>
              {exhibitionFailed && <Pressable onPress={() => setExhibitionAttempt(n => n + 1)}><ThemedText style={styles.galleryText}>{t('common.retry')}</ThemedText></Pressable>}</>}
          </ScrollView>
          : <MusicRecommendationGallery music={music} onClose={closePanel} />}
      </Animated.View>}
    </View>
  </AppModal>;
}
const recommendationTitleSize = 16;

const styles = StyleSheet.create({
  galleryPoster: { width: '94%', height: '100%' },
  galleryPosterSkeleton: { ...StyleSheet.absoluteFill, backgroundColor: '#3B3B3E', borderRadius: 6 },
  galleryArrowLabel: { color: '#fff', fontSize: 24, lineHeight: 32 },
  galleryHeading: { color: '#fff', fontWeight: '700', fontSize: 18, lineHeight: 25 },
  galleryText: { color: '#ddd', fontSize: 13, lineHeight: 19 },
  arrow: { position: 'absolute', top: '42%', backgroundColor: '#29292a', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  galleryDots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, minHeight: 16 },
  galleryDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#777' },
  galleryDotSelected: { width: 12, backgroundColor: galleryMint },
  gallerySaveButton: { backgroundColor: galleryMint, borderColor: galleryMint },
  gallerySaveLabel: { color: '#173629', fontWeight: '600' },
  galleryButton: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: '#777', paddingHorizontal: 8 },
  hidden: { display: 'none' },
  list: { flexShrink: 1 },
  dateActions: { gap: 8 },
  dateAction: { minHeight: 44, marginTop: 0, paddingVertical: 6, justifyContent: 'center' },
  saveConfirmation: { minHeight: 44, justifyContent: 'center', borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, gap: 3 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  recommendationSheet: { height: '74%' },
  gallerySheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#151517' },
  sheet: { maxHeight: '80%', paddingHorizontal: 22, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: '#A59F90', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  headerActions: { marginLeft: 'auto', flexDirection: 'row' },
  close: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  item: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#AC83774A' },
  neighborhood: { gap: 6, paddingTop: 12, paddingBottom: 2, borderTopWidth: StyleSheet.hairlineWidth },
  locationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  locationRefreshButton: { alignSelf: 'stretch', justifyContent: 'center', marginVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: 12, paddingVertical: 2, borderRadius: 24, borderWidth: 1 },
  locationRefreshPressed: { opacity: 0.75 },
  foodHeading: { fontSize: 16, fontWeight: '700' },
  locationPromptSpacing: { marginBottom: 16 },
  recommendations: { fontSize: recommendationTitleSize, fontWeight: '600', lineHeight: 27, paddingVertical: 14 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: -StyleSheet.hairlineWidth },
  sectionHeader: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  sectionTitleRow: { flex: 1, minWidth: 0 },
  sectionTitle: { fontSize: recommendationTitleSize, lineHeight: 23, fontWeight: '700', letterSpacing: -0.3 },
  sectionCount: { fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  sectionBody: { paddingTop: 2, paddingBottom: 8 },
  cardSummary: { flexDirection: 'row', gap: 12 },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  bookSummary: { gap: 12 },
  bookCopy: { gap: 4 },
  recommendation: { gap: 4, paddingTop: 14, paddingBottom: 14 },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  titleAccent: { width: 3, height: 13, borderRadius: 2 },
  eventDate: { fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  eventTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  context: { fontSize: 13, lineHeight: 19 },
  placeName: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  pickName: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  reason: { fontSize: 14, lineHeight: 22 },
  detail: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  actionRow: { flexDirection: 'row', gap: 6 },
  cardAction: { flex: 1, minWidth: 0, minHeight: 44, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 5, paddingVertical: 6 },
  scheduleSaveAction: { borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 10 },
  actionLabel: { fontSize: 13, flexShrink: 1, textAlign: 'center' },
  detailContent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detailText: { fontSize: 14, fontWeight: '700' },
  action: { marginTop: 6, backgroundColor: '#E8E2D866', borderColor: '#D8D0C488', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, alignItems: 'center' },
  planRetry: { gap: 10, paddingVertical: 8 },
  planRetryButton: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, backgroundColor: galleryMint },
  actionText: { color: '#554B43', fontWeight: '600' },
});
