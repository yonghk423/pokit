import { isWorkPlaceCandidate } from '../../../supabase/functions/daily-recommendation/workPlaceIntent';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';
import { useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { SUPPORTED_APP_LOCALES } from '@shared/lib/i18n/model/locale';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { normalizePlanSearchQuery } from '../../../supabase/functions/daily-recommendation/planSearchQuery';

import type { AssistantPick } from './requestDailyRecommendation';
import { assistantLocationChoiceKey } from './cache';
import { readNearbyArea } from './nearbyArea';

type EventPick = Extract<AssistantPick, { event: { date: string; title: string } }>;
type PlanCopy = { name: string; reason: string; searchQuery?: string | null; links?: EventPick[] };
type Plan = PlanCopy & { signature: string; nearbyArea?: string; searchQueryVersion?: number; workPlaceChecked?: boolean };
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

let pending = Promise.resolve();
export function refreshPlansOnEntry(now = new Date(), appliedArea?: string) {
  const request = pending.then(() => refreshChangedPlans(now, appliedArea));
  pending = request.catch(() => undefined);
  return request;
}

async function refreshChangedPlans(now: Date, appliedArea?: string) {
  const locale = getAppLocale();
  const key = keyFor(locale);
  const records = storage.getJson<Record<string, Plan>>(key) ?? {};
  const attemptedKey = 'pokit:assistant:requested-plan-ids';
  const attempted = new Set(storage.getJson<string[]>(attemptedKey) ?? []);
  const current = new Set<string>();
  const candidates: { id: string; signature: string; date: string; title: string; time: string; checkWorkPlace: boolean }[] = [];
  const today = getLocalDateKey(now);
  for (const date of buildWeekCalendarRow(now)) {
    const day = getLocalDateKey(date);
    for (const event of readCanvasEvents(day)) {
      current.add(event.id);
      const signature = planSignature(day, event.title, event.time, today);
      const checkWorkPlace = day >= today && isWorkPlaceCandidate(event.title);
      if (event.needsPlanRecommendation && event.title.trim() && (!attempted.has(event.id) || checkWorkPlace || appliedArea || !records[event.id]?.nearbyArea))
        candidates.push({ id: event.id, signature, date: day, title: event.title.slice(0, 180), time: event.time ?? '', checkWorkPlace });
    }
  }
  for (const language of SUPPORTED_APP_LOCALES) {
    const localeKey = keyFor(language);
    const entries = language === locale ? records : storage.getJson<Record<string, Plan>>(localeKey);
    if (!entries) continue;
    const stale = Object.keys(entries).filter(id => !current.has(id));
    if (stale.length) {
      for (const id of stale) delete entries[id];
      storage.setJson(localeKey, entries);
      listeners.forEach(listener => listener());
    }
  }
  const staleIds = [...attempted].filter(id => !current.has(id));
  if (staleIds.length) {
    for (const id of staleIds) attempted.delete(id);
    storage.setJson(attemptedKey, [...attempted]);
  }
  if (!candidates.length) return;
  const useLocation = storage.getJson<boolean>(assistantLocationChoiceKey) === true;
  const area = useLocation ? (appliedArea ?? await readNearbyArea()) : '';
  const nearbyArea = storage.getJson<boolean>(assistantLocationChoiceKey) === true ? area : '';
  const changed = candidates.filter(event => !attempted.has(event.id) ||
    (event.checkWorkPlace && (!records[event.id]?.workPlaceChecked || records[event.id]?.signature !== event.signature)) ||
    (nearbyArea && records[event.id]?.nearbyArea !== nearbyArea)).slice(0, 64);
  if (!changed.length) return;
  const token = await getHeroAiAccessToken();
  if (nearbyArea && storage.getJson<boolean>(assistantLocationChoiceKey) !== true) return;
  const { data, error } = await trackRecommendation(recommendationActivityKey('plans', locale, today), () => getHeroAiAuthClient().functions.invoke<{plans: PlanCopy[]}>('daily-recommendation', {
    headers: { Authorization: 'Bearer ' + token },
    body: { mode: 'plan_refresh', locale, nearbyArea, day: today, utcOffsetMinutes: -now.getTimezoneOffset(),
      events: changed.map(({ date, title, time }) => ({ date, title, time })) },
  }));
  if (error || !data || data.plans?.length !== changed.length) throw error ?? new Error('plan_refresh_failed');
  for (const event of changed) attempted.add(event.id);
  storage.setJson(attemptedKey, [...attempted]);
  changed.forEach(({ id, signature, checkWorkPlace }, i) => {
    const { name, reason, searchQuery, links } = data.plans[i];
    records[id] = {
      ...(checkWorkPlace ? { workPlaceChecked: true } : {}),
      signature, name, reason, links, nearbyArea, searchQuery: normalizePlanSearchQuery(searchQuery),
      searchQueryVersion: searchQuery === null || typeof searchQuery === 'string' ? searchQueryVersion : undefined,
    };
  });
  storage.setJson(key, records);
  listeners.forEach(listener => listener());
}
