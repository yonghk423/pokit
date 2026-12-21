import { launchImageLibraryAsync } from 'expo-image-picker';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import * as heroAiClient from '../lib/heroAiClient';
import * as originalPhotoLibrary from '../lib/heroOriginalPhoto';
import { ComicSceneDeck } from './HeroSceneDeck';
import { HeroImageActions } from './HeroImageActions';
import { DayPlanTabFocusContext } from '../model/dayPlanTabFocus';
import { readHeroCharacterOrder } from '../lib/heroCharacterOrder';
import { HeroInlineComposer } from './HeroInlineComposer';
import { COMIC_DIARY_HOME_DATE_KEY, COMIC_DIARY_HOME_SELECTION_KEY } from '../lib/heroDiaryHome';
import { Image, PanResponder, StyleSheet, type PanResponderCallbacks } from 'react-native';
import { ComicDiaryLibrary } from './HeroDiaryLibrary';
import { COMIC_DIARY_STORAGE_KEY, type ComicDiaryLibrary as DiaryState } from '../lib/heroDiaryStorage';
import { clearComicNavigation, saveComicNavigation } from '../lib/heroNavigation';
import { HeroCharacterPickerOverlay } from './HeroCharacterPickerOverlay';
import { COMIC_CHARACTERS } from '../lib/heroCharacters';
import { COMIC_SCENES } from '../lib/heroSceneImages';
import { AppAlert as Alert } from '@shared/lib/app-alert';
import { createRef, useRef, useState } from 'react';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { IndependentComicPlanner, type ComicDiaryHandle } from './IndependentHeroPlanner';
import { ComicDayBoard } from './HeroDayBoard';
import { ThemedTextInput } from '@shared/ui/themed-text-input';
import { newComicScene, saveComicDay } from '../lib/heroDayStorage';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { FIRST_INSTALL_GUIDES_KEY } from '@shared/lib/storage/firstInstallGuides';
import { finishDiaryWritingGuideStep, initializeDiaryWritingGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { initialServiceProgress, resetServiceTutorialSession, useServiceTutorial } from '../../welcome-intro/model/serviceTutorial';
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {}, LOG_LEVEL: {} }));
jest.mock('react-native-purchases-ui', () => ({ __esModule: true, default: {} }));
jest.mock('./HeroPolaroidEditor', () => ({ HeroPolaroidEditor: jest.requireActual('react-native').View }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' } }));
jest.mock('../lib/heroPremiumPack', () => ({
  PREMIUM_CHARACTER_ID: 'protagonist-7',
  premiumSceneTitle: () => '햇살 아래 버스 정류장',
  loadPremiumPack: jest.fn(async () => []),
}));
let mockPro = false;
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => mockPro,
  selectCanTestProStoreItems: () => mockPro,
  useSubscriptionStore: Object.assign((selector: (state: object) => unknown) => selector({}), { getState: () => ({}) }),
}));
jest.mock('../../settings/ui/ProPreviewPage', () => ({ ProPreviewPage: () => null }));
jest.mock('@shared/ui/native-hhmm-wheel-picker', () => ({ NativeHhmmWheelPicker: jest.requireActual('react-native').View }));
jest.mock('@shared/ui/app-modal', () => ({ AppModal: jest.requireActual('react-native').Modal }));
jest.mock('@shared/ui/completion-radio-button', () => ({ CompletionRadioButton: jest.requireActual('react-native').Pressable }));
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./HeroCalendarNote', () => ({ HeroCalendarNote: () => null }));
jest.mock('./HeroCalendarWidgetSync', () => ({ HeroCalendarWidgetSync: () => null }));
jest.mock('../model/heroCanvasEvents', () => ({ useCanvasEventDates: () => [] }));
jest.mock('react-native-gesture-handler', () => {
  const chain = () => {
    const gesture: Record<string, unknown> = {};
    for (const name of ['manualActivation', 'shouldCancelWhenOutside', 'onTouchesDown', 'maxPointers', 'minDistance', 'blocksExternalGesture', 'onUpdate', 'onFinalize', 'enabled', 'activeOffsetY', 'failOffsetX', 'activeOffsetX', 'failOffsetY', 'onEnd', 'onBegin', 'onStart', 'minDuration', 'maxDistance', 'activateAfterLongPress', 'runOnJS']) gesture[name] = (value: unknown) => { gesture[`${name}Value`] = value; return gesture; };
    return gesture;
  };
  return { ScrollView: jest.requireActual('react-native').ScrollView, GestureDetector: ({ children }: { children: unknown }) => children, Gesture: { Rotation: chain, Race: (...gestures: unknown[]) => ({ gestures }), Pan: chain, LongPress: chain, Native: chain, Simultaneous: (...gestures: unknown[]) => ({ gestures }) } };
});
jest.mock('react-native-reanimated', () => {
  const fade = { duration: () => fade, delay: () => fade, withInitialValues: () => fade, reduceMotion: () => fade, easing: () => fade };
  const native = jest.requireActual('react-native');
  return { __esModule: true, default: { View: native.View, FlatList: native.FlatList, ScrollView: native.ScrollView }, Easing: native.Easing,
    useSharedValue: (value: number) => jest.requireActual('react').useRef({ value }).current,
    useAnimatedStyle: (factory: () => unknown) => factory(),
    withTiming: (value: number) => value,
    withRepeat: (value: number) => value,
    interpolate: (value: number, input: number[], output: number[]) => {
      const index = Math.max(0, Math.min(input.length - 2, input.findIndex((stop, i) => i > 0 && value <= stop) - 1));
      return output[index] + (value - input[index]) / (input[index + 1] - input[index]) * (output[index + 1] - output[index]);
    },
    LinearTransition: fade, FadeOutUp: fade, FadeInDown: fade, FadeIn: fade, FadeOut: fade, ReduceMotion: { System: 'system' }, runOnJS: (fn: (...args: unknown[]) => unknown) => fn };
});
jest.mock('../model/useHeroLoopingRail', () => ({ useHeroLoopingRail: (span: number) => ({
  ref: jest.requireActual('react').useRef(null), onScroll: jest.fn(), onTouchStart: jest.fn(), onTouchEnd: jest.fn(), initialOffset: { x: span, y: 0 }, autoPlaying: false,
}) }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/themed-text-input', () => ({ ThemedTextInput: jest.requireActual('react-native').TextInput }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
function loadComicDay(_date: string) {
  const library = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY);
  return library?.diaries.find(diary => diary.id === library.activeId)?.scenes ?? [];
}
beforeEach(() => {
  jest.mocked(launchImageLibraryAsync).mockReset();
  jest.spyOn(Image, 'getSize').mockImplementation((_uri: unknown, success: unknown) => {
    if (typeof success === 'function') success(320, 240);
    return Promise.resolve({ width: 320, height: 240 });
  });
  localStorageClient.removeItem('pokit:hero-card-layout:v1');
  localStorageClient.setJson(COMIC_DIARY_HOME_DATE_KEY, '2026-10-21');
  localStorageClient.removeItem(COMIC_DIARY_STORAGE_KEY);
  localStorageClient.removeItem('pokit:service-tutorial-v2');
  clearComicNavigation();
  resetServiceTutorialSession();
  useServiceTutorial.setState(initialServiceProgress);
});
afterEach(() => {
  jest.restoreAllMocks();
  mockPro = false;
  localStorageClient.removeItem('pokit:hero-info-hint:character:v1');
  localStorageClient.removeItem('pokit:photo-add-guide:v1');
  localStorageClient.removeItem(FIRST_INSTALL_GUIDES_KEY);
  localStorageClient.removeItem('pokit:agenda-guide:v1');
  localStorageClient.removeItem('pokit:diary-writing-guide:v1');
  localStorageClient.removeItem(COMIC_DIARY_HOME_DATE_KEY);
  localStorageClient.removeItem(COMIC_DIARY_HOME_SELECTION_KEY);
  localStorageClient.removeItem(COMIC_DIARY_STORAGE_KEY);
  localStorageClient.removeItem('pokit:comic-character-name:protagonist-1');
  localStorageClient.removeItem('pokit:service-tutorial-v2');
  clearComicNavigation();
  localStorageClient.removeItem('pokit:comic-day:2026-10-21');
  resetServiceTutorialSession();
  useServiceTutorial.setState(initialServiceProgress);
});

async function pickPhoto(tree: ReactTestRenderer, uri: string | null, open = () => tree.root.findByType(ComicDayBoard).props.onAdd()) {
  jest.mocked(launchImageLibraryAsync).mockResolvedValueOnce(uri
    ? { canceled: false, assets: [{ uri, width: 320, height: 240 }] }
    : { canceled: true, assets: null });
  act(open);
  await act(async () => { tree.root.findByProps({ testID: 'hero-camera-import-host' }).props.onShow(); });
}

it('leaves existing scenes alone until a photo is selected and explicitly saved', async () => {
  saveComicDay('2026-10-21', [newComicScene('Keep existing')]);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  try {
    const original = loadComicDay('2026-10-21');
    await pickPhoto(tree, null);
    expect(loadComicDay('2026-10-21')).toEqual(original);
    expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
    await pickPhoto(tree, 'file:///selected.jpg');
    expect(loadComicDay('2026-10-21')).toEqual(original);
    const uri = 'file:///Documents/hero-photos/photo-selected.jpg';
    await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'Selected', memo: '' }, uri));
    expect(loadComicDay('2026-10-21')).toEqual([...original, expect.objectContaining({ title: 'Selected', artworkUri: uri })]);
  } finally { act(() => tree.unmount()); }
});

