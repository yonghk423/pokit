import * as notifications from 'expo-notifications';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { cancelReminder, ensureDefaultReminder, readReminder, refreshReminder, reminderId, scheduleReminder } from './reminder';

jest.mock('./requestDailyRecommendation', () => ({ requestDailyRecommendation: jest.fn() }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(), requestPermissionsAsync: jest.fn(),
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

it('uses 08:00 with existing permission and leaves undecided permission alone', async () => {
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } } });
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue(scheduled() as never);
  jest.mocked(notifications.scheduleNotificationAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

  localStorageClient.removeItem('pokit:diary-assistant:reminder-time');
  localStorageClient.removeItem('pokit:diary-assistant:reminder-enabled');
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([]);
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: true } as never);
  await ensureDefaultReminder();
  expect(await readReminder()).toEqual({ enabled: true, blocked: true, time: '08:00' });
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: true } as never);
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } } });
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
