import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { HeroCardCaption } from './HeroCardCaption';
import { ComicSceneDeck } from './HeroSceneDeck';
import { DayPlanTabFocusContext } from '../model/dayPlanTabFocus';
import { Dimensions, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import { HeroOverviewCardMotion } from './HeroOverviewCardMotion';
import { CardToolsFab } from './CardToolsFab';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { ComicDayBoard } from './HeroDayBoard';
import { COMIC_BOARD_MODES, loadComicBoardMode, saveComicBoardMode } from '../lib/heroBoardLayout';
import { ComicSceneImage } from './HeroSceneImage';
import { PhotoWallHeader } from './HeroPhotoWall';
import { resetDiaryItem } from '../model/resetDiaryItem';
import { applyHeroPhotoWall } from '../model/heroPhotoWall';
import { HeroDraggablePrint } from './HeroDraggablePrint';
import { loadPrintPositions, savePrintPosition } from '../lib/heroPrintPositions';
jest.mock('react-native-purchases', () => ({}));
jest.mock('react-native-purchases-ui', () => ({}));
jest.mock('react-native-safe-area-context', () => jest.requireActual('react-native-safe-area-context/jest/mock').default);
beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.restoreAllMocks(); jest.clearAllTimers(); jest.useRealTimers(); });
it.each(COMIC_BOARD_MODES)('keeps whole figures visible in every panel of the %s overview layout', mode => {
  const previousMode = loadComicBoardMode();
  saveComicBoardMode(mode);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard items={Array.from({ length: 4 }, (_, index) => ({ key: `panel-${index}`, label: `Scene ${index}`, icon: '', faceColor: '#F8DEDF' }))} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} />); });
  const grid = tree.root.findAllByProps({ testID: 'comic-card-grid-layout' })[0];
  act(() => grid.props.onLayout({ nativeEvent: { layout: { width: 640, y: 0 } } }));
  const images = grid.findAllByType(ComicSceneImage);
  expect(images).toHaveLength(4);
  for (const image of images) {
    expect(image.props.contentFit).toBe('contain');
    expect(image.props.contentPosition).toBe('center');
    expect(image.props.fitToCard).toBeUndefined();
    expect(image.props.backgroundColor).toBe('#F8DEDF');
  }
  act(() => tree.unmount());
  saveComicBoardMode(previousMode);
});
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('@shared/ui/handdrawn-frame', () => ({ HanddrawnFrame: () => null }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('@shared/ui/completion-radio-button', () => ({ CompletionRadioButton: () => null }));
jest.mock('./HeroSceneImage', () => ({ ComicSceneImage: () => null }));
jest.mock('react-native-gesture-handler', () => {
  const chain = () => {
    const gesture: Record<string, unknown> = {};
    for (const name of ['manualActivation', 'shouldCancelWhenOutside', 'onTouchesDown', 'maxPointers', 'minDistance', 'blocksExternalGesture', 'onUpdate', 'onFinalize', 'enabled', 'activeOffsetY', 'failOffsetX', 'onEnd', 'onBegin', 'onStart', 'minDuration', 'maxDistance', 'activateAfterLongPress', 'runOnJS']) gesture[name] = (value: unknown) => { gesture[`${name}Value`] = value; return gesture; };
    return gesture;
  };
  return { ScrollView: jest.requireActual('react-native').ScrollView, GestureDetector: ({ children }: { children: unknown }) => children, Gesture: { Rotation: chain, Race: (...gestures: unknown[]) => ({ gestures }), Pan: chain, LongPress: chain, Native: chain, Simultaneous: (...gestures: unknown[]) => ({ gestures }) } };
});
jest.mock('react-native-reanimated', () => ({ runOnJS: (fn: (...args: unknown[]) => unknown) => fn }));

function isVisible(node: ReactTestInstance): boolean {
  for (let current: ReactTestInstance | null = node; current; current = current.parent) {
    if (['comic-card-deck-layer', 'comic-card-grid-layer'].includes(current.props.testID) && current.props.accessibilityElementsHidden === true) return false;
  }
  return true;
}

it('selects multiple cards without opening them, supports select all and clears selection on cancel', () => {
  const onOpen = jest.fn();
  const onRemoveMany = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard items={[{ key: 'one', label: 'First', icon: '' }, { key: 'two', label: 'Second', icon: '' }, { key: 'three', label: 'Third', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} onAdd={jest.fn()} onRemoveMany={onRemoveMany} />); });
  const button = (label: string) => tree.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function' && isVisible(node))[0];
  act(() => { button('comicDay.toggleDelete').props.onPress(); });
  expect(button('comicDay.deleteSelected').props.disabled).toBe(true);
  act(() => { button('First').props.onPress(); });
  act(() => { button('Second').props.onPress(); });
  expect(onOpen).not.toHaveBeenCalled();
  expect(onRemoveMany).not.toHaveBeenCalled();
  act(() => { button('comicDay.deleteSelected').props.onPress(); });
  expect(onRemoveMany).toHaveBeenLastCalledWith(['one', 'two']);
  act(() => { button('comicDay.selectAll').props.onPress(); });
  act(() => { button('comicDay.deleteSelected').props.onPress(); });
  expect(onRemoveMany).toHaveBeenLastCalledWith(['one', 'two', 'three']);
  act(() => { button('comicDay.clearSelection').props.onPress(); });
  expect(button('comicDay.deleteSelected').props.disabled).toBe(true);
  act(() => { button('First').props.onPress(); });
  act(() => { button('common.cancel').props.onPress(); });
  act(() => { button('comicDay.toggleDelete').props.onPress(); });
  expect(button('comicDay.deleteSelected').props.disabled).toBe(true);
  act(() => { tree.unmount(); });
});

it('switches visibility and touch targets together between the carousel and photo overview', () => {
  const onOpen = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} onAdd={jest.fn()} />); });
  const byId = (id: string) => tree.root.findAll(node => node.props.testID === id);
  const deck = () => byId('comic-scene-deck').filter(isVisible);
  expect(deck().length).toBeGreaterThan(0);
  expect(byId('comic-show-cards')).toHaveLength(0);
  act(() => { byId('comic-card-tools-fab').find(node => typeof node.props.onPress === 'function')!.props.onPress(); });
  act(() => { byId('comic-board-view')[0].props.onPress(); });
  expect(deck()).toHaveLength(0);
  expect(byId('comic-scene-deck').length).toBeGreaterThan(0);
  expect(byId('comic-card-grid-layer')[0].props.pointerEvents).toBe('auto');
  const layer = (id: string) => byId(id)[0].props;
  expect(StyleSheet.flatten(layer('comic-card-deck-layer').style).opacity).toBe(0);
  expect(layer('comic-card-deck-layer').pointerEvents).toBe('none');
  expect(StyleSheet.flatten(layer('comic-card-grid-layer').style).opacity).toBe(1);
  act(() => tree.root.findAll(node => node.props.accessibilityLabel === 'First' && isVisible(node) && node.props.onPress)[0].props.onPress());
  expect(deck().length).toBeGreaterThan(0);
  expect(layer('comic-card-deck-layer').pointerEvents).toBe('auto');
  expect(layer('comic-card-grid-layer').pointerEvents).toBe('none');
  expect(StyleSheet.flatten(layer('comic-card-grid-layer').style).opacity).toBe(0);
  expect(onOpen).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('cancels a photo deletion in the overview and clears the selection before reopening the carousel', () => {
  const remove = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onRemoveMany={remove} />); });
  const press = (testID: string) => act(() => tree.root.findByProps({ testID }).props.onPress());
  try {
    expect(tree.root.findAllByProps({ testID: 'hero-duvet-trash' })).toHaveLength(0);
    press('comic-close-carousel');
    press('hero-duvet-trash');
    const button = () => tree.root.findByProps({ testID: 'hero-photo-delete-confirm' });
    expect(button().props.disabled).toBe(true);
    act(() => tree.root.findAll(node => node.props.accessibilityRole === 'checkbox' && node.props.onPress)[0].props.onPress());
    expect(button().props.disabled).toBe(false);
    press('hero-photo-delete-cancel');
    expect(remove).not.toHaveBeenCalled();
    press('hero-duvet-trash');
    expect(button().props.disabled).toBe(true);
    press('hero-photo-delete-cancel');
    act(() => tree.root.findAll(node => node.props.accessibilityLabel === 'First' && node.props.onPress && isVisible(node))[0].props.onPress());
    expect(tree.root.findByProps({ testID: 'comic-close-carousel' })).toBeDefined();
  } finally { act(() => tree.unmount()); }
});