it('has no protagonist rename action or name editor', () => {
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-30" ink="#222" muted="#888" isDark={false} />); });
  expect(ref.current).not.toHaveProperty('renameCharacter');
  act(() => ref.current!.openSceneEntry());
  expect(tree.root.findAllByProps({ testID: 'comic-character-name' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-personal-name' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('confirms bulk diary deletion once, preserves other diaries and persists the active replacement', () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const diaries = ['one', 'two', 'keep'].map(id => ({ id, title: id, characterId: COMIC_CHARACTERS[0].id, scenes: [newComicScene(id)], createdAt: new Date(2026, 9, 29, 8).getTime(), updatedAt: 1 }));
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries, activeId: 'one', migratedLegacyKeys: [] });
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-29" ink="#222" muted="#888" isDark={false} />); });
    act(() => ref.current!.openLibrary());
    act(() => tree.root.findByType(ComicDiaryLibrary).props.onDeleteMany(['one', 'two']));
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][1]).toBe('comicDiary.deleteManyMessage');
    expect(localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)?.diaries).toHaveLength(3);
    act(() => alert.mock.calls[0][2]!.find(button => button.style === 'cancel')!.onPress?.());
    expect(localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)?.diaries).toHaveLength(3);
    act(() => tree.root.findByType(ComicDiaryLibrary).props.onDeleteMany(['one', 'two']));
    act(() => alert.mock.calls[1][2]!.find(button => button.style === 'destructive')!.onPress!());
    expect(localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)).toMatchObject({ diaries: [diaries[2]], activeId: 'keep' });
    act(() => { tree.unmount(); tree = create(<IndependentComicPlanner ref={ref} date="2026-10-29" ink="#222" muted="#888" isDark={false} />); });
    act(() => ref.current!.openLibrary());
    expect(tree.root.findByType(ComicDiaryLibrary).props.diaries).toEqual([diaries[2]]);
    act(() => tree.root.findByType(ComicDiaryLibrary).props.onDeleteMany(['keep']));
    act(() => alert.mock.calls[2][2]!.find(button => button.style === 'destructive')!.onPress!());
    expect(localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)).toMatchObject({ diaries: [], activeId: null });
    act(() => tree.unmount());
  } finally { alert.mockRestore(); }
});

it('preserves the memo of a legacy character card when a photo is added', async () => {
  const scene = newComicScene('My story');
  const diary = { id: 'legacy', title: 'Diary', date: '2026-10-30', characterId: 'protagonist-6', scenes: [scene], createdAt: 1, updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date={diary.date} ink="#222" muted="#888" isDark={false} />); });
  try {
    act(() => tree.root.findByType(ComicDayBoard).props.onEditCard(scene.id, { title: '내 기록', memo: '보존할 내용' }));
    await pickPhoto(tree, 'file:///photo.jpg');
    const uri = 'file:///Documents/hero-photos/photo-next.jpg';
    await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'Added', memo: '' }, uri));
    expect(loadComicDay(diary.date)).toEqual([
      expect.objectContaining({ id: scene.id, memo: '보존할 내용', title: '내 기록' }),
      expect.objectContaining({ title: 'Added', artworkUri: uri }),
    ]);
  } finally { act(() => tree.unmount()); }
});

it('refreshes the saved title and memo when returning from the Library tab without opening the character menu', () => {
  const day = '2026-10-21';
  saveComicDay(day, [newComicScene('First')]);
  const header = jest.fn();
  const render = (focus: boolean) => <DayPlanTabFocusContext.Provider value={focus}>
    <IndependentComicPlanner onHeaderCharacterListChange={header} date={day} ink="#222" muted="#888" isDark={false} />
  </DayPlanTabFocusContext.Provider>;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render(true)); });
  try {
    act(() => tree.update(render(false)));
    const saved = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
    saved.diaries[0].title = 'Renamed';
    saved.diaries[0].scenes[0].memo = 'Edited in Library';
    localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, saved);
    act(() => tree.update(render(true)));
    const board = tree.root.findByType(ComicDayBoard).props;
    expect(board.diaryTitle).toBe('Renamed');
    expect(board.items[0].memo).toBe('Edited in Library');
    expect(header).toHaveBeenLastCalledWith(null);
  } finally { act(() => tree.unmount()); }
});

