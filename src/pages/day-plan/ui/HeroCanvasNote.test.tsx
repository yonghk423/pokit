import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { Path } from 'react-native-svg';
import { AppAlert } from '@shared/lib/app-alert';
import * as webLinks from '@shared/lib/url/openWebLink';
import { Animated, PanResponder, Pressable, StyleSheet, View, type PanResponderCallbacks } from 'react-native';
import { PostItColorGrid } from '@shared/ui/post-it-color-palette';
import { router } from 'expo-router';
import { EventTitleField } from './EventTitleField';
import { HeroCanvasNote } from './HeroCanvasNote';
import { useDeviceEvents } from '@features/apple-calendar/useDeviceEvents';
import type { DeviceEvent } from '@features/apple-calendar/calendarDates';
import { readCanvasEvents, saveCanvasEvents } from '../model/heroCanvasEvents';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import * as installGuides from '@shared/lib/storage/firstInstallGuides';
jest.mock('@shared/ui/app-modal', () => ({ AppModal: ({ children }: { children: unknown }) => children }));
let mockPro = false;
jest.mock('react-native-purchases-ui', () => ({}));
jest.mock('react-native-purchases', () => ({}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() }, useFocusEffect: jest.fn() }));
jest.mock('@shared/lib/scheduleIdleTask', () => ({ scheduleIdleTask: (work: () => void) => { work(); return {cancel: jest.fn()}; } }));
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  useSubscriptionStore: Object.assign(() => mockPro, { getState: () => ({}) }), selectIsPro: () => mockPro,
}));
let mockClipTheme: { source: number } | undefined;
jest.mock('../model/diaryTheme', () => ({ useDiaryTheme: (slot: string) => slot === 'clip' ? mockClipTheme : undefined }));
jest.mock('react-native-reanimated', () => ({
  __esModule: true, default: jest.requireActual('react-native').Animated,
  Easing: jest.requireActual('react-native').Easing, ReduceMotion: { System: 'system' },
  useAnimatedStyle: (style: () => unknown) => style(), withTiming: (value: number) => value,
}));
jest.mock('./CalendarEventReveal', () => ({ CalendarEventReveal: ({ open, children }: { open: boolean; children: unknown }) => open ? children : null }));
jest.mock('./HeroMiniMemo', () => ({ HeroMiniMemo: () => null }));
jest.mock('./HeroMovablePocket', () => ({ HeroMovablePocket: () => null }));
jest.mock('./HeroTrashIcon', () => ({ HeroTrashIcon: () => null }));

jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: { getJson: jest.fn(() => null), setJson: jest.fn(), getItemRaw: jest.fn((key: string) => key === 'pokit:linked-calendar-stars-v1' ? null : 'Saved story'), setItemRaw: jest.fn(), removeItem: jest.fn() } }));
jest.mock('@features/apple-calendar/useDeviceEvents', () => ({ useDeviceEvents: jest.fn() }));
jest.mock('@features/apple-calendar/appleCalendar', () => ({ useAppleCalendar: () => [] }));
jest.mock('../model/heroCanvasEvents', () => {
  const actual = jest.requireActual('../model/heroCanvasEvents');
  return { ...actual, saveCanvasEvents: jest.fn(actual.saveCanvasEvents) };
});
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 54, bottom: 34, left: 0, right: 0 }) }));

beforeEach(() => {
  jest.mocked(useDeviceEvents).mockReturnValue({ events: [], connected: false, googleConnected: false, loading: false, error: '', refresh: jest.fn() });
  const values = new Map<string, string>();
  jest.mocked(localStorageClient.getJson).mockImplementation(key => JSON.parse(values.get(key) ?? 'null'));
  jest.mocked(localStorageClient.setJson).mockImplementation((key, value) => { values.set(key, JSON.stringify(value)); });
  jest.mocked(localStorageClient.getItemRaw).mockImplementation(key => key.startsWith('pokit:canvas-events:') || key.endsWith(':colors') ? values.get(key) ?? null
    : key === 'pokit:linked-calendar-stars-v1' ? null : 'Saved story');
  mockPro = false;
  mockClipTheme = undefined;
  jest.clearAllMocks();
});
afterEach(() => jest.restoreAllMocks());

