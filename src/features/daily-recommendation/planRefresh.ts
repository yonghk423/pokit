import { uuid } from 'expo-modules-core';
import { useSyncExternalStore } from 'react';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { buildWeekCalendarRow } from '@entities/day-plan/lib/workStudySchedule';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { flushLocalStorageClientWrites, localStorageClient as storage } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import type { PlanCard, PlanInput } from '../../../supabase/functions/daily-recommendation/planCardTypes';
import { assistantLocationChoiceKey } from './cache';
import { fetchRecommendationCacheRevision } from './cachePolicy';
import { linkedCalendarEntries } from './localInputs';
import { readNearbyArea } from './nearbyArea';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';

type Entry = PlanInput & { id: string };
type StoredPlan = { signature: string; date: string; clarification?: string; card?: PlanCard };
type Plans = Record<string, StoredPlan>;
type Retry = { id: string; clarification?: string };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const revisionKey = 'pokit:assistant:plan-card-policy:v2';
const keyFor = (locale: string) =>
  'pokit:assistant:plan-cards:v2:' + (storage.getJson<number>(revisionKey) ?? 0) + ':' + locale;

async function selectPlanRevision() {
  try {
    const revision = await fetchRecommendationCacheRevision();
    if (storage.getJson<number>(revisionKey) === revision) return;
    storage.setJson(revisionKey, revision);
    listeners.forEach(listener => listener());
  } catch (error) {
    if (!storage.getJson<number>(revisionKey)) throw error;
  }
}
export function planSignature(date: string, title: string, time = '', location = '', savedUrl = '') {
  return JSON.stringify([date, title.trim(), time, location, savedUrl]);
}
export function usePreparedPlans(locale: string): Plans {
  const snapshot = () => storage.getItemRaw(keyFor(locale)) ?? '{}';
  return JSON.parse(useSyncExternalStore(subscribe, snapshot, snapshot));
}

let pending = Promise.resolve();
const retries = new Map<string, Promise<void>>();
export function refreshPlansOnEntry(now = new Date(), retry?: Retry, visibleLinked?: Entry[]) {
  const locale = getAppLocale();
  const retryKey = JSON.stringify([locale, retry]);
  if (retry && retries.has(retryKey)) return retries.get(retryKey)!;
  // Read the latest agenda and claims inside the queue, including after a failed request.
  const request = pending.then(() => refresh(now, locale, retry, visibleLinked)).finally(() => {
    if (retry) retries.delete(retryKey);
  });
  pending = request.catch(() => undefined);
  if (retry) retries.set(retryKey, request);
  return request;
}

async function refresh(now: Date, locale: ReturnType<typeof getAppLocale>, retry?: Retry, visibleLinked?: Entry[]) {
  const days = buildWeekCalendarRow(now);
  const own = days.flatMap(day => {
    const date = getLocalDateKey(day);
    return readCanvasEvents(date).map(event => ({ id: event.id, title: event.title, date, time: event.time ?? '',
      savedUrl: event.recommendation?.url }));
  });
  const linked = visibleLinked ?? await linkedCalendarEntries(now).catch(() => []);
  const current = new Map<string, Entry>();
  for (const event of [...own, ...linked]) if (event.title.trim()) current.set(event.id, event);
  if (!current.size) return;
  await selectPlanRevision();
  const key = keyFor(locale);
  const records = storage.getJson<Plans>(key) ?? {};
  function publish() {
    storage.setJson(key, records);
    listeners.forEach(listener => listener());
  }
  const weekStart = getLocalDateKey(days[0]);
  const obsolete = Object.keys(records).filter(id => records[id].date < weekStart);
  for (const id of obsolete) delete records[id];
  if (obsolete.length) publish();

  const allowed = () => storage.getJson<boolean>(assistantLocationChoiceKey) === true;
  const revisit = allowed() && [...current.keys()].some(id => records[id]?.card?.needsArea);
  const recoveredArea = revisit ? await readNearbyArea() : '';
  const changed = [...current.values()].flatMap(event => {
    const signature = planSignature(event.date, event.title, event.time, event.location, event.savedUrl);
    const existing = records[event.id];
    if (retry ? retry.id !== event.id : existing?.signature === signature && !(existing.card?.needsArea && recoveredArea)) return [];
    const clarification = retry?.clarification?.trim().slice(0, 180) ||
      (existing?.signature === signature ? existing.clarification : undefined);
    return [{ event, signature, clarification }];
  });
  if (!changed.length) return;
  const today = getLocalDateKey(now);
  await trackRecommendation(recommendationActivityKey('plans', locale, today), async () => {
    const area = recoveredArea || (allowed() ? await readNearbyArea() : '');
    async function prepare({ event, signature, clarification }: typeof changed[number]) {
      records[event.id] = { signature, date: event.date, clarification };
      publish();
      try {
        await flushLocalStorageClientWrites();
        const token = await getHeroAiAccessToken();
        const { data, error } = await getHeroAiAuthClient().functions.invoke<{ plans: PlanCard[] }>('daily-recommendation', {
          headers: { Authorization: 'Bearer ' + token },
          body: { mode: 'plan_cards', requestId: uuid.v4(), day: today, locale, utcOffsetMinutes: -now.getTimezoneOffset(),
            nearbyArea: allowed() ? area : '', events: [{ date: event.date, title: event.title.trim().slice(0, 180),
              time: event.time, location: event.location?.slice(0, 300), clarification,
              savedUrl: isPublicRecommendationUrl(event.savedUrl) && event.savedUrl.length <= 2048 ? event.savedUrl : undefined }] },
        });
        const card = data?.plans?.[0];
        if (error || data?.plans?.length !== 1 || !Array.isArray(card?.items) || typeof card.question !== 'string') return;
        records[event.id].card = card;
        publish();
      } catch {
        // An interrupted attempt can be retried explicitly from this card.
      }
    }
    // Each event has its own search budget and exactly one request, even in a busy week.
    for (let offset = 0; offset < changed.length; offset += 3) {
      await Promise.all(changed.slice(offset, offset + 3).map(prepare));
    }
  });
}