it.each([true, false])('starts the new day empty even when yesterday has an unfinished tutorial (active=%s)', active => {
  const yesterday = { id: 'yesterday-tutorial', title: 'Yesterday', characterId: COMIC_CHARACTERS[0].id, scenes: [newComicScene('Keep yesterday')], createdAt: new Date(2026, 9, 29, 20).getTime(), updatedAt: 0 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [yesterday], activeId: yesterday.id, migratedLegacyKeys: [] });
  localStorageClient.setJson(COMIC_DIARY_HOME_DATE_KEY, '2026-10-29');
  const progress = { ...initialServiceProgress, active, mode: 'comic' as const, step: 'comicOpen' as const, runId: 'unfinished-yesterday', diaryKey: yesterday.id, sceneKey: yesterday.scenes[0].id };
  localStorageClient.setJson('pokit:service-tutorial-v2', progress);
  useServiceTutorial.setState(progress);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-30" ink="#222" muted="#888" isDark={false} />); });
  expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([]);
  act(() => ref.current!.openLibrary());
  expect(tree.root.findByType(ComicDiaryLibrary).props.diaries).toEqual([yesterday]);
  act(() => tree.root.findByType(ComicDiaryLibrary).props.onOpen(yesterday.id));
  expect(tree.root.findByType(ComicDayBoard).props.items[0].key).toBe(yesterday.scenes[0].id);
  act(() => tree.unmount());
});

it('returns to the empty home when its date changes without unmounting the parent', () => {
  saveComicDay('2026-10-21', [newComicScene('Yesterday')]);
  let tree!: ReactTestRenderer;
  const render = (date: string) => <IndependentComicPlanner date={date} ink="#222" muted="#888" isDark={false} />;
  act(() => { tree = create(render('2026-10-21')); });
  expect(tree.root.findByType(ComicDayBoard).props.items).toHaveLength(1);
  act(() => tree.update(render('2026-10-22')));
  expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([]);
  act(() => tree.unmount());
});

it('Today exits past history and returns to today without automatically opening the library', () => {
  const entries = [
    { id: 'yesterday', createdAt: new Date(2026, 9, 29, 20).getTime() },
    { id: 'morning', createdAt: new Date(2026, 9, 30, 8).getTime() },
    { id: 'evening', createdAt: new Date(2026, 9, 30, 18).getTime() },
  ].map(entry => ({ ...entry, title: entry.id, characterId: COMIC_CHARACTERS[0].id, scenes: [newComicScene(entry.id)], updatedAt: 0 }));
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: entries, activeId: 'yesterday', migratedLegacyKeys: [] });
  const onDateChange = jest.fn();
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner onDateChange={onDateChange} ref={ref} date="2026-10-30" ink="#222" muted="#888" isDark={false} />); });
  act(() => ref.current!.openLibrary());
  act(() => tree.root.findByType(ComicDiaryLibrary).props.onOpen('yesterday'));
  expect(tree.root.findByType(ComicDayBoard).props.diaryTitle).toBe('yesterday');
  expect(onDateChange).toHaveBeenLastCalledWith('2026-10-29');
  act(() => ref.current!.openToday());
  expect(tree.root.findAllByType(ComicDiaryLibrary)).toHaveLength(0);
  expect(tree.root.findByType(ComicDayBoard).props.diaryTitle).toBe('evening');
  expect(onDateChange).toHaveBeenLastCalledWith('2026-10-30');
  act(() => ref.current!.openLibrary());
  expect(tree.root.findByType(ComicDiaryLibrary).props.diaries).toHaveLength(3);
  act(() => tree.unmount());
});

it('adds an imported photo to the explicitly opened month and restores today without mixing records', async () => {
  const today = '2026-11-01';
  const past = '2026-10-31';
  const diaries = [today, past].map(date => ({
    id: date, date, title: date, characterId: COMIC_CHARACTERS[0].id,
    scenes: [newComicScene(date)], createdAt: 1, updatedAt: 1,
  }));
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries, activeId: today, migratedLegacyKeys: [] });
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<IndependentComicPlanner ref={ref} date={today} showMonthPhotos overviewOpen ink="#222" muted="#888" isDark={false} />);
  });
  try {
    const board = () => tree.root.findByType(ComicDayBoard).props;
    act(() => ref.current!.openLibrary());
    act(() => tree.root.findByType(ComicDiaryLibrary).props.onOpen(past));
    expect(board().items).toEqual([expect.objectContaining({ exportDate: past, label: past })]);
    await pickPhoto(tree, 'file:///october.jpg');
    const uri = 'file:///Documents/hero-photos/photo-october.jpg';
    await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'October', memo: '' }, uri));
    expect(board().items).toHaveLength(2);
    expect(board().items[1]).toMatchObject({ exportDate: past, artworkUri: uri });
    act(() => ref.current!.openToday());
    expect(board().items).toEqual([expect.objectContaining({ exportDate: today, label: today })]);
    const saved = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
    expect(saved.diaries).toHaveLength(2);
    expect(saved.diaries.find(item => item.id === today)?.scenes).toEqual(diaries[0].scenes);
    expect(saved.diaries.find(item => item.id === past)?.scenes[1].artworkUri).toBe(uri);
  } finally { act(() => tree.unmount()); }
});

it('Today shows the empty home without a library popup when only past records exist', () => {
  saveComicDay('2026-10-21', [newComicScene('Keep history')]);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-30" ink="#222" muted="#888" isDark={false} />); });
  act(() => ref.current!.openToday());
  expect(tree.root.findAllByType(ComicDiaryLibrary)).toHaveLength(0);
  expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([]);
  act(() => ref.current!.openLibrary());
  expect(tree.root.findByType(ComicDiaryLibrary).props.diaries).toHaveLength(1);
  act(() => tree.unmount());
});

it.each(['hero-duvet-camera', 'hero-empty-photo-print'])('creates only one diary on a double tap of %s and restores it after remount', async button => {
  let tree!: ReactTestRenderer;
  const render = () => <IndependentComicPlanner date="2026-10-30" ink="#222" muted="#888" isDark={false} />;
  await act(async () => { tree = create(render()); });
  try {
    const press = tree.root.findByProps({ testID: button }).props.onPress;
    await pickPhoto(tree, 'file:///selected.jpg', () => { press(); press(); });
    expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)?.diaries).toEqual([]);
    const uri = 'file:///Documents/hero-photos/photo-first.jpg';
    await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'First', memo: '' }, uri));
    const stored = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
    expect(stored.diaries).toHaveLength(1);
    expect(stored.diaries[0].scenes).toHaveLength(1);
    const sceneId = stored.diaries[0].scenes[0].id;
    act(() => tree.root.findByType(ComicDayBoard).props.onEditCard(sceneId, { title: '오늘의 기록', memo: '메모 유지' }));
    await act(async () => { tree.unmount(); tree = create(render()); });
    expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([
      expect.objectContaining({ key: sceneId, label: '오늘의 기록', memo: '메모 유지', artworkUri: uri }),
    ]);
  } finally { act(() => tree.unmount()); }
});