it('reveals the camera after the clip and the first guided dice roll only', () => {
  jest.spyOn(installGuides, 'firstInstallGuidesEnabled').mockReturnValue(true);
  const key = 'pokit:diary-writing-guide:v1';
  let step = 'clip';
  const photoKey = 'pokit:photo-add-guide:v1';
  let photo: string | null = null;
  const read = jest.mocked(localStorageClient.getItemRaw);
  const write = jest.mocked(localStorageClient.setItemRaw);
  const previousRead = read.getMockImplementation()!;
  const previousWrite = write.getMockImplementation();
  read.mockImplementation(name => name === key ? step : name === photoKey ? photo : name === 'pokit:canvas-note:2026-12-13' ? null : previousRead(name));
  write.mockImplementation((name, value) => {
    if (name === key) step = value;
    else if (name === photoKey) photo = value;
    else previousWrite?.(name, value);
  });
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<HeroCanvasNote date="2026-12-13" ink="#222" initialHeight={800} />); });
    act(() => tree.root.findByProps({ testID: 'hero-canvas-note' }).props.onMessage({
      nativeEvent: { data: JSON.stringify({ type: 'initialized' }) },
    }));
    expect(tree.root.findByProps({ testID: 'diary-writing-guide-clip' })).toBeDefined();
    expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-dice' })).toHaveLength(0);
    act(() => tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.onAccessibilityAction());
    expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-clip' })).toHaveLength(0);
    expect(tree.root.findByProps({ testID: 'diary-writing-guide-dice' })).toBeDefined();
    act(() => tree.root.findByProps({ testID: 'hero-writing-prompt-dice' }).props.onPress());
    expect(step).toBe('done');
    expect(photo).toBe('pending');
    expect(tree.root.findAllByProps({ testID: 'diary-writing-guide-dice' })).toHaveLength(0);
    const handle = () => tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props;
    expect(handle().accessibilityState.expanded).toBe(false);
    act(() => handle().onAccessibilityAction());
    act(() => tree.root.findByProps({ testID: 'hero-writing-prompt-dice' }).props.onPress());
    expect(handle().accessibilityState.expanded).toBe(true);
  } finally {
    act(() => tree?.unmount());
    read.mockImplementation(previousRead);
    write.mockImplementation(previousWrite ?? (() => {}));
  }
});

it('bottom-aligns the hand-drawn clip artwork against the reading panel', () => {
  mockClipTheme = { source: 1 };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-12-13" ink="#222" initialHeight={800} />); });
  try {
    const clip = tree.root.findByProps({ testID: 'hero-canvas-blue-clip' });
    expect(clip.props.contentPosition).toBe('bottom');
    const handle = tree.root.findByProps({ testID: 'hero-canvas-clip-handle' });
    const holder = tree.root.findAll(node => node.props.style?.width === 76 && typeof node.props.style.top?.__getValue === 'function')[0];
    const panel = tree.root.findByProps({ testID: 'hero-canvas-reading-panel' });
    const bottom = holder.props.style.top.__getValue() + (handle.props.style.height + clip.props.style.height) / 2;
    expect(bottom - panel.props.style.top.__getValue()).toBe(2);
  } finally {
    act(() => tree.unmount());
  }
});