it('hides the retired protagonist name and reveals tools through the drawer', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" characterName="주인공1" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onRemoveMany={jest.fn()} />); });
  expect(tree.root.findAll(node => node.props.children === 'comicDay.title')).toHaveLength(0);
  expect(tree.root.findAll(node => node.props.children === '주인공1')).toHaveLength(0);
  expect(tree.root.findByType(CardToolsFab).props.concept).toBe('film');
  const drawer = () => tree.root.findAll(node => node.props.testID === 'comic-card-tools-fab' && typeof node.props.onPress === 'function' && isVisible(node))[0];
  expect(drawer().props.accessibilityState.expanded).toBe(false);
  act(() => { drawer().props.onPress(); });
  expect(drawer().props.accessibilityState.expanded).toBe(true);
  act(() => { tree.unmount(); });
});

it('uses a held upward swipe for overview, a held downward swipe to return, alongside photo long-press deletion', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onRemove={jest.fn()} onRemoveMany={jest.fn()} />); });
  const { GestureDetector } = jest.requireMock('react-native-gesture-handler');
  const deck = () => tree.root.findAll(node => node.props.testID === 'comic-scene-deck' && isVisible(node));
  act(() => { deck().find(node => typeof node.props.onLayout === 'function')!.props.onLayout({ nativeEvent: { layout: { width: 340, height: 600 } } }); });
  act(() => jest.advanceTimersByTime(50));
  const up = tree.root.findAllByType(GestureDetector).find(node => node.props.gesture.activateAfterLongPressValue === 350)!.props.gesture;
  expect(up.enabledValue).toBe(true);
  expect(tree.root.findAll(node => typeof node.props.onLongPress === 'function').length).toBeGreaterThan(0);
  act(() => { up.onEndValue({ translationY: -20 }, true); });
  expect(deck().length).toBeGreaterThan(0);
  act(() => { up.onEndValue({ translationY: -90 }, true); });
  expect(deck()).toHaveLength(0);
  const down = () => tree.root.findAllByType(GestureDetector).map(node => node.props.gesture).find(gesture => gesture.gestures?.[1]?.activeOffsetYValue === 16).gestures[1];
  expect(down().activateAfterLongPressValue).toBe(350);
  const scroll = tree.root.findAllByProps({ testID: 'comic-card-overview' })[0];
  act(() => { scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 100 } } }); down().onBeginValue(); down().onEndValue({ translationY: 100 }, true); });
  expect(deck()).toHaveLength(0);
  act(() => { scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }); down().onBeginValue(); down().onEndValue({ translationY: 100 }, true); });
  expect(deck().length).toBeGreaterThan(0);
  act(() => { tree.unmount(); });
});