it('keeps source cards unchanged and saves generated writing only on a new focused card', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const first = { ...newComicScene(''), memo: '', todos: [{ id: 'keep-task', text: 'Existing task', completed: false }] };
  const second = newComicScene('Second');
  const diary = { id: 'inline-diary', title: 'Diary', characterId: COMIC_CHARACTERS[0].id, scenes: [first, second], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', diary.id);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  act(() => tree.root.findByType(ComicDayBoard).props.onActiveSceneChange(first.id));
  await act(async () => ref.current!.openPhotoEntry());
  const flow = tree.root.findByType(HeroInlineComposer);
  expect(flow.props.targetSceneId).toBe(first.id);
  await act(async () => flow.props.onApply({ title: 'New', memo: 'A new story', paper: '#F5E8CF', pen: '#222' }, 'file:///inline-result.png', 'hero-test'));
  const scenes = loadComicDay('2026-10-21');
  expect(scenes).toHaveLength(3);
  expect(scenes[0]).toEqual(first);
  expect(scenes[1]).toEqual(second);
  expect(scenes[2]).toMatchObject({ title: 'New', memo: 'A new story', artworkUri: 'file:///inline-result.png', todos: [] });
  expect(scenes[2].id).not.toBe(first.id);
  expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
  expect(tree.root.findByType(ComicDayBoard).props.items).toHaveLength(3);
  expect(tree.root.findByType(ComicDayBoard).props.focusSceneId).toBe(scenes[2].id);
  act(() => tree.unmount());
});

it('keeps generated variations with identical writing as separate cards and applies retries only once', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const original = { ...newComicScene('Same title'), memo: 'Same story', artworkUri: 'file:///hero-original-0.png', todos: [{ id: 'original-task', text: 'Keep task', completed: false }] };
  const diary = { id: 'variations-diary', title: 'Diary', characterId: COMIC_CHARACTERS[0].id, scenes: [original], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', diary.id);
  const ref = createRef<ComicDiaryHandle>();
  const render = () => <IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />;
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(render()); });
  for (const index of [1, 2]) {
    await act(async () => ref.current!.openPhotoEntry());
    const apply = tree.root.findByType(HeroInlineComposer).props.onApply;
    const uri = `file:///hero-variation-${index}-0.png`;
    await act(async () => apply({ title: 'Same title', memo: 'Same story' }, uri, `hero-variation-${index}`));
    await act(async () => apply({ title: 'Same title', memo: 'Same story' }, uri, `hero-variation-${index}`));
  }
  const scenes = loadComicDay('2026-10-21');
  expect(scenes).toHaveLength(3);
  expect(scenes[0]).toEqual(original);
  expect(new Set(scenes.map(scene => scene.id)).size).toBe(3);
  expect(scenes.map(scene => scene.artworkUri)).toEqual(['file:///hero-original-0.png', 'file:///hero-variation-1-0.png', 'file:///hero-variation-2-0.png']);
  expect(scenes[1].todos).toEqual([]);
  act(() => tree.unmount());
  await act(async () => { tree = create(render()); });
  expect(tree.root.findByType(ComicDayBoard).props.items).toHaveLength(3);
  act(() => tree.unmount());
});

it('remaps a saved retired scene id to a kept scene when opening diary detail', async () => {
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const remappedImage = 'p3-46-cook-ramen' as const;
  const card = { ...newComicScene('Saved night market'), image: remappedImage };
  // Persist the retired id the way older installs stored it; load path remaps via canonicalComicSceneId.
  const diary = {
    id: 'retired-scene-diary', title: 'Diary', characterId: 'protagonist-3',
    scenes: [{ ...card, image: 'p3-10-night-food-stall' }],
    createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1,
  };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation('protagonist-3', 'board', diary.id);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  act(() => tree.root.findByType(ComicDayBoard).props.onOpen(card.id));
  const artwork = tree.root.findByType(HeroImageActions);
  expect(artwork.props.source).toBe(COMIC_SCENES.find(scene => scene.id === remappedImage)!.source);
  expect(loadComicDay('2026-10-21')[0]).toMatchObject({ id: card.id, image: remappedImage });
  act(() => tree.unmount());
});

it('saves the edited print separately without overwriting the source writing, tasks or other cards', async () => {
  const target = { ...newComicScene('Keep title'), artworkUri: 'file:///generated.png', memo: 'Keep memo',
    todos: [{ id: 'keep-task', text: 'Keep task', completed: false }] };
  const other = newComicScene('Other');
  saveComicDay('2026-10-21', [target, other]);
  const copy = 'file:///Documents/hero-photos/photo-edited.jpg';
  const save = jest.spyOn(originalPhotoLibrary, 'saveHeroOriginalPhoto').mockResolvedValue(copy);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  try {
    const open = () => act(() => tree.root.findByType(ComicDayBoard).props.onOpen(target.id));
    open();
    act(() => tree.root.findByType(HeroImageActions).props.onEditorClose());
    const originals = loadComicDay('2026-10-21');
    expect(originals).toEqual([target, other]);
    open();
    await act(async () => tree.root.findByType(HeroImageActions).props.onSaveDraft({ title: 'Copy', memo: 'New note', photoFit: 'contain' }));
    expect(save).toHaveBeenCalledWith(target.artworkUri);
    expect(loadComicDay('2026-10-21')).toEqual([...originals, expect.objectContaining({
      title: 'Copy', memo: 'New note', artworkUri: copy, originalArtworkUri: target.artworkUri,
    })]);
    expect(tree.root.findAllByType(HeroImageActions)).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('starts new AI entries empty instead of copying the viewed card or a previously closed entry', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const card = { ...newComicScene('Previous Halloween title'), memo: 'Previous card story', artworkUri: 'file:///old-card.png' };
  const diary = { id: 'empty-composer-diary', title: 'Diary', characterId: COMIC_CHARACTERS[0].id, scenes: [card], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', diary.id);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  await act(async () => ref.current!.openPhotoEntry());
  const title = () => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0];
  const story = () => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0];
  expect(title().props.value).toBe('');
  expect(story().props.value).toBe('');
  act(() => title().props.onChangeText('Closed draft title'));
  act(() => story().props.onChangeText('Closed draft story'));
  act(() => tree.root.findByType(HeroInlineComposer).props.onClose());
  await act(async () => ref.current!.openPhotoEntry());
  expect(title().props.value).toBe('');
  expect(story().props.value).toBe('');
  expect(loadComicDay('2026-10-21')).toEqual([card]);
  act(() => tree.unmount());
});

it('starts AI generation empty after leaving a photo draft without saving', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  await pickPhoto(tree, 'file:///draft.jpg');
  expect(tree.root.findByType(HeroInlineComposer).props.initialMode).toBe('original');
  act(() => tree.root.findByType(HeroInlineComposer).props.onClose());
  expect(loadComicDay('2026-10-21')).toEqual([]);
  await act(async () => ref.current!.openPhotoEntry());
  expect(tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.value).toBe('');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('');
  act(() => tree.unmount());
});