it('shows linked events across the selected month and filters every date by provider', () => {
  const google = { id: 'g1', calendarId: 'google:account', sourceName: 'Google', title: 'Meeting',
    startDate: '2026-12-09T10:00:00', endDate: '2026-12-09T11:00:00' };
  const apple = { id: 'a1', calendarId: 'personal', sourceName: 'iCloud', title: 'Trip', allDay: true,
    startDate: '2026-12-08T00:00:00', endDate: '2026-12-10T00:00:00' };
  const nextMonth = { ...google, id: 'g2', startDate: '2027-01-01T00:00:00', endDate: '2027-01-01T01:00:00' };
  jest.mocked(useDeviceEvents).mockReturnValue({ events: [google, apple, nextMonth], connected: true, googleConnected: true,
    loading: false, error: '', refresh: jest.fn() });
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-12-18" ink="#222" initialHeight={800} openEvents="calendar" showMonthEvents />); });
  const entries = () => tree.root.findByProps({ testID: 'hero-canvas-calendar-events' }).props.sections
    .map(({ key, data }: { key: string; data: DeviceEvent[] }) => [key, data.map(event => event.title)]);
  const select = (filter: string) => act(() => tree.root.findByProps({ testID: 'calendar-filter-' + filter }).props.onPress());
  try {
    expect(useDeviceEvents).toHaveBeenCalledWith(2026, 11, expect.any(Boolean));
    expect(entries()).toEqual([['2026-12-08', ['Trip']], ['2026-12-09', ['Trip', 'Meeting']]]);
    expect(tree.root.findAll(node => node.props.children === 'Meeting').length).toBeGreaterThan(0);
    select('Google');
    expect(entries()).toEqual([['2026-12-09', ['Meeting']]]);
    select('Apple');
    expect(entries()).toEqual([['2026-12-08', ['Trip']], ['2026-12-09', ['Trip']]]);
    select('all');
    expect(entries()).toHaveLength(2);
  } finally { act(() => tree.unmount()); }
});

it('opens the requested event day and stars an existing event without losing its details', () => {
  const day = '2026-11-29';
  const event = { id: 'family', title: 'Family dinner', time: '18:00', illustrations: ['cake'] };
  saveCanvasEvents(day, [event]);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date={day} ink="#222222" initialHeight={800} enableImportant openEvents />); });
  try {
    expect(tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.accessibilityState.selected).toBe(true);
    expect(tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.accessibilityState.expanded).toBe(true);
    const star = () => tree.root.findAll(node => node.props.accessibilityRole === 'checkbox' && typeof node.props.onPress === 'function')[0];
    expect(star().props.accessibilityState.checked).toBe(false);
    expect(star().findByType(Path).props.fill).toBe('none');
    act(() => star().props.onPress());
    expect(star().findByType(Path).props.fill).toMatch(/^#[A-F0-9]{6}$/);
    expect(star().findByType(Path).props.fill).not.toBe('#222222');
    expect(localStorageClient.setJson).toHaveBeenLastCalledWith('pokit:canvas-events:' + day, [{ ...event, important: true }]);
    expect(star().props.accessibilityState.checked).toBe(true);
  } finally {
    act(() => tree.unmount());
  }
});