it('copies layout coordinates before React processes queued state updates', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} />); });
  const grid = tree.root.findAllByProps({ testID: 'comic-card-grid-layout' })[0];
  let released = false;
  const event = {
    get nativeEvent() {
      if (released) throw new Error('Layout event has been released');
      return { layout: { width: 360, y: 32 } };
    },
  };
  act(() => {
    grid.props.onLayout({ nativeEvent: { layout: { width: 350, y: 16 } } });
    grid.props.onLayout(event);
    released = true;
  });
  const motion = tree.root.findByType(HeroOverviewCardMotion);
  expect(motion.props.stageWidth).toBeGreaterThan(0);
  const frame = tree.root.findByType(HeroDraggablePrint);
  expect(frame.props.width).toBeCloseTo(360 * 0.195);
  act(() => tree.unmount());
});





it('scales the main scene card up on iPad-sized stages', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicSceneDeck items={[{ key: 'one', label: 'First' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} />, { createNodeMock: () => ({ scrollTo: jest.fn(), measure: jest.fn() }) }); });
  const deck = tree.root.findAllByProps({ testID: 'comic-scene-deck' })[0];
  act(() => deck.props.onLayout({ nativeEvent: { layout: { width: 1024, height: 1100 } } }));
  act(() => jest.advanceTimersByTime(50));
  const carousel = tree.root.findByProps({ testID: 'comic-scene-carousel' });
  expect(carousel.props.children[0].props.style.width).toBe(560);
  expect(carousel.props.contentContainerStyle.paddingHorizontal).toBe((1024 - 560) / 2);
  act(() => tree.unmount());
});

