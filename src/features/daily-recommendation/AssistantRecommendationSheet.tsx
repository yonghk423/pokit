import { RecommendationThumbnail } from './RecommendationThumbnail';
import { libraryBooksKey, type Book } from '@entities/day-plan/lib/libraryBooks';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { saveRecommendationEvent, type SavedRecommendation } from '@pages/day-plan/model/heroCanvasEvents';
import { MonthDateGrid } from '@pages/day-plan/ui/HeroPolaroidDatePicker';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import Svg, { Circle, Path } from 'react-native-svg';
import { assistantLocationChoiceKey, currentRecommendationCacheVersion, kstDayKey, readCachedDailyRecommendation } from './cache';
import { readNearbyArea } from './nearbyArea';
import { parseAppleBookEdition, preferredAppleBookCover } from '@pages/pokit-story/config/appleBookEdition';
import { naverFoodLink } from './naverFoodLink';
import { japanFoodLink } from './japanFoodLink';
import { googleFoodLink } from './googleFoodLink';
import { loadExhibitions, neighborhoodKey, prefetchExhibitions, readExhibitionRegion, readExhibitions, rememberExhibitionRegion } from './exhibitions';
import { RecommendationSectionIcon } from './RecommendationSectionIcon';
import { AssistantMark } from './AssistantMark';
import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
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

const exhibitionEntities: Record<string, string> = {
  quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', ndash: '–', mdash: '—',
};

function exhibitionTitle(title: string) {
  return title.replace(/&(quot|apos|amp|lt|gt|ndash|mdash);/g, (_, entity: string) => exhibitionEntities[entity]);
}

const galleryMint = '#B9E4CD';
const saveConfirmationFade = FadeIn.duration(200).reduceMotion(ReduceMotion.System);

const galleryEnter = FadeInDown.duration(260)
  .withInitialValues({ opacity: 0, transform: [{ translateY: 12 }] })
  .reduceMotion(ReduceMotion.System);

type Neighborhood = { area: string; picks: AssistantPick[] };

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

function ExhibitionPoster({ url, title }: { url?: string; title: string }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  if (!url || status === 'error') return <ThemedText style={styles.galleryText}>{title}</ThemedText>;

  return <View style={styles.galleryPoster}>
    {status === 'loading' && <View testID="exhibition-poster-skeleton" accessible={false} style={styles.galleryPosterSkeleton} />}
    <Image resizeMode="contain" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: status === 'loaded' ? 1 : 0 }]}
      source={{ uri: url }} onLoad={() => setStatus('loaded')} onError={() => setStatus('error')} />
  </View>;
}

