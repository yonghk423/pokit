import { measureCalendarViewport } from './heroCalendarBackgroundTestUtils';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { AppState } from 'react-native';
import { AppPresentationReadyContext } from '@shared/lib/app-presentation';
import { initializeDiaryWritingGuide, readCalendarGuide } from '@shared/lib/storage/diaryWritingGuideStorage';
import { Image } from 'expo-image';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { copyAsync } from 'expo-file-system/legacy';
import { setCalendarPhotosHidden } from '@shared/lib/calendarLayoutPreferences';
import { clearPokitLocalStorage, localStorageClient } from '@shared/lib/storage/localStorageClient';
import { newComicScene } from '../lib/heroDayStorage';
import { updateCalendarWidget } from '../model/calendarWidgetSnapshot';
import { CalendarNotesHint, calendarHintSpace } from './CalendarNotesHint';
import { HeroCalendarBackground } from './HeroCalendarBackground';
import { CalendarPaper, HeroCalendarDesigns } from './HeroCalendarDesigns';

jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' } }));
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///documents/',
  makeDirectoryAsync: jest.fn(async () => {}),
  copyAsync: jest.fn(async () => {}),
  deleteAsync: jest.fn(async () => {}),
}));

beforeEach(initializeDiaryWritingGuide);
afterEach(clearPokitLocalStorage);

it('waits for both swipes and the return to the real 2W grid before starting the calendar guides', () => {
  jest.useFakeTimers();
  const previousState = AppState.currentState;
  AppState.currentState = 'active';
  localStorageClient.removeItem('pokit:calendar-plans-opened-v1');
  const date = new Date(2026, 11, 20);
  const planner = { period: 14 as const, selectedDate: '2026-12-20', onOpenEvents: jest.fn(), onPeriodChange: jest.fn() };
  const size = { current: { width: 390, height: 700 } };
  const screen = (focused = true) => <AppPresentationReadyContext.Provider value>
    <HeroCalendarBackground planner={planner} focused={focused} date={date} month={date} diaries={[]}
      lastVisibleSize={size} isDark={false} onSelectDate={jest.fn()} />
  </AppPresentationReadyContext.Provider>;
  let tree!: ReactTestRenderer;
  const find = (testID: string) => tree.root.findByProps({ testID });
  const visible = (testID: string) => tree.root.findAllByProps({ testID }).length > 0;
  const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });
  const offset = (y: number) => ({ nativeEvent: { contentOffset: { y } } });
  const swipe = (from: number, to: number) => {
    act(() => find('calendar-note-scroll').props.onScrollBeginDrag(offset(from)));
    act(() => find('calendar-note-scroll').props.onScroll(offset(to)));
  };
  const measure = (id: string, height: number) => find(id).props.onLayout({ nativeEvent: { layout: { height } } });
  try {
    act(() => { tree = create(screen()); });
    const [plans, home, notes] = find('calendar-note-scroll').props.snapToOffsets;
    wait(30000);
    expect(visible('calendar-notes-guide')).toBe(true);
    expect(visible('calendar-period-guide')).toBe(false);
    swipe(home, home + 100);
    expect(readCalendarGuide()).toBe('notes');
    expect(visible('calendar-tutorial-note')).toBe(false);
    swipe(home + 100, notes);
    expect(visible('calendar-tutorial-note')).toBe(true);
    swipe(notes, home);
    expect(visible('calendar-plans-guide')).toBe(true);
    swipe(home, plans);
    expect(visible('calendar-tutorial-plan')).toBe(true);
    wait(30000);
    expect(visible('calendar-period-guide')).toBe(false);
    expect(readCalendarGuide()).toBe('period');
    swipe(plans, home);
    expect(visible('calendar-period-guide')).toBe(true);
    expect(find('illustration-planner-period-2W').props.accessibilityState.selected).toBe(true);
    act(() => tree.update(screen(false)));
    wait(30000);
    expect(readCalendarGuide()).toBe('period');
    act(() => tree.update(screen()));
    act(() => { measure('planner-body', 470); measure('planner-weekdays', 24); measure('planner-agenda', 150); });
    act(() => measure('planner-grid-measure', 130));
    wait(7000);
    expect(visible('calendar-quick-add-guide')).toBe(true);
    wait(7000);
    expect(visible('calendar-connect-guide')).toBe(true);
    expect(find('weekly-agenda-tab-ios').props.accessibilityHint).toBeTruthy();
    expect(find('weekly-agenda-tab-gmail').props.accessibilityHint).toBeTruthy();
    wait(7000);
    swipe(home, plans);
    expect(visible('calendar-tutorial-plan')).toBe(false);
    swipe(plans, home);
    swipe(home, notes);
    expect(visible('calendar-tutorial-note')).toBe(false);
    swipe(notes, home);
    expect(readCalendarGuide()).toBeUndefined();
    expect(visible('calendar-period-guide')).toBe(false);
  } finally {
    act(() => tree?.unmount());
    AppState.currentState = previousState;
    jest.useRealTimers();
    localStorageClient.removeItem('pokit:calendar-notes-opened-v1');
    localStorageClient.removeItem('pokit:calendar-plans-opened-v1');
    localStorageClient.removeItem('pokit:calendar-intro:v2');
  }
});

