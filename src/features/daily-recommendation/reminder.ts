import { Platform } from 'react-native';
import { t } from '@shared/lib/i18n';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { kstDayKey } from './cache';

export const reminderId = 'diary-assistant-daily';
const storageKey = 'pokit:diary-assistant:reminder-time';
const defaultAttemptKey = 'pokit:diary-assistant:reminder-default-attempted';
export const defaultReminderTime = '08:00';
// One-off alarms let each day carry its own recommendation; the app extends this window whenever it opens.
const horizonDays = 14;
const validTime = (time: unknown): time is string => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const isReminder = (id: string) => id === reminderId || id.startsWith(reminderId + ':');

export type ReminderPreview = { day: string; names: string[] };

function nativeNotifications() {
  // Load native notifications only when the native settings section uses them.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof import('expo-notifications');
}
type Notifications = ReturnType<typeof nativeNotifications>;

export async function readReminder() {
  const notifications = nativeNotifications();
  const [requests, permission] = await Promise.all([
    notifications.getAllScheduledNotificationsAsync(),
    notifications.getPermissionsAsync(),
  ]);
  const scheduled = requests.filter(request => isReminder(request.identifier));
  const saved = localStorageClient.getItemRaw(storageKey);
  const time = scheduled.map(request => request.content.data?.time).find(validTime);
  return {
    enabled: scheduled.length > 0,
    blocked: scheduled.length > 0 && !permission.granted,
    time: time ?? (validTime(saved) ? saved : defaultReminderTime),
  };
}

async function cancelScheduled(notifications: Notifications) {
  const requests = await notifications.getAllScheduledNotificationsAsync();
  const ids = new Set([reminderId, ...requests.map(request => request.identifier).filter(isReminder)]);
  await Promise.all([...ids].map(id => notifications.cancelScheduledNotificationAsync(id)));
}

export async function cancelReminder() {
  if (Platform.OS !== 'web') await cancelScheduled(nativeNotifications());
}

function previewBody(names: string[]) {
  if (!names.length) return t('assistant.notificationBody');
  return names.length > 1
    ? t('assistant.notificationPreviewMore', { name: names[0], count: names.length - 1 })
    : t('assistant.notificationPreview', { name: names[0] });
}

export function upcomingReminderDates(time: string, now = new Date(), count = horizonDays) {
  const [hour, minute] = time.split(':').map(Number);
  const first = new Date(now);
  first.setHours(hour, minute, 0, 0);
  if (first <= now) first.setDate(first.getDate() + 1);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(first);
    date.setDate(first.getDate() + i);
    return date;
  });
}

async function scheduleDates(notifications: Notifications, time: string, preview?: ReminderPreview) {
  await cancelScheduled(notifications);
  const dates = upcomingReminderDates(time);
  for (const [index, date] of dates.entries()) {
    const day = kstDayKey(date);
    await notifications.scheduleNotificationAsync({
      identifier: index === 0 ? reminderId : `${reminderId}:${day}`,
      content: {
        title: t('assistant.name'),
        body: previewBody(preview?.day === day ? preview.names : []),
        sound: 'default',
        data: { type: reminderId, time },
      },
      trigger: { type: notifications.SchedulableTriggerInputTypes.DATE, date, channelId: reminderId },
    });
  }
}

export async function scheduleReminder(time: string, preview?: ReminderPreview) {
  if (!validTime(time)) throw Error('invalid_time');
  const notifications = nativeNotifications();
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(reminderId, {
      name: t('assistant.notifications'), importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
  }
  if (!permission.granted) return false;

  const schedule = () => scheduleDates(notifications, time, preview);
  try {
    await schedule();
  } catch (error) {
    // iOS may report permission as granted while its scheduling service still denies access.
    const deniedByScheduler = (reason: unknown) =>
      Platform.OS === 'ios' && reason instanceof Error && reason.message.includes('UNAuthorizationStatus=Denied');
    if (!deniedByScheduler(error)) throw error;
    const current = await notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    if (!current.granted) return false;
    try {
      await schedule();
    } catch (retryError) {
      if (deniedByScheduler(retryError)) return false;
      throw retryError;
    }
  }
  localStorageClient.setItemRaw(storageKey, time);
  return true;
}

/** Turns the daily alarm on at 08:00 until the user chooses otherwise. A saved time means they already turned it on or off. */
export async function ensureDefaultReminder() {
  if (Platform.OS === 'web') return;
  if (localStorageClient.getItemRaw(storageKey) || localStorageClient.getItemRaw(defaultAttemptKey)) return;
  const current = await readReminder();
  if (current.enabled) return;
  if (!await scheduleReminder(defaultReminderTime)) localStorageClient.setItemRaw(defaultAttemptKey, '1');
}

/** Re-schedules an enabled reminder without prompting, so the next alarm shows the prefetched picks. */
export async function refreshReminder(preview?: ReminderPreview) {
  if (Platform.OS === 'web') return;
  const reminder = await readReminder();
  if (!reminder.enabled || reminder.blocked) return;
  await scheduleDates(nativeNotifications(), reminder.time, preview);
}
