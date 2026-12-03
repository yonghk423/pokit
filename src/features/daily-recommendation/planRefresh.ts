import { useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { normalizePlanSearchQuery } from '../../../supabase/functions/daily-recommendation/planSearchQuery';

type PlanCopy = { name: string; reason: string; searchQuery?: string | null };
type Plan = PlanCopy & { signature: string; searchQueryVersion?: number };
const searchQueryVersion = 1;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const keyFor = (locale: string) => 'pokit:assistant:event-preparations:' + locale;
export function planSignature(date: string, title: string, time = '', today = getLocalDateKey()) {
  const fields = [date, title, time];
  if (date < today) fields.push('follow-up');
  return JSON.stringify(fields);
}
export function planSearchUrl(value: unknown, locale: string) {
  const query = normalizePlanSearchQuery(value);
  if (!query) return null;
  const url = locale === 'ko' ? 'https://search.naver.com/search.naver?query=' : 'https://www.google.com/search?q=';
  return url + encodeURIComponent(query);
}
export function usePreparedPlans(locale: string): Record<string, Plan> {
  const raw = useSyncExternalStore(subscribe, () => storage.getItemRaw(keyFor(locale)) ?? '{}');
  return JSON.parse(raw);
}

let busy = false;
export async function refreshPlansOnEntry(now = new Date()) {
  if (busy) return;
  busy = true;
  try {
    const locale = getAppLocale();
    const key = keyFor(locale);
    const records = storage.getJson<Record<string, Plan>>(key) ?? {};
    const current = new Set<string>();
    const changed = [];
    const today = getLocalDateKey(now);
    for (const date of buildWeekCalendarRow(now)) {
      const day = getLocalDateKey(date);
      for (const event of readCanvasEvents(day)) {
        current.add(event.id);
        const signature = planSignature(day, event.title, event.time, today);
        const existing = records[event.id];
        if (event.title.trim() && (existing?.signature !== signature || existing.searchQueryVersion !== searchQueryVersion) && changed.length < 64)
          changed.push({ id: event.id, signature, date: day, title: event.title.slice(0, 180), time: event.time ?? '' });
      }
    }
    const attemptKey = key + ':last-search-attempt:' + searchQueryVersion;
    const last = storage.getJson<number>(attemptKey);
    if (!changed.length || (last != null && now.getTime() - last < 30 * 60000)) return;
    const token = await getHeroAiAccessToken();
    storage.setJson(attemptKey, now.getTime());
    const { data, error } = await getHeroAiAuthClient().functions.invoke<{plans: PlanCopy[]}>('daily-recommendation', {
      headers: { Authorization: 'Bearer ' + token },
      body: { mode: 'plan_refresh', locale, day: today, utcOffsetMinutes: -now.getTimezoneOffset(),
        events: changed.map(({ date, title, time }) => ({ date, title, time })) },
    });
    if (error || !data || data.plans?.length !== changed.length) return;
    for (const id of Object.keys(records)) if (!current.has(id)) delete records[id];
    changed.forEach(({ id, signature }, i) => {
      const { name, reason, searchQuery } = data.plans[i];
      records[id] = {
        signature, name, reason, searchQuery: normalizePlanSearchQuery(searchQuery),
        searchQueryVersion: searchQuery === null || typeof searchQuery === 'string' ? searchQueryVersion : undefined,
      };
    });
    storage.setJson(key, records);
    listeners.forEach(listener => listener());
  } finally { busy = false; }
}