it('retains the AI mode, title and writing when switching header entries', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  const ref = createRef<ComicDiaryHandle>();
  const onPhotoEntryChange = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} onPhotoEntryChange={onPhotoEntryChange} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  await act(async () => ref.current!.openPhotoEntry());
  expect(onPhotoEntryChange).toHaveBeenLastCalledWith(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-mode-photo' })[0].props.onPress());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.onChangeText('Keep title'));
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('Keep story'));
  act(() => ref.current!.openSceneEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(false);
  expect(tree.root.findAllByProps({ testID: 'hero-header-character-list' })[0].props.pointerEvents).toBe('none');
  act(() => ref.current!.openSceneEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(false);
  expect(onPhotoEntryChange).toHaveBeenLastCalledWith(false);
  await act(async () => ref.current!.openPhotoEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(true);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-mode-photo' })[0].props.accessibilityState.selected).toBe(true);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.value).toBe('Keep title');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('Keep story');
  act(() => tree.root.findByType(HeroInlineComposer).props.onClose());
  expect(onPhotoEntryChange).toHaveBeenLastCalledWith(false);
  act(() => tree.unmount());
});

it('reorders a long-pressed character without selecting it and restores order after reopening', () => {
  let handlers!: PanResponderCallbacks;
  const original = PanResponder.create;
  const spy = jest.spyOn(PanResponder, 'create').mockImplementation(config => { handlers = config; return original(config); });
  const onSelect = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCharacterPickerOverlay isDark={false} onSelect={onSelect} onClose={jest.fn()} />); });
  const first = tree.root.findAllByProps({ testID: 'hero-character-picker-protagonist-1' })[0];
  const { width, height } = first.props.style;
  const preview = () => tree.root.findAllByProps({ testID: 'hero-picker-preview-frame-protagonist-1' })[0];
  const previewSize = { ...preview().props.style };
  const source = tree.root.findAllByProps({ testID: 'hero-picker-image-protagonist-1' })[0].props.source;
  const position = () => tree.root.findAllByProps({ testID: 'hero-picker-position-protagonist-1' })[0].props.style;
  const expectOriginalSize = () => {
    expect(tree.root.findAllByProps({ testID: 'hero-character-picker-protagonist-1' })[0].props.style).toMatchObject({ width, height });
    expect(position()).toMatchObject({ width, height, flexShrink: 0 });
    expect(position().transform.map((value: object) => Object.keys(value))).toEqual([['translateX']]);
    expect(preview().props.style).toEqual(previewSize);
    expect(tree.root.findAllByProps({ testID: 'hero-picker-image-protagonist-1' })[0].props.source).toBe(source);
  };
  act(() => first.props.onLongPress({ nativeEvent: { pageX: 100 } }));
  act(() => { handlers.onPanResponderGrant?.({} as never, {} as never); });
  act(() => { handlers.onPanResponderMove?.({} as never, { moveX: 100 + (first.props.style.width + 10) * 2 } as never); });
  expectOriginalSize();
  act(() => { handlers.onPanResponderRelease?.({} as never, {} as never); });
  expectOriginalSize();
  expect(position().transform[0].translateX.__getValue()).toBe(0);
  act(() => first.props.onPress());
  expect(onSelect).not.toHaveBeenCalled();
  expect(readHeroCharacterOrder().slice(0, 3)).toEqual(['protagonist-2', 'protagonist-3', 'protagonist-1']);
  for (const cancel of [true, false]) {
    const card = tree.root.findAllByProps({ testID: 'hero-character-picker-protagonist-1' })[0];
    act(() => card.props.onLongPress({ nativeEvent: { pageX: 100 } }));
    act(() => handlers.onPanResponderGrant?.({} as never, {} as never));
    act(() => handlers.onPanResponderMove?.({} as never, { moveX: cancel ? 100 - width - 10 : 100 } as never));
    expectOriginalSize();
    act(() => (cancel ? handlers.onPanResponderTerminate : handlers.onPanResponderRelease)?.({} as never, {} as never));
    expectOriginalSize();
    expect(position().transform[0].translateX.__getValue()).toBe(0);
  }
  act(() => tree.unmount());
  act(() => { tree = create(<HeroCharacterPickerOverlay isDark={false} onSelect={onSelect} onClose={jest.fn()} />); });
  const scroll = tree.root.findAllByProps({ testID: 'hero-character-picker-scroll' })[0];
  const cards = scroll.props.children.flat();
  expect(cards[0].key).toBe('protagonist-2');
  expect(cards.some((card: { props?: { testID?: string } }) => card.props?.testID === 'hero-character-picker-upcoming')).toBe(false);
  act(() => tree.unmount());
  spy.mockRestore();
});

it.each(['protagonist-1', 'protagonist-6'])('reuses the existing zero-card diary for %s when adding a photo', async characterId => {
  const empty = { id: 'existing-empty-today', title: '내가 지은 제목', characterId, characterName: '기존 이름', scenes: [], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 0 };
  const history = { ...empty, id: 'history-to-keep', createdAt: new Date(2026, 9, 20, 8).getTime(), scenes: [newComicScene('이전 기록')] };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [empty, history], activeId: empty.id, migratedLegacyKeys: [] });
  saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', empty.id);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  await pickPhoto(tree, 'file:///photo.jpg');
  const uri = 'file:///Documents/hero-photos/photo-new.jpg';
  await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'First photo', memo: '' }, uri));
  const stored = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
  expect(stored.diaries).toHaveLength(2);
  const diary = stored.diaries.find(item => item.id === empty.id)!;
  expect(diary).toMatchObject({ id: empty.id, title: empty.title, createdAt: empty.createdAt, characterId });
  expect(diary.scenes).toHaveLength(1);
  expect(stored.diaries.find(item => item.id === history.id)).toEqual(history);
  expect(tree.root.findAllByProps({ testID: 'hero-empty-today-chooser' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('keeps the first-photo hint independent of the character tutorial on a fresh install', async () => {
  await clearPokitLocalStorage();
  initializeDiaryWritingGuide();
  localStorageClient.setItemRaw('pokit:hero-info-hint:character:v1', 'done');
  finishDiaryWritingGuideStep('clip');
  finishDiaryWritingGuideStep('dice');
  let tree!: ReactTestRenderer;
  const render = () => <IndependentComicPlanner date="2026-10-30" ink="#222" muted="#888" isDark={false} />;
  await act(async () => { tree = create(render()); });
  expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'hero-empty-first-use-hint-close' })).toHaveLength(0);
  act(() => tree.unmount());
  await act(async () => { tree = create(render()); });
  expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});
