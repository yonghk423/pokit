import { StorePrice } from '../../src/pages/day-plan/ui/StorePrice';
import { StoreCoin } from '../../src/pages/day-plan/ui/StoreCoin';
import { ownsItem, unlockItem } from '@features/subscriptions/lib/itemPurchase';
import { useNativeCallback } from '@shared/lib/hooks/useNativeCallback';
import { diaryItemSize } from '../../src/pages/day-plan/model/diaryItemSize';
import { StoreProductContent } from '../../src/pages/day-plan/ui/StoreProductContent';
import Reanimated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { CalendarShelf, StoreShelfRows } from '../../src/pages/day-plan/ui/StoreShelf';
import { matchesStoreAccess, type StoreAccessFilter } from '../../src/pages/day-plan/model/storeAccessFilter';
import { useWallpaperStore } from '@shared/lib/wallpaper/wallpaperStore';
import { translateUiText } from '@shared/lib/i18n/lib/translateUiText';
import { resetDiaryItem } from '../../src/pages/day-plan/model/resetDiaryItem';
import { handdrawnDiaryItem } from '../../src/pages/day-plan/model/handdrawnDiaryCatalog';
import { proDiaryCatalog } from '../../src/pages/day-plan/model/proDiaryCatalog';
import { DiaryThemeGallery } from '../../src/pages/day-plan/ui/DiaryThemeGallery';
import { bundledDiaryImage } from '../../src/pages/day-plan/model/defaultDiaryItems';
import { categoryNames, type ThemeSlot, useDiaryTheme } from '../../src/pages/day-plan/model/diaryTheme';
import { PhotoWallStorePreview } from '../../src/pages/day-plan/ui/PhotoWallStorePreview';
import { getStoreDownloadRevision, subscribeStoreDownloads, installDiaryItem, diaryImages, storeDownloadErrorMessage } from '../../src/pages/day-plan/lib/calendarStoreDownload';
import { useSubscriptionStore } from '@features/subscriptions';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { ILLUSTRATION_CALENDAR_CATEGORIES, type IllustrationCalendarCategoryId } from '../../src/pages/day-plan/model/illustrationCalendarCategories';
import { applyHeroPhotoWall, DEFAULT_PHOTO_WALL, useHeroPhotoWall } from '../../src/pages/day-plan/model/heroPhotoWall';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { StoreCounterArtwork } from '../../src/pages/day-plan/ui/StoreCounterArtwork';
import { StoreHeaderClouds } from '../../src/pages/day-plan/ui/StoreHeaderClouds';
import { useStoreArtwork } from '../../src/pages/day-plan/lib/storeArtwork';
import { CityCalendarPackCover } from '../../src/pages/day-plan/ui/CityCalendarPackCover';
import { DIARY_CLIPS, applyHeroDiaryClip, useHeroDiaryClip } from '../../src/pages/day-plan/model/heroDiaryClip';
import { isProTrashBinStyle, applyHeroTrashBinStyle, HERO_TRASH_BIN_ITEMS, HERO_TRASH_BIN_PREVIEWS, useHeroTrashBinStyle } from '../../src/pages/day-plan/model/heroTrashBinStyle';
import { isProCameraStyle, applyHeroCameraStyle, HERO_CAMERA_STORE_ITEMS, useHeroCameraStyle } from '../../src/pages/day-plan/model/heroCameraStyle';
import { HeroBlueClipPreview } from '../../src/pages/day-plan/ui/HeroBlueClipPreview';
import { StoreItemThumbnail } from '../../src/pages/day-plan/ui/DiaryItemImage';
import { CameraStoreIcon } from '../../src/pages/day-plan/ui/CameraStoreIcon';
import { useCanvasEventDates } from '../../src/pages/day-plan/model/heroCanvasEvents';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import { eventsOnDay } from '@features/apple-calendar/calendarDates';
import { AppAlert } from '@shared/lib/app-alert';
import { storedIllustrationThemes } from '../../src/pages/day-plan/lib/illustrationCalendarAssets';
import { calendarPackTitle, isCityCalendarPackReady, downloadCityCalendarPack, getCalendarPackDownload, subscribeCalendarPackDownloads, removeCityCalendarPack, calendarPackThemes, isProCalendarPack, type CalendarPackId } from '../../src/pages/day-plan/lib/cityCalendarPack';
import { SettingsTopBarButton } from '../../src/pages/day-plan/ui/SettingsTopBarButton';
import { palette } from '../../src/pages/day-plan/lib/dayPlanPalette';
import { HeroIllustrationCalendar } from '../../src/pages/day-plan/ui/HeroIllustrationCalendar';
import { memo, useRef, useCallback, useContext, useLayoutEffect, useState, useEffect, useSyncExternalStore } from 'react';
import { Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useRouter, useLocalSearchParams } from 'expo-router';
import { NativeTabContent } from '@shared/ui/native-tab-content';
import { ThemedText } from '@shared/ui/themed-text';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { useTodayDate } from '@shared/lib/time/useTodayDate';
import { useTranslation } from '@shared/lib/i18n';
import { getLocalDateKey } from '@entities/day-plan';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { DayPlanTabScreenShell } from '@pages/day-plan';
import { DayPlanHeaderCenterActionsContext } from '../../src/pages/day-plan/model/dayPlanHeaderActions';
import { HeroCalendarDesigns } from '../../src/pages/day-plan/ui/HeroCalendarDesigns';
import { loadComicDiaryLibrary, type ComicDiary } from '../../src/pages/day-plan/lib/heroDiaryStorage';