it('uses live carousel cards without the capture module and preserves measured detail fronts', () => {
  const nativeModuleGetter = jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  const onOpen = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicSceneDeck focusKey="one" items={[{ key: 'one', label: 'First' }, { key: 'two', label: 'Second' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} />, { createNodeMock: () => ({ scrollTo: jest.fn(), measure: (_callback: unknown) => undefined, measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 366, 360) }) }); });
  const deck = tree.root.findAllByProps({ testID: 'comic-scene-deck' })[0];
  act(() => deck.props.onLayout({ nativeEvent: { layout: { width: 390, height: 650 } } }));
  act(() => jest.advanceTimersByTime(50));
  const carousel = tree.root.findByProps({ testID: 'comic-scene-carousel' });
  expect(tree.root.findAllByProps({ testID: 'comic-page-pager' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'comic-paper-turn' })).toHaveLength(0);
  tree.root.findAllByType(View).filter(node => node.props.collapsable === false).forEach(node => {
    node.instance.measureInWindow = (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 366, 360);
  });
  const card = (label: string) => tree.root.findAll(node => node.props.accessibilityLabel === label && !node.props.accessibilityState && typeof node.props.onPress === 'function')[0];
  act(() => card('First').props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('one', expect.objectContaining({ frame: { left: 12, top: 180, width: 366, height: 360 } }));
  expect(card('Second').props.disabled).toBe(true);
  act(() => carousel.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: carousel.props.snapToOffsets[1] } } }));
  act(() => card('Second').props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('two', expect.objectContaining({ frame: { left: 12, top: 180, width: 366, height: 360 } }));
  expect(card('Second').props.disabled).toBe(false);
  expect(card('First').props.disabled).toBe(true);
  nativeModuleGetter.mockRestore();
  act(() => tree.unmount());
});

it.each([false, true])('hides the paused mate entrance with scenes present: %s', withScenes => {
  const onOpenBag = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<ComicDayBoard diaryTitle="Diary" items={withScenes ? [{ key: 'one', label: 'First', icon: '' }] : []} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onOpenBag={onOpenBag} />);
  });
  expect(tree.root.findAllByProps({ testID: 'comic-open-mate-bag' })).toHaveLength(0);
  expect(onOpenBag).not.toHaveBeenCalled();
  act(() => tree.unmount());
});



it('preserves the caption in the measured return front and disables edits while detail is open', () => {
  const onOpen = jest.fn();
  let tree!: ReactTestRenderer;
  let front!: ReactTestRenderer;
  const items = [{ key: 'return-one', label: '운동하기', memo: '가볍게 몸을 풀었다.' }];
  const render = (detailOpen: boolean) => <ComicSceneDeck items={items} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} onEditCard={jest.fn()} detailOpen={detailOpen} />;
  const options = { createNodeMock: () => ({ scrollTo: jest.fn(), measure: jest.fn(), measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 326, 500) }) };
  act(() => { tree = create(render(false), options); });
  act(() => tree.root.findAllByProps({ testID: 'comic-scene-deck' })[0].props.onLayout({ nativeEvent: { layout: { width: 390, height: 650 } } }));
  act(() => jest.advanceTimersByTime(50));
  tree.root.findAllByType(View).filter(node => node.props.collapsable === false).forEach(node => {
    node.instance.measureInWindow = (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 326, 500);
  });
  act(() => tree.root.findAll(node => node.props.accessibilityLabel === '운동하기' && !node.props.accessibilityState && typeof node.props.onPress === 'function')[0].props.onPress());
  const opened = onOpen.mock.calls[0][1];
  expect(tree.root.findByType(HeroCardCaption).props.showEdit).toBe(true);
  act(() => { tree.update(render(true)); });
  expect(tree.root.findByType(HeroCardCaption).props.showEdit).toBe(true);
  act(() => opened.readCurrent((current: { front: React.ReactElement }) => { front = create(current.front); }));
  const returned = front.root.findByType(HeroCardCaption);
  expect(returned.props).toMatchObject({ title: items[0].label, memo: items[0].memo, tapToEdit: true });
  expect(returned.findByProps({ testID: 'hero-card-caption-write' }).props.disabled).toBe(true);
  act(() => { tree.update(render(false)); });
  expect(tree.root.findByProps({ testID: 'hero-card-caption-write' }).props.disabled).toBe(false);
  act(() => { front.unmount(); tree.unmount(); });
});

