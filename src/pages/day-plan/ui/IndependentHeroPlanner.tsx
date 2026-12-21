import type { PolaroidDraft } from './HeroPolaroidEditor';
import { applyPolaroidDraft } from '../lib/applyPolaroidDraft';
import { HeroPhotoImportPending, type ImportedHeroPhoto } from './HeroPhotoImportPreview';
import { launchImageLibraryAsync, UIImagePickerPresentationStyle } from 'expo-image-picker';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { useWallpaperStore } from '@shared/lib/wallpaper/wallpaperStore';
import { HeroGeneratedArtworkPicker } from './HeroGeneratedArtworkPicker';
import { saveHeroOriginalPhoto } from '../lib/heroOriginalPhoto';
import type { HeroAiLibraryImage } from '../lib/heroAiLibrary';
import { useHeroTabArtwork } from '../model/heroTabArtwork';
import { HeroCharacterPickerOverlay } from './HeroCharacterPickerOverlay';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { HeroInlineComposer, type HeroImportedCardText } from './HeroInlineComposer';
import { localStorageClient, flushLocalStorageClientWrites, getDevelopmentStorageProfile } from '@shared/lib/storage/localStorageClient';
import type { HeroCardText } from './HeroCardCaption';
import { COMIC_SCENES, type ComicSceneId } from '../lib/heroSceneImages';
import { comicDiaryDate } from '../lib/heroCalendar';
import { loadComicDiaryHome, rememberComicDiaryHistorySelection } from '../lib/heroDiaryHome';
import { HeroDiaryCalendar } from './HeroDiaryCalendar';
import { getPendingHeroAiJob, type PendingHeroAiJob, type HeroAiResult } from '../lib/heroAiClient';
import { HeroPersonalizationFlow } from './HeroPersonalizationFlow';
import { TutorialGuideLayer } from '@shared/ui/tutorial-guide-layer';
import { useServiceTutorial, tutorialDiaryId } from '../../welcome-intro/model/serviceTutorial';
import { ServiceTutorialCoach } from '../../welcome-intro/ui/ServiceTutorialCoach';
import { ComicDiaryLibrary } from './HeroDiaryLibrary';
import { COMIC_DIARY_STORAGE_KEY, loadComicDiaryLibrary, createComicDiary as createDatedComicDiary, deleteComicDiaries, saveComicDiaryLibrary, updateComicDiary, type ComicDiary, type ComicDiaryLibrary as LibraryState } from '../lib/heroDiaryStorage';
import { finishPhotoGuide, isPhotoGuidePending, subscribeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { HeroImageActions } from './HeroImageActions';
import { clearComicNavigation, saveComicNavigation } from '../lib/heroNavigation';
import { loadComicCharacterName } from '../lib/heroCharacterName';
import { HeroCharacterList } from './HeroCharacterList';
import { COMIC_CHARACTERS, type ComicCharacter } from '../lib/heroCharacters';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { AppModal as Modal } from '@shared/ui/app-modal';
import { ComicScenePicker } from './HeroScenePicker';
import { forwardRef, useCallback, useContext, useEffect, useLayoutEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { DayPlanTabFocusContext } from '../model/dayPlanTabFocus';
import { Keyboard, StyleSheet, View } from 'react-native';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { useTranslation } from '@shared/lib/i18n';

import { newComicScene, type ComicDayScene } from '../lib/heroDayStorage';
import { ComicDayBoard } from './HeroDayBoard';

function photoBoardKey(diaryId: string, sceneId: string, monthly: boolean) {
  return monthly ? JSON.stringify([diaryId, sceneId]) : sceneId;
}

type PlannerProps = { extraNoteHeight?: number; showMonthPhotos?: boolean; pendingPrintUri?: string | null; onDiarySaved?: (uri: string) => void; homeCalendar?: (diaries: ComicDiary[]) => ReactNode; homeCalendarVisible?: boolean; overviewOpen?: boolean; onOverviewChange?: (open: boolean) => void; onPhotoEntryChange?: (active: boolean) => void; onHeaderCharacterListChange?: (content: ReactNode | null) => void; onCharacterChange?: (character: ComicCharacter) => void; onDateChange?: (date: string) => void; entryActionsInHeader?: boolean; onOpenBag?: () => void; date: string; ink: string; muted: string; isDark: boolean; onTitleChange?: (title: string | null) => void; onCharacterNameChange?: (name: string | null) => void; hideCharacterHeading?: boolean };
export type ComicDiaryHandle = { openNewDiary: () => void; openLibrary: () => void; openCalendar: () => void; openToday: () => void; openPhotoEntry: () => void; openSceneEntry: (restoreOnly?: boolean) => void; openCharacterPicker: () => void; renameDiary: () => void };
export const IndependentComicPlanner = forwardRef<ComicDiaryHandle, PlannerProps>(function IndependentComicPlanner(props, ref) {
  return <ComicPlannerForDate key={props.date} {...props} ref={ref} />;
});
const ComicPlannerForDate = forwardRef<ComicDiaryHandle, PlannerProps>(function ComicPlannerForDate(props, ref) {
  // The parent keys this component by the home date. Only an explicit history
  // selection can change the day being viewed within that session.
  const [displayedDate, setDisplayedDate] = useState(props.date);
  const createComicDiary = useCallback((library: LibraryState, characterId: string, title: string, characterName?: string) => createDatedComicDiary(library, characterId, title, characterName, displayedDate), [displayedDate]);
  const tabFocused = useContext(DayPlanTabFocusContext);
  const { onTitleChange, onCharacterNameChange, onCharacterChange, onDateChange, onHeaderCharacterListChange,
    onPhotoEntryChange, overviewOpen, onOverviewChange } = props;
  const activeSceneRef = useRef<string | null>(null);

  const [writingSceneId, setWritingSceneId] = useState<string | null>(null);
  const [focusSceneId, setFocusSceneId] = useState<string | null>(null);
  const captureActiveScene = useCallback((id: string) => {
    activeSceneRef.current = id;
    setFocusSceneId(pending => pending === id ? null : pending);
  }, []);
  const [inlineTarget, setInlineTarget] = useState<{ diaryId?: string; sceneId?: string; image: ComicSceneId; text: HeroCardText; original?: boolean; selectedPhoto?: ImportedHeroPhoto } | null>(null);
  const [photoEntryOpen, setPhotoEntryOpen] = useState(false);
  const albumOpening = useRef(false);
  const pickerStarted = useRef(false);
  const [cameraImportOpen, setCameraImportOpen] = useState(false);
  const explicitEntry = useRef(false);
  const { t } = useTranslation();
  const [library, setLibrary] = useState(() => loadComicDiaryHome(props.date, number => t('comicDiary.defaultTitle', { number })));
  const [expiredTutorialDiaryId] = useState(() => {
    const tutorial = useServiceTutorial.getState();
    if (tutorial.mode !== 'comic') return null;
    const target = library.diaries.find(item => item.id === tutorial.diaryKey || item.scenes.some(scene => scene.id === tutorial.sceneKey));
    // An unfinished guide must not reopen yesterday over today's empty home.
    const targetDate = target ? comicDiaryDate(target) : null;
    return target && targetDate && targetDate < props.date ? target.id : null;
  });
  const [recoveryJob, setRecoveryJob] = useState<PendingHeroAiJob | null>(null);
  useEffect(() => {
    if (!FEATURE_FLAGS.heroAiCameraTab) return;
    let active = true;
    void getPendingHeroAiJob().then(job => {
      if (!active) return;
      setRecoveryJob(job);
      if (job?.story && !explicitEntry.current) setPhotoEntryOpen(true);
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);

  const [characterListOpen, setCharacterListOpen] = useState(false);
  const [characterPickerOpen, setCharacterPickerOpen] = useState(false);
  const [addingToId, setAddingToId] = useState<string | null>(null);
  const [additionChoice, setAdditionChoice] = useState<{ diaryId: string; character: ComicCharacter } | null>(null);
  const [characterDraft, setCharacterDraft] = useState(0);
  const [renameTarget, setRenameTarget] = useState<string | null>(null);
  const tutorialActive = useServiceTutorial(state => state.active && state.mode === 'comic');
  // Tab switches used to pause the run; resume when this comic surface mounts again.
  useEffect(() => {
    const tut = useServiceTutorial.getState();
    if (expiredTutorialDiaryId) {
      if (tut.active && tut.mode === 'comic') tut.pause();
      return;
    }
    if (!tut.active && tut.mode === 'comic' && tut.step !== 'finish' && !tut.completed.includes('comic')) tut.resume();
  }, [expiredTutorialDiaryId]);
  const tutorialDiaryKey = useServiceTutorial(state => state.diaryKey);
  const tutorialSceneKey = useServiceTutorial(state => state.sceneKey);
  useLayoutEffect(() => useServiceTutorial.subscribe(current => {
    if (!current.active || current.mode !== 'comic' || !current.diaryKey) return;
    // A replay may return to an already mounted tab. Synchronize the newly
    // saved diary in the same store notification that publishes its key.
    if (!library.diaries.some(item => item.id === current.diaryKey)) {
      const saved = localStorageClient.getJson<LibraryState>(COMIC_DIARY_STORAGE_KEY);
      if (saved?.diaries.some(item => item.id === current.diaryKey)) setLibrary(saved);
    }
  }), [library]);
  const guidedDiaryKey = tutorialDiaryId(library, { active: tutorialActive, mode: 'comic', diaryKey: tutorialDiaryKey, sceneKey: tutorialSceneKey });
  const activeDiaryKey = expiredTutorialDiaryId && guidedDiaryKey === expiredTutorialDiaryId ? library.activeId : guidedDiaryKey;
  const diary = library.diaries.find(item => item.id === activeDiaryKey && comicDiaryDate(item) === displayedDate);
  const character = COMIC_CHARACTERS.find(item => item.id === diary?.characterId);
  useLayoutEffect(() => { onDateChange?.(displayedDate); }, [displayedDate, onDateChange]);
  useLayoutEffect(() => { onCharacterChange?.(character ?? COMIC_CHARACTERS[0]); }, [character, onCharacterChange]);
  const commit = useCallback((next: LibraryState) => { saveComicDiaryLibrary(next); setLibrary(next); }, []);
  const openLibrary = useCallback(() => { setRenameTarget(null); setLibraryOpen(true); }, []);
  const renameDiary = useCallback(() => { setRenameTarget(diary?.id ?? null); setLibraryOpen(true); }, [diary?.id]);
  const openToday = useCallback(() => {
    if (useServiceTutorial.getState().active) useServiceTutorial.getState().pause();
    setWritingSceneId(null);
    setDisplayedDate(props.date);
    setLibrary(loadComicDiaryHome(props.date, number => t('comicDiary.defaultTitle', { number }), true));
    setAddingToId(null); setAdditionChoice(null);
    setPhotoEntryOpen(false); setCharacterListOpen(false); setCalendarOpen(false); setRenameTarget(null); setLibraryOpen(false);
    Keyboard.dismiss();
  }, [props.date, t]);
  const openPhotoEntry = useCallback(() => {
    if (!FEATURE_FLAGS.heroAiCameraTab) return;
    explicitEntry.current = true;
    const scene = diary?.scenes.find(value => value.id === activeSceneRef.current) ?? diary?.scenes[0];
    {
      const koreanMockText = getDevelopmentStorageProfile() === 'ko'
        ? { title: '잠깐 숨을 고른 오후', memo: '해야 할 일을 잠시 멈추고 창가에 앉았다. 바쁘게 지나가던 마음이 조금 가라앉고, 내가 어떤 기분인지 돌아볼 수 있었다. 오늘의 작은 쉼도 오래 기억하고 싶다.' }
        : { title: '', memo: '' };
      setInlineTarget(diary?.artworkCollection === 'original'
        ? { diaryId: diary.id, image: COMIC_CHARACTERS[0].scenes[0].id, text: { title: '', memo: '' } }
        : scene
        ? { diaryId: diary!.id, sceneId: scene.id, image: scene.image, text: { ...koreanMockText, paper: scene.paper, pen: scene.pen, fontId: scene.fontId } }
        : { image: COMIC_CHARACTERS[0].scenes[0].id, text: koreanMockText });
    }
    setCharacterListOpen(false); setPhotoEntryOpen(true); setLibraryOpen(false); setCalendarOpen(false);
    void getPendingHeroAiJob().then(job => { if (job?.story) setRecoveryJob(job); }).catch(() => undefined);
    if (useServiceTutorial.getState().active) useServiceTutorial.getState().pause();
  }, [diary]);
  const openOriginalEntry = useCallback((selectedPhoto: ImportedHeroPhoto) => {
    explicitEntry.current = true;
    setInlineTarget({ diaryId: diary?.id, image: COMIC_CHARACTERS[0].scenes[0].id, text: { title: '', memo: '' }, original: true, selectedPhoto });
    setRecoveryJob(null); setCharacterListOpen(false); setCharacterPickerOpen(false);
    setPhotoEntryOpen(true); setLibraryOpen(false); setCalendarOpen(false);
    if (useServiceTutorial.getState().active) useServiceTutorial.getState().pause();
  }, [diary?.id]);
  const closeCameraImport = useCallback(() => {
    setCameraImportOpen(false); albumOpening.current = false;
  }, []);
  const openCameraAlbum = useCallback(() => {
    if (albumOpening.current) return;
    albumOpening.current = true;
    finishPhotoGuide();
    Keyboard.dismiss();
    setCameraImportOpen(true);
  }, []);
  // Present the album from a persistent preview host, so dismissing it never reveals the board.
  const pickCameraPhoto = useCallback(async () => {
    if (pickerStarted.current) return;
    pickerStarted.current = true;
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false, allowsMultipleSelection: false, presentationStyle: UIImagePickerPresentationStyle.FULL_SCREEN });
      if (!result.canceled && result.assets[0]?.uri) {
        const asset = result.assets[0];
        openOriginalEntry({ uri: asset.uri, fileName: asset.fileName, width: asset.width, height: asset.height });
      } else closeCameraImport();
    } catch { closeCameraImport(); Alert.alert(t('comicDay.photo.pickError')); }
    finally { pickerStarted.current = false; }
  }, [openOriginalEntry, closeCameraImport, t]);
  const openSceneEntry = useCallback((_restoreOnly = true) => {
    setPhotoEntryOpen(false); setCharacterListOpen(false); setCharacterPickerOpen(false);
    setAddingToId(null);
    Keyboard.dismiss();
  }, []);
  const openNewDiary = openCameraAlbum;
  // Adopt edits from the Library tab on the transition back to this screen.
  // Do not reload the raw snapshot on first mount or during local edits.
  const [wasFocused, setWasFocused] = useState(tabFocused);
  if (wasFocused !== tabFocused) {
    setWasFocused(tabFocused);
    if (tabFocused) {
      const saved = localStorageClient.getJson<LibraryState>(COMIC_DIARY_STORAGE_KEY);
      if (saved) {
        setLibrary(saved);
        if (saved.activeId !== library.activeId) {
          setAddingToId(null);
          setPhotoEntryOpen(false); setInlineTarget(null); setCharacterListOpen(false);
          setWritingSceneId(null);
        }
      }
    }
  }
  useImperativeHandle(ref, () => ({ openNewDiary, openPhotoEntry, openSceneEntry, openToday, openLibrary, openCalendar: () => setCalendarOpen(true), openCharacterPicker: openCameraAlbum, renameDiary }), [openNewDiary, openPhotoEntry, openSceneEntry, openToday, openLibrary, renameDiary, openCameraAlbum]);
  const headerName = character ? diary?.characterName ?? loadComicCharacterName(character.id) ?? t(character.name) : null;
  useLayoutEffect(() => { onCharacterNameChange?.(headerName); }, [headerName, onCharacterNameChange]);
  useLayoutEffect(() => { onTitleChange?.(diary?.title ?? null); }, [diary?.title, onTitleChange]);
  const selectHeaderCharacter = useCallback((next: ComicCharacter) => {
    setCharacterListOpen(false);
    setAddingToId(null);
    setAdditionChoice(null);
    if (diary?.characterId === next.id) return;

    const selectedDate = displayedDate;
    const existing = library.diaries
      .filter(item => item.characterId === next.id && comicDiaryDate(item) === selectedDate)
      .sort((a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt)[0];
    if (existing) {
      commit({ ...library, activeId: existing.id });
      saveComicNavigation(next.id, 'board', existing.id);
      if (selectedDate < props.date) rememberComicDiaryHistorySelection(props.date, existing.id);
      return;
    }

    let number = library.diaries.length + 1;
    for (let attempt = 0; attempt <= library.diaries.length && library.diaries.some(item => item.title === t('comicDiary.defaultTitle', { number })); attempt++) number++;
    let nextLibrary = createComicDiary(library, next.id, t('comicDiary.defaultTitle', { number }), loadComicCharacterName(next.id) ?? t(next.name));
    const diaryId = nextLibrary.activeId!;
    const firstScene = next.scenes[Math.floor(Math.random() * next.scenes.length)] ?? next.scenes[0];
    nextLibrary = updateComicDiary(nextLibrary, diaryId, { scenes: [{ ...newComicScene(''), image: firstScene.id }] });
    if (selectedDate < props.date) {
      const [year, month, day] = selectedDate.split('-').map(Number);
      const createdAt = new Date(year, month - 1, day, 12).getTime();
      nextLibrary = { ...nextLibrary, diaries: nextLibrary.diaries.map(item => item.id === diaryId ? { ...item, createdAt, updatedAt: createdAt } : item) };
    }
    commit(nextLibrary);
    saveComicNavigation(next.id, 'board', diaryId);
    if (selectedDate < props.date) rememberComicDiaryHistorySelection(props.date, diaryId);
  }, [commit, createComicDiary, diary?.characterId, displayedDate, library, props.date, t]);
  useLayoutEffect(() => {
    if (!onHeaderCharacterListChange) return;
    onHeaderCharacterListChange(characterListOpen ? <HeroCharacterList inline open ink={props.ink} muted={props.muted} selectedId={character?.id} onSelect={selectHeaderCharacter} /> : null);
    return () => onHeaderCharacterListChange?.(null);
  }, [characterListOpen, character?.id, props.ink, props.muted, onHeaderCharacterListChange, selectHeaderCharacter]);
  const createGenerated = (images: HeroAiResult[], name: string, reuse = false) => {
    const target = library.diaries.find(item => item.id === addingToId);
    if (target) {
      const source = COMIC_CHARACTERS[0];
      const added = images.filter(image => !target.scenes.some(scene => scene.artworkUri === image.uri)).map((image, index) => ({
        ...newComicScene(image.sceneId ? t(source.scenes.find(scene => scene.id === image.sceneId)!.label) : t('comicDay.ai.sceneTitle', { count: index + 1 })),
        image: image.sceneId ?? source.scenes[0].id, artworkUri: image.uri,
      }));
      commit({ ...updateComicDiary(library, target.id, { scenes: [...target.scenes, ...added] }), activeId: target.id });
      saveComicNavigation(target.characterId, 'board', target.id);
      setAddingToId(null); Keyboard.dismiss();
      return;
    }
    const applied = library.diaries.find(item => images.every(image => item.scenes.some(scene => scene.artworkUri === image.uri)));
    if (applied && !reuse) { commit({ ...library, activeId: applied.id }); saveComicNavigation(applied.characterId, 'board', applied.id); return; }
    const character = COMIC_CHARACTERS[0];
    let number = library.diaries.length + 1;
    for (let attempt = 0; attempt <= library.diaries.length && library.diaries.some(item => item.title === t('comicDiary.defaultTitle', { number })); attempt++) number++;
    let next = createComicDiary(library, character.id, t('comicDiary.defaultTitle', { number }), name);
    const id = next.activeId!;
    const scenes = images.map((image, index) => ({ ...newComicScene(image.sceneId ? t(COMIC_SCENES.find(scene => scene.id === image.sceneId)!.label) : t('comicDay.ai.sceneTitle', { count: index + 1 })), image: image.sceneId ?? character.scenes[0].id, artworkUri: image.uri }));
    next = updateComicDiary(next, id, { scenes });
    commit(next); saveComicNavigation(character.id, 'board', id);
    if (useServiceTutorial.getState().active) useServiceTutorial.getState().pause();
    Keyboard.dismiss();
  };
  const reuseGeneratedArtwork = (image: HeroAiLibraryImage) => {
    const original = image.uri.includes('/hero-photos/');
    const source = COMIC_CHARACTERS[0];
    const blank = { ...newComicScene(''), image: image.sceneId ?? source.scenes[0].id, artworkUri: image.uri };
    const target = library.diaries.find(item => item.id === addingToId);
    let next = library;
    if (target) {
      next = { ...updateComicDiary(library, target.id, { scenes: [...target.scenes, blank] }), activeId: target.id };
    } else {
      let number = library.diaries.length + 1;
      while (library.diaries.some(item => item.title === t('comicDiary.defaultTitle', { number }))) number++;
      next = createComicDiary(library, source.id, t('comicDiary.defaultTitle', { number }), loadComicCharacterName(original ? 'original-photos' : 'generated-illustrations') ?? t(original ? 'comicDay.gallery.originalPhotos' : 'comicDay.gallery.generated'));
      next = updateComicDiary(next, next.activeId!, { scenes: [blank] });
    }
    next = { ...next, diaries: next.diaries.map(item => item.id === next.activeId ? { ...item, artworkCollection: original ? 'original' as const : 'generated' as const } : item) };
    commit(next);
    saveComicNavigation(target?.characterId ?? source.id, 'board', next.activeId!);
    setFocusSceneId(blank.id);
    setWritingSceneId(blank.id);
    setCharacterPickerOpen(false); setCharacterListOpen(false); setAddingToId(null); setAdditionChoice(null);
    setLibraryOpen(false); Keyboard.dismiss();
    if (useServiceTutorial.getState().active) useServiceTutorial.getState().pause();
  };
  const removeMany = (ids: string[]) => {
    const selected = new Set(ids);
    const targets = library.diaries.filter(item => selected.has(item.id));
    if (!targets.length) return;
    Alert.alert(t('comicDiary.delete'), targets.length === 1 ? t('comicDiary.deleteMessage', { title: targets[0].title }) : t('comicDiary.deleteManyMessage', { count: targets.length }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => {
        tapHaptic('confirm');
        const current = localStorageClient.getJson<LibraryState>(COMIC_DIARY_STORAGE_KEY) ?? library;
        const next = deleteComicDiaries(current, targets.map(item => item.id));
        const active = next.diaries.find(item => item.id === next.activeId);
        if (active) saveComicNavigation(active.characterId, 'board', active.id); else clearComicNavigation();
        commit(next);
      } },
    ], { cancelable: true });
  };
  const openFromHistory = (id: string) => {
    const opened = library.diaries.find(item => item.id === id);
    if (!opened) return;
    rememberComicDiaryHistorySelection(props.date, id);
    saveComicNavigation(opened.characterId, 'board', id);
    setWritingSceneId(null);
    setDisplayedDate(comicDiaryDate(opened) ?? props.date);
    commit({ ...library, activeId: id });
    setLibraryOpen(false); setCalendarOpen(false);
  };
  const month = displayedDate.slice(0, 7);
  const monthBoard = props.showMonthPhotos && !tutorialActive;
  const boardDiaries = useMemo(() => {
    if (!monthBoard) return diary ? [diary] : [];
    return library.diaries.filter(item => item.scenes.length && comicDiaryDate(item)?.slice(0, 7) === month)
      .sort((a, b) => comicDiaryDate(a)!.localeCompare(comicDiaryDate(b)!) || a.createdAt - b.createdAt);
  }, [diary, library.diaries, monthBoard, month]);
  const boardDiary = boardDiaries.find(item => item.id === diary?.id) ?? boardDiaries[0];
  const boardCharacter = COMIC_CHARACTERS.find(item => item.id === boardDiary?.characterId);
  const changeScenes = (transform: (owner: ComicDiary) => ComicDayScene[]) => {
    const current = localStorageClient.getJson<LibraryState>(COMIC_DIARY_STORAGE_KEY) ?? library;
    const diaries = current.diaries.map(owner => {
      const scenes = transform(owner);
      return scenes === owner.scenes ? owner : { ...owner, scenes, updatedAt: Date.now() };
    });
    commit({ ...current, diaries });
  };
  const showEmptyBoard = !boardDiary?.scenes.length;
  const photoGuidePending = useSyncExternalStore(subscribeDiaryWritingGuide, isPhotoGuidePending, isPhotoGuidePending);
  const showPhotoGuide = useMemo(() => photoGuidePending && showEmptyBoard && !tutorialActive &&
    !library.diaries.some(item => item.artworkCollection === 'original' && item.scenes.length > 0),
  [photoGuidePending, showEmptyBoard, tutorialActive, library.diaries]);
  useLayoutEffect(() => {
    if (showEmptyBoard && overviewOpen === false) onOverviewChange?.(true);
  }, [showEmptyBoard, overviewOpen, onOverviewChange]);
  const showPlanner = Boolean(!showEmptyBoard && boardCharacter);
  const showChooser = !showEmptyBoard && !showPlanner;
  const inlineRecovery = recoveryJob?.story ? recoveryJob : undefined;
  const inline = inlineRecovery ? {
    diaryId: inlineRecovery.targetDiaryId, sceneId: inlineRecovery.targetSceneId,
    image: inlineRecovery.scenes[0] ?? COMIC_CHARACTERS[0].scenes[0].id,
    text: { title: '', memo: inlineRecovery.story!.text } as HeroCardText,
  } : inlineTarget;
  const applyInline = async (text: HeroImportedCardText, uri: string) => {
    // Read the latest library: generation can finish after other local edits.
    let next = loadComicDiaryLibrary(displayedDate, number => t('comicDiary.defaultTitle', { number }));
    const duplicate = next.diaries.find(value => comicDiaryDate(value) === displayedDate && value.scenes.some(scene => scene.artworkUri === uri));
    const isOriginalPhoto = /\/hero-photos\/photo-[a-zA-Z0-9-]+\./i.test(uri);
    if (!duplicate && isOriginalPhoto) {
      const target = next.diaries.find(value => value.id === inline?.diaryId && comicDiaryDate(value) === displayedDate)
        ?? next.diaries.find(value => value.artworkCollection === 'original' && comicDiaryDate(value) === displayedDate);
      const personalName = t('comicDay.photo.originalTitle');
      if (target) {
        const photoScene = { ...newComicScene(text.title), ...text, image: COMIC_CHARACTERS[0].scenes[0].id, artworkUri: uri };
        next = { ...updateComicDiary(next, target.id, { scenes: [...target.scenes, photoScene] }), activeId: target.id };
      } else {
        const photoScene = { ...newComicScene(text.title), ...text, image: COMIC_CHARACTERS[0].scenes[0].id, artworkUri: uri };
        next = createComicDiary(next, COMIC_CHARACTERS[0].id, personalName, personalName);
        const id = next.activeId!;
        next = updateComicDiary(next, id, { scenes: [photoScene] });
        next = { ...next, diaries: next.diaries.map(value => value.id === id ? { ...value, artworkCollection: 'original' as const } : value) };
      }
    } else if (!duplicate) {
      let target = next.diaries.find(value => value.id === inline?.diaryId);
      if (!target) {
        next = createComicDiary(next, COMIC_CHARACTERS[0].id, t('comicDiary.defaultTitle', { number: next.diaries.length + 1 }));
        target = next.diaries.find(value => value.id === next.activeId)!;
      }
      const existing = target.scenes.find(value => value.id === inline?.sceneId);
      // Generation always creates a separate card; its source card is read-only.
      const updated = { ...newComicScene(text.title), ...text, paper: text.paper ?? existing?.paper ?? '#F5E8CF', pen: text.pen ?? existing?.pen ?? props.ink, fontId: text.fontId ?? existing?.fontId, image: inline?.image ?? COMIC_CHARACTERS[0].scenes[0].id, artworkUri: uri };
      next = { ...updateComicDiary(next, target.id, { scenes: [...target.scenes, updated] }), activeId: target.id };
    } else next = { ...next, activeId: duplicate.id };
    const completedScene = next.diaries.find(value => value.id === next.activeId)?.scenes.find(scene => scene.artworkUri === uri);
    setFocusSceneId(completedScene?.id ?? null);
    commit(next);
    await flushLocalStorageClientWrites();
    saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', next.activeId!);
    closeCameraImport();
    setPhotoEntryOpen(false); setInlineTarget(null); setRecoveryJob(null);
    props.onDiarySaved?.(uri);
  };
  const photoEntryVisible = !!(inline && photoEntryOpen);
  const cameraEntryVisible = photoEntryVisible && !inlineTarget?.original;
  useLayoutEffect(() => { onPhotoEntryChange?.(cameraEntryVisible); }, [onPhotoEntryChange, cameraEntryVisible]);
  const hasThumbnailCards = showPlanner && !photoEntryVisible;
  useLayoutEffect(() => { useHeroTabArtwork.getState().setHasCards(hasThumbnailCards); }, [hasThumbnailCards]);
  useLayoutEffect(() => () => { useHeroTabArtwork.getState().setHasCards(false); }, []);
  const inlineComposer = inline ? <HeroInlineComposer fullScreen importedPhotoEmbedded={cameraImportOpen} initialOriginalPhoto={inlineTarget?.selectedPhoto} visible={photoEntryVisible} key={inlineRecovery?.id ?? `${inlineTarget?.original ? 'original' : 'ai'}:${inline.sceneId ?? 'new'}`} photoOnly={!!inlineTarget?.original} sceneId={inline.image} {...inline.text} ink={inline.text.pen ?? props.ink} targetDiaryId={inline.diaryId} targetSceneId={inline.sceneId} initialMode={inlineTarget?.original ? 'original' : 'character'} recoveryJob={inlineRecovery} onApply={applyInline} onClose={() => { closeCameraImport(); setPhotoEntryOpen(false); setInlineTarget(null); setRecoveryJob(null); }} /> : null;
  const homeCalendarVisible = !!props.homeCalendar && props.homeCalendarVisible !== false;
  return <TutorialGuideLayer><View style={{ flex: 1 }}>
    {characterPickerOpen ? <HeroCharacterPickerOverlay onChooseGenerated={reuseGeneratedArtwork} selectedId={character?.id} isDark={props.isDark} onClose={() => setCharacterPickerOpen(false)} onSelect={next => { setCharacterPickerOpen(false); selectHeaderCharacter(next); }} /> : null}
    {!onHeaderCharacterListChange ? <HeroCharacterList open={characterListOpen} ink={props.ink} muted={props.muted} selectedId={character?.id} onSelect={selectHeaderCharacter} /> : null}
    <ServiceTutorialCoach characterChoosing={showChooser} steps={showChooser ? [] : showPlanner ? ['comicStart'] : ['comicStart', 'comicCharacter', 'comicName', 'comicReady']} />
    <DayPlanTabFocusContext.Provider value={tabFocused && !photoEntryVisible}>
    <View collapsable={false} style={{ flex: 1 }}>
    {props.homeCalendar ? <View testID="hero-home-calendar-surface" style={[StyleSheet.absoluteFill, !homeCalendarVisible && { opacity: 0 }]} pointerEvents={homeCalendarVisible && !photoEntryVisible ? 'auto' : 'none'} accessibilityElementsHidden={!homeCalendarVisible || photoEntryVisible} importantForAccessibility={homeCalendarVisible && !photoEntryVisible ? 'auto' : 'no-hide-descendants'}>
      {props.homeCalendar(library.diaries)}
    </View> : null}
    {!homeCalendarVisible ? <Animated.View key={showChooser ? `chooser:${characterDraft}` : monthBoard ? month : diary?.id ?? 'today-draft'}
      testID="comic-board-transition"
      style={StyleSheet.absoluteFill} pointerEvents={photoEntryVisible ? 'none' : 'auto'}>
    {showEmptyBoard ? <ComicDayBoard showPhotoGuide={showPhotoGuide} extraNoteHeight={props.extraNoteHeight} pendingPrintUri={props.pendingPrintUri} overviewOpen onOverviewChange={onOverviewChange} diaryTitle={diary?.title || 'Diary'} items={[]} choices={{}} ink={props.ink} muted={props.muted} isDark={props.isDark} onOpen={() => undefined} onAdd={openCameraAlbum} onAddPhoto={openCameraAlbum} /> : showPlanner ? <CharacterComicPlanner key={monthBoard ? month : boardDiary!.id} {...props} date={displayedDate} boardDiaries={boardDiaries} monthly={!!monthBoard} changeScenes={changeScenes} diary={boardDiary!} character={boardCharacter!} focusSceneId={focusSceneId} writingSceneId={writingSceneId} onCloseWriting={() => setWritingSceneId(null)} onActiveSceneChange={captureActiveScene} onAdditionComplete={() => setAdditionChoice(null)} onAddOriginalPhoto={openCameraAlbum} onOpenCameraAlbum={openCameraAlbum} additionCharacter={additionChoice?.diaryId === boardDiary!.id ? additionChoice.character : null}
      onAddCharacter={openCameraAlbum}
      onUpdate={scenes => changeScenes(owner => owner.id === boardDiary!.id ? scenes : owner.scenes)}
      onSelectCharacter={() => { if (diary && !diary.scenes.length) commit(deleteComicDiaries(library, [diary.id])); clearComicNavigation(); setCharacterDraft(value => value + 1); openCameraAlbum(); }} /> : null}
    </Animated.View> : null}
    </View>
    </DayPlanTabFocusContext.Provider>
    {cameraImportOpen ? <Modal testID="hero-camera-import-host" visible transparent presentationStyle="overFullScreen" animationType="none" onShow={() => { void pickCameraPhoto(); }} onRequestClose={closeCameraImport}>
      {inlineTarget?.selectedPhoto ? inlineComposer : <HeroPhotoImportPending />}
    </Modal> : null}
    {inline && !cameraImportOpen ? <Animated.View entering={FadeIn.duration(400).reduceMotion(ReduceMotion.System)} exiting={FadeOut.duration(240).reduceMotion(ReduceMotion.System)} testID="hero-inline-workspace" pointerEvents={photoEntryVisible ? 'auto' : 'none'} accessibilityElementsHidden={!photoEntryVisible} style={[StyleSheet.absoluteFill, { display: photoEntryVisible ? 'flex' : 'none', backgroundColor: props.isDark ? '#262B28' : '#F7F6F4', paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 }]}>
      {inlineComposer}
    </Animated.View> : null}
    {recoveryJob && !recoveryJob.story ? <Modal visible onRequestClose={() => setRecoveryJob(null)}><View style={{ flex: 1, paddingTop: 40, paddingBottom: 24 }}><HeroPersonalizationFlow recoveryJob={recoveryJob} onClose={() => setRecoveryJob(null)} onApply={images => { const target = library.diaries.find(item => item.id === recoveryJob.targetDiaryId);
      if (target) {
        const character = COMIC_CHARACTERS[0];
        const scenes = images.map((image, index) => ({ ...newComicScene(image.sceneId ? t(COMIC_SCENES.find(scene => scene.id === image.sceneId)!.label) : t('comicDay.ai.sceneTitle', { count: index + 1 })), image: image.sceneId ?? character.scenes[0].id, artworkUri: image.uri }));
        commit({ ...updateComicDiary(library, target.id, { scenes: [...target.scenes, ...scenes.filter(scene => !target.scenes.some(existing => existing.artworkUri === scene.artworkUri))] }), activeId: target.id });
        saveComicNavigation(target.characterId, 'board', target.id);
      } else createGenerated(images, recoveryJob.characterName ?? loadComicCharacterName(COMIC_CHARACTERS[0].id) ?? t(COMIC_CHARACTERS[0].name));
      setRecoveryJob(null); }} /></View></Modal> : null}
    {calendarOpen ? <HeroDiaryCalendar diaries={library.diaries} today={props.date} ink={props.ink} muted={props.muted} isDark={props.isDark} onClose={() => setCalendarOpen(false)} onOpen={openFromHistory} /> : null}
    {libraryOpen ? <ComicDiaryLibrary diaries={library.diaries} activeId={library.activeId} initialRenameId={renameTarget}
      onClose={() => setLibraryOpen(false)} onCreate={() => { setCharacterDraft(value => value + 1); openCameraAlbum(); setLibraryOpen(false); }}
      onOpen={openFromHistory}
      onRename={(id, title) => commit(updateComicDiary(library, id, { title }))} onDelete={id => removeMany([id])} onDeleteMany={removeMany} /> : null}
  </View></TutorialGuideLayer>;
});
function CharacterComicPlanner({ extraNoteHeight, boardDiaries, monthly, changeScenes, onDiarySaved, pendingPrintUri, overviewOpen, onOverviewChange, date, writingSceneId, onCloseWriting, focusSceneId, ink, muted, isDark, character, diary, onUpdate, onSelectCharacter, hideCharacterHeading, onOpenBag, onAddCharacter, onAddOriginalPhoto, onOpenCameraAlbum, additionCharacter, onActiveSceneChange, onAdditionComplete }: PlannerProps & { boardDiaries: ComicDiary[]; monthly: boolean; changeScenes: (transform: (owner: ComicDiary) => ComicDayScene[]) => void; writingSceneId?: string | null; onCloseWriting: () => void; focusSceneId?: string | null; onAdditionComplete: () => void; onActiveSceneChange?: (id: string) => void; onAddCharacter: () => void; onAddOriginalPhoto: () => void; onOpenCameraAlbum: () => void; additionCharacter: ComicCharacter | null; diary: ComicDiary; onUpdate: (scenes: ComicDayScene[]) => void; character: ComicCharacter; onSelectCharacter: () => void }) {
  const { t } = useTranslation();
  const scenes = diary.scenes;
  const boardEntries = useMemo(() => boardDiaries.flatMap(owner => owner.scenes.map(scene => ({
    key: photoBoardKey(owner.id, scene.id, monthly),
    ownerId: owner.id,
    date: comicDiaryDate(owner) ?? date,
    scene,
  }))), [boardDiaries, monthly, date]);
  const boardItems = useMemo(() => boardEntries.filter(({ scene }) => !pendingPrintUri || scene.artworkUri !== pendingPrintUri).map(({ key, scene, date: ownerDate }) => ({
    key, label: scene.title, memo: scene.memo, artworkUri: scene.artworkUri, exportDate: ownerDate, icon: '',
    faceColor: scene.paper, inkColor: scene.pen, fontId: scene.fontId, photoFit: scene.polaroidSettings?.photoFit,
  })), [boardEntries, pendingPrintUri]);
  const boardChoices = useMemo(() => Object.fromEntries(boardEntries.map(({ key, scene }) => [key, scene.image])), [boardEntries]);
  const entriesByKey = useMemo(() => new Map(boardEntries.map(entry => [entry.key, entry])), [boardEntries]);
  const focusedKey = focusSceneId ? photoBoardKey(diary.id, focusSceneId, monthly) : null;
  const trackActiveScene = useCallback((key: string) => {
    const entry = entriesByKey.get(key);
    if (entry) onActiveSceneChange?.(entry.ownerId === diary.id ? entry.scene.id : '');
  }, [entriesByKey, diary.id, onActiveSceneChange]);

  const [additionImages, setAdditionImages] = useState<HeroAiLibraryImage[] | null>(null);
  const [pickingSingle, setPickingSingle] = useState(false);

  const [pickerOpen, setPickerOpen] = useState(false);
  const showPicker = (open: boolean) => {
    if (!open) {
      const tut = useServiceTutorial.getState();
      // Never rewind comicPick → comicStart: that left an empty board after Start
      // when Close was hit as the name keyboard dismissed.
      tut.advance('comicReturn', 'comicOpen');
    }
    saveComicNavigation(character.id, open ? 'picker' : 'board', diary.id);
    setPickerOpen(open);
  };
  const [photoId, setPhotoId] = useState<string | null>(null);
  const photoEntry = photoId ? entriesByKey.get(photoId) : undefined;
  const photo = photoEntry?.scene;
  useEffect(() => { if (pickerOpen) useServiceTutorial.getState().advance('comicStart', 'comicPick'); }, [pickerOpen]);
  const selected = scenes.find(scene => scene.id === writingSceneId);
  const selectedKey = selected ? photoBoardKey(diary.id, selected.id, monthly) : null;
  const selectedArtwork = selected ? COMIC_SCENES.find(scene => scene.id === selected.image) ?? character.scenes[0] : null;
  const update = (next: ComicDayScene[]) => { onUpdate(next); };
  const patch = (key: string, fields: Partial<ComicDayScene>) => {
    const entry = entriesByKey.get(key);
    if (!entry) return;
    changeScenes(owner => owner.id === entry.ownerId
      ? owner.scenes.map(scene => scene.id === entry.scene.id ? { ...scene, ...fields } : scene)
      : owner.scenes);
  };
  const uploadEditedPhoto = async (key: string, draft: PolaroidDraft) => {
    const entry = entriesByKey.get(key);
    if (!entry) return;
    const { scene, ownerId } = entry;
    const fields = await applyPolaroidDraft(draft, scene.originalArtworkUri ?? scene.artworkUri);
    if (!fields.artworkUri) throw new Error('missing_image');
    // A separate file also gives the camera animation a unique print identity.
    const uri = await saveHeroOriginalPhoto(fields.artworkUri);
    const added = { ...newComicScene(draft.title), ...fields, image: scene.image, artworkUri: uri };
    changeScenes(owner => owner.id === ownerId && owner.scenes.some(item => item.id === scene.id)
      ? [...owner.scenes, added] : owner.scenes);
    await flushLocalStorageClientWrites();
    setPhotoId(null);
    onCloseWriting();
    onOverviewChange?.(true);
    onDiarySaved?.(uri);
  };
  const open = (id: string) => {
    setPhotoId(id);
  };
  const pickerVisible = false;
  const addOrResume = () => { Keyboard.dismiss(); onAddOriginalPhoto(); };
  const deleteConfirmedScenes = (keys: Set<string>) => {
    if (selectedKey && keys.has(selectedKey)) onCloseWriting();
    if (photoId && keys.has(photoId)) setPhotoId(null);
    onOverviewChange?.(true);
    const removed = new Map<string, Set<string>>();
    for (const key of keys) {
      const entry = entriesByKey.get(key);
      if (!entry) continue;
      const ids = removed.get(entry.ownerId) ?? new Set<string>();
      ids.add(entry.scene.id);
      removed.set(entry.ownerId, ids);
    }
    changeScenes(owner => {
      const ids = removed.get(owner.id);
      return ids ? owner.scenes.filter(scene => !ids.has(scene.id)) : owner.scenes;
    });
  };
  const removeScene = (id: string) => Alert.alert(t('comicDay.deleteScene'), `${entriesByKey.get(id)?.scene.title ?? ''}\n\n${t('comicDay.deleteHint')}`, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('comicDay.deleteScene'), style: 'destructive', onPress: () => deleteConfirmedScenes(new Set([id])) },
  ], { cancelable: true });
  const removeScenes = (ids: string[]) => {
    const keys = new Set(ids.filter(id => entriesByKey.has(id)));
    if (!keys.size) return;
    Alert.alert(t('comicDay.deleteSelected', { count: keys.size }), t('comicDay.deleteSelectedHint', { count: keys.size }), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('comicDay.deleteSelected', { count: keys.size }), style: 'destructive', onPress: () => deleteConfirmedScenes(keys) },
    ], { cancelable: true });
  };

  const hasWallpaper = useWallpaperStore(state => !!state.wallpaper);
  return <View style={{ flex: 1, backgroundColor: !hasWallpaper && isDark ? '#262B28' : 'transparent' }}>
    {photo && photoEntry ? <HeroImageActions initialDraft={photo.polaroidSettings} onSaveDraft={draft => uploadEditedPhoto(photoEntry.key, draft)} onDelete={() => removeScene(photoEntry.key)} key={photo.id} onSaveText={text => patch(photoEntry.key, text)} editorOnly onEditorClose={() => setPhotoId(null)} uri={photo.originalArtworkUri ?? photo.artworkUri} source={(COMIC_SCENES.find(scene => scene.id === photo.image) ?? character.scenes[0]).source} title={photo.title} memo={photo.memo} paper={photo.paper} pen={photo.pen} fontId={photo.fontId} exportDate={photoEntry.date} /> : null}
    {!selected ? <ServiceTutorialCoach steps={['comicTools', 'comicOpen', 'comicMemo', 'comicTask', 'comicCheck', 'comicSuccess']} /> : null}
    <ComicDayBoard monthOverview={monthly} extraNoteHeight={extraNoteHeight} pendingPrintUri={pendingPrintUri}
      overviewOpen={overviewOpen} onOverviewChange={onOverviewChange} focusSceneId={focusedKey} onActiveSceneChange={trackActiveScene}
      onOpenBag={onOpenBag} character={character} sceneLibrary={character.scenes} detailOpen={!!selected}
      hideCharacterHeading={hideCharacterHeading} diaryTitle={diary.title} onSelectCharacter={onSelectCharacter}
      items={boardItems}
      ink={ink} muted={muted} isDark={isDark} choices={boardChoices}
      onOpen={open}
      onEditCard={(id, text) => patch(id, text)}
      onRemove={removeScene}
      onRemoveMany={removeScenes}
      onAddPhoto={onOpenCameraAlbum}
      onAdd={addOrResume} />
    {pickerVisible ? <ComicScenePicker targetDiaryId={diary.id} embedded={!pickingSingle} library={(additionCharacter ?? character).scenes} scenes={scenes} onChange={update} selectionPurpose={pickingSingle ? 'add' : undefined} onSelectScene={pickingSingle ? image => {
      update([...scenes, { ...newComicScene(''), image }]);
      setPickingSingle(false); onAdditionComplete(); showPicker(false);
    } : undefined} onClose={() => { setPickingSingle(false); onAdditionComplete(); showPicker(false); }} /> : null}
    {additionImages ? <Modal visible animationType="fade" onRequestClose={() => setAdditionImages(null)}><HeroGeneratedArtworkPicker images={additionImages} onChooseScene={image => { update([...scenes, { ...newComicScene(''), image }]); setAdditionImages(null); showPicker(false); }} ink={ink} paper={isDark ? '#262B28' : '#F7F6F4'} onClose={() => setAdditionImages(null)} onChoose={image => {
      update([...scenes, { ...newComicScene(''), image: image.sceneId ?? character.scenes[0].id, artworkUri: image.uri }]);
      setAdditionImages(null); showPicker(false);
    }} /></Modal> : null}
    {selected && selectedKey ? <HeroImageActions
      key={`detail-editor:${selected.id}`}
      initialDraft={selected.polaroidSettings}
      onSaveDraft={draft => uploadEditedPhoto(selectedKey, draft)}
      onDelete={() => removeScene(selectedKey)}
      editorOnly
      onEditorClose={onCloseWriting}
      onSaveText={text => patch(selectedKey, text)}
      uri={selected.originalArtworkUri ?? selected.artworkUri}
      source={selectedArtwork?.source}
      title={selected.title}
      memo={selected.memo}
      paper={selected.paper}
      pen={selected.pen}
      fontId={selected.fontId}
      exportDate={comicDiaryDate(diary) ?? date}
    /> : null}
  </View>;
}
