import * as notifications from 'expo-notifications';
import { createElement } from 'react';
import { AppState, Platform } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { runStartupPrompt } from '@shared/lib/app-presentation';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { cancelReminder, ensureDefaultReminder, readReminder, reminderId, scheduleReminder, useDailyReminder } from './reminder';

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(),
  IosAuthorizationStatus: { NOT_DETERMINED: 0, DENIED: 1, AUTHORIZED: 2 },
  setNotificationChannelAsync: jest.fn(), AndroidImportance: { DEFAULT: 3 },
  getAllScheduledNotificationsAsync: jest.fn(), scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(), SchedulableTriggerInputTypes: { DAILY: 'daily' },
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

it('registers one daily trigger at local midnight and keeps reminders off after cancellation', async () => {
  await scheduleReminder('00:00');
  expect(scheduled()).toEqual([{
    identifier: reminderId,
    content: {
      title: 'assistant.notificationTitle', body: 'assistant.notificationBody',
      sound: 'default', data: { type: reminderId, time: '00:00' },
    },
    trigger: { type: 'daily', hour: 0, minute: 0, channelId: reminderId },
  }]);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(scheduled() as never);
  await cancelReminder();
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(reminderId);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  expect(await readReminder()).toEqual({ enabled: false, time: '00:00', blocked: false });
  await ensureDefaultReminder();
  expect(scheduled()).toHaveLength(1);
});

const legacy = (identifier: string, time = '07:10') => ({
  identifier, content: { data: { time, type: reminderId } }, trigger: { type: 'timeInterval', repeats: false },
});

it('replaces the first one-off request before removing the 13 dated alarms, leaving other notifications alone', async () => {
  const dated = Array.from({ length: 13 }, (_, i) => legacy(`${reminderId}:2026-12-${i + 10}`));
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([
    legacy(reminderId), ...dated, legacy('other-app-feature'),
  ] as never);
  await ensureDefaultReminder();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(scheduled()).toHaveLength(1);
  expect(scheduled()[0]).toMatchObject({
    identifier: reminderId, content: { data: { time: '07:10' } },
    trigger: { type: 'daily', hour: 7, minute: 10 },
  });
  const cancel = jest.mocked(notifications.cancelScheduledNotificationAsync).mock;
  expect(cancel.calls).toEqual(dated.map(request => [request.identifier]));
  expect(cancel.invocationCallOrder[0]).toBeGreaterThan(jest.mocked(notifications.scheduleNotificationAsync).mock.invocationCallOrder[0]);
});

it('keeps the old alarms if registration fails and retries with the original time on the next entry', async () => {
  const dated = legacy(`${reminderId}:2026-12-21`, '18:23');
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([dated] as never);
  jest.mocked(notifications.scheduleNotificationAsync).mockRejectedValueOnce(new Error('scheduler unavailable'));
  await expect(ensureDefaultReminder()).rejects.toThrow('scheduler unavailable');
  expect(notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  await ensureDefaultReminder();
  expect(scheduled()[1].trigger).toMatchObject({ type: 'daily', hour: 18, minute: 23 });
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(dated.identifier);
});

it('recognizes iOS calendar repeats, even when old dated alarms remain after a time change', async () => {
  await scheduleReminder('08:30');
  const daily = { ...scheduled()[0], trigger: { type: 'calendar', repeats: true, dateComponents: { hour: 8, minute: 30 } } };
  const dated = legacy(`${reminderId}:2026-12-21`);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([dated, daily] as never);
  await ensureDefaultReminder();
  expect((await readReminder()).time).toBe('08:30');
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith(dated.identifier);
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([daily] as never);
  await ensureDefaultReminder();
  expect(scheduled()).toHaveLength(1);
  expect(notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
});

it('changes time under the same ID without canceling, then restores a missing alarm at the saved time', async () => {
  await scheduleReminder('08:00');
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(scheduled() as never);
  await scheduleReminder('21:05');
  expect(scheduled()[1]).toMatchObject({ identifier: reminderId, trigger: { type: 'daily', hour: 21, minute: 5 } });
  expect(notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  await ensureDefaultReminder();
  expect(scheduled()[2]).toEqual(scheduled()[1]);
});

const undecided = { granted: false, status: 'undetermined', canAskAgain: true, ios: { status: 0 } } as const;
const denied = { granted: false, status: 'denied', canAskAgain: false, ios: { status: 1 } } as const;
const onEntry = () => ensureDefaultReminder({ requestIfUndecided: true });

it('asks at first launch after the weather dialog and keeps the daily reminder on resume', async () => {
  const subscribe = jest.spyOn(AppState, 'addEventListener');
  const previousState = AppState.currentState;
  function Root({ ready }: { ready: boolean }) {
    useDailyReminder(ready);
    return null;
  }
  let tree!: ReactTestRenderer;
  let dismissWeather!: () => void;
  const weather = new Promise<void>(resolve => { dismissWeather = resolve; });
  try {
    AppState.currentState = 'active';
    jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(undecided as never);
    jest.mocked(notifications.requestPermissionsAsync).mockImplementationOnce(async () => {
      jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
      return { granted: true } as never;
    });
    jest.mocked(notifications.getAllScheduledNotificationsAsync).mockImplementation(async () => scheduled() as never);
    await act(async () => { tree = create(createElement(Root, { ready: false })); });
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
    void runStartupPrompt(() => weather);
    await act(async () => { tree.update(createElement(Root, { ready: true })); });
    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

    await act(async () => { dismissWeather(); });
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(scheduled()[0]).toMatchObject({ identifier: reminderId, trigger: { hour: 8, minute: 0 } });
    const resume = subscribe.mock.calls.find(([type]) => type === 'change')![1];
    await act(async () => { resume('active'); });
    expect(notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
    expect(notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  } finally {
    dismissWeather();
    act(() => tree?.unmount());
    subscribe.mockRestore();
    AppState.currentState = previousState;
  }
});

it('uses 08:00 with existing permission and keeps passive reads silent before the first decision', async () => {
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } }, trigger: { type: 'daily', hour: 8, minute: 0 } });
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(scheduled() as never);
  jest.mocked(notifications.scheduleNotificationAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

  localStorageClient.removeItem('pokit:diary-assistant:reminder-time');
  localStorageClient.removeItem('pokit:diary-assistant:reminder-enabled');
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue(undecided as never);
  await ensureDefaultReminder();
  expect(await readReminder()).toEqual({ enabled: false, blocked: false, time: '08:00' });
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } }, trigger: { type: 'daily', hour: 8, minute: 0 } });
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
    expect(scheduled()).toHaveLength(1);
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
    expect(scheduled()).toHaveLength(1);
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
