jest.mock('react-native-purchases', () => ({}));
jest.mock('react-native-purchases-ui', () => ({}));
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { HeroCardCaption } from './HeroCardCaption';
import { ComicSceneDeck } from './HeroSceneDeck';
import { DayPlanTabFocusContext } from '../model/dayPlanTabFocus';
import { StyleSheet } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, View } from 'react-native';
import { ComicDayBoard } from './HeroDayBoard';
import { COMIC_BOARD_MODES, loadComicBoardMode, saveComicBoardMode } from '../lib/heroBoardLayout';
import { ComicSceneImage } from './HeroSceneImage';
import { PhotoWallHeader } from './HeroPhotoWall';
import { resetDiaryItem } from '../model/resetDiaryItem';
import { applyHeroPhotoWall } from '../model/heroPhotoWall';
import { HeroDraggablePrint } from './HeroDraggablePrint';
import { loadPrintPositions, savePrintPosition } from '../lib/heroPrintPositions';
beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });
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

it('opens a diary as a card deck and shows the comic grid only from the layout button', () => {
  const transition = jest.spyOn(Animated, 'timing');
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
  expect(transition).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 580, useNativeDriver: true }));
  expect(tree.root.findAll(node => node.props.accessibilityLabel === 'comicDay.boardView' && node.props.accessibilityState?.expanded === true)).toHaveLength(0);
  act(() => { byId('comic-card-tools-fab').find(node => typeof node.props.onPress === 'function')!.props.onPress(); });
  act(() => { byId('comic-board-view')[0].props.onPress(); });
  expect(tree.root.findAll(node => node.props.accessibilityViewIsModal === true).length).toBeGreaterThan(0);
  act(() => { tree.root.findAll(node => node.props.accessibilityLabel === 'common.close' && typeof node.props.onPress === 'function' && isVisible(node))[0].props.onPress(); });
  act(() => { byId('comic-card-tools-fab').find(node => typeof node.props.onPress === 'function')!.props.onPress(); });
  act(() => { byId('comic-show-cards')[0].props.onPress(); });
  expect(deck().length).toBeGreaterThan(0);
  expect(transition).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ toValue: 0, duration: 420, useNativeDriver: true }));
  transition.mockRestore();
  act(() => { tree.unmount(); });
});

it('returns to the card deck when delete mode started there is turned off', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onRemoveMany={jest.fn()} />); });
  const deck = () => tree.root.findAll(node => node.props.testID === 'comic-scene-deck' && isVisible(node));
  const trash = () => tree.root.findAll(node => node.props.accessibilityLabel === 'comicDay.toggleDelete' && typeof node.props.onPress === 'function' && isVisible(node))[0];
  act(() => { trash().props.onPress(); });
  expect(deck()).toHaveLength(0);
  act(() => { tree.root.findAll(node => node.props.accessibilityLabel === 'common.cancel' && typeof node.props.onPress === 'function' && isVisible(node))[0].props.onPress(); });
  expect(deck().length).toBeGreaterThan(0);
  act(() => { trash().props.onPress(); });
  act(() => { tree.root.findAll(node => node.props.accessibilityLabel === 'common.cancel' && typeof node.props.onPress === 'function' && isVisible(node))[0].props.onPress(); });
  expect(deck().length).toBeGreaterThan(0);
  act(() => { tree.unmount(); });
});


it('hides the retired protagonist name and reveals tools through the drawer', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicDayBoard diaryTitle="Diary" characterName="주인공1" items={[{ key: 'one', label: 'First', icon: '' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onAdd={jest.fn()} onRemoveMany={jest.fn()} />); });
  expect(tree.root.findAll(node => node.props.children === 'comicDay.title')).toHaveLength(0);
  expect(tree.root.findAll(node => node.props.children === '주인공1')).toHaveLength(0);
  expect(tree.root.findByType(require('./CardToolsFab').CardToolsFab).props.concept).toBe('film');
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
  const motion = tree.root.findByType(require('./HeroOverviewCardMotion').HeroOverviewCardMotion);
  expect(motion.props.parentTop).toBe(32);
  act(() => tree.unmount());
});





it('scales the main scene card up on iPad-sized stages', () => {
  const { ComicSceneDeck } = require('./HeroSceneDeck');
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicSceneDeck items={[{ key: 'one', label: 'First' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} />, { createNodeMock: () => ({ scrollTo: jest.fn(), measure: jest.fn() }) }); });
  const deck = tree.root.findAllByProps({ testID: 'comic-scene-deck' })[0];
  act(() => deck.props.onLayout({ nativeEvent: { layout: { width: 1024, height: 1100 } } }));
  act(() => jest.advanceTimersByTime(50));
  const stack = tree.root.findAllByProps({ testID: 'comic-card-stack' })[0];
  expect(stack.props.cardWidth).toBe(560);
  act(() => tree.unmount());
});

