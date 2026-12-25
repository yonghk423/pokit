import type { CalendarNotificationTrigger, NotificationRequest } from 'expo-notifications';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { runStartupPrompt } from '@shared/lib/app-presentation';
import { t } from '@shared/lib/i18n';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

export const reminderId = 'diary-assistant-daily';
const storageKey = 'pokit:diary-assistant:reminder-time';
const enabledKey = 'pokit:diary-assistant:reminder-enabled';
const androidPromptKey = 'pokit:diary-assistant:android-permission-requested';
export const defaultReminderTime = '08:00';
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

async function scheduledReminders(notifications: Notifications) {
  const requests = await notifications.getAllScheduledNotificationsAsync();
  return requests.filter(request => isReminder(request.identifier));
}

// Expo returns the daily trigger as a repeating calendar on iOS and as "daily" on Android.
function matchesDailyTime(trigger: NotificationRequest['trigger'] | CalendarNotificationTrigger, time: string) {
  if (!trigger || !('type' in trigger)) return false;
  const [hour, minute] = time.split(':').map(Number);
  if (trigger.type === 'daily') return trigger.hour === hour && trigger.minute === minute;
  if (trigger.type !== 'calendar' || !trigger.repeats || !('dateComponents' in trigger)) return false;
  const parts = trigger.dateComponents;
  return parts?.hour === hour && parts.minute === minute &&
    parts.weekday == null && parts.day == null && parts.month == null && parts.year == null;
}

async function readReminderState() {
  const notifications = nativeNotifications();
  const [scheduled, permission] = await Promise.all([
    scheduledReminders(notifications),
    notifications.getPermissionsAsync(),
  ]);
  const primary = scheduled.find(request => request.identifier === reminderId);
  const saved = localStorageClient.getItemRaw(storageKey);
  // A previous migration may have installed the new time before deleting older dated requests.
  const primaryTime = primary?.content.data?.time;
  const time = validTime(primaryTime) ? primaryTime : scheduled.map(request => request.content.data?.time).find(validTime);
  const preference = localStorageClient.getJson<boolean>(enabledKey);
  // Older installs kept the last time after turning reminders off.
  const enabled = preference ?? (!validTime(saved) || scheduled.length > 0);
  if (preference == null && (validTime(saved) || scheduled.length > 0)) {
    localStorageClient.setJson(enabledKey, enabled);
  }
  return {
    scheduled,
    primary,
    granted: permission.granted,
    reminder: {
      enabled,
      blocked: enabled && !permission.granted && !isUndecided(permission),
      time: time ?? (validTime(saved) ? saved : defaultReminderTime),
    },
  };
}

export async function readReminder() {
  const { reminder, granted } = await readReminderState();
  // Let a new user opt in with one tap without changing the stored preference.
  return !granted && !reminder.blocked ? { ...reminder, enabled: false } : reminder;
}

/** Ask once on the first active launch. Settings reads remain silent. */
export function useDailyReminder(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let live = true;
    const sync = () => {
      void runStartupPrompt(async () => {
        if (live) await ensureDefaultReminder({ requestIfUndecided: true });
      }).catch(() => undefined);
    };
    if (AppState.currentState === 'active') sync();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') sync();
    });
    return () => { live = false; subscription.remove(); };
  }, [enabled]);
}

let pendingUpdate: Promise<unknown> = Promise.resolve();
function updateReminder<T>(run: () => Promise<T>): Promise<T> {
  const result = pendingUpdate.then(run, run);
  pendingUpdate = result;
  return result;
}

async function cancelRequests(requests: NotificationRequest[]) {
  const notifications = nativeNotifications();
  await Promise.all(requests.map(request => notifications.cancelScheduledNotificationAsync(request.identifier)));
}

export function cancelReminder() {
  return updateReminder(async () => {
    if (Platform.OS !== 'web') await cancelRequests(await scheduledReminders(nativeNotifications()));
    localStorageClient.setJson(enabledKey, false);
  });
}

async function scheduleEnabledReminder(time: string, prompt: 'manual' | 'startup' | 'silent', existing?: NotificationRequest[]) {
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

  const scheduled = existing ?? await scheduledReminders(notifications);
  const [hour, minute] = time.split(':').map(Number);
  // Reuse the original ID so changing the time replaces the pending alarm without a cancellation gap.
  const schedule = () => notifications.scheduleNotificationAsync({
    identifier: reminderId,
    content: {
      title: t('assistant.notificationTitle'),
      body: t('assistant.notificationBody'),
      sound: 'default',
      data: { type: reminderId, time },
    },
    trigger: { type: notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: reminderId },
  });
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
  // Only remove old one-off alarms after the OS has accepted their replacement.
  await cancelRequests(scheduled.filter(request => request.identifier !== reminderId));
  return true;
}

export function scheduleReminder(time: string, { askPermission = true } = {}) {
  return updateReminder(() => scheduleEnabledReminder(time, askPermission ? 'manual' : 'silent'));
}

/** Only an active app entry may initiate the first system prompt. */
export function ensureDefaultReminder({ requestIfUndecided = false } = {}) {
  return updateReminder(async () => {
    if (Platform.OS === 'web') return;
    const { reminder, scheduled, primary, granted } = await readReminderState();
    if (!reminder.enabled || reminder.blocked) return;
    if (!granted && !requestIfUndecided) return;
    if (granted && primary && matchesDailyTime(primary.trigger, reminder.time)
      && primary.content.title === t('assistant.notificationTitle')
      && primary.content.body === t('assistant.notificationBody')) {
      // Retry interrupted cleanup without replacing a healthy daily reminder.
      await cancelRequests(scheduled.filter(request => request.identifier !== reminderId));
      return;
    }
    return scheduleEnabledReminder(reminder.time, requestIfUndecided ? 'startup' : 'silent', scheduled);
  });
}