export function AssistantRecommendationSheet({ onClose }: { onClose: () => void }) {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#F2EFE7' : '#242522';
  const heading = dark ? '#F2EFE7' : '#171815';
  const muted = dark ? '#C4C4BA' : '#50514B';
  const rule = dark ? '#F2EFE755' : '#171815A8';
  const mintInk = dark ? galleryMint : '#27624D';
  const mintMarker = dark ? '#7FCBB088' : '#B9E4CD';
  const toggleSize = scaleTypeSize(18, useAppFontSizeScale());
  const [pending, setPending] = useState<SavedRecommendation | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveDate, setSaveDate] = useState(getLocalDateKey());
  const dateLabel = (key: string) => parseLocalDateKeyToDate(key)!.toLocaleDateString(locale, { month: 'short', day: 'numeric', weekday: 'short' });
  function saveButton(recommendation: SavedRecommendation) {
    return <Pressable accessibilityRole="button" style={styles.detail} onPress={() => {
      setSaved(false);
      setSaveDate(getLocalDateKey());
      setPending(recommendation);
    }}><ThemedText style={[styles.detailText, { color: mintInk }]}>{t('assistant.saveToCalendar')}</ThemedText></Pressable>;
  }

  const [locationChoice, setLocationChoice] = useState<boolean | null>(() => localStorageClient.getJson<boolean>(assistantLocationChoiceKey));
  const [initialCache] = useState(() => {
    const cached = readCachedDailyRecommendation();
    if (cached && (cached.fallbackVersion ?? 0) < currentRecommendationCacheVersion) return null;
    return cached;
  });
  const [state, setState] = useState<'loading' | 'ready' | 'error'>(initialCache ? 'ready' : 'loading');
  const [dailyItems, setItems] = useState<AssistantPick[]>(initialCache?.recommendations ?? []);
  const [presented, setPresented] = useState(false);
  const [askingLocation, setAskingLocation] = useState(false);
  const storageKey = neighborhoodKey + ':' + locale;
  const [neighborhood, setNeighborhood] = useState(() => localStorageClient.getJson<Neighborhood>(storageKey));
  const [exhibitionArea, setExhibitionArea] = useState(() => readExhibitionRegion(locale));
  const [exhibitionAttempt, setExhibitionAttempt] = useState(0);
  const showExhibitionControls = locationChoice === true && !askingLocation && !!exhibitionArea;
  const exhibitionDay = kstDayKey();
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
  const [page, setPage] = useState(0);
  const posters = useRef<ScrollView>(null);
  const width = useWindowDimensions().width - 44;
  const step = Math.round(width * 0.74);
  const selected = Math.min(page, Math.max(0, exhibitions.length - 1));
  const exhibit = exhibitions[selected];
  const viewingGallery = gallery && showExhibitionControls && !pending;
  function closePanel() {
    if (pending) setPending(null);
    else if (viewingGallery) setGallery(false);
    else onClose();
  }
  const [locationError, setLocationError] = useState<'assistant.locationUnavailable' | 'assistant.foodRefreshError' | null>(null);
  const [locating, setLocating] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState<SectionKey | null | undefined>(undefined);
  const items = neighborhood && locationChoice === true
    ? [...dailyItems.filter(pick => !isFoodPick(pick)), ...neighborhood.picks]
    : dailyItems;
  const showFoodControls = locationChoice === true && !askingLocation;
  const grouped = sections
    .map(section => ({ ...section, picks: items.filter(pick => sectionOf(pick) === section.key) }))
    .filter(section => section.picks.length > 0 || (section.key === 'outing' && (showFoodControls || showExhibitionControls)));
  const openSection = expanded === undefined ? (grouped.length === 1 ? grouped[0].key : null) : expanded;
  function toggleSection(key: SectionKey) {
    setExpanded(openSection === key ? null : key);
  }
  useEffect(() => {
    if (!presented || locationChoice === null || initialCache) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 90000;
    async function load() {
      try {
        const result = await requestDailyRecommendation(undefined, '');
        if (!active) return;
        if ('status' in result) {
          if (Date.now() >= deadline) setState('error');
          else timer = setTimeout(load, 2000);
        } else {
          setItems(result.recommendations);
          setState('ready');
        }
      } catch {
        if (active) setState('error');
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [attempt, presented, locationChoice, initialCache]);
  function chooseLocation(allowed: boolean) {
    setAskingLocation(false);
    localStorageClient.setJson(assistantLocationChoiceKey, allowed);
    setLocationChoice(allowed);
    if (allowed) void refreshNeighborhood();
    else setExhibitionArea('');
  }

  async function refreshNeighborhood() {
    if (locating) return;
    setLocating(true);
    setLocationError(null);
    try {
      const area = await readNearbyArea(true, true);
      if (!area) {
        setLocationError('assistant.locationUnavailable');
        return;
      }
      setExhibitionArea(rememberExhibitionRegion(area));
      prefetchExhibitions(locale, new Date());
      const picks = await requestNeighborhoodFood(area);
      if (!picks.length) {
        setLocationError('assistant.foodRefreshError');
        return;
      }
      const updated = { area, picks };
      localStorageClient.setJson(storageKey, updated);
      setNeighborhood(updated);
      setExpanded('outing');
    } catch {
      setLocationError('assistant.foodRefreshError');
    } finally {
      setLocating(false);
    }
  }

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
  function renderPick(pick: AssistantPick, index: number) {
    const source = 'event' in pick ? pick.event.title : t(sourceLabels[pick.category]);
    const japanLink = japanFoodLink(pick, locale);
    const naverUrl = japanLink ? null : naverFoodLink(pick, locale);
    const googleLink = japanLink || naverUrl ? null : googleFoodLink(pick, locale);
    const url = japanLink?.url ?? naverUrl ?? googleLink?.url ?? pick.url;
    const bookingUrl = googleLink?.bookingUrl;
    const venueSource = naverUrl && naverUrl !== pick.url && isPublicRecommendationUrl(pick.url) ? pick.url : null;
    const shelfBook = pick.category === 'next_book' && pick.source === 'shelf' && !!pick.bookId;
    const link = japanLink?.label ?? (naverUrl ? 'assistant.viewNaverMap'
      : googleLink ? 'assistant.viewGoogleMaps'
      : pick.category === 'season_book' ? 'assistant.viewBook'
      : pick.category === 'next_book'
      ? pick.source === 'shelf' ? 'assistant.openShelf' : 'assistant.viewBook'
      : pick.category === 'anniversary' || pick.category === 'friend_meal' || pick.category === 'restaurant' ? 'assistant.viewRestaurant'
      : 'assistant.details');
    const fromEvent = 'event' in pick;
    const title = fromEvent ? source : pick.name;
    const subtitle = fromEvent ? pick.name : source;
    const portrait = sectionOf(pick) === 'reading';
    const shelfCover = shelfBook
      ? localStorageClient.getJson<Book[]>(libraryBooksKey)?.find(book => book.id === pick.bookId)?.cover
      : undefined;
    const cover = shelfCover || pick.imageUrl;
    const primaryCover = portrait && cover ? preferredAppleBookCover(cover) : cover;
    const area = 'nearbyArea' in pick ? pick.nearbyArea : undefined;
    const venue = isFoodPick(pick) || ['anniversary', 'friend_meal', 'nearby_place'].includes(pick.category);

    return <View key={pick.category + ':' + pick.name + ':' + index} style={[styles.recommendation, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]}>
      <View style={styles.cardSummary}>
        <View style={styles.cardCopy}>
          <View style={styles.titleWrap}>
            <View style={[styles.titleAccent, { backgroundColor: dark ? galleryMint : '#58977C' }]} />
            <ThemedText style={[fromEvent ? styles.eventTitle : styles.placeName, { color: heading, flexShrink: 1 }]}>{title}</ThemedText>
          </View>
          <ThemedText style={[fromEvent ? styles.pickName : styles.context, { color: fromEvent ? heading : muted }]}>{subtitle}</ThemedText>
          <ThemedText style={[styles.reason, { color: muted }]}>{pick.reason}</ThemedText>
        </View>
        <RecommendationThumbnail key={pick.category + ':' + (area ?? '') + ':' + (url ?? '')}
          url={primaryCover} fallbackUrl={cover} portrait={portrait} showPlaceholder={portrait} locale={locale} ink={muted}
          request={pick.category === 'birthday' && isPublicRecommendationUrl(pick.url)
            ? { kind: 'product', url: pick.url }
            : venue && area ? { kind: 'place', name: pick.name, area }
            : portrait && !shelfBook && isPublicRecommendationUrl(pick.url)
              ? { kind: 'book', url: pick.url, name: pick.name } : undefined} />
      </View>
      {(shelfBook || isPublicRecommendationUrl(url)) && <Pressable testID={'qa-'+pick.category} accessibilityRole="link" onPress={() => open(pick, url ?? '')} style={styles.detail}>
        <View style={styles.detailContent}>
          <ThemedText style={[styles.detailText, { color: mintInk }]}>{t(link)}</ThemedText>
          <IconSymbol name="arrow.up.right.square" size={14} color={mintInk} />
        </View>
      </Pressable>}
      {venueSource && <Pressable accessibilityRole="link" style={styles.detail} onPress={() => open(pick, venueSource)}>
        <View style={styles.detailContent}>
          <ThemedText style={[styles.detailText, { color: mintInk }]}>{t('assistant.viewVenueSource')}</ThemedText>
          <IconSymbol name="arrow.up.right.square" size={14} color={mintInk} />
        </View>
      </Pressable>}
      {sectionOf(pick) !== 'reading' && isPublicRecommendationUrl(url) && saveButton({
        name: pick.name, description: pick.reason, url: venueSource ?? url,
        linkLabel: venueSource ? 'assistant.viewVenueSource' : pick.category === 'birthday' ? 'assistant.viewProduct' : link,
      })}
      {bookingUrl && <Pressable testID={'qa-reserve-' + pick.category} accessibilityRole="link"
        onPress={() => open(pick, bookingUrl)} style={styles.detail}>
        <View style={styles.detailContent}>
          <ThemedText style={[styles.detailText, { color: mintInk }]}>{t('assistant.reserveFood')}</ThemedText>
          <IconSymbol name="arrow.up.right.square" size={14} color={mintInk} />
        </View>
      </Pressable>}
    </View>;
  }

  return <AppModal transparent visible nativeAnimation="slide" onShow={() => setPresented(true)} onRequestClose={closePanel}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={closePanel} />
      <View testID="assistant-recommendation-sheet" accessibilityViewIsModal style={[styles.sheet, !pending && !viewingGallery && grouped.length > 0 && styles.recommendationSheet, { backgroundColor: viewingGallery ? '#151517' : dark ? '#252623' : '#DBD9D0', paddingBottom: Math.max(18, insets.bottom) }]}>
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
        {viewingGallery && <Animated.View entering={galleryEnter} style={styles.list}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 12 }}>
            <View style={styles.header}><AssistantMark badge color="#fff" />
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} style={[styles.close, styles.headerActions]} onPress={closePanel}><ThemedText style={{ color: 'white', fontSize: 26 }}>×</ThemedText></Pressable>
            </View>
            <ThemedText accessibilityRole="header" style={styles.galleryHeading}>{t('assistant.exhibitionHeading', { city: exhibitionArea })}</ThemedText>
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
            </> : <><ThemedText style={styles.galleryText}>{t(exhibitionFailed ? 'assistant.exhibitionLoadError' : exhibitionResult ? 'assistant.exhibitionEmpty' : 'common.loading')}</ThemedText>
              {exhibitionFailed && <Pressable onPress={() => setExhibitionAttempt(n => n + 1)}><ThemedText style={styles.galleryText}>{t('common.retry')}</ThemedText></Pressable>}</>}
          </ScrollView>
        </Animated.View>}
        <View style={pending || viewingGallery ? styles.hidden : styles.list} accessibilityElementsHidden={!!pending || viewingGallery}
          importantForAccessibility={pending || viewingGallery ? 'no-hide-descendants' : 'auto'}>
        <View style={styles.header}>
          <AssistantMark badge color={heading} />
          <View style={styles.headerActions}>
            {locationChoice === false && !askingLocation && (
              <Pressable testID="assistant-enable-location" accessibilityRole="button" accessibilityLabel={t('assistant.useArea')}
                onPress={() => setAskingLocation(true)} style={styles.close}>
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
        <ScrollView showsVerticalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: state === 'ready' && items.length > 0 ? 0 : 14, paddingBottom: 12 }}>
          {(locationChoice === null || askingLocation) && <View style={[styles.item, state === 'ready' && items.length > 0 && styles.locationPromptSpacing]}>
            <ThemedText style={{ color: ink }}>{t('assistant.locationPrompt')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(true)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.useArea')}</ThemedText></Pressable>
            <Pressable accessibilityRole="button" onPress={() => chooseLocation(false)} style={styles.action}><ThemedText style={styles.actionText}>{t('assistant.skipArea')}</ThemedText></Pressable>
          </View>}
          {locationChoice !== null && state === 'loading' && <ThemedText accessibilityLiveRegion="polite" style={{ color: ink }}>{t('common.loading')}</ThemedText>}
          {state === 'error' && <>
            <ThemedText style={{ color: ink }}>{t('assistant.loadError')}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => { setState('loading'); setAttempt(a => a + 1); }} style={styles.action}><ThemedText style={styles.actionText}>{t('common.retry')}</ThemedText></Pressable>
          </>}
          {state === 'ready' && items.length === 0 && exhibitions.length === 0 && <ThemedText style={{ color: ink }}>{t('assistant.empty')}</ThemedText>}
          {state === 'ready' && items.length + exhibitions.length > 0 && <ThemedText accessibilityRole="header"
            style={[styles.recommendations, { color: heading }]}>
            {t('assistant.todayRecommendations', { count: items.length + exhibitions.length })}
          </ThemedText>}
          {grouped.filter(section => state === 'ready' || (section.key === 'outing' && (showFoodControls || showExhibitionControls))).map(section => {
            const isOpen = openSection === section.key;
            const title = t(section.title);
            const count = section.picks.length;
            return <View key={section.key} style={[styles.section, { borderColor: rule }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
                accessibilityLabel={title + ' ' + count}
                onPress={() => toggleSection(section.key)} style={styles.sectionHeader}>
                <RecommendationSectionIcon section={section.key} color={ink} />
                <View style={[styles.sectionDash, { backgroundColor: muted }]} />
                <View style={styles.sectionTitleRow}>
                  <ThemedText style={[styles.sectionTitle, { color: heading }]}>{title}</ThemedText>
                </View>
                <ThemedText style={[styles.sectionCount, { color: muted }]}>{String(count).padStart(2, '0')}</ThemedText>
                <AccordionToggle open={isOpen} size={toggleSize} color={muted} />
              </Pressable>
              <AccordionBody open={isOpen}><View style={styles.sectionBody}>
                {section.key === 'outing' && (showFoodControls || showExhibitionControls) ? <>
                  {section.picks.filter(pick => !isFoodPick(pick)).map(renderPick)}
                  {showFoodControls && <View style={[styles.neighborhood, { borderColor: rule }]}>
                    <ThemedText accessibilityRole="header" style={[styles.foodHeading, { color: heading }]}>
                      {t('assistant.foodHeading')}
                    </ThemedText>
                    <View style={styles.locationRow}>
                      {neighborhood && <ThemedText style={{ color: muted }}>
                        {t('assistant.neighborhoodBasis', { area: neighborhood.area })}
                      </ThemedText>}
                      <Pressable accessibilityRole="button" disabled={locating} accessibilityState={{ busy: locating }} onPress={() => void refreshNeighborhood()}
                        style={({ pressed }) => [styles.locationRefreshButton, { borderColor: dark ? galleryMint : '#628A76' }, pressed && styles.locationRefreshPressed]}>
                        <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
                          <Path d="M2 9.5 17 3l-6 15-1.9-6.9Z" fill={mintInk} />
                        </Svg>
                        <ThemedText style={[styles.detailText, { color: mintInk, flexShrink: 1 }]}>{t(locating ? 'assistant.refreshingFood' : 'assistant.useCurrentLocation')}</ThemedText>
                      </Pressable>
                    </View>
                    {locationError && <ThemedText accessibilityLiveRegion="polite" style={{ color: muted }}>
                      {t(locationError)}
                    </ThemedText>}
                  </View>}
                  {section.picks.filter(isFoodPick).map(renderPick)}
                </> : section.picks.map(renderPick)}
              </View></AccordionBody>
            </View>;
          })}
          {showExhibitionControls && <Pressable accessibilityRole="button" style={[styles.sectionHeader, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: rule }]} onPress={() => { setPage(0); setGallery(true); }}>
            <RecommendationSectionIcon section="exhibitions" color={ink} /><View style={[styles.sectionDash, { backgroundColor: muted }]} />
            <ThemedText style={[styles.sectionTitleRow, styles.sectionTitle, { color: heading }]}>{t('assistant.exhibitionHeading', { city: exhibitionArea })}</ThemedText>
            <ThemedText style={[styles.sectionCount, { color: muted }]}>{String(exhibitions.length).padStart(2, '0')}</ThemedText>
            <Svg accessible={false} width={toggleSize} height={toggleSize} viewBox="0 0 18 18">
              <Path d="M6 3 L12 9 L6 15" fill="none" stroke={muted} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Pressable>}
        </ScrollView>
        </View>
      </View>
    </View>
  </AppModal>;
}
const styles = StyleSheet.create({
  galleryPoster: { width: '94%', height: '100%' },
  galleryPosterSkeleton: { ...StyleSheet.absoluteFillObject, backgroundColor: '#29292B', borderRadius: 6 },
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
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0006' },
  recommendationSheet: { height: '74%' },
  sheet: { maxHeight: '80%', paddingHorizontal: 22, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: '#A59F90', marginTop: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10 },
  headerActions: { marginLeft: 'auto', flexDirection: 'row' },
  close: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  item: { gap: 8, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#AC83774A' },
  neighborhood: { gap: 6, paddingTop: 12, paddingBottom: 2, borderTopWidth: StyleSheet.hairlineWidth },
  locationRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  locationRefreshButton: { maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 24, borderWidth: 1 },
  locationRefreshPressed: { opacity: 0.75 },
  foodHeading: { fontSize: 16, fontWeight: '700' },
  locationPromptSpacing: { marginBottom: 16 },
  recommendations: { fontSize: 19, fontWeight: '600', lineHeight: 27, paddingVertical: 14 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, marginTop: -StyleSheet.hairlineWidth },
  sectionHeader: { minHeight: 69, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 14 },
  sectionDash: { width: 12, height: 1 },
  sectionTitleRow: { flex: 1, minWidth: 0 },
  sectionTitle: { fontSize: 16, lineHeight: 23, fontWeight: '700', letterSpacing: -0.3 },
  sectionCount: { fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
  sectionBody: { paddingTop: 2, paddingBottom: 8 },
  cardSummary: { flexDirection: 'row', gap: 12 },
  cardCopy: { flex: 1, minWidth: 0, gap: 4 },
  recommendation: { gap: 4, paddingTop: 14, paddingBottom: 14 },
  titleWrap: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  titleAccent: { width: 3, height: 13, borderRadius: 2 },
  eventTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
  context: { fontSize: 13, lineHeight: 19 },
  placeName: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  pickName: { fontSize: 15, lineHeight: 22, fontWeight: '500' },
  reason: { fontSize: 14, lineHeight: 22 },
  detail: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  detailContent: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detailText: { fontSize: 14, fontWeight: '700' },
  action: { marginTop: 6, backgroundColor: '#E8E2D866', borderColor: '#D8D0C488', borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, padding: 12, alignItems: 'center' },
  actionText: { color: '#554B43', fontWeight: '600' },
});
