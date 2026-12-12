jest.mock('react-native-purchases', () => ({}));
jest.mock('react-native-purchases-ui', () => ({}));
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('react-native-reanimated', () => ({ __esModule: true, default: jest.requireActual('react-native').Animated, Easing: jest.requireActual('react-native').Easing, ReduceMotion: { System: 'system' }, useAnimatedStyle: (style: () => unknown) => style(), withTiming: (value: number) => value }));
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { SectionList } from 'react-native';
import { HeroCanvasNote } from './HeroCanvasNote';
const mockJobs: { work: () => void; cancelled: boolean }[] = [];
jest.mock('@shared/lib/scheduleIdleTask', () => ({ scheduleIdleTask: (work: () => void) => { const job = { work, cancelled: false }; mockJobs.push(job); return { cancel: () => { job.cancelled = true; } }; } }));
jest.mock('../model/diaryTheme', () => ({ useDiaryTheme: () => undefined }));
jest.mock('./HeroInlineNote', () => ({ HeroInlineNote: 'InlineNote' }));
jest.mock('./HeroMiniMemo', () => ({ HeroMiniMemo: () => null }));
jest.mock('./HeroMovablePocket', () => ({ HeroMovablePocket: () => null }));
jest.mock('./HeroTrashIcon', () => ({ HeroTrashIcon: () => null }));
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: () => false, useSubscriptionStore: Object.assign(() => false, { getState: () => ({}) }) }));
const mockLinkedEvents: import('@features/apple-calendar/calendarDates').DeviceEvent[] = [];
jest.mock('@features/apple-calendar/useDeviceEvents', () => ({ useDeviceEvents: () => ({ connected: mockLinkedEvents.length > 0, loading: false, events: mockLinkedEvents, refresh: jest.fn() }) }));
jest.mock('../model/heroCanvasEvents', () => ({ ...jest.requireActual('../model/heroCanvasEvents'), saveCanvasEvents: jest.fn() }));
jest.mock('@shared/ui/native-hhmm-wheel-picker/NativeHhmmWheelPicker', () => ({ NativeHhmmWheelPicker: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 54, bottom: 34, left: 0, right: 0 }) }));
const mockStoredEvents = JSON.stringify(Array.from({ length: 1000 }, (_, i) => ({ id: String(i), title: 'Event ' + i })));
jest.mock('@shared/lib/storage/localStorageClient', () => ({ localStorageClient: {
  getJson: () => null, getItemRaw: (key: string) => key === 'pokit:canvas-events:2026-11-15' ? mockStoredEvents : null,
  setJson: jest.fn(), setItemRaw: jest.fn(), removeItem: jest.fn(),
} }));
function finishJobs() { act(() => { for (const job of mockJobs.splice(0)) if (!job.cancelled) job.work(); }); }
it('retains the monthly list across three visits and mounts a bounded batch of 1000 events', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-15" ink="#222222" showMonthEvents />); });
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-events-skeleton' }).length).toBeGreaterThan(0);
  finishJobs();
  expect(tree.root.findAllByProps({ testID: 'hero-events-skeleton' })).toHaveLength(0);
  const list = tree.root.findByType(SectionList);
  expect(list.props.sections[0].data).toHaveLength(1000);
  const rows = tree.root.findAll(node => typeof node.props.testID === 'string' && /^hero-event-delete-/.test(node.props.testID));
  // Each host and Pressable can share the testID; unique IDs count actual rows.
  expect(new Set(rows.map(row => row.props.testID)).size).toBeLessThanOrEqual(8);
  expect(rows.length).toBeGreaterThan(0);
  const sections = list.props.sections;
  for (let i = 0; i < 3; i++) {
    act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-story' }).props.onPress());
    act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.onPress());
    expect(tree.root.findByType(SectionList)).toBe(list);
    expect(list.props.sections).toBe(sections);
    expect(tree.root.findAllByProps({ testID: 'hero-event-title' })).toHaveLength(0);
  }
  act(() => tree.root.findByProps({ testID: 'hero-event-title-preview' }).props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-event-title' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});
it('cancels an old date load instead of showing its events on a new date', () => {
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-15" ink="#222222" />); });
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.onPress());
  act(() => tree.update(<HeroCanvasNote date="2026-11-16" ink="#222222" />));
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-event' }).props.onPress());
  finishJobs();
  expect(tree.root.findByType(SectionList).props.sections).toEqual([]);
  act(() => tree.unmount());
});

it('filters the daily list by calendar and restores both providers with All', () => {
  for (const name of ['Google', 'iCloud']) {
    mockLinkedEvents.push({ id: name, calendarId: name, sourceName: name, title: name + ' entry', startDate: '2026-11-15T09:00:00', endDate: '2026-11-15T10:00:00' });
  }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<HeroCanvasNote date="2026-11-15" ink="#222222" />); });
  act(() => tree.root.findByProps({ testID: 'hero-canvas-tab-calendar' }).props.onPress());
  const visible = () => ['Google', 'iCloud'].filter(name => tree.root.findAllByProps({ children: name + ' entry' }).length);
  expect(visible()).toEqual(['Google', 'iCloud']);
  for (const [filter, expected] of [['Google', ['Google']], ['Apple', ['iCloud']], ['all', ['Google', 'iCloud']]] as const) {
    act(() => tree.root.findByProps({ testID: `calendar-filter-${filter}` }).props.onPress());
    expect(visible()).toEqual(expected);
  }
  act(() => tree.unmount());
  mockLinkedEvents.length = 0;
});
