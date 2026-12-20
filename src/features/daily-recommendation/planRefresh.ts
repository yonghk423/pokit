import { uuid } from 'expo-modules-core';
import { useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { flushLocalStorageClientWrites, localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { planVenueFields, type PlanCard } from '../../../supabase/functions/daily-recommendation/planCardTypes';
import { assistantLocationChoiceKey } from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { matchesPlanSignature, planAgenda, planWeekDates, type PlanEntry } from './planSources';
import { readNearbyArea } from './nearbyArea';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';

export { planSignature } from './planSources';

type StoredPlan = {
  signature: string; date: string; clarification?: string; card?: PlanCard;
  retainedCard?: PlanCard; refreshOnEntry?: boolean;
};
type Plans = Record<string, StoredPlan>;
type Retry = { id: string; clarification?: string };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const revisionKey = 'pokit:assistant:plan-card-policy:v2';
const keyFor = (locale: string, revision = storage.getJson<number>(revisionKey) ?? 0) =>
  'pokit:assistant:plan-cards:v2:' + revision + ':' + locale;

async function selectPlanRevision(locale: string, today: string, week: string[]) {
  try {
    const revision = await fetchRecommendationCacheRevision();
    if (storage.getJson<number>(revisionKey) === revision) return;
    // Past visits keep their links. Today's and upcoming cards still refresh,
    // but their last successful result stays visible if the request fails.
    const old = storage.getJson<Plans>(keyFor(locale)) ?? {};
    const nextKey = keyFor(locale, revision);
    const next = storage.getJson<Plans>(nextKey) ?? {};
    for (const event of planAgenda.read(week)) {
      if (next[event.id]) continue;
      const saved = old[event.id];
      const card = saved?.card ?? saved?.retainedCard;
      if (!card || !matchesPlanSignature(saved.signature, event.signature)) continue;
      if (!card.items.some(item => !item.missing && planVenueFields.has(item.field) &&
          !(item.field === 'workspace' && card.workspaceFallback) && !(item.field === 'meal' && card.mealFallback) &&
          isPublicRecommendationUrl(item.url))) continue;
      const base = { signature: event.signature, date: event.date, clarification: saved.clarification };
      next[event.id] = event.date < today ? { ...base, card } : { ...base, retainedCard: card, refreshOnEntry: true };
    }
    if (Object.keys(next).length) storage.setJson(nextKey, next);
    storage.setJson(revisionKey, revision);
    listeners.forEach(listener => listener());
  } catch (error) {
    if (!storage.getJson<number>(revisionKey)) throw error;
  }
}
export function usePreparedPlans(locale: string): Plans {
  const snapshot = () => storage.getItemRaw(keyFor(locale)) ?? '{}';
  return JSON.parse(useSyncExternalStore(subscribe, snapshot, snapshot));
}

// Limit concurrent searches across saves, foreground refreshes and sheet opens.
// A slow response for one event must not serialize the entire week.
const active = new Map<string, Promise<void>>();
async function runPlanRequest(id: string, run: () => Promise<void>) {
  while (active.size >= 3 && !active.has(id)) await Promise.race(active.values());
  const pending = active.get(id);
  if (pending) return pending;
  const request = run().finally(() => active.delete(id));
  active.set(id, request);
  return request;
}

const retries = new Map<string, Promise<void>>();
export function refreshPlansOnEntry(now = new Date(), retry?: Retry) {
  const locale = getAppLocale();
  const retryKey = JSON.stringify([locale, retry]);
  if (retry && retries.has(retryKey)) return retries.get(retryKey)!;
  const request = refresh(now, locale, retry).finally(() => {
    if (retry) retries.delete(retryKey);
  });
  if (retry) retries.set(retryKey, request);
  return request;
}

async function refresh(now: Date, locale: ReturnType<typeof getAppLocale>, retry?: Retry) {
  const dates = planWeekDates(now);
  const current = planAgenda.read(dates).filter(event => !retry || retry.id === event.id);
  if (!current.length) return;
  const today = getLocalDateKey(now);
  await selectPlanRevision(locale, today, dates);
  const key = keyFor(locale);
  const records = storage.getJson<Plans>(key) ?? {};
  function publish(records: Plans) {
    storage.setJson(key, records);
    listeners.forEach(listener => listener());
  }
  const weekStart = dates[0];
  const obsolete = Object.keys(records).filter(id => records[id].date < weekStart);
  for (const id of obsolete) delete records[id];
  if (obsolete.length) publish(records);

  const allowed = () => storage.getJson<boolean>(assistantLocationChoiceKey) === true;
  const revisit = allowed() && current.some(event => records[event.id]?.card?.needsArea);
  const recoveredArea = revisit ? await readNearbyArea() : '';
  function needsRequest(event: PlanEntry, saved?: StoredPlan) {
    return !!retry || !!saved?.refreshOnEntry || !matchesPlanSignature(saved?.signature, event.signature) || !!(saved?.card?.needsArea && recoveredArea);
  }
  const changed = current.filter(event => needsRequest(event, records[event.id]));
  if (!changed.length) return;
  await trackRecommendation(recommendationActivityKey('plans', locale, today), async () => {
    const area = recoveredArea || (allowed() ? await readNearbyArea() : '');
    async function prepare(event: PlanEntry) {
      const { id, signature, date } = event;
      const isCurrent = () => key === keyFor(locale) && locale === getAppLocale() &&
        planAgenda.read([date]).some(entry => entry.id === id && entry.signature === signature);
      // Recheck after waiting for location or a search slot. Merge only this event.
      if (!isCurrent()) return;
      const latest = storage.getJson<Plans>(key) ?? {};
      const existing = latest[id];
      if (!needsRequest(event, existing)) return;
      const prior = matchesPlanSignature(existing?.signature, signature) ? existing : undefined;
      const clarification = retry?.clarification?.trim().slice(0, 180) || prior?.clarification;
      const retainedCard = clarification === prior?.clarification ? prior?.card ?? prior?.retainedCard : undefined;
      latest[id] = { signature, date, clarification, retainedCard };
      publish(latest);
      try {
        await flushLocalStorageClientWrites();
        const token = await getHeroAiAccessToken();
        if (!isCurrent()) return;
        const { data, error } = await getHeroAiAuthClient().functions.invoke<{ plans: PlanCard[] }>('daily-recommendation', {
          headers: { Authorization: 'Bearer ' + token },
          body: { mode: 'plan_cards', requestId: uuid.v4(), day: today, locale, utcOffsetMinutes: -now.getTimezoneOffset(),
            nearbyArea: allowed() ? area : '', events: [{ date: event.date, title: event.title.trim().slice(0, 180),
              time: event.time, location: event.location?.slice(0, 300), clarification,
              savedUrl: isPublicRecommendationUrl(event.savedUrl) && event.savedUrl.length <= 2048 ? event.savedUrl : undefined }] },
        });
        const card = data?.plans?.[0];
        if (error || data?.plans?.length !== 1 || !Array.isArray(card?.items) || typeof card.question !== 'string') return;
        const completed = storage.getJson<Plans>(key) ?? {};
        if (!isCurrent() || !completed[id]) return;
        completed[id] = { signature, date, clarification, card };
        publish(completed);
      } catch {
        // An interrupted attempt can be retried explicitly from this card.
      }
    }
    await Promise.all(changed.map(event =>
      runPlanRequest(JSON.stringify([key, event.id, event.signature]), () => prepare(event))));
  });
}