it('uses a live stack without the capture module and preserves measured detail fronts', () => {
  const nativeModuleGetter = jest.spyOn(require('react-native').TurboModuleRegistry, 'get').mockReturnValue(null);
  const { ComicSceneDeck } = require('./HeroSceneDeck');
  const onOpen = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<ComicSceneDeck items={[{ key: 'one', label: 'First' }, { key: 'two', label: 'Second' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={onOpen} />, { createNodeMock: () => ({ scrollTo: jest.fn(), measure: (_callback: unknown) => undefined, measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 366, 360) }) }); });
  const deck = tree.root.findAllByProps({ testID: 'comic-scene-deck' })[0];
  act(() => deck.props.onLayout({ nativeEvent: { layout: { width: 390, height: 650 } } }));
  act(() => jest.advanceTimersByTime(50));
  expect(tree.root.findAllByProps({ testID: 'comic-card-stack' }).length).toBeGreaterThan(0);
  expect(tree.root.findAllByProps({ testID: 'comic-page-pager' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'comic-paper-turn' })).toHaveLength(0);
  tree.root.findAllByType(View).filter(node => node.props.collapsable === false).forEach(node => {
    node.instance.measureInWindow = (callback: (x: number, y: number, width: number, height: number) => void) => callback(12, 180, 366, 360);
  });
  const card = (label: string) => tree.root.findAll(node => node.props.accessibilityLabel === label && !node.props.accessibilityState && typeof node.props.onPress === 'function')[0];
  act(() => card('First').props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('one', expect.objectContaining({ frame: { left: 12, top: 180, width: 366, height: 360 } }));
  const secondThumb = tree.root.findAll(node => node.props.accessibilityLabel === 'Second' && !!node.props.accessibilityState && typeof node.props.onPress === 'function')[0];
  act(() => secondThumb.props.onPress());
  act(() => card('Second').props.onPress());
  expect(onOpen).toHaveBeenLastCalledWith('two', expect.objectContaining({ frame: { left: 12, top: 180, width: 366, height: 360 } }));
  expect(secondThumb.props.accessibilityState.selected).toBe(true);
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



it('keeps the edit icon in the return-animation front so the title does not shift during handoff', () => {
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
  const icon = front.root.findAll(node => node.props.testID === 'hero-card-edit' && typeof node.props.onPress === 'function')[0];
  expect(icon).toBeDefined();
  expect(icon.props.disabled).toBe(true);
  act(() => tree.update(render(false)));
  expect(tree.root.findByType(HeroCardCaption).props.showEdit).toBe(true);
  act(() => { front.unmount(); tree.unmount(); });
});



it('animates an appended card into the stack without replaying on memo edits', () => {
  const timing = jest.spyOn(Animated, 'timing');
  let tree!: ReactTestRenderer;
  const first = { key: 'arrival-one', label: 'First' };
  const second = { key: 'arrival-two', label: '' };
  const render = (items: { key: string; label: string; memo?: string }[]) => <ComicSceneDeck items={items} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} />;
  act(() => { tree = create(render([first])); });
  act(() => { tree.update(render([first, second])); });
  const arrivals = () => timing.mock.calls.filter(([, config]) => config.duration === 300);
  expect(arrivals().length).toBeGreaterThan(0);
  expect(arrivals()[0][1]).toMatchObject({ toValue: 1, useNativeDriver: true });
  const count = arrivals().length;
  act(() => { tree.update(render([first, { ...second, memo: 'Edited' }])); });
  expect(arrivals()).toHaveLength(count);
  act(() => tree.unmount());
  timing.mockRestore();
});

it('keeps caption actions and edit-button geometry when settings takes focus', () => {
  let tree!: ReactTestRenderer;
  const render = (focused: boolean) => <DayPlanTabFocusContext.Provider value={focused}><ComicSceneDeck items={[{ key: 'stable-caption', label: 'Title', memo: 'Memo' }]} ink="#222" muted="#888" isDark={false} choices={{}} onOpen={jest.fn()} onEditCard={jest.fn()} /></DayPlanTabFocusContext.Provider>;
  act(() => { tree = create(render(true), { createNodeMock: () => ({ scrollTo: jest.fn(), measure: (done: (...args: number[]) => void) => done(0, 0, 390, 650) }) }); });
  act(() => jest.advanceTimersByTime(90));
  const caption = () => tree.root.findAllByType(HeroCardCaption)[0];
  const editSize = () => StyleSheet.flatten(caption().findAllByProps({ testID: 'hero-card-edit' })[0].props.style);
  expect(caption().props.topActions).toBeTruthy();
  const initialSize = editSize();
  act(() => tree.update(render(false)));
  expect(caption().props.topActions).toBeTruthy();
  expect(editSize()).toEqual(initialSize);
  expect(caption().props.onSave).toBeUndefined();
  act(() => tree.update(render(true)));
  expect(caption().props.topActions).toBeTruthy();
  expect(editSize()).toEqual(initialSize);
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
    expect(deckLayer.props.style[1].opacity.__getValue()).toBe(0);
    expect(gridLayer.props.style[1].opacity.__getValue()).toBe(1);
    act(() => { tree.update(render(9)); jest.runAllTimers(); });
    const grid = tree.root.findAllByProps({ testID: 'comic-card-grid-layout' })[0];
    expect(grid.findAllByType(ComicSceneImage)).toHaveLength(9);
    expect(grid.props.children).toHaveLength(9);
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
  expect(image.props.resizeMode).toBe('contain');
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
    expect(trash.props.style.right).toBeGreaterThan(camera.props.style({ pressed: false }).right);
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
    const height = tree.root.findByProps({ testID: 'comic-card-grid-layout' }).props.style.height;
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