it('does not offer a photo tutorial to an upgraded user even after rolling the dice', async () => {
  localStorageClient.setItemRaw('pokit:diary-writing-guide:v1', 'done');
  saveComicDay('2026-10-21', [newComicScene('이전 기록')]);
  initializeDiaryWritingGuide();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-30" ink="#222" muted="#888" isDark={false} />); });
  expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' })).toHaveLength(0);
  act(() => { finishDiaryWritingGuideStep('dice'); });
  expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('updates and reloads only the selected card font from the scene detail', () => {
  const target = { ...newComicScene('First'), memo: 'Keep memo' };
  const other = { ...newComicScene('Second'), fontId: 'hiMelody' as const };
  saveComicDay('2026-10-21', [target, other]);
  let tree!: ReactTestRenderer;
  const render = () => <IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />;
  act(() => { tree = create(render()); });
  act(() => tree.root.findByType(ComicDayBoard).props.onOpen(target.id));
  const editor = tree.root.findByType(HeroImageActions);
  expect(editor.props.title).toBe(target.title);
  act(() => editor.props.onSaveText({ title: target.title, memo: target.memo, fontId: 'cafe24Syongsyong' }));
  const items = tree.root.findByType(ComicDayBoard).props.items;
  expect(items.find((item: { key: string }) => item.key === target.id).fontId).toBe('cafe24Syongsyong');
  expect(items.find((item: { key: string }) => item.key === other.id).fontId).toBe('hiMelody');
  act(() => tree.unmount());
  act(() => { tree = create(render()); });
  const restored = tree.root.findByType(ComicDayBoard).props.items;
  expect(restored.find((item: { key: string }) => item.key === target.id)).toMatchObject({ fontId: 'cafe24Syongsyong', memo: 'Keep memo' });
  expect(restored.find((item: { key: string }) => item.key === other.id).fontId).toBe('hiMelody');
  act(() => tree.unmount());
});

it.each([1, 2])('keeps all %s existing photos when cancelling or adding a selection from the native album', async count => {
  const scenes = Array.from({ length: count }, (_, i) => ({
    ...newComicScene('Saved ' + i), artworkUri: 'file:///Documents/hero-photos/photo-' + i + '-saved.jpg',
  }));
  const diary = { id: 'photos', title: '내 사진', characterId: COMIC_CHARACTERS[0].id,
    artworkCollection: 'original', createdAt: new Date(2026, 9, 21, 12).getTime(), updatedAt: 1, scenes };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, migratedLegacyKeys: [], activeId: diary.id, diaries: [diary] });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  try {
    await pickPhoto(tree, null);
    expect(loadComicDay('2026-10-21')).toEqual(scenes);
    await pickPhoto(tree, 'file:///selected.jpg');
    expect(tree.root.findByType(HeroInlineComposer).props.initialOriginalPhoto.uri).toBe('file:///selected.jpg');
    expect(loadComicDay('2026-10-21')).toEqual(scenes);
    const uri = 'file:///Documents/hero-photos/photo-extra.jpg';
    await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'Extra', memo: '' }, uri));
    expect(loadComicDay('2026-10-21')).toEqual([...scenes, expect.objectContaining({ artworkUri: uri })]);
  } finally { act(() => tree.unmount()); }
});

it('returns from the camera to the diary without opening the photo upload form', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  await act(async () => ref.current!.openPhotoEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(true);
  act(() => ref.current!.openSceneEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(false);
  act(() => ref.current!.openSceneEntry());
  expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(false);
  act(() => tree.unmount());
});

it('does not check for pending photo AI jobs or reopen the old camera when disabled', async () => {
  const pending = jest.spyOn(heroAiClient, 'getPendingHeroAiJob').mockResolvedValue(null);
  const ref = createRef<ComicDiaryHandle>();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  try {
    await act(async () => ref.current!.openPhotoEntry());
    expect(pending).not.toHaveBeenCalled();
    expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('lets the diary tab hide a recoverable AI workspace without discarding its job', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  const pending = { id: 'recoverable-tab-job', story: { source: 'character', text: 'Draft', title: 'Title' }, scenes: ['01-wakeup'], createdAt: Date.now() };
  const getPending = jest.spyOn(heroAiClient, 'getPendingHeroAiJob').mockResolvedValue(pending as never);
  const resume = jest.spyOn(heroAiClient, 'resumeHeroAiJob').mockImplementation(() => new Promise(() => {}));
  const ref = createRef<ComicDiaryHandle>();
  const change = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<IndependentComicPlanner ref={ref} onPhotoEntryChange={change} date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
    expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(true);
    act(() => ref.current!.openSceneEntry(true));
    expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(false);
    expect(change).toHaveBeenLastCalledWith(false);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-workspace' })[0].props.pointerEvents).toBe('none');
    await act(async () => ref.current!.openPhotoEntry());
    expect(tree.root.findByType(HeroInlineComposer).props.visible).toBe(true);
    expect(tree.root.findByType(HeroInlineComposer).props.recoveryJob.id).toBe(pending.id);
  } finally { if (tree) act(() => tree.unmount()); getPending.mockRestore(); resume.mockRestore(); }
});

it('only opens locally installed premium artwork for an eligible account', async () => {
  const pack = jest.requireMock('../lib/heroPremiumPack');
  const images = [{ id: 'p7-01', uri: 'file:///pack/p7-01.webp' }];
  pack.loadPremiumPack.mockResolvedValueOnce(images);
  const render = () => <HeroCharacterPickerOverlay isDark={false} onSelect={jest.fn()} onClose={jest.fn()} onChooseGenerated={jest.fn()} />;
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(render()); });
  try {
    const card = () => tree.root.findAllByProps({ testID: 'hero-character-picker-premium' });
    expect(card()).toHaveLength(0);
    mockPro = true;
    await act(async () => tree.update(render()));
    expect(pack.loadPremiumPack).toHaveBeenCalledTimes(1);
    act(() => card()[0].props.onPress());
    expect(tree.root.findByProps({ accessibilityLabel: '햇살 아래 버스 정류장 선택' })).toBeDefined();
    mockPro = false;
    await act(async () => tree.update(render()));
    expect(card()).toHaveLength(0);
    expect(tree.root.findAllByProps({ accessibilityLabel: '햇살 아래 버스 정류장 선택' })).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it.each([false, true])('keeps one preview host underneath the native album through selection; cancelled=%s', async (cancelled) => {
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const scene = newComicScene('내 사진');
  const diary = { id: 'camera-album-diary', title: 'Diary', characterId: COMIC_CHARACTERS[0].id, scenes: [scene], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation(COMIC_CHARACTERS[0].id, 'board', diary.id);
  let finish!: (value: any) => void;
  jest.mocked(launchImageLibraryAsync).mockReset().mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen />); });
  const before = tree.root.findByType(ComicDayBoard).props.items;
  let pending!: Promise<void>;
  act(() => { tree.root.findByType(ComicDayBoard).props.onAddPhoto(); });
  const host = tree.root.findAllByProps({ testID: 'hero-camera-import-host' })[0];
  expect(host.props.animationType).toBe('none');
  expect(host.props.transparent).toBe(true);
  expect(host.props.presentationStyle).toBe('overFullScreen');
  expect(tree.root.findAllByProps({ testID: 'hero-camera-import-pending' })[0].props.style.backgroundColor).toBe('#F8F8F4');
  expect(launchImageLibraryAsync).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'hero-camera-import-pending' }).length).toBeGreaterThan(0);
  act(() => { pending = host.props.onShow(); });
  expect(launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ mediaTypes: ['images'], allowsEditing: false, presentationStyle: 'fullScreen' }));
  expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
  await act(async () => { tree.root.findByType(ComicDayBoard).props.onAddPhoto(); });
  expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish(cancelled ? { canceled: true, assets: null } : { canceled: false, assets: [{ uri: 'file:///selected.jpg', fileName: 'selected.jpg' }] });
    await pending;
  });
  expect(tree.root.findAllByProps({ testID: 'hero-photo-entry-modal' })).toHaveLength(0);
  if (cancelled) {
    expect(tree.root.findAllByProps({ testID: 'hero-camera-import-host' })).toHaveLength(0);
    expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
  } else {
    expect(tree.root.findByType(HeroInlineComposer).props.initialOriginalPhoto).toEqual({ uri: 'file:///selected.jpg', fileName: 'selected.jpg' });
    expect(tree.root.findByType(HeroInlineComposer).props.initialMode).toBe('original');
    expect(tree.root.findByType(HeroInlineComposer).props.importedPhotoEmbedded).toBe(true);
    expect(tree.root.findAll(node => node.props.embedded === true && node.props.uri === 'file:///selected.jpg').length).toBeGreaterThan(0);
    expect(tree.root.findAllByProps({ testID: 'hero-camera-import-host' })[0]).toBe(host);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-workspace' })).toHaveLength(0);
    act(() => tree.root.findByType(HeroInlineComposer).props.onClose());
  }
  expect(tree.root.findByType(ComicDayBoard).props.items).toEqual(before);
  act(() => tree.unmount());
});

