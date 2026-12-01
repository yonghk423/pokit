import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  addDaysKey,
  assistantLocationChoiceKey,
  currentRecommendationCacheVersion,
  kstDayKey,
  readCachedDailyRecommendation,
} from './cache';
import { readNearbyArea } from './nearbyArea';
import { ensureDefaultReminder, readReminder, refreshReminder } from './reminder';
import { requestDailyRecommendation } from './requestDailyRecommendation';

const cooldownMs = 10 * 60_000;
const followUpDelaysMs = [10_000, 15_000, 20_000];

let inFlightDay: string | null = null;
let followUpTimer: ReturnType<typeof setTimeout> | undefined;
let followUpDay: string | null = null;
const lastAttempt = new Map<string, number>();
let lastReminderSync = '';

function freshRecommendationCache(day: string) {
  const cached = readCachedDailyRecommendation(day);
  return cached && (cached.fallbackVersion ?? 0) >= currentRecommendationCacheVersion ? cached : null;
}

function syncReminder(targetDay: string, time: string) {
  const key = JSON.stringify([kstDayKey(), targetDay, time]);
  if (key === lastReminderSync) return;
  lastReminderSync = key;
  void refreshReminder().catch(() => {
    lastReminderSync = '';
  });
}

export function resolvePrefetchTargetDay(reminderTime: string, now = new Date()): string {
  const [hour, minute] = reminderTime.split(':').map(Number);
  const today = kstDayKey(now);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return today;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const reminderMinutes = hour * 60 + minute;
  return nowMinutes >= reminderMinutes ? addDaysKey(today, 1) : today;
}

function clearFollowUp() {
  if (followUpTimer !== undefined) {
    clearTimeout(followUpTimer);
    followUpTimer = undefined;
  }
  followUpDay = null;
}

function scheduleFollowUp(targetDay: string, area: string, time: string, step = 0) {
  if (step >= followUpDelaysMs.length) {
    clearFollowUp();
    return;
  }
  clearFollowUp();
  followUpDay = targetDay;
  followUpTimer = setTimeout(() => {
    followUpTimer = undefined;
    if (followUpDay !== targetDay || freshRecommendationCache(targetDay)) {
      followUpDay = null;
      return;
    }
    void requestDailyRecommendation(undefined, area, { day: targetDay, background: true })
      .then((result) => {
        if ('status' in result) {
          scheduleFollowUp(targetDay, area, time, step + 1);
        } else {
          followUpDay = null;
          lastAttempt.set(targetDay, Date.now());
          syncReminder(targetDay, time);
        }
      })
      .catch(() => {
        followUpDay = null;
        lastAttempt.set(targetDay, Date.now());
        syncReminder(targetDay, time);
      });
  }, followUpDelaysMs[step]);
}

export async function prefetchDailyRecommendation(now = new Date()): Promise<void> {
  if (Platform.OS === 'web') return;
  await ensureDefaultReminder();
  const locationChoice = localStorageClient.getJson<boolean>(assistantLocationChoiceKey);
  if (locationChoice === null) return;
  let reminder;
  try {
    reminder = await readReminder();
  } catch {
    return;
  }
  if (!reminder.enabled || reminder.blocked) return;
  const targetDay = resolvePrefetchTargetDay(reminder.time, now);
  if (freshRecommendationCache(targetDay)) {
    syncReminder(targetDay, reminder.time);
    return;
  }
  if (inFlightDay === targetDay || followUpDay === targetDay) return;
  const prev = lastAttempt.get(targetDay);
  if (prev !== undefined && now.getTime() - prev < cooldownMs) return;

  inFlightDay = targetDay;
  try {
    const area = locationChoice ? await readNearbyArea(false) : '';
    const result = await requestDailyRecommendation(undefined, area, {
      day: targetDay,
      background: true,
    });
    if ('status' in result) {
      scheduleFollowUp(targetDay, area, reminder.time, 0);
    } else {
      lastAttempt.set(targetDay, now.getTime());
      syncReminder(targetDay, reminder.time);
    }
  } catch {
    lastAttempt.set(targetDay, now.getTime());
    syncReminder(targetDay, reminder.time);
  } finally {
    if (inFlightDay === targetDay) inFlightDay = null;
  }
}

export function useDailyRecommendationPrefetch(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    void prefetchDailyRecommendation();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void prefetchDailyRecommendation();
    });
    return () => subscription.remove();
  }, [enabled]);
}

export function resetPrefetchState() {
  inFlightDay = null;
  clearFollowUp();
  lastAttempt.clear();
  lastReminderSync = '';
}
