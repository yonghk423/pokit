import { recommendationActivityKey, startRecommendationActivity } from './recommendationActivity';
import { readGeneralPlaceRegion } from './placeRegion';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { refreshPlansOnEntry } from './planRefresh';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { prefetchExhibitions } from './exhibitions';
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
import { ensureDefaultReminder, readReminder, refreshReminder } from './reminder';
import { requestDailyRecommendation } from './requestDailyRecommendation';

const cooldownMs = 10 * 60_000;
const followUpDelaysMs = [10_000, 15_000, 20_000, 30_000, 30_000, 30_000];

const running = new Set<string>();
const timers = new Map<string, { timer: ReturnType<typeof setTimeout>; finish: () => void }>();
const lastAttempt = new Map<string, number>();
let lastReminderSync = '';

async function maintainReminder(now: Date) {
  await ensureDefaultReminder();
  const reminder = await readReminder();
  if (!reminder?.enabled || reminder.blocked) return;
  const key = kstDayKey(now) + reminder.time;
  if (lastReminderSync === key) return;
  lastReminderSync = key;
  try { await refreshReminder(); } catch { lastReminderSync = ''; }
}

async function prepareDay(day: string, revision: number, step = 0) {
  const cached = readCachedDailyRecommendation(day);
  const locale = getAppLocale();
  const region = readGeneralPlaceRegion(locale);
  if (cached && (!region || cached.generalPlaceRegion === region) &&
      (cached.fallbackVersion ?? 0) >= currentRecommendationCacheVersion &&
      (cached.cacheRevision ?? 0) >= revision) return;
  const key = [day, locale, region, revision].join(':');
  if (running.has(key) || timers.has(key)) return;
  if (!step && Date.now() - (lastAttempt.get(key) ?? 0) < cooldownMs) return;
  running.add(key);
  lastAttempt.set(key, Date.now());
  try {
    const result = await requestDailyRecommendation(undefined, '', { day, background: true });
    if ('status' in result && step < followUpDelaysMs.length) {
      const finish = startRecommendationActivity(recommendationActivityKey('daily', locale, day));
      const timer = setTimeout(() => {
        timers.delete(key);
        if (locale === getAppLocale() && region === readGeneralPlaceRegion(locale)) {
          void prepareDay(day, revision, step + 1).finally(finish);
        } else finish();
      }, followUpDelaysMs[step]);
      timers.set(key, { timer, finish });
    }
  } catch {
    // A subsequent entry can retry after the cooldown.
  } finally {
    running.delete(key);
  }
}

export async function prefetchDailyRecommendation(now = new Date()): Promise<void> {
  if (Platform.OS === 'web') return;
  void maintainReminder(now).catch(() => undefined);
  prefetchExhibitions(getAppLocale(), now);
  if (localStorageClient.getJson<boolean>(assistantLocationChoiceKey) === null) return;
  const today = getLocalDateKey(now);
  const revision = await fetchRecommendationCacheRevision().catch(() => 0);
  await prepareDay(today, revision);
  await prepareDay(addDaysKey(today, 1), revision);
}

export function useDailyRecommendationPrefetch(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    function onEntry() {
      void prefetchDailyRecommendation();
      void refreshPlansOnEntry().catch(() => undefined);
    }
    onEntry();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') onEntry();
    });
    return () => subscription.remove();
  }, [enabled]);
}

export function resetPrefetchState() {
  running.clear();
  for (const { timer, finish } of timers.values()) {
    clearTimeout(timer);
    finish();
  }
  timers.clear();
  lastAttempt.clear();
  lastReminderSync = '';
}