it.each(['hero-duvet-camera', 'hero-empty-photo-print'])('shows the photo guide after rolling and until the album is opened via %s', async button => {
  await clearPokitLocalStorage();
  initializeDiaryWritingGuide();
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [], activeId: null, migratedLegacyKeys: [] });
  jest.mocked(launchImageLibraryAsync).mockReset().mockResolvedValue({ canceled: true, assets: null });
  let tree!: ReactTestRenderer;
  const planner = (date: string) => <IndependentComicPlanner date={date} ink="#222" muted="#888" isDark={false} overviewOpen />;
  await act(async () => { tree = create(planner('2026-10-21')); });
  try {
    expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
    expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([]);
    const guide = () => tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' });
    const camera = () => tree.root.findByProps({ testID: 'hero-duvet-camera' });
    expect(guide()).toHaveLength(0);
    expect(camera().props.accessibilityHint).toBeUndefined();
    act(() => { finishDiaryWritingGuideStep('clip'); });
    expect(guide()).toHaveLength(0);
    act(() => { finishDiaryWritingGuideStep('dice'); });
    expect(guide()[0].props.pointerEvents).toBe('none');
    const label = tree.root.findByProps({ testID: 'photo-guide-label' }).props;
    expect(label.children).toBe('comicDay.writingGuide.photo');
    expect(label.numberOfLines).toBeUndefined();
    const labelStyle = StyleSheet.flatten(label.style);
    expect(labelStyle.height).toBeUndefined();
    expect(labelStyle.maxHeight).toBeUndefined();
    expect(camera().props.accessibilityHint).toBe('comicDay.writingGuide.photo');
    act(() => tree.root.findByProps({ testID: button }).props.onPress());
    expect(guide()).toHaveLength(0);
    await act(async () => { tree.root.findByProps({ testID: 'hero-camera-import-host' }).props.onShow(); });
    expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByType(HeroInlineComposer)).toHaveLength(0);
    await act(async () => { tree.update(planner('2026-10-22')); });
    expect(camera().props.accessibilityHint).toBeUndefined();
    expect(guide()).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('skips the photo guide on an empty day when an earlier diary already has an imported photo', async () => {
  await clearPokitLocalStorage();
  initializeDiaryWritingGuide();
  finishDiaryWritingGuideStep('clip');
  finishDiaryWritingGuideStep('dice');
  const diary = { id: 'album', date: '2026-10-20', title: 'Diary', artworkCollection: 'original',
    characterId: COMIC_CHARACTERS[0].id, scenes: [{ ...newComicScene('Photo'), artworkUri: 'file:///original.jpg' }],
    createdAt: 1, updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen />); });
  try {
    expect(tree.root.findByType(ComicDayBoard).props.items).toEqual([]);
    expect(tree.root.findByProps({ testID: 'hero-duvet-camera' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-photo' })).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});

it('renders the interactive home calendar instead of a photo board when supplied', () => {
  const renderCalendar = jest.fn(() => <ThemedTextInput testID="home-calendar-host" />);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner date="2026-11-09" ink="#222" muted="#888" isDark={false} homeCalendar={renderCalendar} />); });
  expect(renderCalendar).toHaveBeenCalledWith(expect.any(Array));
  expect(tree.root.findAllByType(ComicDayBoard)).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'home-calendar-host' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'hero-home-calendar-surface' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'comic-board-transition' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-calendar-camera' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-duvet-camera' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('saves camera writing to the selected calendar day without mixing another day’s photos', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const old = { id: 'older-photo-diary', date: '2026-11-01', title: 'Older', artworkCollection: 'original', characterId: COMIC_CHARACTERS[0].id, scenes: [{ ...newComicScene('Older photo'), artworkUri: 'file:///Documents/hero-photos/photo-old.jpg' }], createdAt: 1, updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [old], activeId: null, migratedLegacyKeys: [] });
  const ref = createRef<ComicDiaryHandle>();
  const saved = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-11-02" ink="#222" muted="#888" isDark={false} onDiarySaved={saved} homeCalendar={() => null} />); });
  await act(async () => ref.current!.openPhotoEntry());
  await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'November memory', memo: 'Writing for November 2' }, 'file:///Documents/hero-photos/photo-new.jpg'));
  const library = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
  const created = library.diaries.find(diary => diary.id !== old.id)!;
  expect(created.date).toBe('2026-11-02');
  expect(created.scenes[0]).toMatchObject({ title: 'November memory', memo: 'Writing for November 2', artworkUri: 'file:///Documents/hero-photos/photo-new.jpg' });
  expect(library.diaries.find(diary => diary.id === old.id)?.scenes).toEqual(old.scenes);
  expect(saved).toHaveBeenCalledTimes(1);
  const uri = 'file:///Documents/hero-photos/photo-new.jpg';
  const imageSize = jest.spyOn(Image, 'getSize').mockImplementation((_uri: unknown, success: unknown) => {
    if (typeof success === 'function') success(320, 240);
    return Promise.resolve({ width: 320, height: 240 });
  });
  await act(async () => tree.update(<IndependentComicPlanner ref={ref} date="2026-11-02" ink="#222" muted="#888" isDark={false} pendingPrintUri={uri} />));
  expect(tree.root.findAllByType(ComicDayBoard).every(board => board.props.items.every((item: { artworkUri?: string }) => item.artworkUri !== uri))).toBe(true);
  await act(async () => tree.update(<IndependentComicPlanner ref={ref} date="2026-11-02" ink="#222" muted="#888" isDark={false} />));
  expect(tree.root.findAllByType(ComicDayBoard).some(board => board.props.items.some((item: { artworkUri?: string }) => item.artworkUri === uri))).toBe(true);
  act(() => tree.unmount());
  imageSize.mockRestore();
});