it.each(['story', 'calendar', 'event'].flatMap(tab => [-1000, -40].map(distance => ({ tab, distance }))))('keeps $tab open after an upward drag of $distance', ({ tab, distance }) => {
  let gesture!: PanResponderCallbacks;
  jest.spyOn(PanResponder, 'create').mockImplementation(config => { gesture = config; return { panHandlers: {} }; });
  jest.spyOn(Animated, 'spring').mockImplementation((value, config) => ({ start: () => { (value as Animated.Value).setValue(config.toValue as number); }, stop: jest.fn(), reset: jest.fn() }));
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-10" ink="#222222" />); });
  const canvas = tree.root.findAllByType(View).find(node => node.props.onLayout && node.props.style?.flex === 1)!;
  act(() => canvas.props.onLayout({ nativeEvent: { layout: { height: 800 } } }));
  act(() => tree.root.findByProps({ testID: `hero-canvas-tab-${tab}` }).props.onPress());
  const top = () => tree.root.findByProps({ testID: 'hero-canvas-reading-panel' }).props.style.top.__getValue();
  expect(top()).toBe(582);
  act(() => gesture.onPanResponderGrant!({} as any, {} as any));
  act(() => gesture.onPanResponderMove!({} as any, { dy: distance } as any));
  expect(top()).toBe(Math.max(58, 582 + distance));
  act(() => gesture.onPanResponderRelease!({} as any, { dy: distance, dx: 0, vy: 1 } as any));
  expect(tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.accessibilityState.expanded).toBe(true);
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:canvas-panel-expanded', true);
  expect(top()).toBe(58); // remains below the date after release
  act(() => canvas.props.onLayout({ nativeEvent: { layout: { height: 800 } } }));
  expect(top()).toBe(58);
  expect(tree.root.findAll(node => typeof node.props.onFocusChange === 'function' && typeof node.props.storageKey === 'string')[0].props.storageKey).toBe('pokit:canvas-note:2026-11-10');
  const panel = tree.root.findByProps({ testID: 'hero-canvas-reading-panel' });
  const contentId = tab === 'calendar' ? 'hero-canvas-calendar-events' : tab === 'event' ? 'hero-canvas-own-events' : 'hero-canvas-note';
  expect(panel.findByProps({ testID: contentId })).toBeDefined();
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-story' }).props.onPress());
  expect(top()).toBe(58);
  act(() => tree.root.findByProps({ testID: `hero-canvas-tab-${tab}` }).props.onPress());
  expect(top()).toBe(58);
  act(() => gesture.onPanResponderGrant!({} as any, {} as any));
  // Moving past the collapsed panel leaves just the 60-point handle area.
  act(() => gesture.onPanResponderMove!({} as any, { dy: 524 } as any));
  expect(top()).toBe(582);
  act(() => gesture.onPanResponderMove!({} as any, { dy: 1000 } as any));
  expect(top()).toBe(740);
  act(() => gesture.onPanResponderRelease!({} as any, { dy: 1000, dx: 0, vy: 1 } as any));
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:canvas-panel-lowered', true);
  expect(tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.accessibilityState.expanded).toBe(false);
  expect(localStorageClient.setItemRaw).not.toHaveBeenCalled();
  act(() => tree.unmount());
  jest.restoreAllMocks();
});

it('clips the movable pocket above the reading panel throughout an upward drag', () => {
  let gesture!: PanResponderCallbacks;
  jest.spyOn(PanResponder, 'create').mockImplementation(config => { gesture = config; return { panHandlers: {} }; });
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-10" ink="#222222" initialHeight={800} />); });
  try {
    const pocketArea = tree.root.findByProps({ testID: 'hero-canvas-pocket-area' });
    const panel = tree.root.findByProps({ testID: 'hero-canvas-reading-panel' });
    const clipHeight = () => pocketArea.props.style.height.__getValue();
    expect(pocketArea.props.style.overflow).toBe('hidden');
    expect(clipHeight()).toBe(582);
    act(() => gesture.onPanResponderGrant!({} as any, {} as any));
    act(() => gesture.onPanResponderMove!({} as any, { dy: -120 } as any));
    expect(clipHeight()).toBeLessThan(582);
    expect(clipHeight()).toBe(panel.props.style.top.__getValue());
  } finally {
    act(() => tree.unmount());
  }
});

it('restores the expanded panel on another date without a collapsed first render', () => {
  jest.mocked(localStorageClient.getJson).mockImplementation(key => key === 'pokit:canvas-panel-expanded' ? true : null);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-11" ink="#222222" />); });
  const canvas = tree.root.findAllByType(View).find(node => node.props.onLayout && node.props.style?.flex === 1)!;
  act(() => canvas.props.onLayout({ nativeEvent: { layout: { height: 800 } } }));
  expect(tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.accessibilityState.expanded).toBe(true);
  expect(tree.root.findByProps({ testID: 'hero-canvas-reading-panel' }).props.style.top.__getValue()).toBe(58);
  act(() => tree.unmount());
});