it('scrolls to an appended card once and keeps the same position during memo edits', () => {
  const scrollTo = jest.fn();
  let tree!: ReactTestRenderer;
  const first = { key: 'arrival-one', label: 'First' };
  const second = { key: 'arrival-two', label: 'Second' };
  const render = (items: { key: string; label: string; memo?: string }[]) => <ComicSceneDeck items={items} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} />;
  act(() => { tree = create(render([first]), { createNodeMock: () => ({ scrollTo, measure: jest.fn() }) }); });
  act(() => tree.root.findByProps({ testID: 'comic-scene-deck' }).props.onLayout({ nativeEvent: { layout: { width: 390, height: 650 } } }));
  act(() => jest.advanceTimersByTime(50));
  act(() => tree.update(render([first, second])));
  const carousel = tree.root.findByProps({ testID: 'comic-scene-carousel' });
  expect(carousel.props.contentOffset.x).toBeGreaterThan(0);
  expect(carousel.props.contentOffset.x).toBe(carousel.props.snapToOffsets[1]);
  expect(tree.root.findAllByType(HeroCardCaption)[1].props.title).toBe('Second');
  const calls = scrollTo.mock.calls.length;
  act(() => tree.update(render([first, { ...second, memo: 'Edited' }])));
  expect(tree.root.findAllByType(HeroCardCaption)[1].props.memo).toBe('Edited');
  expect(scrollTo).toHaveBeenCalledTimes(calls);
  expect(carousel.props.contentOffset.x).toBe(carousel.props.snapToOffsets[1]);
  act(() => tree.unmount());
});

it('keeps caption geometry and disables editing while settings has focus', () => {
  let tree!: ReactTestRenderer;
  const render = (focused: boolean) => <DayPlanTabFocusContext.Provider value={focused}><ComicSceneDeck items={[{ key: 'stable-caption', label: 'Title', memo: 'Memo' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onEditCard={jest.fn()} /></DayPlanTabFocusContext.Provider>;
  act(() => { tree = create(render(true)); });
  act(() => tree.root.findByProps({ testID: 'comic-scene-deck' }).props.onLayout({ nativeEvent: { layout: { width: 390, height: 650 } } }));
  act(() => jest.advanceTimersByTime(90));
  const caption = () => tree.root.findByType(HeroCardCaption);
  const write = () => caption().findByProps({ testID: 'hero-card-caption-write' });
  const initialSize = StyleSheet.flatten(write().props.style);
  expect(write().props.disabled).toBe(false);
  act(() => tree.update(render(false)));
  expect(write().props.disabled).toBe(true);
  expect(StyleSheet.flatten(write().props.style)).toEqual(initialSize);
  expect(caption().props.onSave).toBeUndefined();
  act(() => tree.update(render(true)));
  expect(write().props.disabled).toBe(false);
  expect(StyleSheet.flatten(write().props.style)).toEqual(initialSize);
  act(() => tree.unmount());
});

it('shows date entries as polaroids and returns the chosen entry to the carousel', () => {
  const onOpen = jest.fn();
  const changeView = jest.fn();
  let tree!: ReactTestRenderer;
  const render = (open: boolean) => <ComicDayBoard historyOverview overviewOpen={open} onOverviewChange={changeView} syncMainState={false} presentationOverride="carousel" diaryTitle="2026.11.05" items={[{ key: 'day-one', label: 'First record', icon: '' }, { key: 'day-two', label: 'Second record', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} onAdd={jest.fn()} />;
  act(() => { tree = create(render(true)); });
  try {
    const grid = tree.root.findAllByProps({ testID: 'comic-card-grid-layout' })[0];
    expect(grid.findAllByType(ComicSceneImage)).toHaveLength(2);
    expect(tree.root.findAllByProps({ testID: 'history-toggle-date-grid' })).toHaveLength(0);
    act(() => grid.findAll(node => node.props.accessibilityLabel === 'Second record' && typeof node.props.onPress === 'function')[0].props.onPress());
    expect(changeView).toHaveBeenCalledWith(false);
    expect(onOpen).not.toHaveBeenCalled();
    act(() => tree.update(render(false)));
    expect(tree.root.findByType(ComicSceneDeck).props.focusKey).toBe('day-two');
    expect(tree.root.findAllByProps({ testID: 'comic-card-grid-layer' })[0].props.accessibilityElementsHidden).toBe(true);
  } finally { act(() => tree.unmount()); }
});

it('keeps added photos in a single scatter surface even with a saved page layout', () => {
  const previousMode = loadComicBoardMode();
  saveComicBoardMode('page');
  const items = Array.from({ length: 9 }, (_, index) => ({ key: `photo-${index}`, label: `Photo ${index}`, icon: '' }));
  const render = (count: number) => <ComicDayBoard diaryTitle="Photos" overviewOpen items={items.slice(0, count)} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} />;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render(5)); });
  try {
    const deckLayer = tree.root.findAllByProps({ testID: 'comic-card-deck-layer' })[0];
    const gridLayer = tree.root.findAllByProps({ testID: 'comic-card-grid-layer' })[0];
    expect(StyleSheet.flatten(deckLayer.props.style).opacity).toBe(0);
    expect(StyleSheet.flatten(gridLayer.props.style).opacity).toBe(1);
    act(() => { tree.update(render(9)); jest.runAllTimers(); });
    const grid = tree.root.findAllByProps({ testID: 'comic-card-grid-layout' })[0];
    expect(grid.findAllByType(ComicSceneImage)).toHaveLength(9);
    expect(grid.findAllByType(HeroDraggablePrint)).toHaveLength(9);
    expect(tree.root.findAllByProps({ testID: 'comic-card-overview' })[0].props.removeClippedSubviews).toBe(false);
  } finally { act(() => tree.unmount()); saveComicBoardMode(previousMode); }
});

it('opens photo addition from the camera resting on the main duvet overview', () => {
  const addPhoto = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 34, left: 0 }}><ComicDayBoard diaryTitle="오늘" overviewOpen items={[{ key: 'camera-photo', label: '사진', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onAddPhoto={addPhoto} /></SafeAreaInsetsContext.Provider>); });
  const camera = tree.root.findAllByProps({ testID: 'hero-duvet-camera' })[0];
  const image = tree.root.findAllByProps({ testID: 'hero-duvet-camera-image' })[0];
  expect(StyleSheet.flatten(image.props.style)).toEqual(expect.objectContaining({ width: '100%', height: '100%' }));
  expect(image.props.contentFit).toBe('contain');
  expect(camera.props.accessibilityRole).toBe('button');
  act(() => camera.props.onPress());
  expect(addPhoto).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});