import { setIllustrationCalendarMode } from '../../src/pages/day-plan/model/illustrationCalendarMode';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDayPlanTabBridge } from '../../src/pages/day-plan/model/dayPlanTabBridge';
import { scheduleIdleTask } from '@shared/lib/scheduleIdleTask';


type CalendarView = 'diary' | 'calendar' | 'daylightVillage' | 'illustrationGallery' | 'illustrationDiary';
const illustrationStoreColumns = 3;
const illustrationStoreGap = 8;
const illustrationStoreInset = 12;
const storePastels = ['#F7CDD7', '#F8D5BF', '#F5E5AA', '#DCE9B8', '#C4E8D7',
  '#C7EAF0', '#CDDEF8', '#DDD3F5', '#ECD1EF', '#F2D7CC'];
const storeTabInset = 16;


function CalendarPackStore({ pack, width, month, dark }: {
  pack: CalendarPackId; width: number; month: Date; dark: boolean;
}) {
  const [ready, setReady] = useState<boolean | null>(null);
  const router = useRouter();
  const openPack = () => router.push({ pathname: '/calendar-pack', params: { pack } });
  const downloadState = useSyncExternalStore(subscribeCalendarPackDownloads, () => getCalendarPackDownload(pack));
  const progress = downloadState.status === 'downloading' ? downloadState.count : null;
  const failed = downloadState.status === 'error';
  const deleting = downloadState.status === 'removing';
  const themes = calendarPackThemes(pack);
  const title = calendarPackTitle(pack);
  const ink = dark ? '#E8E5DF' : '#242321';
  const { t } = useTranslation();
  const proPack = isProCalendarPack(pack);
  const isPro = useSubscriptionStore(state => ownsItem(state, 'pack-' + pack));

  const [hasFiles, setHasFiles] = useState(false);
  const actionPending = useRef(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    setReady(null);
    if (downloadState.status !== 'downloading' && downloadState.status !== 'removing') {
      void Promise.all([
        isCityCalendarPackReady(pack),
        storedIllustrationThemes(themes.map(theme => theme.themeId)),
      ]).then(([complete, files]) => {
        if (active) { setReady(complete); setHasFiles(files.size > 0); }
      }).catch(() => { if (active) setReady(false); });
    }
    return () => { active = false; };
  }, [pack, themes, downloadState]));
  const unlockPack = async () => {
    if (!proPack || isPro) return true;
    const result = await unlockItem('pack-' + pack);
    return result && ownsItem(useSubscriptionStore.getState(), 'pack-' + pack);
  };
  const download = async () => {
    if (ready === null || progress !== null || deleting || actionPending.current) return;
    actionPending.current = true;
    try {
      if (!(await unlockPack())) return;
      if (ready) openPack();
      else await downloadCityCalendarPack(() => {}, pack);
    } catch { /* The shared download state exposes the retry action. */ }
    finally { actionPending.current = false; }
  };
  const remove = async () => {
    try { await removeCityCalendarPack(pack); setReady(false); setHasFiles(false); }
    catch { AppAlert.alert(translateUiText("삭제 실패"), translateUiText("다시 시도해주세요.")); }
  };
  return <View testID={`calendar-pack-${pack}`} style={{ width, gap: 12 }}>
      <View style={{ minHeight: 32, justifyContent: 'center' }}>
        <ThemedText numberOfLines={2} style={{ color: ink, fontSize: 12, textAlign: 'center' }}>{title}</ThemedText>
      </View>
      <Pressable disabled={!ready || deleting} onPress={() => void download()} accessibilityLabel={translateUiText("{title} 캘린더 열기", { title })}><CityCalendarPackCover width={width} month={month} pack={pack} /></Pressable>
      <View style={{ minHeight: 22, justifyContent: 'center', alignItems: 'center' }}>
        {proPack && !isPro ? <StorePrice id={'pack-' + pack} ink={ink} /> :
          <ThemedText style={{ color: ink, fontSize: 11, textAlign: 'center' }}>{proPack ? t('item.owned') : translateUiText("무료")}</ThemedText>}
      </View>
      <View style={{ gap: 4 }}>
        <Pressable accessibilityRole="button" disabled={ready === null || progress !== null || deleting} onPress={() => void download()} style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 5, justifyContent: 'center', borderWidth: 1, borderColor: ink, borderRadius: 3, borderTopLeftRadius: 7, borderBottomRightRadius: 6, opacity: pressed || deleting ? 0.6 : 1 })}><ThemedText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={{ color: ink, fontSize: 12, textAlign: 'center' }}>{progress !== null ? translateUiText("다운로드 중 {count}/{total}", { count: progress, total: themes.length }) : ready ? translateUiText("다운로드 완료 {count}/{total}", { count: themes.length, total: themes.length }) : failed ? translateUiText("다운로드 다시 시도") : proPack && !isPro ? t('item.download') : translateUiText("캘린더 {count}종 다운로드", { count: themes.length })}</ThemedText></Pressable>
        {hasFiles && <Pressable accessibilityRole="button" disabled={deleting || progress !== null} accessibilityLabel={translateUiText("{title} 다운로드 삭제", { title })} onPress={() => AppAlert.alert(translateUiText("캘린더를 삭제할까요?"), translateUiText("{title} 다운로드만 삭제합니다.", { title }), [{ text: translateUiText("취소"), style: 'cancel' }, { text: translateUiText("삭제"), style: 'destructive', onPress: () => void remove() }])} style={({ pressed }) => ({ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent', opacity: pressed ? 0.65 : 1 })}><ThemedText style={{ color: ink, fontSize: 11, textDecorationLine: 'underline' }}>{translateUiText("삭제")}</ThemedText></Pressable>}
      </View>

  </View>;
}

const DesignShelf = memo(function DesignShelf({ collection, filter, day, month, diaries }: {
  collection: 'designs' | 'village'; filter: StoreAccessFilter; day: number; month: Date; diaries: ComicDiary[];
}) {
  useSyncExternalStore(subscribeStoreDownloads, getStoreDownloadRevision, getStoreDownloadRevision);
  const router = useRouter();
  useTranslation();
  return <View style={{ paddingHorizontal: 20 }}>
    <HeroCalendarDesigns embedded collection={collection} accessFilter={filter} today={new Date(day)}
      month={month} diaries={diaries} onSelectDate={diaryDate => router.navigate({ pathname: '/(tabs)', params: { diaryDate } })} />
  </View>;
});

const PackPreview = memo(CalendarPackStore);

function CalendarContent({ view, setView }: { view: CalendarView; setView: (value: CalendarView) => void }) {
  useSyncExternalStore(subscribeStoreDownloads, getStoreDownloadRevision, getStoreDownloadRevision);
  const { artwork: storeArtwork, failed: storeArtworkFailed, retry: retryStoreArtwork } = useStoreArtwork();
  const themedClip = useDiaryTheme('clip');
  const themedBookmark = useDiaryTheme('mark');
  const themedWall = useDiaryTheme('photoWall');
  const selectedClip = useHeroDiaryClip();
  const purchases = useSubscriptionStore(state => state);
  const themedTrash = useDiaryTheme('trash');
  const themedCamera = useDiaryTheme('camera');
  const themedBackground = useDiaryTheme('background');
  const selectedTrashBinStyle = useHeroTrashBinStyle();
  const selectedCameraStyle = useHeroCameraStyle();
  const photoWall = useHeroPhotoWall();
  const [loadingItem, setLoadingItem] = useState<string | null>(null);
  const router = useRouter();
  const { t, locale } = useTranslation();
  const installLock = useRef(false);
  const chooseItem = useNativeCallback(async (id: string, pro: boolean, apply: () => void) => {
    if (installLock.current) return;
    tapHaptic('select');

    installLock.current = true;
    try {
      if (pro && !await unlockItem(id)) return;
      if (bundledDiaryImage(id) === undefined && (handdrawnDiaryItem(id) || (pro && !diaryImages(id)))) {
        await installDiaryItem(id, () => setLoadingItem(id));
      }
      apply();
    } catch (error) { AppAlert.alert(translateUiText("다운로드 실패"), storeDownloadErrorMessage(error, locale === 'ko')); }
    finally { installLock.current = false; setLoadingItem(null); }
  });
  function itemStatus(id: string) {
    if (loadingItem === id) return translateUiText("다운로드 중");
    if (handdrawnDiaryItem(id)?.pro === false) {
      return translateUiText(bundledDiaryImage(id) !== undefined || diaryImages(id) ? '무료' : '무료 · 다운로드');
    }
    return ownsItem(purchases, id) ? t('item.owned') : undefined;
  }
  const [moreDiaryCategories, setMoreDiaryCategories] = useState(false);
  const diaryCategoryScroll = useRef({ height: 0, content: 0, offset: 0 });
  const updateCategoryHint = () => { const { height, content, offset } = diaryCategoryScroll.current; setMoreDiaryCategories(height > 0 && content - height - offset > 4); };
  const [accessFilter, setAccessFilter] = useState<StoreAccessFilter>('all');
  const [storeTabColor, setStoreTabColor] = useState(() => Math.floor(Math.random() * storePastels.length));
  const [categoryColor, setCategoryColor] = useState(0);
  const [diaryCategory, setDiaryCategory] = useState<ThemeSlot | 'wall' | 'background'>('mark');
  const wallpaper = useWallpaperStore(state => state.wallpaper);
  const setWallpaper = useWallpaperStore(state => state.setWallpaper);
  const [illustrationCategory, setIllustrationCategory] = useState<IllustrationCalendarCategoryId>('character');
  const accessFilters: readonly StoreAccessFilter[] = view !== 'illustrationGallery' ? ['all', 'free', 'pro']
    : illustrationCategory === 'season' ? ['all', 'pro'] : ['all', 'free'];
  const effectiveAccessFilter = accessFilters.includes(accessFilter) ? accessFilter : 'all';
  const packFilter = effectiveAccessFilter;
  const illustrationPacks = (ILLUSTRATION_CALENDAR_CATEGORIES.find(category => category.id === illustrationCategory)?.packs ?? [])
    .filter(pack => matchesStoreAccess(packFilter, isProCalendarPack(pack)))
    .sort((a, b) => Number(isProCalendarPack(a)) - Number(isProCalendarPack(b)));
  const windowSize = useWindowDimensions();
  const [diaryGalleryWidth, setDiaryGalleryWidth] = useState<number | null>(null);
  const diaryItemWidth = Math.max(1, Math.floor(((diaryGalleryWidth ?? windowSize.width) - 40 - 24) / 3));
  const [illustrationGalleryWidth, setIllustrationGalleryWidth] = useState<number | null>(null);
  const calendarThemeWidth = Math.max(1, Math.floor(((illustrationGalleryWidth ?? windowSize.width) - 2 * illustrationStoreInset - (illustrationStoreColumns - 1) * illustrationStoreGap) / illustrationStoreColumns));
  const insets = useSafeAreaInsets();
  const { tabBarHeight } = useDayPlanTabBridge();
  const calendarBottomInset = Math.max(tabBarHeight, 56 + Math.max(insets.bottom, 34) + 8) + 12;
  const today = useTodayDate();
  const todayKey = getLocalDateKey(today);
  const isDark = useColorScheme() === 'dark';
  const ink = isDark ? '#E8E5DF' : '#242321';
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1, 12));
  const linkedEvents = useDeviceEvents(month.getFullYear(), month.getMonth(), locale === 'ko');
  const localEventDates = useCanvasEventDates(month.getFullYear(), month.getMonth());
  const eventDates = [...new Set([...localEventDates, ...Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1)).filter(day => eventsOnDay(linkedEvents.events, day).length).map(getLocalDateKey)])];

  const [illustrationCanvas, setIllustrationCanvas] = useState({ width: 0, height: 0 });
  const [diaries, setDiaries] = useState<ComicDiary[]>(() => loadComicDiaryLibrary(todayKey, number => t('comicDiary.defaultTitle', { number })).diaries);
  const registerCenter = useContext(DayPlanHeaderCenterActionsContext);
  useFocusEffect(useCallback(() => {
    // Keep the prepared calendar visible during the native tab transition.
    let task: ReturnType<typeof scheduleIdleTask> | undefined;
    const timer = setTimeout(() => { task = scheduleIdleTask(() => {
      const next = loadComicDiaryLibrary(todayKey, number => t('comicDiary.defaultTitle', { number })).diaries;
      setDiaries(previous => previous.length === next.length && previous.every((diary, index) => diary.id === next[index]?.id && diary.updatedAt === next[index]?.updatedAt && diary.scenes.length === next[index]?.scenes.length) ? previous : next);
    });
    }, 200);
    return () => { clearTimeout(timer); task?.cancel(); };
  }, [todayKey, t]));
  useLayoutEffect(() => {
    registerCenter?.(null);
    return () => registerCenter?.(null);
  }, [registerCenter]);
  const openDate = (diaryDate: string) => router.navigate({ pathname: '/(tabs)', params: { diaryDate } });
  const changeCategoryColor = () => {
    const step = randomPaletteStep(storePastels.length);
    setCategoryColor(previous => (previous + step) % storePastels.length);
  };
  const categoryButtonStyle = (selected: boolean) => ({
    width: '32%' as const, minHeight: 36, paddingHorizontal: 4, paddingVertical: 2,
    alignItems: 'center' as const, justifyContent: 'center' as const,
    borderWidth: 1, borderColor: ink, borderRadius: 4, borderTopLeftRadius: 8,
    borderBottomRightRadius: 7, backgroundColor: selected ? storePastels[categoryColor] : 'transparent',
  });
  const categoryLabelStyle = (selected: boolean) => ({
    color: selected ? '#242321' : ink, fontSize: 13, textAlign: 'center' as const,
  });
  const [storeHeight, setStoreHeight] = useState(0);
  const artworkHeight = Math.min(214, (storeHeight || windowSize.height) * 0.29);
  const categoryHeight = Math.min(128, (storeHeight || windowSize.height) * 0.23);
  const day = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
  const storeSection = view === 'diary' ? 'diary' : 'calendar';
  const storeTabEdge = isDark ? '#C6BDAF' : '#7D7468';
  const storeTabPaper = isDark ? '#302E2B' : '#F4EFE4';
  const selector = <View accessibilityRole="tablist" style={{ maxWidth: '100%', flexShrink: 1, flexDirection: 'row', gap: 3,
    borderBottomWidth: 0.75, borderBottomColor: storeTabEdge }}>
    {([
      ['calendar', t('comicCalendar.viewCalendar')],
      ['diary', translateUiText("다이어리")],
    ] as const).map(([key, label]) => {
      const selected = storeSection === key;
      const fill = selected ? storePastels[storeTabColor] : storeTabPaper;
      return <Pressable key={key} testID={`store-section-tab-${key}`} accessibilityRole="tab" accessibilityLabel={label}
        accessibilityState={{ selected }} onPress={() => {
          tapHaptic('select');
          if (selected) return;
          const step = 1 + Math.floor(Math.random() * (storePastels.length - 1));
          setStoreTabColor(previous => (previous + step) % storePastels.length);
          setView(key);
        }}
        style={({ pressed }) => ({ minHeight: 44, minWidth: 0, flexShrink: 1, paddingTop: storeTabInset, paddingLeft: 9, paddingRight: 14,
          paddingBottom: 2, justifyContent: 'center', opacity: pressed ? 0.72 : 1 })}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: storeTabInset, bottom: 0 }}>
          <Svg accessible={false} width="100%" height="100%" viewBox="0 0 120 36" preserveAspectRatio="none">
            <Path d="M.6 36V11C.6 4.8 5 .65 11 .65H98C105.3.65 109 5 109 11.5V23C109 29.5 112 34 119.4 36"
              fill={fill} stroke={storeTabEdge} strokeWidth={0.85} />
          </Svg>
        </View>
        <ThemedText numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.82}
          style={{ fontSize: 13, color: selected ? '#242321' : ink }}>{label}</ThemedText>
      </Pressable>;
    })}
  </View>;
  const renderLegacyItems = (paidItems: boolean) => !matchesStoreAccess(accessFilter, paidItems) ? null : ((diaryCategory === 'clip' || diaryCategory === 'mark') ? DIARY_CLIPS.filter(item => item.pro === paidItems && (diaryCategory === 'mark' ? item.id === 'rose-pink-bookmark' : item.id !== 'rose-pink-bookmark')).map(({ id: clip, name, english, pro }) => {
            const selected = !themedClip && !themedBookmark && selectedClip === clip;
            const applied = selected && (!pro || !!diaryImages('clip-' + clip));
            const title = locale === 'en' ? english : translateUiText(name);
            const access = pro ? 'paid' : translateUiText('무료');
            return <Pressable key={clip} testID={`diary-item-${clip}-clip`} accessibilityRole="button" accessibilityLabel={title + ', ' + (pro ? itemStatus('clip-' + clip) ?? t('item.paid') : access)} accessibilityState={{ selected }} onPress={() => {
              if (selected) { tapHaptic('select'); resetDiaryItem('clip'); }
              else void chooseItem('clip-' + clip, pro, () => applyHeroDiaryClip(clip));
            }} style={{ width: diaryItemWidth, padding: 6, alignItems: 'center' }}>
              <StoreProductContent itemId={'clip-' + clip} title={title} access={access} status={pro ? itemStatus('clip-' + clip) : access} applied={applied} ink={ink}>
                <HeroBlueClipPreview clip={clip} />
              </StoreProductContent>
            </Pressable>;
          }) : diaryCategory === 'trash' ? HERO_TRASH_BIN_ITEMS.filter(item => isProTrashBinStyle(item.id) === paidItems).map(item => {
            const style = item.id;
            const selected = !themedTrash && selectedTrashBinStyle === style;
            const pro = isProTrashBinStyle(style);
            const access = pro ? 'paid' : translateUiText('무료');
            const status = pro ? itemStatus('trash-' + style) : access;
            const title = locale === 'en' ? item.en : translateUiText(item.ko);
            return <Pressable key={style} testID={`diary-item-${style}-trash`} accessibilityRole="button" accessibilityLabel={`${title}, ${selected ? translateUiText('적용 중') : status ?? t('item.paid')}`} accessibilityState={{ selected }} onPress={() => { if (selected) { tapHaptic('select'); resetDiaryItem('trash'); } else void chooseItem('trash-' + style, pro, () => applyHeroTrashBinStyle(style)); }} style={{ width: Math.max(1, Math.floor(((diaryGalleryWidth ?? windowSize.width) - 24 - 16) / 3)), minHeight: 124, padding: 6, alignItems: 'center' }}>
              <StoreProductContent itemId={'trash-' + style} title={title} access={access} status={status} applied={selected} ink={ink}>
                <View style={{ width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3 }}>
                  {(['empty', 'filled'] as const).map(state =>
                    <StoreItemThumbnail key={state} source={HERO_TRASH_BIN_PREVIEWS[style][state]} size={diaryItemSize.trash}
                      style={{ flex: 1, maxWidth: diaryItemSize.trash.width }} />)}
                </View>
              </StoreProductContent>
            </Pressable>;
          }) : diaryCategory === 'camera' ? HERO_CAMERA_STORE_ITEMS.filter(item => isProCameraStyle(item.id) === paidItems).map(camera => {
            const selected = !themedCamera && selectedCameraStyle === camera.id;
            const pro = isProCameraStyle(camera.id);
            const access = pro ? 'paid' : translateUiText('무료');
            const status = pro ? itemStatus('camera-' + camera.id) : access;
            const name = locale === 'en' ? camera.name.en : translateUiText(camera.name.ko);
            return <Pressable key={camera.id} testID={`diary-item-${camera.id}-camera`} accessibilityRole="button" accessibilityLabel={`${name}, ${selected ? translateUiText('적용 중') : status ?? t('item.paid')}`} accessibilityState={{ selected }} onPress={() => { if (selected) { tapHaptic('select'); resetDiaryItem('camera'); } else void chooseItem('camera-' + camera.id, pro, () => applyHeroCameraStyle(camera.id)); }} style={{ width: diaryItemWidth, minHeight: 108, padding: 6, alignItems: 'center' }}>
              <StoreProductContent itemId={'camera-' + camera.id} title={name} access={access} status={status} applied={selected} ink={ink}>
                <CameraStoreIcon camera={camera.id} />
              </StoreProductContent>
            </Pressable>;
          }) : null);
  const defaultBackgroundItem = matchesStoreAccess(accessFilter, false) ? (
    <Pressable testID="diary-background-default" accessibilityRole="button"
      accessibilityState={{ selected: !themedBackground && wallpaper === 'default' }}
      onPress={() => { tapHaptic('select'); resetDiaryItem('background'); setWallpaper('default'); }}
      style={{ width: diaryItemWidth, padding: 8, gap: 8 }}>
      <StoreProductContent title={locale === 'ko' ? '기본 배경' : 'Default'} access={translateUiText('무료')}
        applied={!themedBackground && wallpaper === 'default'} ink={ink}>
        <View style={{ height: 100, borderRadius: 6, backgroundColor: '#F7F6F4', shadowColor: '#51463B', shadowOpacity: 0.16, shadowRadius: 5, shadowOffset: { width: 0, height: 3 }, elevation: 3 }}>
          <View style={{ flex: 1, borderRadius: 6, overflow: 'hidden', borderWidth: 0.7, borderColor: '#D8D1C8' }} />
        </View>
      </StoreProductContent>
    </Pressable>
  ) : null;
  return <View style={{ flex: 1, minHeight: 0 }} onLayout={event => setStoreHeight(event.nativeEvent.layout.height)}>
    {view !== 'illustrationDiary' && <View style={{ paddingHorizontal: 16 }}>
      <StoreHeaderClouds isDark={isDark} />
      <View accessible accessibilityRole="header" accessibilityLabel="Daylight Store" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <ThemedText style={{ fontSize: 28, fontWeight: '900', color: ink }}>DAYLIGHT</ThemedText>
        <ThemedText style={{ fontSize: 20, fontWeight: '900', color: ink }}>STORE</ThemedText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        {selector}
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 'auto' }}>
          {accessFilters.map(filter => <Pressable key={filter} testID={`store-access-${filter}`} accessibilityRole="tab" accessibilityLabel={filter === 'pro' ? t('item.paid') : undefined} accessibilityState={{ selected: effectiveAccessFilter === filter }} onPress={() => { tapHaptic('select'); setAccessFilter(filter); }} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 2 }}>
            <View style={{ minWidth: 32, minHeight: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderRadius: 12, borderWidth: 1, borderColor: effectiveAccessFilter === filter ? ink : 'transparent' }}>
              {filter === 'pro' ? <StoreCoin /> : <ThemedText style={{ fontSize: 12, color: ink }}>{filter === 'all' ? (locale === 'ko' ? '전체' : 'All') : translateUiText('무료')}</ThemedText>}
            </View>
          </Pressable>)}
        </View>
      </View>
    </View>}
    {!storeArtwork ? <Pressable disabled={!storeArtworkFailed} onPress={retryStoreArtwork} accessibilityLabel={storeArtworkFailed ? translateUiText("이미지 다시 불러오기") : translateUiText("상품 준비 중")} style={{ margin: 24, height: 320, borderRadius: 20, backgroundColor: '#E6E5E1', justifyContent: 'center', alignItems: 'center' }}>{storeArtworkFailed ? <ThemedText>{translateUiText("이미지 다시 불러오기")}</ThemedText> : null}</Pressable> : view !== 'illustrationDiary'
      ? <>
        <View testID="store-fixed-header" style={{ paddingTop: 8 }}>
          <View style={{ alignItems: 'center', paddingHorizontal: 8 }}>
            <StoreCounterArtwork maxHeight={artworkHeight} />
          </View>
          {storeSection === 'calendar' && <View accessibilityRole="tablist" testID="store-calendar-sections"
            style={{ flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 6, columnGap: '1.25%' }}>
            {([
              ['daylightVillage', t('comicCalendar.viewDaylightVillage')],
              ['calendar', t('comicCalendar.viewCalendarDesigns')],
              ['illustrationGallery', t('comicCalendar.storeIllustrations')],
            ] as const).map(([key, label]) => {
              const selected = view === key;
              return <Pressable key={key} testID={`store-calendar-section-${key}`} accessibilityRole="tab" accessibilityLabel={label}
                accessibilityState={{ selected }} onPress={() => { tapHaptic('select'); if (!selected) { changeCategoryColor(); setView(key); } }}
                hitSlop={{ top: 6, bottom: 6 }} style={[categoryButtonStyle(selected), { minHeight: 30, paddingVertical: 0 }]}>
                <ThemedText numberOfLines={2} style={[categoryLabelStyle(selected), { lineHeight: 18 }]}>{label}</ThemedText>
              </Pressable>;
            })}
          </View>}
          {view === 'diary' ? (
            <View style={{ paddingHorizontal: 16 }}>
                <View style={{ width: '100%' }}>
                <ScrollView onLayout={event => { diaryCategoryScroll.current.height = event.nativeEvent.layout.height; updateCategoryHint(); }} onContentSizeChange={(_, height) => { diaryCategoryScroll.current.content = height; updateCategoryHint(); }} onScroll={event => { diaryCategoryScroll.current.offset = event.nativeEvent.contentOffset.y; updateCategoryHint(); }} scrollEventThrottle={32} testID="diary-category-grid" nestedScrollEnabled showsVerticalScrollIndicator style={{ height: categoryHeight, flexGrow: 0, flexShrink: 0, marginHorizontal: 0 }} contentContainerStyle={{ paddingVertical: 4, paddingRight: 14 }}>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, columnGap: '1.25%' }}>
                  {([['mark', categoryNames.mark], ['clip', categoryNames.clip], ['trash', categoryNames.trash], ['camera', categoryNames.camera], ['wall', ['벽장식', 'Wall decor']], ['background', ['배경', 'Backgrounds']], ...Object.entries(categoryNames).filter(([key]) => !['mark','clip','trash','camera','photoWall'].includes(key) && proDiaryCatalog.some(item => item.category === key))] as [ThemeSlot | 'wall' | 'background', string[]][]).map(([category, labels]) => <Pressable key={category} testID={`diary-category-${category}`} accessibilityRole="tab" accessibilityLabel={locale === 'en' ? labels[1] : translateUiText(labels[0])} accessibilityState={{ selected: diaryCategory === category }} onPress={() => { tapHaptic('select'); setDiaryCategory(category);
                    changeCategoryColor();
                  }} hitSlop={{ top: 3, bottom: 3 }} style={[categoryButtonStyle(diaryCategory === category), { width: '24%' }]}>
                    <ThemedText numberOfLines={2} style={categoryLabelStyle(diaryCategory === category)}>{locale === 'en' ? labels[1] : translateUiText(labels[0])}</ThemedText>
                  </Pressable>)}
                  </View>
                </ScrollView>
                {moreDiaryCategories && <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 14, bottom: 0, height: 14 }}>
                  <Svg width="100%" height="100%">
                    <Defs>
                      <LinearGradient id="diaryCategoryFade" x1="0%" y1="0%" x2="0%" y2="100%">
                        <Stop offset="0%" stopColor={isDark ? '#262B28' : '#F7F6F4'} stopOpacity={0} />
                        <Stop offset="100%" stopColor={isDark ? '#262B28' : '#F7F6F4'} stopOpacity={1} />
                      </LinearGradient>
                    </Defs>
                    <Rect width="100%" height="100%" fill="url(#diaryCategoryFade)" />
                  </Svg>
                </View>}
                {moreDiaryCategories ? <View pointerEvents="none" style={{ position: 'absolute', right: 2, bottom: 10 }}><ThemedText accessibilityLabel={t('calendar.moreCategories')} style={{ color: ink, opacity: 0.55, fontSize: 16 }}>↓</ThemedText></View> : null}
                </View>
            </View>
          ) : view === 'illustrationGallery' ? (
            <View testID="illustration-calendar-categories" accessibilityRole="tablist" style={{ paddingHorizontal: 16, paddingTop: 2, paddingBottom: 4, flexDirection: 'row', columnGap: '1.25%' }}>
                {ILLUSTRATION_CALENDAR_CATEGORIES.map(category => {
                  const selected = illustrationCategory === category.id;
                  const label = t(category.labelKey);
                  return <Pressable key={category.id} testID={`illustration-category-${category.id}`} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected }} onPress={() => { tapHaptic('select'); setIllustrationCategory(category.id); changeCategoryColor(); }} hitSlop={{ top: 4, bottom: 4 }} style={categoryButtonStyle(selected)}>
                    <ThemedText style={categoryLabelStyle(selected)}>{label}</ThemedText>
                  </Pressable>;
                })}
            </View>
          ) : null}
        </View>
        {view === 'diary' ? <ScrollView key={diaryCategory + accessFilter} testID="store-product-list" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        <Reanimated.View key={view} entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)}>
        <View testID="diary-items-gallery">
          <View onLayout={event => setDiaryGalleryWidth(event.nativeEvent.layout.width)} style={diaryCategory === 'trash'
          ? { paddingHorizontal: 12, paddingVertical: 20, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: 8, rowGap: 20 }
          : { padding: 20, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', alignItems: 'flex-start', gap: 12 }}>
          {diaryCategory !== 'wall' ? null : <View testID="diary-wall-decor-category" style={{ width: '100%', gap: 16 }}>
            <View testID="wall-photo-wall-gallery" style={{ gap: 16 }}>
              <ThemedText accessibilityRole="header" style={{ color: ink, fontSize: 16 }}>{translateUiText("포토월")}</ThemedText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 12 }}>
              <DiaryThemeGallery before={([DEFAULT_PHOTO_WALL, 'aligned', 'black'] as const).filter(() => matchesStoreAccess(accessFilter, false)).map(style => {
                const selected = !themedWall && photoWall === style;
                const name = style === 'aligned' ? (locale === 'ko' ? '정렬 배치' : 'Aligned Layout') : style === 'none' ? (translateUiText("자유 배치")) : (locale === 'ko' ? '체리 리본 포토월' : 'Cherry Ribbon Photo Wall');
                return <Pressable key={style} testID={style === 'none' ? 'diary-item-no-photo-wall' : style === 'aligned' ? 'diary-item-aligned-photo-wall' : 'diary-item-black-photo-wall'} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected }} onPress={() => { tapHaptic('select'); if (selected) resetDiaryItem('photoWall'); else applyHeroPhotoWall(style); }} style={{ width: diaryItemWidth, padding: 6 }}>
                  <StoreProductContent title={name} access={translateUiText(style === DEFAULT_PHOTO_WALL ? '기본' : '무료')} applied={selected} ink={ink}>
                  <View style={{ height: 58, width: '100%', alignItems: 'center' }}><View style={{ width: 58, height: 58 }}><PhotoWallStorePreview variant={style} square /></View></View>
                  </StoreProductContent>
                </Pressable>;
              })} accessFilter={accessFilter} itemWidth={diaryItemWidth} choose={chooseItem} status={itemStatus} category="photoWall" ko={locale === 'ko'} ink={ink} />
            </View>
            </View>
          </View>}
          {diaryCategory !== 'wall' && <DiaryThemeGallery before={diaryCategory === 'background' ? defaultBackgroundItem : renderLegacyItems(false)} after={renderLegacyItems(true)} accessFilter={accessFilter} itemWidth={diaryCategory === 'trash' ? Math.max(1, Math.floor(((diaryGalleryWidth ?? windowSize.width) - 24 - 16) / 3)) : diaryItemWidth} choose={chooseItem} status={itemStatus} category={diaryCategory} ko={locale === 'ko'} ink={ink} />}
          </View>
      </View>
        </Reanimated.View>
        </ScrollView> : <>
          {(['calendar', 'daylightVillage'] as const).map(section =>
            <CalendarShelf key={section + accessFilter} active={view === section}>
              <DesignShelf collection={section === 'calendar' ? 'designs' : 'village'}
                filter={accessFilter} day={day} month={month} diaries={diaries} />
            </CalendarShelf>
          )}
          <CalendarShelf key={illustrationCategory + packFilter} active={view === 'illustrationGallery'}>
            <View testID="illustration-calendar-gallery" onLayout={({ nativeEvent: { layout } }) => {
              if (layout.width > 0) setIllustrationGalleryWidth(layout.width);
            }} style={{ paddingHorizontal: illustrationStoreInset, paddingBottom: 20, gap: 16 }}>
              {illustrationGalleryWidth !== null && <StoreShelfRows columns={illustrationStoreColumns} gap={illustrationStoreGap}>
                {illustrationPacks.map(pack => <PackPreview key={pack} pack={pack} width={calendarThemeWidth} month={month} dark={isDark} />)}
              </StoreShelfRows>}
            </View>
          </CalendarShelf>
        </>}
      </>
      : <View testID="illustration-diary-calendar" style={{ flex: 1, minHeight: 0, backgroundColor: '#F7F6F4' }} onLayout={({ nativeEvent: { layout } }) => setIllustrationCanvas(old => old.width === layout.width && old.height === layout.height ? old : { width: layout.width, height: layout.height })}>
        {illustrationCanvas.width > 0 && illustrationCanvas.height > 0 ? <HeroIllustrationCalendar eventDates={eventDates} month={month} today={today} diaries={diaries} width={illustrationCanvas.width} height={illustrationCanvas.height} topInset={insets.top} bottomInset={calendarBottomInset} onSelectDate={openDate} onMoveMonth={delta => setMonth(value => new Date(value.getFullYear(), value.getMonth() + delta, 1, 12))} onNavigate={tab => router.navigate(tab === 'index' || !FEATURE_FLAGS.archiveTab ? '/(tabs)' : '/(tabs)/history')} onChangeMode={() => setView('illustrationGallery')} /> : null}
        <View style={{ position: 'absolute', top: insets.top + 8, left: 20, zIndex: 30 }}><SettingsTopBarButton c={palette(isDark)} /></View>
      </View>}
  </View>;
}

export default function CalendarTabScreen() {
  const params = useLocalSearchParams<{ view?: string }>();
  const initialView = params.view === 'illustrationDiary' ? 'illustrationGallery' : 'calendar';
  return <StoreTab key={initialView} initialView={initialView} />;
}

function StoreTab({ initialView }: { initialView: CalendarView }) {
  const [view, setView] = useState<CalendarView>(initialView);
  useEffect(() => { setIllustrationCalendarMode(view === 'illustrationDiary'); return () => setIllustrationCalendarMode(false); }, [view]);
  const content = <CalendarContent view={view} setView={setView} />;
  return view === 'illustrationDiary' ? content : <NativeTabContent chromeColor="transparent"><DayPlanTabScreenShell tabName="calendar">{content}</DayPlanTabScreenShell></NativeTabContent>;
}

// Chosen on a category press, never while computing the button style.
function randomPaletteStep(count: number) {
  return 1 + Math.floor(Math.random() * (count - 1));
}