it('shows time controls only while editing and deletes only the confirmed event', () => {
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => {});
  const events = [{ id: 'one', title: 'First', time: '09:00' }, { id: 'two', title: 'Second' }];
  saveCanvasEvents('2026-11-11', events);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-11" ink="#222222" />); });
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-event-time' })).toHaveLength(0);
  act(() => tree.root.findByProps({ testID: 'hero-event-delete-one' }).props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-event-delete-one' }).length).toBeGreaterThan(0);
  const buttons = alert.mock.calls[0][2] as any[];
  act(() => buttons.find(button => button.style === 'destructive').onPress());
  expect(saveCanvasEvents).toHaveBeenLastCalledWith('2026-11-11', [events[1]]);
  expect(tree.root.findAllByProps({ testID: 'hero-event-delete-one' })).toHaveLength(0);
  act(() => tree.root.findByType(EventTitleField).props.onFocus());
  expect(tree.root.findAllByProps({ testID: 'hero-event-time' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
  alert.mockRestore();
});


it('places the return action inside the editing canvas and keeps it tappable above the input', () => {
  const back = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-14" ink="#222222" returnAction={<Pressable testID="note-back" onPress={back} />} />); });
  try {
    expect(tree.root.findAllByProps({ testID: 'hero-canvas-recording-return' })).toHaveLength(0);
    act(() => tree.root.findByProps({ testID: 'hero-canvas-clip-handle' }).props.onAccessibilityAction());
    const expandedAction = tree.root.findByProps({ testID: 'hero-canvas-expanded-return' });
    expect(expandedAction.props.style.right).toBe(20);
    expect(expandedAction.props.style.top).toBe(64);
    act(() => expandedAction.findAllByProps({ testID: 'note-back' })[0].props.onPress());
    expect(back).toHaveBeenCalledTimes(1);
    back.mockClear();
    act(() => tree.root.findAll(node => typeof node.props.onFocusChange === 'function' && typeof node.props.storageKey === 'string')[0].props.onFocusChange(true));
    const action = tree.root.findByProps({ testID: 'hero-canvas-recording-return' });
    expect(action.props.style.top).toBe(64);
    expect(action.props.style.zIndex).toBe(30);
    act(() => action.findAllByProps({ testID: 'note-back' })[0].props.onPress());
    expect(back).toHaveBeenCalledTimes(1);
  } finally { act(() => tree.unmount()); }
});

it.each(['pen', 'paper'] as const)('keeps %s color editing available after Pro expires', kind => {
  mockPro = true;
  let tree!: ReactTestRenderer;
  const component = <HeroCanvasNote date="2026-11-21" ink="#222222" />;
  act(() => { tree = create(component); });
  const note = tree.root.findAll(node => typeof node.props.onFocusChange === 'function' && typeof node.props.storageKey === 'string')[0];
  act(() => note.props.onFocusChange(true));
  const label = kind === 'pen' ? '글자색' : '배경색';
  const button = () => tree.root.findAll(node => node.props.accessibilityRole === 'button' && typeof node.props.onPress === 'function' &&
    node.findAll(child => child.props.children === label).length > 0)[0];
  act(() => button().props.onPress());
  const grid = tree.root.findByType(PostItColorGrid);
  const choice = grid.props.choices[0];
  act(() => choice.onSelect());
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:canvas-note:2026-11-21:colors', expect.objectContaining({[kind]: choice.color}));
  mockPro = false;
  jest.mocked(localStorageClient.setJson).mockClear();
  act(() => tree.update(<HeroCanvasNote date="2026-11-21" ink="#222222" />));
  expect(tree.root.findAllByType(PostItColorGrid)).toHaveLength(0);
  jest.mocked(router.push).mockClear();
  act(() => button().props.onPress());
  expect(tree.root.findAllByType(PostItColorGrid)).toHaveLength(1);
  expect(router.push).not.toHaveBeenCalled();
  const next = tree.root.findByType(PostItColorGrid).props.choices[1];
  act(() => next.onSelect());
  expect(localStorageClient.setJson).toHaveBeenCalledWith('pokit:canvas-note:2026-11-21:colors', expect.objectContaining({ [kind]: next.color }));
  expect(router.push).not.toHaveBeenCalled();
  act(() => tree.unmount());
});
it.each([false, true].flatMap(pro => ['mono', 'color'].map(mode => ({ pro, mode }))))('allows $mode illustrations with Pro=$pro', ({ pro, mode }) => {
  mockPro = pro;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-21" ink="#222222" />); });
  act(() => tree.root.findAll(node => typeof node.props.onFocusChange === 'function' && typeof node.props.storageKey === 'string')[0].props.onFocusChange(true));
  act(() => tree.root.findByProps({testID:'hero-canvas-illustrations'}).props.onPress());
  expect(tree.root.findByProps({testID:'hero-canvas-illustrations'}).props.accessibilityState.expanded).toBe(true);
  expect(router.push).not.toHaveBeenCalled();
  act(() => tree.root.findByProps({ testID: `hero-illustration-tab-${mode}` }).props.onPress());
  expect(router.push).not.toHaveBeenCalled();
  const picker = tree.root.findByProps({ testID: 'hero-canvas-illustration-picker' });
  const item = picker.props.renderItem({ item: picker.props.data[0] });
  act(() => item.props.onPress());
  expect(router.push).not.toHaveBeenCalled();
  act(() => tree.unmount());
});


it('edits a date event in place while keeping its star and identity', () => {
  const day = '2026-11-29';
  const event = { id: 'quick-event', title: 'Family dinner', important: true, time: '18:00' };
  saveCanvasEvents(day, [event]);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date={day} ink="#222222" initialHeight={800} enableImportant openEvents />); });
  const node = (id: string) => tree.root.findByProps({ testID: id });
  try {
    act(() => node('hero-event-edit-quick-event').props.onPress());
    act(() => node('calendar-event-title').props.onChangeText('Dinner reservation'));
    act(() => node('calendar-event-save').props.onPress());
    expect(saveCanvasEvents).toHaveBeenLastCalledWith(day, [{ ...event, title: 'Dinner reservation' }]);
  } finally {
    act(() => tree.unmount());
  }
});