it('closes the horizontal carousel with X and hides X in the overview', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 34, left: 0 }}><ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'Photo', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} /></SafeAreaInsetsContext.Provider>); });
  const close = () => tree.root.findAll(node => node.props.testID === 'comic-close-carousel' && typeof node.props.onPress === 'function');
  expect(close()).toHaveLength(1);
  act(() => close()[0].props.onPress());
  expect(close()).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'comic-card-grid-layer' })[0].props.pointerEvents).toBe('auto');
  act(() => tree.unmount());
});

it('opens dated photo addition and deletion from the monthly overview dock', () => {
  const add = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 34, left: 0 }}>
    <ComicDayBoard historyOverview syncMainState={false} diaryTitle="November" overviewOpen items={[{ key: 'one', label: 'Photo', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={add} onRemoveMany={jest.fn()} />
  </SafeAreaInsetsContext.Provider>); });
  try {
    const button = (testID: string) => tree.root.findAllByProps({ testID })[0];
    const camera = button('hero-duvet-camera');
    const trash = button('hero-duvet-trash');
    expect(trash.props.style.right).toBeGreaterThan(camera.props.style.right);
    expect(trash.props.style.bottom).toBeGreaterThan(0);
    act(() => camera.props.onPress());
    expect(add).toHaveBeenCalledTimes(1);
    act(() => trash.props.onPress());
    expect(button('hero-photo-delete-actions')).toBeDefined();
  } finally { act(() => tree.unmount()); }
});

