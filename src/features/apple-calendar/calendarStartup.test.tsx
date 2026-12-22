import { useLayoutEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { googleSdk } from '../googleSignin';
import { hydrateAppleCalendar } from './appleCalendar';
import { hydrateGoogleCalendar, useGoogleCalendar } from './googleCalendar';
import { useDeviceEvents } from './useDeviceEvents';

jest.mock('@features/subscriptions/model/subscriptionStore', () => ({
  selectIsPro: () => true,
  useSubscriptionStore: Object.assign(() => true, { getState: () => ({}) }),
}));
jest.mock('../googleSignin', () => ({ googleSdk: jest.fn() }));
jest.mock('expo-calendar/legacy', () => ({
  EntityTypes: { EVENT: 'event' },
  getCalendarPermissionsAsync: async () => ({ granted: true }),
  getCalendarsAsync: async () => [{ id: 'home', title: 'Home', source: { name: 'iCloud' } }],
  getEventsAsync: async () => [{
    id: 'apple', calendarId: 'home', title: 'Lunch', startDate: '2026-12-12T12:00:00', endDate: '2026-12-12T13:00:00',
  }],
}));

const email = 'calendar@example.com';
const login = { type: 'success', data: { user: { email } } };
const sdk = { signInSilently: jest.fn(), getTokens: jest.fn() };
const response = (items: unknown[]) => ({ ok: true, json: async () => ({ items }) } as Response);
async function fetchPage(input: RequestInfo | URL) {
  const url = String(input);
  if (url.includes('/events?')) return response([{ id: 'meeting', summary: 'Meeting',
    start: { date: '2026-12-12' }, end: { date: '2026-12-13' } }]);
  if (url.includes('/users/@me/lists?')) return response([{ id: 'list', title: 'Tasks' }]);
  if (url.includes('/list/tasks?')) return response([{ id: 'task', title: 'Call', due: '2026-12-12T00:00:00Z' }]);
  throw new Error('Unexpected URL');
}

let tree: ReactTestRenderer;
let result: ReturnType<typeof useDeviceEvents>;
const ids = () => result.events.map(event => event.id);
function Calendar() {
  const current = useDeviceEvents(2026, 11, true, true, true);
  useLayoutEffect(() => { result = current; });
  return null;
}
async function launch() {
  hydrateAppleCalendar();
  hydrateGoogleCalendar();
  await act(async () => { tree = create(<><Calendar /><Calendar /></>); });
}

beforeEach(() => {
  jest.useFakeTimers();
  const saved: Record<string, unknown> = {
    'pokit:apple-calendar-selection:v1': ['home'],
    'pokit:google-calendar-email': email,
    'pokit:google-tasks-email': email,
  };
  jest.spyOn(localStorageClient, 'getJson').mockImplementation(key => saved[key] ?? null);
  jest.mocked(googleSdk).mockReturnValue(sdk as unknown as ReturnType<typeof googleSdk>);
  sdk.signInSilently.mockReset().mockResolvedValue(login);
  sdk.getTokens.mockReset().mockResolvedValue({ accessToken: 'test' });
  jest.spyOn(global, 'fetch').mockImplementation(fetchPage);
});
afterEach(() => {
  act(() => tree?.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it('restores once on cold launch, shows Apple immediately, then adds Google events and tasks', async () => {
  // A second cold restore on iOS can replace the first native completion handler.
  let finishRestore!: (value: typeof login) => void;
  sdk.signInSilently.mockImplementation(() => new Promise(resolve => { finishRestore = resolve; }));
  await launch();
  expect(sdk.signInSilently).toHaveBeenCalledTimes(1);
  expect(ids()).toEqual(['apple']);
  await act(async () => { finishRestore(login); });
  expect(sdk.getTokens).toHaveBeenCalledTimes(1);
  expect(result).toMatchObject({ loading: false, error: '' });
  expect(ids()).toEqual(['google:meeting', 'apple', 'google-task:list:task']);
});

it('releases a stuck native restore so refresh works without reconnecting', async () => {
  sdk.signInSilently.mockImplementationOnce(() => new Promise(() => {}));
  await launch();
  await act(async () => { jest.advanceTimersByTime(20000); });
  expect(result.loading).toBe(false);
  expect(result.error).toBeTruthy();
  expect(ids()).toEqual(['apple']);
  await act(async () => { await result.refresh(); });
  expect(result.error).toBe('');
  expect(ids()).toEqual(['google:meeting', 'apple', 'google-task:list:task']);
});

it('shows both calendars even when Tasks never responds and ignores late responses', async () => {
  let finishTasks!: (value: Response) => void;
  jest.mocked(global.fetch).mockImplementation(input => String(input).includes('/list/tasks?')
    ? new Promise(resolve => { finishTasks = resolve; }) : fetchPage(input));
  await launch();
  expect(ids()).toEqual(['google:meeting', 'apple']);
  await act(async () => { jest.advanceTimersByTime(20000); });
  expect(result.loading).toBe(false);
  expect(result.error).toBeTruthy();
  await act(async () => { finishTasks(response([{ id: 'late', due: '2026-12-12' }])); });
  expect(ids()).toEqual(['google:meeting', 'apple']);
});

it('does not use another account when restoring the saved Google connection', async () => {
  sdk.signInSilently.mockResolvedValue({ type: 'success', data: { user: { email: 'other@example.com' } } });
  await launch();
  expect(useGoogleCalendar.getState().email).toBe(email);
  expect(sdk.getTokens).not.toHaveBeenCalled();
  expect(global.fetch).not.toHaveBeenCalled();
  expect(result.loading).toBe(false);
  expect(ids()).toEqual(['apple']);
});