it('opens the original product link from a saved calendar recommendation', async () => {
  const day = '2027-02-14';
  const saved = { name: '차 세트', description: '생일 선물', url: 'https://example.com/tea', linkLabel: 'assistant.viewProduct' as const };
  const event = { id: 'gift', title: saved.name, recommendation: saved };
  saveCanvasEvents(day, [event]);
  const alert = jest.spyOn(AppAlert, 'alert');
  const open = jest.spyOn(webLinks, 'openWebLink').mockResolvedValue(true);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date={day} ink="#222222" openEvents />); });
  try {
    const label = tree.root.findAll(node => node.props.children?.includes?.(saved.name) && node.props.children?.includes?.(' ›'))[0];
    let button = label;
    while (button && typeof button.props.onPress !== 'function') button = button.parent!;
    act(() => button.props.onPress());
    const [title, description, actions] = alert.mock.lastCall as [string, string, { onPress?: () => Promise<void> }[]];
    expect([title, description]).toEqual([saved.name, saved.description]);
    await actions[1].onPress!();
    expect(open).toHaveBeenCalledWith(saved.url);
  } finally {
    act(() => tree.unmount());
  }
});

it('shows a previous day’s full story alongside the selected day editor without a tap', () => {
  const select = jest.fn();
  const entry = { date: '2026-12-09', text: '첫눈이 내렸다.\n오래 걷고 싶었다.', icons: [] };
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-12-10" ink="#222" storyDays={[entry]} onStoryDatePress={select} />); });
  try {
    const feed = tree.root.findByProps({ testID: 'hero-month-story-entries' });
    expect(feed.findAll(node => node.props.children?.includes?.(entry.text)).length).toBeGreaterThan(0);
    expect(tree.root.findAll(node => node.props.storageKey === 'pokit:canvas-note:2026-12-10').length).toBeGreaterThan(0);
    expect(select).not.toHaveBeenCalled();
    act(() => feed.findAll(node => node.props.accessibilityRole === 'button')[0].props.onPress());
    expect(select).toHaveBeenCalledWith(entry.date);
  } finally {
    act(() => tree.unmount());
  }
});

