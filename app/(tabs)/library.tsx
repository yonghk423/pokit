import { useNativeCallback } from '@shared/lib/hooks/useNativeCallback';
import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { VILLAGE_ENABLED, POKIT_STORY_URL } from '@pages/pokit-story/config/pokitStoryUrl';
import { publicBook, villageTransfer } from '@pages/pokit-story/config/village';
import { LibraryReadingSummary, ProLabel, ReadingIcon } from '@pages/day-plan/ui/LibraryReadingSummary';
import { LibraryReadingLog } from '@pages/day-plan/ui/LibraryReadingLog';
import { LibraryReviewPaper, ReviewPaperButton } from '@pages/day-plan/ui/LibraryReviewPaper';
import { usePremiumPackPaywall } from '@pages/day-plan/ui/usePremiumPackPaywall';
import { changeBookOptions, currentBookPage, datedBookUpdate, importRoutineLibrary } from '@entities/day-plan/lib/libraryReadingLog';
import { loadGoalDetailCategoryConfig } from '@shared/lib/storage/goalDetailSettingsStorage';
import { selectIsPro, useSubscriptionStore } from '@features/subscriptions/model/subscriptionStore';
import { SnsIcon } from '@features/library-share/SnsIcon';
import { LibraryShareSheet } from '@features/library-share/LibraryShareSheet';
import { AppAlert } from '@shared/lib/app-alert';
import { getYes24DisplayTitle } from '@features/yes24-book-search/displayTitle';
import { useFocusEffect, useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Svg, { Defs, Ellipse, Path, RadialGradient, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { AppModal } from '@shared/ui/app-modal';
import { Animated, Easing, Keyboard, KeyboardAvoidingView, Linking, NativeModules, Platform, Pressable, ScrollView, StyleSheet, View, useAnimatedValue, useWindowDimensions } from 'react-native';
import Reanimated, { FadeIn, FadeOut, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppleBookPicker, type RecommendedAppleBook } from '@pages/pokit-story/ui/AppleBookPicker';
import { parseAppleBookEdition, preferredAppleBookCover } from '@pages/pokit-story/config/appleBookEdition';
import { LibraryPicker, type LibrarySelection } from '@pages/pokit-story/ui/LibraryPicker';
import { ReadingGuide, useLibraryGuide } from '@pages/pokit-story/ui/ReadingGuide';
import { libraryStarterBook } from '@pages/pokit-story/config/libraryStarterBook';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { useTranslation, type AppLocale } from '@shared/lib/i18n';
import { ThemedText } from '@shared/ui/themed-text';
import { PaperGrain } from '@shared/ui/paper-grain';
import { IconSymbol } from '@shared/ui/icon-symbol';

import { libraryBooksKey as key, type Book, type Placement } from '@entities/day-plan/lib/libraryBooks';
const pageBadgeEnter = FadeIn.duration(220).reduceMotion(ReduceMotion.System);
const pageBadgeExit = FadeOut.duration(180).reduceMotion(ReduceMotion.System);
const ink = '#3D3934';
const detailInk = '#24201D';
const paper = '#F7F4EE';
const bookTilts = [-5, 4, -3, 3, -4, 5];
const boardPadding = 20;
const columnGap = 12;
const shelfCoverPercent = 80;

function clamp(value: number, limit: number) {
  return Math.max(0, Math.min(value, limit));
}

function MovableBook({ children, placement, arrangeVersion, locked, selected, width, maxX, maxY, scroll, onOpen, label, onPlace }: {
  children: ReactNode;
  placement: Placement;
  arrangeVersion: number;
  locked: boolean;
  selected?: boolean;
  onOpen: () => void;
  label: string;
  width: number;
  maxX: number;
  maxY: number;
  scroll: ReturnType<typeof Gesture.Native>;
  onPlace: (placement: Placement) => void;
}) {
  const [lifted, setLifted] = useState(false);
  const x = useAnimatedValue(placement.x);
  const y = useAnimatedValue(placement.y);
  const angle = useAnimatedValue(placement.angle);
  const previousArrange = useRef(arrangeVersion);
  const reduceMotion = useReducedMotion();
  const current = useRef(placement);
  const origin = useRef(placement);
  const gestureKind = useRef<'drag' | 'rotate' | null>(null);

  const paint = useCallback((next: Placement) => {
    current.current = next;
    x.setValue(next.x);
    y.setValue(next.y);
    angle.setValue(next.angle);
  }, [angle, x, y]);

  useLayoutEffect(() => {
    const arranging = previousArrange.current !== arrangeVersion;
    previousArrange.current = arrangeVersion;
    if (gestureKind.current) return;
    const next = { x: placement.x, y: placement.y, angle: placement.angle };
    if (!arranging || reduceMotion) {
      paint(next);
      return;
    }
    current.current = next;
    const timing = { duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true };
    const motion = Animated.parallel([
      Animated.timing(x, { ...timing, toValue: placement.x }),
      Animated.timing(y, { ...timing, toValue: placement.y }),
      Animated.timing(angle, { ...timing, toValue: placement.angle }),
    ]);
    motion.start();
    return () => motion.stop();
  }, [placement.x, placement.y, placement.angle, arrangeVersion, reduceMotion, paint, x, y, angle]);

  function start(kind: 'drag' | 'rotate') {
    gestureKind.current = kind;
    origin.current = current.current;
    setLifted(true);
    tapHaptic('select');
  }

  function finish(kind: 'drag' | 'rotate', success: boolean) {
    if (gestureKind.current !== kind) return;
    gestureKind.current = null;
    setLifted(false);
    if (success) onPlace(current.current);
    else paint(placement);
  }

  const drag = Gesture.Pan()
    .enabled(!locked)
    .maxPointers(1)
    .activateAfterLongPress(250)
    .blocksExternalGesture(scroll)
    .runOnJS(true)
    .onStart(useNativeCallback(() => { if (!gestureKind.current) start('drag'); }))
    .onUpdate(useNativeCallback(event => {
      if (gestureKind.current !== 'drag' || event.numberOfPointers !== 1) return;
      paint({
        ...origin.current,
        x: clamp(origin.current.x + event.translationX, maxX),
        y: clamp(origin.current.y + event.translationY, maxY),
      });
    }))
    .onFinalize(useNativeCallback((_event, success) => finish('drag', success)));

  const rotation = Gesture.Rotation()
    .enabled(!locked)
    .blocksExternalGesture(scroll)
    .runOnJS(true)
    .onStart(useNativeCallback(() => start('rotate')))
    .onUpdate(useNativeCallback(event => {
      const degrees = origin.current.angle + event.rotation * 180 / Math.PI;
      paint({ ...origin.current, angle: ((degrees % 360) + 540) % 360 - 180 });
    }))
    .onFinalize(useNativeCallback((_event, success) => finish('rotate', success)));

  const tap = Gesture.Tap().maxDuration(250).maxDistance(8).runOnJS(true)
    .onTouchesDown((event, manager) => { if (event.numberOfTouches > 1) manager.fail(); })
    .onEnd((_event, success) => { if (success) onOpen(); });

  return (
    <GestureDetector gesture={Gesture.Race(tap, Gesture.Simultaneous(drag, rotation))}>
      <Animated.View collapsable={false} style={[
        styles.card,
        { width, left: 0, top: 0, zIndex: lifted ? 100 : 1, transform: [{ translateX: x }, { translateY: y }] },
      ]}>
        <Animated.View accessible accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
          accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={event => {
            if (event.nativeEvent.actionName === 'activate') onOpen();
          }} style={{
          transform: [{ rotate: angle.interpolate({ inputRange: [-180, 180], outputRange: ['-180deg', '180deg'] }) }],
        }}>
          {children}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

function BookCover({ book, displayTitle, onReady }: { book: Book; displayTitle?: string; onReady?: () => void }) {
  const [failedUrls, setFailedUrls] = useState<string[]>([]);
  const preferred = book.id.startsWith('apple-books:') ? preferredAppleBookCover(book.cover) : book.cover;
  const cover = [preferred, book.cover].find(url => url && !failedUrls.includes(url));
  if (!cover) {
    return displayTitle
      ? <ThemedText style={styles.coverTitle} numberOfLines={4}>{displayTitle}</ThemedText>
      : <IconSymbol name="book.closed.fill" size={18} color={ink} />;
  }
  return <>
    <View pointerEvents="none" accessible={false} style={styles.coverSkeleton}>
      <View style={styles.skeletonTitle} />
      <View style={styles.skeletonAuthor} />
    </View>
    <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover"
      recyclingKey={cover} cachePolicy="memory-disk" transition={onReady ? 0 : 140} onDisplay={onReady}
      onError={() => {
        setFailedUrls(urls => urls.includes(cover) ? urls : [...urls, cover]);
        if (cover === book.cover || failedUrls.includes(book.cover)) onReady?.();
      }} />
  </>;
}

function LibraryBookArt({ book, displayTitle, large = false, onReady, share = false }: { book: Book; displayTitle?: string; large?: boolean; share?: boolean; onReady?: () => void }) {
  return (
    <View style={[styles.book, large ? styles.largeBook : styles.shelfShadow, share && { width: '100%', marginBottom: 0 }]}>
      <View style={styles.backCover} />
      <View style={styles.pageBlock}>
        <View style={[styles.pageLine, { bottom: 1 }]} />
        <View style={[styles.pageLine, { bottom: 3 }]} />
      </View>
      <View style={styles.frontCover}>
        <BookCover book={book} displayTitle={displayTitle} onReady={onReady} />
        <View pointerEvents="none" style={styles.spine} />
        <View pointerEvents="none" style={styles.coverHighlight} />
      </View>
    </View>
  );
}

function PeriodArrow({ previous = false }: { previous?: boolean }) {
  return <Svg width={16} height={16} viewBox="0 0 16 16">
    <Path d="M6 3L11 8L6 13" transform={previous ? 'translate(16 0) scale(-1 1)' : undefined}
      fill="none" stroke={ink} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function importPreviousReadingRecords(current: Book[], save: (next: Book[]) => void) {
  const marker = 'pokit:library:imported-routine-reading-v1';
  if (localStorageClient.getItemRaw(marker)) return;
  const raw = loadGoalDetailCategoryConfig('reading');
  if (!raw) return;
  const merged = importRoutineLibrary(current, raw, new Date());
  if (merged !== current) save(merged);
  localStorageClient.setItemRaw(marker, '1');
}

const monthFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });

export default function Library() {
  const { t, locale } = useTranslation();
  const focused = useIsFocused();
  const guide = useLibraryGuide(focused);
  const router = useRouter();
  const [hidePageBadges, setHidePageBadges] = useState(() => localStorageClient.getJson<boolean>('pokit:library:hidePageBadges') === true);
  function togglePageBadges() {
    localStorageClient.setJson('pokit:library:hidePageBadges', !hidePageBadges);
    setHidePageBadges(!hidePageBadges);
  }
  const [period, setPeriod] = useState<'Monthly' | 'Yearly'>('Monthly');
  const [cursor, setCursor] = useState(() => new Date());
  const [books, setBooks] = useState(() => localStorageClient.getJson<Book[]>(key) ?? []);
  const booksRef = useRef(books);
  const save = useCallback((next: Book[]) => {
    booksRef.current = next;
    localStorageClient.setJson(key, next);
    setBooks(next);
  }, []);
  const isPro = useSubscriptionStore(selectIsPro);
  const paywall = usePremiumPackPaywall();
  const [addedBookId, setAddedBookId] = useState<string | null>(null);
  const [logBookId, setLogBookId] = useState<string | null>(null);
  const openAfterPick = useRef(false);
  const [villageSearchLocale, setVillageSearchLocale] = useState<AppLocale>();
  const [sharing, setSharing] = useState(false);
  const [deleteIds, setDeleteIds] = useState<Set<string> | null>(null);
  const deleting = deleteIds !== null;
  function pressTrash() {
    tapHaptic('select');
    if (!deleteIds) { setDeleteIds(new Set()); return; }
    if (!deleteIds.size) { setDeleteIds(null); return; }
    AppAlert.alert(t('common.delete'), t('library.confirmDelete', { count: deleteIds.size }) + (VILLAGE_ENABLED ? '\n'+{
      ko:'서재에서 지워도 공개한 추천은 남아요.', en:'Removing a book from Library keeps its public recommendation.',
      ja:'本棚から削除しても公開した投稿は残ります。', 'zh-TW':'移除書櫃中的書不會刪除已發佈的推薦。'
    }[locale] : ''), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        const current = booksRef.current;
        const remaining = current.filter(book => !deleteIds.has(book.id));
        const retainedCovers = new Set(remaining.map(book => book.cover));
        const removedCovers = new Set(current.filter(book => deleteIds.has(book.id)).map(book => book.cover));
        save(remaining);
        for (const cover of removedCovers) {
          if (cover && !retainedCovers.has(cover)) NativeModules.PokitBookCoverCache?.removeCover(cover);
        }
        setDeleteIds(null);
      } },
    ]);
  }
  const month = monthKey(cursor);
  useEffect(() => { if (VILLAGE_ENABLED) villageTransfer.month = month; }, [month]);
  function belongsToPeriod(book: Book) {
    const added = book.addedMonth ?? monthKey(new Date());
    return period !== 'Yearly' ? added === month : added.slice(0, 4) === month.slice(0, 4);
  }
  const visibleBooks = books.filter(belongsToPeriod);
  function movePeriod(delta: number) {
    setDeleteIds(null);
    setAddedBookId(null);
    setCursor(date => new Date(date.getFullYear(), date.getMonth() + delta * (period !== 'Yearly' ? 1 : 12), 1));
  }
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const { bookId, recommendedBookTitle, recommendedBookAuthor, recommendedAppleBook } = useLocalSearchParams<{
    bookId?: string; recommendedBookTitle?: string; recommendedBookAuthor?: string; recommendedAppleBook?: string;
  }>();
  useDraftReset([bookId, books], () => {
    if (!bookId) return;
    const target=books.find(b=>b.id===bookId);
    if(target) {setDraft(target.review??'');setSelectedId(target.id);}
  });
  useEffect(() => {
    if (bookId) router.setParams({bookId:undefined});
  }, [bookId, router]);
  const reviewScrollRef = useRef<ScrollView>(null);
  const reviewPaperY = useRef(0);
  const reviewInputFocused = useRef(false);
  const revealReview = useCallback(() => {
    if (reviewInputFocused.current) reviewScrollRef.current?.scrollTo({ y: reviewPaperY.current, animated: true });
  }, []);
  const [picker, setPicker] = useState<'browse' | 'search' | 'categories' | null>(null);
  const [pickerQuery, setPickerQuery] = useState<string>();
  const [appleBook, setAppleBook] = useState<RecommendedAppleBook | null>(null);
  useDraftReset([recommendedAppleBook, recommendedBookAuthor, recommendedBookTitle], () => {
    if (!recommendedBookTitle) return;
    const edition = parseAppleBookEdition(recommendedAppleBook);
    if (edition) {
      setPicker(null);
      setPickerQuery(undefined);
      setAppleBook({ ...edition, title: recommendedBookTitle.slice(0, 500), author: (recommendedBookAuthor ?? '').slice(0, 300) });
    } else {
      setAppleBook(null);
      setPickerQuery(recommendedBookTitle);
      setPicker('search');
    }
  });
  useEffect(() => {
    if (recommendedBookTitle) router.setParams({ recommendedBookTitle: undefined, recommendedBookAuthor: undefined, recommendedAppleBook: undefined });
  }, [recommendedBookTitle, router]);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [viewport, setViewport] = useState(() => ({
    width: window.width - insets.left - insets.right,
    height: 0,
  }));
  const [scroll] = useState(() => Gesture.Native());
  useFocusEffect(useCallback(() => {
    if (!VILLAGE_ENABLED) return;
    const latest = localStorageClient.getJson<Book[]>(key);
    const reveal = villageTransfer.reveal;
    const back = villageTransfer.returnToBook;
    const target = Array.isArray(latest) && latest.find(book => book.id === (reveal ?? back));
    villageTransfer.reveal = villageTransfer.returnToBook = undefined;
    const destination = villageTransfer.picker;
    villageTransfer.picker = undefined;
    if (destination) {
      setPickerQuery(undefined);
      setVillageSearchLocale(destination.locale);
      setPicker(destination.section);
    } else if (target) {
      if (reveal) {
        const [year, number] = (target.addedMonth ?? monthKey(new Date())).split('-').map(Number);
        setCursor(new Date(year, number - 1, 1));
        setPeriod('Monthly');
        setDeleteIds(null);
        setLogBookId(null);
        setAddedBookId(target.id);
        setDraft(target.review ?? '');
      }
      setSelectedId(target.id);
    }
    if (Array.isArray(latest) && JSON.stringify(latest) !== JSON.stringify(booksRef.current)) {
      booksRef.current = latest;
      setBooks(latest);
    }
  }, [setPicker, setPickerQuery, setDraft, setSelectedId]));
  const [arrangeVersion, setArrangeVersion] = useState(0);
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', revealReview);
    return () => subscription.remove();
  }, [revealReview]);
  useLayoutEffect(() => {
    const stored = booksRef.current;
    if (stored.some(book => !book.addedMonth)) {
      const fallback = monthKey(new Date());
      save(stored.map(book => book.addedMonth ? book : { ...book, addedMonth: fallback }));
    }
  }, [save]);
  useEffect(() => {
    if (isPro) importPreviousReadingRecords(booksRef.current, save);
  }, [isPro, save]);

  useEffect(() => useSubscriptionStore.subscribe((state, previous) => {
    if (selectIsPro(previous) && !selectIsPro(state)) {
      setLogBookId(null);
      openAfterPick.current = false;
    }
  }), []);

  async function ensureReadingLog() {
    if (selectIsPro(useSubscriptionStore.getState())) return true;
    await paywall.present();
    return selectIsPro(useSubscriptionStore.getState());
  }

  async function openReadingLog() {
    tapHaptic('select');
    if (!await ensureReadingLog()) return;
    importPreviousReadingRecords(booksRef.current, save);
    const current = booksRef.current;
    const inPeriod = current.filter(belongsToPeriod);
    const candidates = inPeriod.length ? inPeriod : current;
    const book = candidates.find(item => item.reading?.status === 'reading') ?? candidates[0];
    if (book) setLogBookId(book.id);
    else {
      openAfterPick.current = true;
      setPicker('search');
    }
  }

  const fillPageCount = useCallback(async (id: string, pages?: number) => {
    // The picker can close before YES24's edition detail finishes loading.
    if (!pages) {
      const itemId = id.match(/^yes24:(\d+)$/)?.[1];
      if (!itemId) return;
      try {
        const response = await fetch(POKIT_STORY_URL + '/api/pokitstory-books?operation=detail&query=' + itemId);
        if (!response.ok) return;
        const detail = (await response.json())?.items?.[0];
        if (detail?.itemId !== Number(itemId) || !Number.isSafeInteger(detail.totalPages) || detail.totalPages <= 0) return;
        pages = detail.totalPages;
      } catch {
        return;
      }
    }
    const current = booksRef.current.find(book => book.id === id);
    if (pages && current && !current.totalPages && pages >= currentBookPage(current)) {
      const updated = datedBookUpdate(current, changeBookOptions(current, pages), Date.now());
      save(booksRef.current.map(book => book.id === id ? updated : book));
    }
  }, [save]);

  function add(selection: LibrarySelection) {
    const { title, author, coverUrl, link, itemId } = selection.book;
    const id = selection.source + ':' + itemId;
    if (openAfterPick.current && selectIsPro(useSubscriptionStore.getState())) setLogBookId(id);
    const existing = booksRef.current.find(book => book.id === id);
    const pages = selection.book.totalPages;
    if (!existing) {
      setAddedBookId(id);
      save([...booksRef.current, { id, title, author, cover: coverUrl, link, totalPages: pages, addedMonth: month, updatedAt: Date.now() }]);
      if (pages) return;
    } else if (existing.totalPages) return;

    void fillPageCount(id, pages);
  }
  const columnWidth = Math.max(0, Math.floor((viewport.width - 2 * (boardPadding + columnGap)) / 3));
  const rowHeight = Math.ceil(columnWidth * shelfCoverPercent / 100 / 0.69 + 26);
  const boardHeight = Math.max(viewport.height, Math.ceil(visibleBooks.length / 3) * rowHeight + 2 * boardPadding,
    ...visibleBooks.map(book => (book.aligned ? 0 : book.placement?.y ?? 0) + rowHeight + boardPadding));
  const maxX = Math.max(0, viewport.width - columnWidth);
  const maxY = Math.max(0, boardHeight - rowHeight);
  function placementFor(book: Book, index: number): Placement {
    const saved = book.aligned ? undefined : book.placement;
    return {
      x: clamp(saved?.x ?? boardPadding + index % 3 * (columnWidth + columnGap), maxX),
      y: clamp(saved?.y ?? boardPadding + Math.floor(index / 3) * rowHeight, maxY),
      angle: saved?.angle ?? (book.aligned ? 0 : bookTilts[index % bookTilts.length]!),
    };
  }
  const logBook = isPro ? books.find(book => book.id === logBookId) : undefined;
  const missingPageCountId = logBook && !logBook.totalPages ? logBook.id : undefined;
  useEffect(() => {
    if (missingPageCountId) void fillPageCount(missingPageCountId);
  }, [missingPageCountId, fillPageCount]);

  const selected = books.find(book => book.id === selectedId);
  const showGuide = !!guide.step && !picker && !appleBook && !selected && !logBook && !sharing && !deleting &&
    !paywall.modal && !villageTransfer.picker && !villageTransfer.reveal && !villageTransfer.returnToBook;
  useLayoutEffect(() => {
    // Seed on the first visible shelf, in the month the reader actually visits.
    // A saved empty array means the reader has already cleared their shelf.
    if (!showGuide || guide.step !== 'review' || booksRef.current.length || localStorageClient.getItemRaw(key) !== null) return;
    save([libraryStarterBook(locale, month)]);
  }, [showGuide, guide.step, locale, month, save]);
  const guideBook = showGuide && (visibleBooks.find(book => book.id === addedBookId) ?? visibleBooks[0]);
  function openBook(book: Book) {
    guide.opened();
    setDraft(book.review ?? '');
    setSelectedId(book.id);
  }
  const mockSearch = selected?.id.startsWith('mock-book:');
  const yes24Url = mockSearch
    ? 'https://www.yes24.com/Product/Search?domain=ALL&query=' + encodeURIComponent(selected!.title)
    : (selected?.id.startsWith('yes24:') || selected?.id.startsWith('apple-books:')) ? selected.link : undefined;
  function titleFor(book: Book) {
    return book.id.startsWith('yes24:') ? getYes24DisplayTitle(book.title, locale).title : book.title;
  }
  function saveReview() {
    if (!selected) return;
    save(booksRef.current.map(book => book.id === selected.id ? { ...book, review: draft.trim(), updatedAt: Date.now() } : book));
    setSelectedId(null);
  }
  function leaveReview(openLog = false) {
    if (!selected) return;
    const close = () => {
      setSelectedId(null);
      if (openLog) setLogBookId(selected.id);
    };
    if (draft === (selected.review ?? '')) return close();
    Keyboard.dismiss();
    AppAlert.alert(t('library.reviewUnsaved'), undefined, [
      { text: t('common.save'), onPress: () => { saveReview(); if (openLog) setLogBookId(selected.id); } },
      { text: t('library.log.discard'), style: 'destructive', onPress: close },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  }
  const gridActive = visibleBooks.length > 0 && visibleBooks.every(book => book.aligned);
  const bookPicksButton = <Pressable
    accessibilityRole="button"
    accessibilityLabel={t('library.bookPicks')}
    hitSlop={{ top: 8, bottom: 8 }}
    style={({ pressed }) => [styles.bookPicksButton, pressed && styles.bookPicksPressed]}
    onPress={() => { tapHaptic('select'); setPicker('browse'); }}
  >
    <View pointerEvents="none" style={styles.bookPicksPaper}>
      <PaperGrain opacity={0.92} />
    </View>
    <Svg width={18} height={18} viewBox="0 0 20 20">
      <Path d="M10 5.2C8.2 3.8 5.4 3.5 2.5 4.2v11c2.9-.7 5.7-.4 7.5 1.1m0-11.1c1.8-1.4 4.6-1.7 7.5-1v11c-2.9-.7-5.7-.4-7.5 1.1m0-11.1v11.1" stroke={ink} strokeWidth={1.35} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
    <ThemedText style={styles.bookPicksLabel}>{t('library.bookPicks')}</ThemedText>
    <IconSymbol name="magnifyingglass" size={15} color={ink} />
  </Pressable>;
  return <View style={{ flex: 1, paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }}>
    {logBook ? <LibraryReadingLog book={logBook} titleFor={titleFor} initialMonth={cursor} initialPeriod={period}
      cover={<LibraryBookArt book={logBook} displayTitle={titleFor(logBook)} share />}
      onBack={() => setLogBookId(null)}
      onReview={() => { setDraft(logBook.review ?? ''); setSelectedId(logBook.id); }}
      onUpdate={change => {
        if (!selectIsPro(useSubscriptionStore.getState())) return;
        const current = booksRef.current.find(item => item.id === logBook.id);
        if (!current) return;
        const updated = datedBookUpdate(current, change(current), Date.now());
        save(booksRef.current.map(item => item.id === current.id ? updated : item));
        // The persisted completion is retried on the next daily request if quota or connectivity intervenes.
      }} /> : <>
    <View style={styles.header}>
      <View style={styles.headerSide}><Pressable accessibilityRole="button" accessibilityLabel={t('settings.title')} onPress={() => { tapHaptic('select'); router.push('/settings'); }} style={styles.arrow}>
        <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M5 11h.1M11 11h.1M17 11h.1" stroke={ink} strokeWidth={2.6} strokeLinecap="round" /></Svg>
      </Pressable></View>
      <Pressable accessibilityRole="button" accessibilityLabel={period !== 'Yearly' ? 'Previous month' : 'Previous year'} style={styles.arrow} onPress={() => movePeriod(-1)}>
        <PeriodArrow previous />
      </Pressable>
      <ThemedText numberOfLines={1} adjustsFontSizeToFit style={styles.periodDate}>{period !== 'Yearly' ? monthFormatter.format(cursor) : String(cursor.getFullYear())}</ThemedText>
      <Pressable accessibilityRole="button" accessibilityLabel={period !== 'Yearly' ? 'Next month' : 'Next year'} style={styles.arrow} onPress={() => movePeriod(1)}>
        <PeriodArrow />
      </Pressable>
      <View style={styles.headerSide} />
    </View>
    <View style={styles.switchRow}>
      {(['Monthly', 'Yearly'] as const).map(option => <Pressable key={option} accessibilityRole="tab"
        accessibilityState={{ selected: period === option }} style={[styles.mode, period === option && styles.activeMode]} onPress={() => { setDeleteIds(null); setAddedBookId(null); setPeriod(option); }}>
        <ThemedText style={styles.text}>{option}</ThemedText>
      </Pressable>)}
      {bookPicksButton}
    </View>
    <LibraryReadingSummary hidePageBadges={hidePageBadges} onToggleBadges={togglePageBadges} books={books} period={period} cursor={cursor} isPro={isPro} onOpen={() => void openReadingLog()} />
    <View style={styles.shelfTools}>
      <ThemedText style={styles.count}>{deleteIds?.size ? t('library.selectedCount', { count: deleteIds.size }) : deleting ? t('library.pickDelete') : `${visibleBooks.length} ${visibleBooks.length === 1 ? 'book' : 'books'}`}</ThemedText>
      {!!visibleBooks.length && <View style={{ flexDirection: 'row' }}>
        {<Pressable accessibilityRole="button" accessibilityLabel={t('library.share')} style={styles.arrow} onPress={() => { tapHaptic('select'); setSharing(true); }}>
          <SnsIcon color={ink} />
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityState={{ selected: deleting }}
          accessibilityLabel={t(deleteIds?.size ? 'common.delete' : deleting ? 'todo.deleteModeOff' : 'todo.deleteModeOn')} style={styles.arrow}
          onPress={pressTrash}>
          <Svg width={22} height={22} viewBox="0 0 24 24"><Path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"
            stroke={deleting ? '#A53E38' : ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t(gridActive ? 'library.restoreLayout' : 'library.arrange')} style={styles.arrow} onPress={() => {
        tapHaptic('select');
        setDeleteIds(null);
        const ids = new Set(visibleBooks.map(book => book.id));
        setArrangeVersion(version => version + 1);
        save(booksRef.current.map(book => ids.has(book.id) ? { ...book, aligned: !gridActive, updatedAt: Date.now() } : book));
      }}>
        <Svg width={22} height={22} viewBox="0 0 22 22"><Path d={gridActive
          ? 'M17.5 5Q13 0 6 2.5M8 0.8L5.8 2.6L8.6 3.5 M2 7h6v6H2z M14 6l5.7 1.6-1.7 6-5.7-1.6z M2 16h6v5H2z M13 16h6v5h-6z'
          : 'M3 3h6v6H3z M13 3h6v6h-6z M3 13h6v6H3z M13 13h6v6h-6z'} stroke={ink} strokeWidth={1.5} strokeLinejoin="round" fill="none" /></Svg>
        </Pressable>
      </View>}
    </View>
    <GestureDetector key={period + (period !== 'Yearly' ? month : cursor.getFullYear())} gesture={scroll}>
      <ScrollView style={styles.scroll} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width <= 0 || height <= 0) return;
        setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }}>
        {guideBook && (guide.step === 'search'
          ? <ReadingGuide locale={locale} step="search" onClose={guide.finish}
              onAction={() => { guide.finish(); setPicker('search'); }} />
          : <ReadingGuide locale={locale} step={guideBook.tutorial ? 'sample' : 'review'}
              onClose={guide.finish} onAction={() => openBook(guideBook)} />)}
        <View style={[styles.collection, { minHeight: boardHeight }, !visibleBooks.length && styles.emptyBoard]}>
        {!visibleBooks.length && <Pressable accessibilityRole="button" onPress={() => setPicker('search')} style={styles.empty}>
          <Svg accessible={false} width={48} height={48} viewBox="0 0 48 48">
            <Defs>
              <RadialGradient id="bookShadow" cx="50%" cy="50%" rx="50%" ry="50%">
                <Stop offset="0" stopColor="#51483B" stopOpacity={0.22} />
                <Stop offset="1" stopColor="#51483B" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={28} cy={40} rx={19} ry={5} fill="url(#bookShadow)" />
            <Path d="M5 10Q3 12 5 17L16 40Q17 43 21 42L44 36L42 30L29 6Z"
              fill="#E0DDD6" stroke={ink} strokeWidth={1.4} strokeLinejoin="round" />
            <Path d="M17 36Q16 39 19 40L43 34L42 30Z" fill="#FAF9F6" stroke={ink} strokeWidth={1.1} />
            <Path d="M19 38L21 45L23 42L26 43L24 37Z" fill="#D5D1CA" stroke={ink} strokeWidth={1.1} />
            <Path d="M6 10L29 4L44 29L19 36Q17 37 16 34L5 13Q4 11 6 10Z"
              fill="#F9F8F4" stroke={ink} strokeWidth={1.5} strokeLinejoin="round" />
            <Path d="M8 10L19 34M6 15L8 13M9 23L12 20M13 31L15 28"
              fill="none" stroke="#716B64" strokeWidth={1} strokeLinecap="round" />
          </Svg>
          <ThemedText style={styles.text}>＋ {t('goalDetail.reading.searchBook')}</ThemedText>
        </Pressable>}
        {columnWidth > 0 && visibleBooks.map((book, index) => {
          const placement = placementFor(book, index);
          return <MovableBook selected={deleteIds?.has(book.id)} locked={gridActive || deleting} arrangeVersion={arrangeVersion} key={book.id} width={columnWidth} maxX={maxX} maxY={maxY}
            scroll={scroll} placement={placement} label={titleFor(book)} onOpen={() => {
              tapHaptic('select');
              if (deleting) {
                setDeleteIds(previous => {
                  if (!previous) return null;
                  const next = new Set(previous);
                  if (next.has(book.id)) next.delete(book.id);
                  else next.add(book.id);
                  return next;
                });
                return;
              }
              openBook(book);
            }} onPlace={next => {
              save(booksRef.current.map(item => item.id === book.id ? { ...item, aligned: false, placement: next, updatedAt: Date.now() } : item));
            }}>
              <Reanimated.View entering={book.id === addedBookId
                ? FadeInDown.duration(250).delay(Platform.OS === 'ios' ? 0 : 280).reduceMotion(ReduceMotion.System)
                : undefined}>
                <LibraryBookArt book={book} displayTitle={titleFor(book)} />
                {isPro && !hidePageBadges && !deleting && <Reanimated.View entering={pageBadgeEnter} exiting={pageBadgeExit} pointerEvents="none" style={styles.pageBadge}>
                  <ThemedText numberOfLines={1} adjustsFontSizeToFit style={styles.pageBadgeText}>
                    {currentBookPage(book)}{book.totalPages ? ' / ' + book.totalPages : ''}p
                  </ThemedText>
                </Reanimated.View>}
                {deleteIds?.has(book.id) && <View pointerEvents="none" style={styles.selectedBadge}>
                  <Svg width={16} height={16} viewBox="0 0 16 16"><Path d="m3 8 3 3 7-7" stroke="white" strokeWidth={2} fill="none" /></Svg>
                </View>}
              </Reanimated.View>
          </MovableBook>;
        })}
        </View>
      </ScrollView>
    </GestureDetector>
    </>}
    {!selected && paywall.modal}
    {sharing && <LibraryShareSheet placementFor={placementFor} bookWidth={columnWidth * shelfCoverPercent / 100} renderBook={(book, onReady) => <LibraryBookArt share onReady={onReady} book={book} displayTitle={titleFor(book)} />} books={visibleBooks} heading={period === 'Yearly' ? String(cursor.getFullYear()) : monthFormatter.format(cursor)} titleFor={titleFor} close={() => setSharing(false)} />}
    {selected && <AppModal visible nativeAnimation="slide" presentationStyle="pageSheet" onRequestClose={() => leaveReview()}>
      <SafeAreaView style={styles.page}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? undefined : 'height'}>
          <View style={styles.detailHeader}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('dayPlan.close')}
              style={styles.closeButton} onPress={() => leaveReview()}>
              <IconSymbol name="xmark" size={24} color={detailInk} />
            </Pressable>
          </View>
        <ScrollView ref={reviewScrollRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={styles.detailContent}>
          <View style={[styles.bookSummary, !!yes24Url && styles.linkedSummary]}>
            <LibraryBookArt book={selected} displayTitle={titleFor(selected)} large />
            <View style={styles.bookInfo}>
              <ThemedText style={styles.detailTitle}>{titleFor(selected)}</ThemedText>
              {!!selected.author && <ThemedText style={styles.detailAuthor}>{selected.author}</ThemedText>}
              {yes24Url && (
                <Pressable accessibilityRole="link" style={styles.action}
                  onPress={() => void Linking.openURL(yes24Url).catch(() => undefined)}>
                  <ThemedText style={[styles.author, styles.detailText]}>{mockSearch ? t('library.searchYes24') : selected.id.startsWith('apple-books:') ? 'Apple Books' : 'YES24'}</ThemedText>
                  <Svg width={17} height={17} viewBox="0 0 20 20"><Path d="M4.8 15.2Q9.6 10.1 15.1 4.9M6.9 5.2Q11 5 15.3 4.7Q15 8.8 15.1 13" stroke={detailInk} strokeWidth={1.55} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
                </Pressable>
              )}
            </View>
          </View>
          {VILLAGE_ENABLED && publicBook(selected) && <Pressable accessibilityRole="button" style={[styles.action, { minHeight: 44 }]} onPress={() => {
            const entry = publicBook(selected);
            if (!entry) return;
            villageTransfer.compose = entry;
            villageTransfer.returnToBook = selected.id;
            setSelectedId(null);
            router.navigate('/village');
          }}><ThemedText style={styles.detailText}>✎ {{ ko: '마을에 이 책 추천하기', en: 'Recommend in Village', ja: 'Villageでおすすめする', 'zh-TW': '在 Village 推薦這本書' }[locale]}</ThemedText></Pressable>}
          <LibraryReviewPaper value={draft} onChangeText={setDraft}
            onLayout={event => { reviewPaperY.current = event.nativeEvent.layout.y; }}
            onFocus={() => {
              reviewInputFocused.current = true;
              revealReview();
            }}
            onBlur={() => { reviewInputFocused.current = false; }} />
          <View style={styles.reviewActions}>
            <ReviewPaperButton variant="cancel" label={t('common.cancel')} onPress={() => leaveReview()} />
            <ReviewPaperButton variant="save" label={t('common.save')} onPress={saveReview} />
          </View>
          <ReviewPaperButton variant="history" label={t('library.log.history')}
            icon={<ReadingIcon name="book" size={18} color={detailInk} />} badge={!isPro && <ProLabel />}
            onPress={async () => {
              tapHaptic('select');
              if (!await ensureReadingLog()) return;
              importPreviousReadingRecords(booksRef.current, save);
              leaveReview(true);
            }} />
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      {/* On iOS the visible book sheet must present the subscription screen. */}
      {paywall.modal}
    </AppModal>}
    {appleBook && <AppleBookPicker key={appleBook.link} book={appleBook}
      alreadyAdded={books.some(book => book.id === 'apple-books:' + appleBook.itemId)}
      onClose={() => setAppleBook(null)} onAdd={selection => { add(selection); setAppleBook(null); }} />}
    {picker && <LibraryPicker section={picker} initialLocale={villageSearchLocale} initialQuery={pickerQuery} onClose={() => {
      openAfterPick.current = false;
      setVillageSearchLocale(undefined);
      setPickerQuery(undefined);
      setPicker(null);
    }} onSelect={selection => {
      add(selection);
      // Only an explicit recommendation search should return to the composer.
      if (picker === 'search' && villageSearchLocale) {
        villageTransfer.compose = selection;
        router.navigate('/village');
      }
    }} />}
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F7F6F4' },
  header: { paddingHorizontal: 12, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: ink, fontSize: 26, lineHeight: 34 },
  text: { color: ink, fontSize: 17 },
  headerSide: { flex: 1 },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  periodDate: { maxWidth: '43%', fontSize: 20, textAlign: 'center', color: ink },
  switchRow: { flexDirection: 'row', paddingHorizontal: 12, gap: 8 },
  mode: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6, borderBottomWidth: 1, borderColor: 'transparent' },
  activeMode: { borderColor: ink },
  count: { textAlign: 'center', color: '#746D63', fontSize: 14, marginVertical: 6 },
  scroll: { flex: 1 },
  pageBadge: { position: 'absolute', bottom: 4, alignSelf: 'center', paddingHorizontal: 7, borderRadius: 8, maxWidth: '94%', backgroundColor: '#24201D', borderWidth: StyleSheet.hairlineWidth, borderColor: '#403832', shadowColor: '#24201D', shadowOpacity: 0.18, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  pageBadgeText: { fontSize: 11, lineHeight: 15, textAlign: 'center', color: paper },
  selectedBadge: { position: 'absolute', top: 3, right: '11%', borderRadius: 12, padding: 3, backgroundColor: ink },
  shelfTools: { minHeight: 44, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bookPicksButton: {
    minHeight: 28,
    alignSelf: 'center',
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#DDEEE7',
    borderWidth: 1,
    borderColor: '#B2CBC0',
    borderBottomWidth: 2,
    borderBottomColor: '#98B5A7',
    shadowColor: '#476458',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.19,
    shadowRadius: 2,
    elevation: 2,
  },
  bookPicksPressed: {
    backgroundColor: '#CFE4DA',
    transform: [{ translateY: 1 }],
    shadowOpacity: 0.05,
    elevation: 0,
  },
  bookPicksPaper: {
    ...StyleSheet.absoluteFill,
    borderRadius: 13,
    overflow: 'hidden',
  },
  bookPicksLabel: { color: ink, fontSize: 13, fontWeight: '600' },
  menuItem: { minHeight: 44, justifyContent: 'center' },
  rankRow: { minHeight: 96, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  rank: { width: 27, fontSize: 18, color: ink },
  collection: { position: 'relative' },
  card: { position: 'absolute' },
  detailHeader: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 24 },
  detailContent: { paddingHorizontal: 24, paddingTop: 6, paddingBottom: 8 },
  bookSummary: { gap: 8, alignItems: 'center' },
  // Let the transparent strip above the punched edge share the link's bottom padding.
  linkedSummary: { marginBottom: -12 },
  bookInfo: { alignSelf: 'stretch', alignItems: 'center', gap: 2 },
  detailText: { color: detailInk },
  detailTitle: { textAlign: 'center', color: detailInk, fontSize: 24, lineHeight: 31 },
  detailAuthor: { textAlign: 'center', color: detailInk, fontSize: 16 },
  largeBook: { width: '42%', maxWidth: 176, marginBottom: 0 },
  closeButton: { width: 46, height: 52, alignItems: 'center', justifyContent: 'center' },
  reviewActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
  coverSkeleton: { ...StyleSheet.absoluteFill, backgroundColor: '#E8E5DE', paddingHorizontal: '13%', paddingTop: '25%', gap: 5 },
  skeletonTitle: { width: '82%', height: 5, borderRadius: 2, backgroundColor: '#D2CEC6' },
  skeletonAuthor: { width: '52%', height: 3, borderRadius: 2, backgroundColor: '#D8D4CC' },
  coverTitle: { color: ink, fontSize: 14, lineHeight: 18, textAlign: 'center', paddingHorizontal: 8 },
  book: {
    width: `${shelfCoverPercent}%`, alignSelf: 'center', aspectRatio: 0.69, marginBottom: 10, borderRadius: 4,
    backgroundColor: '#E4E2DD', elevation: 3, shadowColor: '#343434',
    shadowOpacity: 0.16, shadowRadius: 5, shadowOffset: { width: 2, height: 4 },
  },
  shelfShadow: { elevation: 4, shadowOpacity: 0.23, shadowRadius: 6, shadowOffset: { width: 2, height: 5 } },
  backCover: { ...StyleSheet.absoluteFill, borderRadius: 4, backgroundColor: '#D7D5D0' },
  pageBlock: {
    position: 'absolute', top: 4, right: 1, bottom: 2, left: 3,
    borderRadius: 3, backgroundColor: '#ECEAE5', borderRightWidth: 1, borderRightColor: '#D1CFC9',
  },
  pageLine: { position: 'absolute', left: 3, right: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#D8D6D1' },
  frontCover: {
    ...StyleSheet.absoluteFill, right: 3, bottom: 6, borderRadius: 3,
    overflow: 'hidden', justifyContent: 'center', alignItems: 'center', backgroundColor: '#F1EFEB',
  },
  spine: {
    position: 'absolute', left: 0, top: 0, bottom: 0, width: 6,
    backgroundColor: 'rgba(30,30,30,0.12)', borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.27)',
  },
  coverHighlight: {
    ...StyleSheet.absoluteFill, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.45)',
  },
  author: { color: '#746D63', fontSize: 14 },
  emptyBoard: { justifyContent: 'center' },
  empty: { gap: 8, alignSelf: 'center', alignItems: 'center', padding: 12 },
  action: { minHeight: 44, marginTop: -2, flexDirection: 'row', gap: 6, alignItems: 'center' },
});
