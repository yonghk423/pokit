import * as notifications from 'expo-notifications';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { kstDayKey } from './cache';
import { cancelReminder, ensureDefaultReminder, readReminder, refreshReminder, reminderId, scheduleReminder, upcomingReminderDates } from './reminder';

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
  localStorageClient.removeItem('pokit:diary-assistant:reminder-default-attempted');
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
});

it('puts the prefetched picks only in that day’s alarm', async () => {
  const [, second] = upcomingReminderDates('08:30');
  const day = kstDayKey(second);
  await scheduleReminder('08:30', { day, names: ['군고구마 먹기', '서울숲'] });
  const bodies = scheduled().map(request => request.content.body);
  expect(bodies[1]).toBe('assistant.notificationPreviewMore:{"name":"군고구마 먹기","count":1}');
  expect(bodies.filter(body => body === 'assistant.notificationBody')).toHaveLength(13);
});

it('refreshes without asking for permission and skips when the reminder is off', async () => {
  await refreshReminder({ day: '2026-12-01', names: ['x'] });
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getAllScheduledNotificationsAsync).mockResolvedValue([{ identifier: `${reminderId}:2026-12-02`, content: { data: { time: '07:10' } } }] as never);
  await refreshReminder();
  expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '07:10' } } });
});

it('turns the alarm on at 08:00 until the user has chosen a time or denied permission', async () => {
  await ensureDefaultReminder();
  expect(scheduled()[0]).toMatchObject({ content: { data: { time: '08:00' } } });
  jest.mocked(notifications.scheduleNotificationAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();

  localStorageClient.removeItem('pokit:diary-assistant:reminder-time');
  jest.mocked(notifications.getPermissionsAsync).mockResolvedValue({ granted: false, canAskAgain: false } as never);
  await ensureDefaultReminder();
  expect(notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
  jest.mocked(notifications.getPermissionsAsync).mockClear();
  await ensureDefaultReminder();
  expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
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