it('applies a collection choice to the live calendar and restores it on remount with working dates', async () => {
  const onSelectDate = jest.fn();
  const common = { today: new Date(2026, 10, 9), month: new Date(2026, 10, 1), diaries: [], onSelectDate };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<><HeroCalendarDesigns {...common} /><HeroCalendarBackground date={common.today} month={common.month} diaries={[]} isDark={false} onSelectDate={onSelectDate} /></>); });
  try {
    await act(async () => { await tree.root.findByProps({ testID: 'calendar-store-item-photo' }).props.onPress(); });
    await measureCalendarViewport(tree, 375, 580);
    const live = tree.root.findAllByType(CalendarPaper).find(paper => !paper.props.miniature)!;
    expect(live.props.design).toBe('photo');
    act(() => live.findByProps({ testID: 'calendar-paper-day-2026-11-09' }).props.onPress());
    expect(onSelectDate).toHaveBeenCalledWith('2026-11-09');
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarBackground date={common.today} month={common.month} diaries={[]} isDark={false} onSelectDate={onSelectDate} />); });
    await measureCalendarViewport(tree, 375, 580);
    expect(tree.root.findByType(CalendarPaper).props.design).toBe('photo');
    expect(tree.root.findByType(CalendarPaper).props.layoutWidth).toBe(375);
  } finally { act(() => tree.unmount()); }
});

