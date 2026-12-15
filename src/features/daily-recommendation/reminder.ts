import { AppState, Platform } from 'react-native';
import { t } from '@shared/lib/i18n';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { kstDayKey } from './cache';

export const reminderId = 'diary-assistant-daily';
const storageKey = 'pokit:diary-assistant:reminder-time';
const enabledKey = 'pokit:diary-assistant:reminder-enabled';
const androidPromptKey = 'pokit:diary-assistant:android-permission-requested';
export const defaultReminderTime = '08:00';
// One-off alarms let each day carry its own recommendation; the app extends this window whenever it opens.
const horizonDays = 14;
const validTime = (time: unknown): time is string => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
const isReminder = (id: string) => id === reminderId || id.startsWith(reminderId + ':');

function nativeNotifications() {
  // Keep the native module out of the web startup path.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-notifications') as typeof import('expo-notifications');
}
type Notifications = ReturnType<typeof nativeNotifications>;

function isUndecided(permission: import('expo-notifications').NotificationPermissionsStatus) {
  if (permission.granted || !permission.canAskAgain) return false;
  // Android 13+ may report denied before the first request and allow another request after denial.
  if (Platform.OS === 'android') return !localStorageClient.getJson<boolean>(androidPromptKey);
  if (permission.ios) return permission.ios.status === nativeNotifications().IosAuthorizationStatus.NOT_DETERMINED;
  return permission.status === 'undetermined';
}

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
    granted: permission.granted,
    reminder: {
      enabled,
      blocked: enabled && !permission.granted && !isUndecided(permission),
      time: time ?? (validTime(saved) ? saved : defaultReminderTime),
    },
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

async function scheduleEnabledReminder(time: string, prompt: 'manual' | 'startup' | 'silent') {
  if (!validTime(time)) throw Error('invalid_time');
  const notifications = nativeNotifications();
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync(reminderId, {
      name: t('assistant.notifications'), importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  let permission = await notifications.getPermissionsAsync();
  const askOnStartup = prompt === 'startup' && AppState.currentState === 'active' && isUndecided(permission);
  if ((prompt === 'manual' || askOnStartup) && !permission.granted && permission.canAskAgain) {
    permission = await notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } });
    if (Platform.OS === 'android') localStorageClient.setJson(androidPromptKey, true);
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
    if (prompt !== 'manual') return false;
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
  return updateReminder(() => scheduleEnabledReminder(time, askPermission ? 'manual' : 'silent'));
}

/** Only an active app entry may initiate the first system prompt. */
export function ensureDefaultReminder({ requestIfUndecided = false } = {}) {
  return updateReminder(async () => {
    if (Platform.OS === 'web') return;
    const { reminder, scheduled, granted } = await readReminderState();
    if (!reminder.enabled || reminder.blocked) return;
    if (granted && scheduled) return;
    if (!granted && !requestIfUndecided) return;
    return scheduleEnabledReminder(reminder.time, requestIfUndecided ? 'startup' : 'silent');
  });
}

/** Extends an enabled reminder without prompting. The message stays the same so a new recommendation does not send another alert. */
export function refreshReminder() {
  return updateReminder(async () => {
    if (Platform.OS === 'web') return;
    const { reminder, scheduled, granted } = await readReminderState();
    if (!scheduled || !reminder.enabled || !granted) return;
    await scheduleDates(nativeNotifications(), reminder.time);
  });
}