it('shows each date’s own paper and ink in the month feed, including unstyled days', () => {
  const days = ['23', '22', '21'].map(day => ({ date: '2026-12-' + day, text: day, icons: [] }));
  localStorageClient.setJson('pokit:canvas-note:2026-12-31:colors', { pen: '#365444', paper: '#FFF8E8' });
  localStorageClient.setJson('pokit:canvas-note:2026-12-23:colors', { paper: '#BBE4DB', pen: '#234C67' });
  localStorageClient.setJson('pokit:canvas-note:2026-12-21:colors', { paper: '#222222' });
  let tree!: ReactTestRenderer;
  const render = (start: number) => <HeroCanvasNote date="2026-12-31" ink="#333333"
    storyDays={days.slice(start)} onStoryDatePress={() => {}} />;
  const find = (testID: string) => tree.root.findByProps({ testID });
  const colors = (day: typeof days[number]) => {
    const row = find('hero-story-day-' + day.date);
    return [StyleSheet.flatten(row.props.style).backgroundColor, row.findByProps({ document: day }).props.ink];
  };
  try {
    act(() => { tree = create(render(0)); });
    expect(StyleSheet.flatten(find('hero-story-selected-day').props.style).backgroundColor).toBe('#FFF8E8');
    expect(tree.root.findByProps({ storageKey: 'pokit:canvas-note:2026-12-31' }).props.ink).toBe('#365444');
    expect(tree.root.findAllByProps({ testID: 'hero-canvas-colored-paper' })).toHaveLength(0);
    expect(colors(days[0])).toEqual(['#BBE4DB', '#234C67']);
    expect(colors(days[1])).toEqual([undefined, '#333333']);
    act(() => tree.update(render(1)));
    expect(colors(days[2])).toEqual(['#222222', '#FFFFFF']);
  } finally { act(() => tree.unmount()); }
});

it('keeps both colors through date changes and reopening, and clears only the chosen field', () => {
  mockPro = true;
  const first = '2026-12-23', second = '2026-12-31';
  const render = (date: string) => <HeroCanvasNote date={date} ink="#333333" onStoryDatePress={() => {}}
    storyDays={[{ date: date === first ? second : first, text: 'Another date', icons: [] }]} />;
  let tree!: ReactTestRenderer;
  const editor = (date: string) => tree.root.findByProps({ storageKey: 'pokit:canvas-note:' + date });
  const find = (testID: string) => tree.root.findByProps({ testID });
  const choose = (field: 'pen' | 'paper', color?: string) => {
    act(() => find('hero-canvas-color-' + field).props.onPress());
    const grid = tree.root.findByType(PostItColorGrid);
    act(() => {
      if (color) grid.props.choices.find((item: { color: string }) => item.color === color).onSelect();
      else grid.props.onClear();
    });
  };
  try {
    act(() => { tree = create(render(first)); });
    act(() => editor(first).props.onFocusChange(true));
    choose('paper', '#BBE4DB');
    choose('pen', '#234C67');
    act(() => editor(first).props.onFocusChange(false));
    act(() => tree.update(render(second)));
    expect(editor(second).props.ink).toBe('#333333');
    expect(StyleSheet.flatten(find('hero-story-selected-day').props.style).backgroundColor).toBeUndefined();
    act(() => editor(second).props.onFocusChange(true));
    choose('pen', '#365444');
    choose('paper', '#FFF8E8');
    act(() => tree.unmount());
    act(() => { tree = create(render(first)); });
    expect(editor(first).props.ink).toBe('#234C67');
    expect(StyleSheet.flatten(find('hero-story-selected-day').props.style).backgroundColor).toBe('#BBE4DB');
    expect(StyleSheet.flatten(find('hero-story-day-' + second).props.style).backgroundColor).toBe('#FFF8E8');
    act(() => editor(first).props.onFocusChange(true));
    choose('paper');
    expect(editor(first).props.ink).toBe('#234C67');
    expect(localStorageClient.getJson('pokit:canvas-note:' + first + ':colors')).toEqual({ pen: '#234C67' });
    expect(localStorageClient.getJson('pokit:canvas-note:' + second + ':colors')).toEqual({ pen: '#365444', paper: '#FFF8E8' });
  } finally { act(() => tree.unmount()); }
});

