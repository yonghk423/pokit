import { useLayoutEffect } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { deviceEvents, useAppleCalendar } from './appleCalendar';
import type { DeviceEvent } from './calendarDates';
import { googleEvents, useGoogleCalendar } from './googleCalendar';
import { useDeviceEvents } from './useDeviceEvents';

let mockPro = true;
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => mockPro, useSubscriptionStore: (select: () => boolean) => select(),
}));
jest.mock('./appleCalendar', () => ({ ...jest.requireActual('./appleCalendar'), deviceEvents: jest.fn() }));
jest.mock('./googleCalendar', () => ({ ...jest.requireActual('./googleCalendar'), googleEvents: jest.fn() }));
jest.mock('./googleTasks', () => ({ googleTasks: jest.fn() }));

const event: DeviceEvent = { id: '1', title: 'Meeting', calendarId: 'work',
  startDate: new Date(2026, 10, 15, 10), endDate: new Date(2026, 10, 15, 11) };
const originalAccess = FEATURE_FLAGS.googleCalendarFreeDuringReview;
let tree: ReactTestRenderer;
let result: ReturnType<typeof useDeviceEvents>;
const frames: typeof result[] = [];
const changes = new Set<(state: AppStateStatus) => void>();
function Host({ month = 10, nearby = true, enabled = true } = {}) {
  const current = useDeviceEvents(2026, month, true, enabled, nearby);
  useLayoutEffect(() => {
    result = current;
    frames.push(current);
  });
  return null;
}

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, handler) => {
    changes.add(handler);
    return { remove: () => { changes.delete(handler); } };
  });
  jest.mocked(deviceEvents).mockReset();
  jest.mocked(googleEvents).mockReset();
  frames.length = 0;
  mockPro = true;
  useAppleCalendar.setState({ ids: ['work'], disconnected: false });
  useGoogleCalendar.setState({ email: null, tasksEmail: null });
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
  FEATURE_FLAGS.googleCalendarFreeDuringReview = originalAccess;
  expect(changes.size).toBe(0);
});

it('starts pending, shares a single read across calendar and widget, and revalidates without an empty frame', async () => {
  let finish!: (events: DeviceEvent[]) => void;
  jest.mocked(deviceEvents).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { tree = create(<><Host /><Host /><Host nearby={false} /></>); });
  expect(frames.every(frame => frame.loading)).toBe(true);
  expect(deviceEvents).toHaveBeenCalledTimes(1);
  await act(async () => { finish([event]); });
  expect(result.loading).toBe(false);
  expect(result.events).toEqual([event]);
  act(() => tree.unmount());
  frames.length = 0;
  await act(async () => { tree = create(<Host nearby={false} />); });
  expect(deviceEvents).toHaveBeenCalledTimes(2);
  expect(frames[0]).toMatchObject({ loading: false, events: [event] });
  await act(async () => { finish([]); });
  expect(result).toMatchObject({ loading: false, events: [] });
  // A confirmed empty month is also a valid snapshot.
  await act(async () => { void result.refresh(); });
  expect(result.loading).toBe(false);
  await act(async () => { finish([event]); });
  expect(result.events).toEqual([event]);
});

it('keeps nearby events on month changes and ignores old connections, even after reconnecting', async () => {
  const finishes: ((events: DeviceEvent[]) => void)[] = [];
  jest.mocked(deviceEvents).mockImplementation(() => new Promise(resolve => finishes.push(resolve)));
  await act(async () => { tree = create(<Host />); });
  await act(async () => { finishes[0]([event]); });
  await act(async () => { tree.update(<Host month={11} />); });
  expect(result).toMatchObject({ loading: false, events: [event] });
  act(() => useAppleCalendar.setState({ ids: [] }));
  expect(result).toMatchObject({ connected: false, loading: false, events: [] });
  act(() => useAppleCalendar.setState({ ids: ['work'] }));
  expect(result).toMatchObject({ loading: true, events: [] });
  await act(async () => { finishes[1]([event]); });
  expect(result).toMatchObject({ loading: true, events: [] });
  await act(async () => { finishes[2]([]); });
  expect(result).toMatchObject({ loading: false, events: [] });
});

it('does not settle a year-end week with an adjacent read missing January', async () => {
  const finishes: ((events: DeviceEvent[]) => void)[] = [];
  jest.mocked(deviceEvents).mockImplementation(() => new Promise(resolve => finishes.push(resolve)));
  await act(async () => { tree = create(<><Host month={10} /><Host month={11} /></>); });
  const december = { ...event, startDate: new Date(2026, 11, 29), endDate: new Date(2026, 11, 30) };
  const january = { ...event, id: '2', startDate: new Date(2027, 0, 1), endDate: new Date(2027, 0, 2) };
  await act(async () => { finishes[0]([december]); });
  await act(async () => { tree.update(<><Host month={10} /><Host month={11} /></>); });
  expect(result.loading).toBe(true);
  await act(async () => { finishes[1]([december, january]); });
  expect(result).toMatchObject({ loading: false, events: [december, january] });
});

it('refreshes once on foreground without rendering again for identical data', async () => {
  const change = (state: AppStateStatus) => changes.forEach(listener => listener(state));
  jest.mocked(deviceEvents).mockImplementation(async () => [{ ...event }]);
  await act(async () => { tree = create(<><Host /><Host /></>); });
  const renders = frames.length;
  await act(async () => { change('inactive'); change('active'); });
  expect(deviceEvents).toHaveBeenCalledTimes(1);
  await act(async () => { change('background'); change('inactive'); change('active'); });
  expect(deviceEvents).toHaveBeenCalledTimes(2);
  expect(frames).toHaveLength(renders);
  expect(result.events).toEqual([event]);
});

it('drops Google results on access expiry while retaining the free Apple calendar and saved selections', async () => {
  FEATURE_FLAGS.googleCalendarFreeDuringReview = false;
  useGoogleCalendar.setState({ email: 'saved@example.com' });
  const google = { ...event, calendarId: 'google:saved@example.com', id: 'google:1' };
  jest.mocked(deviceEvents).mockResolvedValue([event]);
  jest.mocked(googleEvents).mockResolvedValue([google]);
  await act(async () => { tree = create(<Host />); });
  expect(result.events).toEqual([google, event]);
  let finish!: (events: DeviceEvent[]) => void;
  jest.mocked(googleEvents).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { void result.refresh(); });
  mockPro = false;
  await act(async () => { tree.update(<Host />); });
  expect(result.events).toEqual([event]);
  await act(async () => { finish([google]); });
  expect(result.events).toEqual([event]);
  expect(googleEvents).toHaveBeenCalledTimes(2);
  expect(useGoogleCalendar.getState().email).toBe('saved@example.com');
});