it('applies the photo wall to existing album photos and restores their free positions on removal', () => {
  savePrintPosition('wall-photo', 0.24, 0.42, 8);
  const savedPositions = loadPrintPositions();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}><ComicDayBoard diaryTitle="Photo album" items={[{ key: 'wall-photo', label: 'A memory', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} /></SafeAreaInsetsContext.Provider>); });
  try {
    act(() => applyHeroPhotoWall('black'));
    expect(tree.root.findByType(PhotoWallHeader).props.count).toBe(1);
    expect(tree.root.findAllByProps({ testID: 'photo-wall-hardware' }).length).toBeGreaterThan(0);
    const print = tree.root.findByType(HeroDraggablePrint);
    expect(print.props.rotation).toBe(0);
    expect(print.props.enabled).toBe(false);
    expect(tree.root.findAllByProps({ testID: 'comic-card-grid-layer' })[0].props.pointerEvents).toBe('auto');
    expect(loadPrintPositions()).toEqual(savedPositions);
    act(() => resetDiaryItem('photoWall'));
    expect(tree.root.findAllByType(PhotoWallHeader)).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'photo-wall-hardware' })).toHaveLength(0);
    expect(tree.root.findByType(HeroDraggablePrint).props.rotation).toBe(8);
    expect(loadPrintPositions()).toEqual(savedPositions);
  } finally {
    act(() => { tree.unmount(); applyHeroPhotoWall('none'); });
  }
});

it('mounts later wall rows on scroll while the camera and trash controls stay outside the scroll view', () => {
  const items = Array.from({ length: 240 }, (_, i) => ({ key: String(i), label: String(i), icon: '' }));
  let tree!: ReactTestRenderer;
  act(() => {
    applyHeroPhotoWall('black');
    tree = create(<SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}><ComicDayBoard diaryTitle="Album" historyOverview overviewOpen onRemoveMany={jest.fn()} items={items} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} /></SafeAreaInsetsContext.Provider>);
  });
  try {
    const scroll = tree.root.findAllByProps({ testID: 'comic-card-overview' })[0];
    const visible = () => scroll.findAllByType(HeroDraggablePrint);
    const first = visible()[0].props.top;
    expect(visible().length).toBeLessThan(items.length);
    for (const testID of ['hero-duvet-trash', 'hero-duvet-camera']) {
      expect(tree.root.findAllByProps({ testID }).length).toBeGreaterThan(0);
      expect(scroll.findAllByProps({ testID })).toHaveLength(0);
    }
    act(() => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 2200 } } }));
    expect(visible()[0].props.top).toBeGreaterThan(first);
    act(() => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
    expect(visible()[0].props.top).toBe(first);
  } finally { act(() => { tree.unmount(); applyHeroPhotoWall('none'); }); }
});

it.each([true, false])('mounts only nearby free-layout photos and reaches the last print (monthly: %s)', monthOverview => {
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  const items = Array.from({ length: 180 }, (_, index) => ({ key: 'diary-photo-' + index, label: 'Photo ' + index, icon: '' }));
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<SafeAreaInsetsContext.Provider value={{ top: 48, bottom: 34, left: 0, right: 0 }}><ComicDayBoard monthOverview={monthOverview} overviewOpen diaryTitle="Diary" items={items} choices={{}}
      ink="#222" muted="#888" isDark={false} onOpen={jest.fn()} onAdd={jest.fn()} /></SafeAreaInsetsContext.Provider>);
  });
  try {
    const scroll = tree.root.findByProps({ testID: 'comic-card-overview' });
    expect(tree.root.findAllByType(ComicSceneDeck)).toHaveLength(0);
    const photos = () => scroll.findAllByType(HeroDraggablePrint);
    const grid = tree.root.findByProps({ testID: 'comic-card-grid-layout' });
    act(() => grid.props.onLayout({ nativeEvent: { layout: { width: 358, y: 0 } } }));
    const height = grid.props.style.height;
    expect(photos().length).toBeGreaterThan(0);
    expect(photos().length).toBeLessThan(items.length / 2);
    expect(scroll.findAllByProps({ accessibilityLabel: 'Photo 179' })).toHaveLength(0);
    act(() => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: height - 400 } } }));
    expect(scroll.findAllByProps({ accessibilityLabel: 'Photo 179' }).length).toBeGreaterThan(0);
    expect(scroll.findAllByProps({ accessibilityLabel: 'Photo 0' })).toHaveLength(0);
    act(() => scroll.props.onScroll({ nativeEvent: { contentOffset: { y: 0 } } }));
    expect(scroll.findAllByProps({ accessibilityLabel: 'Photo 0' }).length).toBeGreaterThan(0);
  } finally { act(() => tree.unmount()); }
});