it('opens a calendar date on the first tap without a card transition intercepting it', () => {
  let returnToCalendar: () => void;
  function CalendarHome() {
    const size = useRef({ width: 0, height: 0 });
    const [day, setDay] = useState('2026-11-09');
    const [calendar, setCalendar] = useState(true);
    returnToCalendar = () => setCalendar(true);
    return <IndependentComicPlanner homeCalendarVisible={calendar} date={day} ink="#222" muted="#888" isDark={false} homeCalendar={diaries => <HeroCalendarBackground lastVisibleSize={size} visible={calendar} date={new Date(2026, 10, 9, 12)} month={new Date(2026, 10, 1, 12)} diaries={diaries} isDark={false} onSelectDate={value => { setDay(value); setCalendar(false); }} />} onDateChange={changed} />;
  }
  const changed = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<CalendarHome />); });
  try {
    const surface = tree.root.findAllByProps({ testID: 'hero-home-calendar-surface' })[0];
    expect(surface.props.pointerEvents).toBe('auto');
    const canvas = tree.root.findAllByProps({ testID: 'calendar-viewport-measure' })[0];
    act(() => canvas.props.onLayout({ nativeEvent: { layout: { width: 390, height: 800 } } }));
    act(() => tree.root.findAllByProps({ accessibilityLabel: '2026-11-02' })[0].props.onPress());
    expect(changed).toHaveBeenLastCalledWith('2026-11-02');
    const hiddenSurface = tree.root.findAllByProps({ testID: 'hero-home-calendar-surface' })[0];
    expect(hiddenSurface.props.pointerEvents).toBe('none');
    expect(tree.root.findAllByProps({ testID: 'comic-board-transition' }).length).toBeGreaterThan(0);
    const hiddenCanvas = tree.root.findAllByProps({ testID: 'hero-calendar-applied-design' })[0];
    expect(tree.root.findAllByProps({ testID: 'calendar-viewport-measure' })).toHaveLength(0);
    act(() => returnToCalendar());
    expect(hiddenSurface.props.pointerEvents).toBe('auto');
    expect(tree.root.findAllByProps({ testID: 'hero-calendar-applied-design' })[0]).toBe(hiddenCanvas);
    expect(tree.root.findAllByProps({ accessibilityLabel: '2026-11-02' }).length).toBeGreaterThan(0);
  } finally { act(() => tree.unmount()); }
});

it('passes deletion to the main card editor and waits for confirmation', () => {
  const target = { ...newComicScene('Delete me') };
  saveComicDay('2026-10-21', [target]);
  const alert = jest.spyOn(Alert, 'alert');
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} />); });
  try {
    act(() => tree.root.findByType(ComicDayBoard).props.onOpen(target.id));
    const editor = tree.root.findAllByType(HeroImageActions).find(node => node.props.editorOnly)!;
    expect(typeof editor.props.onDelete).toBe('function');
    act(() => editor.props.onDelete());
    expect(alert).toHaveBeenCalled();
    expect(tree.root.findByType(ComicDayBoard).props.items.some((item: { key: string }) => item.key === target.id)).toBe(true);
  } finally { act(() => tree.unmount()); alert.mockRestore(); }
});

it('appends an imported photo to the current mixed diary without hiding existing cards', async () => {
  jest.replaceProperty(FEATURE_FLAGS, 'heroAiCameraTab', true);
  useServiceTutorial.setState({ ...initialServiceProgress, active: false, step: 'finish', completed: ['comic', 'rhythm'] });
  const existing = { id: 'mock-diary', date: '2026-11-17', title: 'Memories', characterId: COMIC_CHARACTERS[0].id, scenes: [newComicScene('Keep original')], createdAt: 1, updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [existing], activeId: existing.id, migratedLegacyKeys: [] });
  const ref = createRef<ComicDiaryHandle>();
  const saved = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<IndependentComicPlanner ref={ref} date="2026-11-17" ink="#222" muted="#888" isDark={false} onDiarySaved={saved} />); });
  await act(async () => ref.current!.openPhotoEntry());
  const uri = 'file:///Documents/hero-photos/photo-imported.jpg';
  await act(async () => tree.root.findByType(HeroInlineComposer).props.onApply({ title: 'New photo', memo: '' }, uri));
  const library = localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!;
  expect(library.diaries).toHaveLength(1);
  expect(library.activeId).toBe(existing.id);
  expect(library.diaries[0].scenes).toHaveLength(2);
  expect(library.diaries[0].scenes[0]).toEqual(existing.scenes[0]);
  expect(library.diaries[0].scenes[1].artworkUri).toBe(uri);
  expect(saved).toHaveBeenCalledWith(uri);
  act(() => tree.unmount());
});

it.each([false, true])('restores the diary overview after confirmed photo deletion (bulk=%s)', async bulk => {
  const scene = newComicScene('Photo');
  const diary = { id: 'delete-photo', title: 'Diary', characterId: COMIC_CHARACTERS[0].id, scenes: [scene], createdAt: new Date(2026, 9, 21, 8).getTime(), updatedAt: 1 };
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries: [diary], activeId: diary.id, migratedLegacyKeys: [] });
  saveComicNavigation(diary.characterId, 'board', diary.id);
  const overview = jest.fn();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<IndependentComicPlanner date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen={false} onOverviewChange={overview} />); });
    const board = tree.root.findByType(ComicDayBoard).props;
    if (bulk) board.onRemoveMany([scene.id]);
    else board.onRemove(scene.id);
    const confirm = alert.mock.calls.at(-1)?.[2]?.find(button => button.style === 'destructive');
    expect(confirm?.onPress).toBeDefined();
    act(() => confirm?.onPress?.());
    expect(overview).toHaveBeenCalledWith(true);
    expect(tree.root.findByType(ComicDayBoard).props.items).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    alert.mockRestore();
  }
});

it('opens month photos from an empty day and routes edits and deletions to the owning diaries', async () => {
  const diaries = ['2026-10-09', '2026-10-10', '2026-09-09'].map(date => ({
    id: date, date, title: date, characterId: COMIC_CHARACTERS[0].id,
    scenes: [{ ...newComicScene(date), id: 'shared-legacy-id' }], createdAt: 1, updatedAt: 1,
  }));
  localStorageClient.setJson(COMIC_DIARY_STORAGE_KEY, { version: 1, diaries, activeId: null, migratedLegacyKeys: [] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<IndependentComicPlanner showMonthPhotos date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen />); });
    const board = () => tree.root.findByType(ComicDayBoard).props;
    expect(board().items.map((item: { exportDate: string }) => item.exportDate)).toEqual(['2026-10-09', '2026-10-10']);
    const [first, second] = board().items;
    expect(first.key).not.toBe(second.key);
    expect(tree.root.findAllByType(ComicSceneDeck)).toHaveLength(0);
    act(() => tree.update(<IndependentComicPlanner showMonthPhotos date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen={false} />));
    expect(tree.root.findByType(ComicSceneDeck).props.items).toHaveLength(2);
    act(() => tree.update(<IndependentComicPlanner showMonthPhotos date="2026-10-21" ink="#222" muted="#888" isDark={false} overviewOpen />));
    act(() => board().onEditCard(first.key, { title: 'Edited October 9' }));
    const saved = () => localStorageClient.getJson<DiaryState>(COMIC_DIARY_STORAGE_KEY)!.diaries;
    expect(saved().map(owner => owner.scenes[0].title)).toEqual(['Edited October 9', '2026-10-10', '2026-09-09']);
    act(() => board().onRemoveMany([first.key, second.key]));
    act(() => alert.mock.calls.at(-1)?.[2]?.find(button => button.style === 'destructive')?.onPress?.());
    expect(saved().map(owner => owner.scenes.length)).toEqual([0, 0, 1]);
    expect(board().items).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    alert.mockRestore();
  }
});
