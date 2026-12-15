import * as notifications from 'expo-notifications';
import { AppState, Platform } from 'react-native';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { cancelReminder, ensureDefaultReminder, readReminder, refreshReminder, reminderId, scheduleReminder } from './reminder';

jest.mock('./requestDailyRecommendation', () => ({ requestDailyRecommendation: jest.fn() }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(),
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2 },
  setNotificationChannelAsync: jest.fn(), AndroidImportance: { DEFAULT: 3 },
  getAllScheduledNotificationsAsync: jest.fn(), scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(), SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('@shared/lib/i18n', () => ({
  t: (key: string, params?: Record<string, unknown>) => params ? `${key}:${JSON.stringify(params)}` : key,
}));
beforeEach(() => {
  jest.clearAllMocks();
  localStorageClient.removeItem('pokit:diary-assistant:reminder-time');
  localStorageClient.removeItem('pokit:diary-assistant:reminder-enabled');
  localStorageClient.removeItem('pokit:diary-assistant:android-permission-requested');
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
});
const scheduled = () => jest.mocked(notifications.scheduleNotificationAsync).mock.calls.map(([request]) => request);

it('schedules the next two weeks of alarms, including midnight, and cancels every one of them', async () => {
  await scheduleReminder('00:00');
  const requests = scheduled();
  expect(requests).toHaveLength(14);
  expect(requests[0]).toMatchObject({ identifier: reminderId, content: { body: 'assistant.notificationBody', data: { type: reminderId, time: '00:00' } } });
  expect(new Set(requests.map(request => request.identifier)).size).toBe(14);
  const first = (requests[0].trigger as { date: Date }).date;
  expect([first.getHours(), first.getMinutes()]).toEqual([0, 0]);

  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(requests.map(({ identifier }) => ({ identifier })) as never);
  jest.mocked(notifications.cancelScheduledNotificationAsync).mockClear();
  await cancelReminder();
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(14);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  expect(await readReminder()).toEqual({ enabled: false, time: '00:00', blocked: false });
  jest.mocked(notifications.scheduleNotificationAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
});

it('uses the same message for every day instead of the recommendation names', async () => {
  await scheduleReminder('08:30');
  const bodies = scheduled().map(request => request.content.body);
  expect(bodies).toHaveLength(14);
  expect(new Set(bodies)).toEqual(new Set(['assistant.notificationBody']));
});

it('refreshes without asking for permission and skips when there is no existing schedule', async () => {
  await refreshReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([{ identifier: `${reminderId}:2026-12-02`, content: { data: { time: '07:10' } } }] as never);
  await refreshReminder();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '07:10' } } });
});

const undecided = { granted: false, status: 'undetermined', canAskAgain: true, ios: { status: 0 } } as const;
const denied = { granted: false, status: 'denied', canAskAgain: false, ios: { status: 1 } } as const;
const onEntry = () => ensureDefaultReminder({ requestIfUndecided: true });

it('uses 08:00 with existing permission and keeps passive reads silent before the first decision', async () => {
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } } });
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(scheduled() as never);
  jest.mocked(notifications.scheduleNotificationAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

  localStorageClient.removeItem('pokit:diary-assistant:reminder-time');
  localStorageClient.removeItem('pokit:diary-assistant:reminder-enabled');
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(undecided as never);
  await ensureDefaultReminder();
  expect(await readReminder()).toEqual({ enabled: true, blocked: false, time: '08:00' });
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } } });
});

describe('first active app entry', () => {
  const previousState = AppState.currentState;
  const originalPlatform = Platform.OS;
  beforeEach(() => {
    AppState.currentState = 'active';
    jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(undecided as never);
  });
  afterEach(() => {
    AppState.currentState = previousState;
    Object.defineProperty(Platform, 'OS', { value: originalPlatform, configurable: true });
  });

  it('requests alerts and sounds once, including the foreground event caused by the dialog', async () => {
    jest.mocked(notifications.requestPermissionsAsync).mockImplementationOnce(async () => {
      jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
      return { granted: true } as never;
    });
    jest.mocked(notifications.getAllScheduledNotificationsAsync).mockImplementation(async () => scheduled() as never);
    await Promise.all([onEntry(), onEntry()]);
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledWith({ ios: { allowAlert: true, allowSound: true } });
    expect(scheduled()).toHaveLength(14);
    expect(scheduled()[0].content).toMatchObject({ sound: 'default', data: { time: '08:00' } });
    expect(await readReminder()).toEqual({ enabled: true, blocked: false, time: '08:00' });
  });

  it('waits until active, respects denial across launches and schedules after a Settings grant', async () => {
    AppState.currentState = 'background';
    await onEntry();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    AppState.currentState = 'active';
    jest.mocked(notifications.requestPermissionsAsync).mockImplementationOnce(async () => {
      jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(denied as never);
      return denied as never;
    });
    await onEntry();
    await onEntry();
    expect((await readReminder()).blocked).toBe(true);
    expect(scheduled()).toHaveLength(0);
    jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
    await onEntry();
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(scheduled()).toHaveLength(14);
  });

  it('respects disabled reminders and the legacy saved time of an opted-out user', async () => {
    localStorageClient.setItemRaw('pokit:diary-assistant:reminder-time', '07:20');
    await onEntry();
    await cancelReminder();
    await onEntry();
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(scheduled()).toHaveLength(0);
  });

  it('does not automatically repeat a declined Android prompt when the OS still allows asking', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const permission = { granted: false, status: 'denied', canAskAgain: true } as never;
    jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(permission);
    jest.mocked(notifications.requestPermissionsAsync).mockResolvedValue(permission);
    await onEntry();
    await onEntry();
    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledTimes(1);
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect((await readReminder()).blocked).toBe(true);
  });
});

it('asks before scheduling and handles a denial without scheduling', async () => {
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
  jest.mocked(notifications.requestPermissionsAsync).mockResolvedValue({ granted: false } as never);
  expect(await scheduleReminder('08:30')).toBe(false);
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  await expect(scheduleReminder('24:60')).rejects.toThrow();
});

it('reads the OS schedule after a restart and reflects revoked permission', async () => {
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: false } as never);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([{ identifier: `${reminderId}:2026-12-03`, content: { data: { time: '18:23' } } }] as never);
  expect(await readReminder()).toEqual({ enabled: true, blocked: true, time: '18:23' });
});
