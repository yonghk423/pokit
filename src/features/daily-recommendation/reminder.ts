import { Platform } from 'react-native';
import { t } from '@shared/lib/i18n';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { kstDayKey } from './cache';

export const reminderId = 'diary-assistant-daily';
const storageKey = 'pokit:diary-assistant:reminder-time';
const enabledKey = 'pokit:diary-assistant:reminder-enabled';
export const defaultReminderTime = '08:00';
// One-off alarms let each day carry its own recommendation; the app extends this window whenever it opens.
const horizonDays = 14;
const validTime = (time: unknown): time is string => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const isReminder = (id: string) => id === reminderId || id.startsWith(reminderId + ':');

function nativeNotifications() {
  // Load native notifications only when the native settings section uses them.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof import('expo-notifications');
}
type Notifications = ReturnType<typeof nativeNotifications>;

async function readReminderState() {
  const notifications = nativeNotifications();
  const [requests, permission] = await Promise.all([
    notifications.getAllScheduledNotificationsAsync(),
    notifications.getPermissionsAsync(),
  ]);
  const scheduled = requests.filter(request => isReminder(request.identifier));
  const saved = localStorageClient.getItemRaw(storageKey);
  const time = scheduled.map(request => request.content.data?.time).find(validTime);
  const preference = localStorageClient.getJson<boolean>(enabledKey);
  // Older installs kept the last time after turning reminders off.
  const enabled = preference ?? (!validTime(saved) || scheduled.length > 0);
  if (preference == null && (validTime(saved) || scheduled.length > 0)) {
    localStorageClient.setJson(enabledKey, enabled);
  }
  return {
    scheduled: scheduled.length > 0,
    reminder: { enabled, blocked: enabled && !permission.granted, time: time ?? (validTime(saved) ? saved : defaultReminderTime) },
  };
}

export async function readReminder() {
  return (await readReminderState()).reminder;
}

let pendingUpdate: Promise<unknown> = Promise.resolve();
function updateReminder<T>(run: () => Promise<T>): Promise<T> {
  const result = pendingUpdate.then(run, run);
  pendingUpdate = result;
  return result;
}

async function cancelScheduled(notifications: Notifications) {
  const requests = await notifications.getAllScheduledNotificationsAsync();
  const ids = new Set([reminderId, ...requests.map(request => request.identifier).filter(isReminder)]);
  await Promise.all([...ids].map(id => notifications.cancelScheduledNotificationAsync(id)));
}

export function cancelReminder() {
  return updateReminder(async () => {
    if (Platform.OS !== 'web') await cancelScheduled(nativeNotifications());
    localStorageClient.setJson(enabledKey, false);
  });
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

async function scheduleDates(notifications: Notifications, time: string) {
  await cancelScheduled(notifications);
  const dates = upcomingReminderDates(time);
  for (const [index, date] of dates.entries()) {
    const day = kstDayKey(date);
    await notifications.scheduleNotificationAsync({
      identifier: index === 0 ? reminderId : `${reminderId}:${day}`,
      content: {
        title: t('assistant.notificationTitle'),
        body: t('assistant.notificationBody'),
        sound: 'default',
        data: { type: reminderId, time },
      },
      trigger: { type: notifications.SchedulableTriggerInputTypes.DATE, date, channelId: reminderId },
    });
  }
}

async function scheduleEnabledReminder(time: string, askPermission: boolean) {
  if (!validTime(time)) throw Error('invalid_time');
  const notifications = nativeNotifications();
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(reminderId, {
      name: t('assistant.notifications'), importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await notifications.getPermissionsAsync();
  if (askPermission && !permission.granted && permission.canAskAgain) {
    permission = await notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
  }
  if (!permission.granted) return false;

  const schedule = () => scheduleDates(notifications, time);
  try {
    await schedule();
  } catch (error) {
    // iOS may report permission as granted while its scheduling service still denies access.
    const deniedByScheduler = (reason: unknown) =>
      Platform.OS === 'ios' && reason instanceof Error && reason.message.includes('UNAuthorizationStatus=Denied');
    if (!deniedByScheduler(error)) throw error;
    if (!askPermission) return false;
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
  localStorageClient.setJson(enabledKey, true);
  return true;
}

export function scheduleReminder(time: string, { askPermission = true } = {}) {
  return updateReminder(() => scheduleEnabledReminder(time, askPermission));
}

/** Schedules an enabled preference after notification permission is granted. */
export function ensureDefaultReminder() {
  return updateReminder(async () => {
    if (Platform.OS === 'web') return;
    const { reminder, scheduled } = await readReminderState();
    if (scheduled || !reminder.enabled || reminder.blocked) return;
    await scheduleEnabledReminder(reminder.time, false);
  });
}

/** Extends an enabled reminder without prompting. The message stays the same so a new recommendation does not send another alert. */
export function refreshReminder() {
  return updateReminder(async () => {
    if (Platform.OS === 'web') return;
    const { reminder, scheduled } = await readReminderState();
    if (!scheduled || !reminder.enabled || reminder.blocked) return;
    await scheduleDates(nativeNotifications(), reminder.time);
  });
}