it('lays out only the first two long entries on opening a full month', () => {
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: '2026-12-' + String(30 - i).padStart(2, '0'), icons: [], text: 'A long day. '.repeat(350) + i,
  }));
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-12-31" ink="#222" initialHeight={800} storyDays={days} onStoryDatePress={() => {}} />); });
  try {
    const feed = tree.root.findByProps({ testID: 'hero-month-story-entries' });
    const rendered = days.filter(day => feed.findAll(node => node.props.children === day.text).length);
    expect(rendered.map(item => item.date)).toEqual(['2026-12-30', '2026-12-29']);
    expect(feed.props.data).toHaveLength(30);
  } finally { act(() => tree.unmount()); }
});

it('groups the selected month’s events by their saved dates and edits the correct day even when IDs repeat', () => {
  const selected = '2026-12-11', earlier = '2026-12-09', later = '2026-12-31';
  const selectedEvent = { id: 'same-id', title: 'Coffee', time: '10:30' };
  const earlierEvent = { id: 'same-id', title: 'Bookshop', time: '11:30' };
  const lunch = { id: 'lunch', title: 'Lunch', time: '13:00' };
  saveCanvasEvents(selected, [selectedEvent]);
  saveCanvasEvents(earlier, [lunch, earlierEvent]);
  saveCanvasEvents(later, [{ id: 'party', title: 'Party' }]);
  saveCanvasEvents('2027-01-01', [{ id: 'next', title: 'Next month' }]);
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => {});
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date={selected} ink="#222222" showMonthEvents enableImportant openEvents />); });
  const sections = () => tree.root.findByProps({ testID: 'hero-canvas-event-list' }).props.sections;
  const row = () => tree.root.find(node => node.props.date === earlier && node.props.event?.id === earlierEvent.id);
  try {
    expect(sections().map((section: { key: string }) => section.key)).toEqual([selected, earlier, later]);
    expect(sections()[1].data).toEqual([earlierEvent, lunch]);
    act(() => row().findAll(node => node.props.accessibilityRole === 'checkbox' && typeof node.props.onPress === 'function')[0].props.onPress());
    expect(readCanvasEvents(earlier)[1].important).toBe(true);
    act(() => row().findByProps({ testID: 'hero-event-edit-same-id' }).props.onPress());
    act(() => tree.root.findByProps({ testID: 'calendar-event-title' }).props.onChangeText('Book signing'));
    act(() => tree.root.findByProps({ testID: 'calendar-event-save' }).props.onPress());
    expect(sections()[1].data[0]).toMatchObject({ ...earlierEvent, title: 'Book signing', important: true });
    act(() => row().findByProps({ testID: 'hero-event-delete-same-id' }).props.onPress());
    const buttons = alert.mock.lastCall![2] as { style: string; onPress?: () => void }[];
    act(() => buttons.find(button => button.style === 'destructive')!.onPress!());
    expect(sections()[1].data).toEqual([lunch]);
    expect(readCanvasEvents(selected)).toEqual([selectedEvent]);
    act(() => saveCanvasEvents(earlier, []));
    expect(sections().map((section: { key: string }) => section.key)).toEqual([selected, later]);
  } finally { act(() => tree.unmount()); }
});

it('shows other dates on an empty day and adds a new event to that day', () => {
  const selected = '2028-02-26', leapDay = '2028-02-29';
  saveCanvasEvents(leapDay, [{ id: 'leap', title: 'Leap day' }]);
  saveCanvasEvents('2028-03-01', [{ id: 'march', title: 'Spring' }]);
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date={selected} ink="#222222" showMonthEvents openEvents />); });
  const dates = () => tree.root.findByProps({ testID: 'hero-canvas-event-list' }).props.sections.map((section: { key: string }) => section.key);
  try {
    expect(dates()).toEqual([leapDay]);
    act(() => tree.root.findByType(EventTitleField).props.onFocus());
    act(() => tree.root.findByType(EventTitleField).props.onText({ text: 'A new event', icons: [] }));
    act(() => tree.root.findByProps({ testID: 'hero-canvas-edit-done' }).props.onPress());
    expect(dates()).toEqual([selected, leapDay]);
    expect(readCanvasEvents(selected)[0].title).toBe('A new event');
    expect(readCanvasEvents(leapDay)).toEqual([{ id: 'leap', title: 'Leap day' }]);
  } finally { act(() => tree.unmount()); }
});
