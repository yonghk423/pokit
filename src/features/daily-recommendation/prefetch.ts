import { recommendationActivityKey, startRecommendationActivity } from './recommendationActivity';
import { recommendationDay } from './recommendationDay';
import { refreshPlansOnEntry } from './planRefresh';
import { planAgenda, planWeekDates } from './planSources';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { prefetchExhibitions } from './exhibitions';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  assistantLocationChoiceKey,
  kstDayKey,
  readWeekCache,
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

async function maintainReminder(now: Date, requestIfUndecided: boolean) {
  const scheduledNow = await ensureDefaultReminder({ requestIfUndecided });
  const reminder = await readReminder();
  if (!reminder?.enabled || reminder.blocked) return;
  const key = kstDayKey(now) + reminder.time;
  if (lastReminderSync === key) return;
  lastReminderSync = key;
  if (scheduledNow) return;
  try { await refreshReminder(); } catch { lastReminderSync = ''; }
}

async function prepareDay(day: string, step = 0) {
  const cached = readCachedDailyRecommendation(day);
  const locale = getAppLocale();
  if (cached) return;
  const key = [day, locale].join(':');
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
        if (locale === getAppLocale() && day === recommendationDay()) {
          void prepareDay(day, step + 1).finally(finish);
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

export async function prefetchDailyRecommendation(now = new Date(), { requestIfUndecided = false } = {}): Promise<void> {
  if (Platform.OS === 'web') return;
  void maintainReminder(now, requestIfUndecided).catch(() => undefined);
  prefetchExhibitions(getAppLocale(), now);
  if (localStorageClient.getJson<boolean>(assistantLocationChoiceKey) === null) return;
  const today = recommendationDay(now);
  await prepareDay(today);
}

export function useDailyRecommendationPrefetch(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let rollover: ReturnType<typeof setTimeout>;
    const signatures = new Map<string, string>();
    function onEntry() {
      clearTimeout(rollover);
      const now = new Date();
      const nextMonday = new Date(now);
      nextMonday.setDate(now.getDate() + 7 - (now.getDay() + 6) % 7);
      nextMonday.setHours(0, 0, 0, 0);
      rollover = setTimeout(onEntry, +nextMonday - +now);
      readWeekCache();
      signatures.clear();
      for (const event of planAgenda.read(planWeekDates(now))) signatures.set(event.id, event.signature);
      void prefetchDailyRecommendation(now, { requestIfUndecided: AppState.currentState === 'active' });
      void refreshPlansOnEntry(now).catch(() => undefined);
    }
    onEntry();
    const unsubscribe = planAgenda.subscribe(date => {
      if (!date) return; // Focus notifications are not saves.
      const now = new Date();
      if (!planWeekDates(now).includes(date)) return;
      const events = planAgenda.read([date]);
      const changed = events.some(event => signatures.get(event.id) !== event.signature);
      for (const event of events) signatures.set(event.id, event.signature);
      if (changed) void refreshPlansOnEntry(now).catch(() => undefined);
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') onEntry();
    });
    return () => { clearTimeout(rollover); unsubscribe(); subscription.remove(); };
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