it('starts with an empty cover and saves only the user-selected monthly photo', async () => {
  localStorageClient.setJson('pokit:calendar-design', 'photo');
  localStorageClient.setItemRaw('pokit:calendar-notes-opened-v1', 'opened');
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///picked.jpg', width: 1000, height: 1200 }] });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} />); });
  try {
    await measureCalendarViewport(tree, 320, 460);
    expect(tree.root.findByType(CalendarNotesHint).props.edge).toBe('top');
    expect(tree.root.findByType(CalendarPaper).props.layoutHeight).toBe(460 - calendarHintSpace);
    expect(tree.root.findAllByProps({ testID: 'calendar-cover-image' })).toHaveLength(0);
    await act(async () => { tree.root.findByProps({ testID: 'calendar-cover-picker' }).props.onPress(); });
    expect(launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    const saved = localStorageClient.getJson('pokit:calendar-cover:2026-11');
    expect(saved).toMatch(/^file:\/\/\/documents\/calendar-covers\/2026-11-\d+\.jpg$/);
    expect(copyAsync).toHaveBeenCalledWith({ from: 'file:///picked.jpg', to: saved });
    const cover = tree.root.findByProps({ testID: 'calendar-cover-image' });
    expect(cover.findByType(Image).props.source.uri).toBe(saved);
    jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
    await act(async () => { tree.root.findByProps({ testID: 'calendar-cover-picker' }).props.onPress(); });
    expect(copyAsync).toHaveBeenCalledTimes(1);
    expect(localStorageClient.getJson('pokit:calendar-cover:2026-11')).toBe(saved);
  } finally { act(() => tree.unmount()); }
});

it.each([[320, 460], [430, 800], [740, 300]])('fits the default design in a %s by %s canvas on its first measured render', async (width, height) => {
  localStorageClient.removeItem('pokit:calendar-plans-opened-v1');
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} />); });
  try {
    expect(tree.root.findAllByType(CalendarPaper)).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'hero-calendar-applied-design' }).props.style.marginTop).toBeGreaterThanOrEqual(8);
    await measureCalendarViewport(tree, width, height);
    const paper = tree.root.findByType(CalendarPaper);
    expect(paper.props.design).toBe('basic-cream');
    expect(paper.props.layoutWidth).toBe(width);
    expect(paper.props.layoutHeight).toBe(height - calendarHintSpace);
    act(() => tree.root.findByType(CalendarNotesHint).props.onOpen());
    const scroll = tree.root.findByProps({ testID: 'calendar-note-scroll' }).props;
    act(() => scroll.onScroll({ nativeEvent: { contentOffset: { y: scroll.snapToOffsets[1] } } }));
    expect(tree.root.findByType(CalendarNotesHint).props.edge).toBe('top');
    expect(tree.root.findByType(CalendarPaper).props.layoutHeight).toBe(height - calendarHintSpace);
    act(() => tree.root.findByType(CalendarNotesHint).props.onOpen());
    expect(tree.root.findByType(CalendarPaper).props.layoutHeight).toBe(height);
  } finally {
    act(() => tree.unmount());
    localStorageClient.removeItem('pokit:calendar-plans-opened-v1');
  }
});

it('keeps month navigation inside the selected calendar design', async () => {
  const previous = jest.fn(), next = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={[]} onSelectDate={jest.fn()} onPreviousMonth={previous} onNextMonth={next} />); });
  try {
    await measureCalendarViewport(tree, 375, 580);
    const paper = tree.root.findByType(CalendarPaper);
    expect(paper.props.hideMonthHeading).not.toBe(true);
    act(() => paper.findByProps({ accessibilityLabel: '이전 달' }).props.onPress());
    act(() => paper.findByProps({ accessibilityLabel: '다음 달' }).props.onPress());
    expect(previous).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledTimes(1);
  } finally { act(() => tree.unmount()); }
});

it('hides only main calendar thumbnails while preserving records and restoring photos when enabled', async () => {
  const diaries = [{ id: 'record', title: 'Diary', date: '2026-11-09', createdAt: 1, updatedAt: 1, characterId: 'protagonist-1', scenes: [{ ...newComicScene('Title'), memo: 'Writing', artworkUri: 'file:///photo.jpg' }] }];
  let tree!: ReactTestRenderer;
  act(() => { setCalendarPhotosHidden(false); tree = create(<HeroCalendarBackground date={new Date(2026, 10, 9)} month={new Date(2026, 10, 1)} isDark={false} diaries={diaries} onSelectDate={jest.fn()} />); });
  try {
    await measureCalendarViewport(tree, 375, 580);
    expect(tree.root.findByType(CalendarPaper).props.diaries[0].scenes[0].artworkUri).toBe('file:///photo.jpg');
    act(() => setCalendarPhotosHidden(true));
    const displayed = tree.root.findByType(CalendarPaper).props.diaries;
    expect(displayed[0].scenes[0].artworkUri).toBeUndefined();
    expect(displayed[0].scenes[0].memo).toBe('Writing');
    expect(updateCalendarWidget).toHaveBeenLastCalledWith(expect.objectContaining({ diaries }));
    expect(diaries[0].scenes[0].artworkUri).toBe('file:///photo.jpg');
    act(() => setCalendarPhotosHidden(false));
    expect(tree.root.findByType(CalendarPaper).props.diaries).toBe(diaries);
  } finally { act(() => { tree.unmount(); setCalendarPhotosHidden(false); }); }
});
