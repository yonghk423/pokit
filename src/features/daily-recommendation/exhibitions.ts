import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { koreanExhibitionRegion } from '../../../supabase/functions/daily-recommendation/exhibitionRegion';
import type { Exhibition } from '../../../supabase/functions/daily-recommendation/exhibitionTypes';
import { addDaysKey, assistantLocationChoiceKey, kstDayKey } from './cache';

const cacheKey = 'pokit:diary-assistant:regional-exhibitions-v4';
const regionKey = 'pokit:diary-assistant:detected-exhibition-region';
export const neighborhoodKey = 'pokit:diary-assistant:recommendation-neighborhood';
type DailyExhibitions = { day: string; city: string; exhibitions: Exhibition[] };
type CacheEntry = DailyExhibitions & { fetchedAt: number };
const pending = new Map<string, Promise<DailyExhibitions | null>>();

function readMap() {
  return localStorageClient.getJson<Record<string, CacheEntry>>(cacheKey) ?? {};
}

export function readExhibitions(area: string, day = kstDayKey()): DailyExhibitions | null {
  if (area !== '전국' && !koreanExhibitionRegion(area)) return null;
  const result = readMap()[JSON.stringify([area, day])];
  if (!result) return null;
  if (result.exhibitions.some(item => item.source === 'culture' &&
    !item.url?.startsWith('https://www.culture.go.kr/portal/cltInfo/oneCltInfo/oneCltInfoView.do?'))) return null;
  if (!result.exhibitions.length && Date.now() - result.fetchedAt > 60 * 60_000) return null;
  return result;
}

export function loadExhibitions(area: string, day = kstDayKey()): Promise<DailyExhibitions | null> {
  if (area !== '전국' && !koreanExhibitionRegion(area)) return Promise.resolve(null);
  const cached = readExhibitions(area, day);
  if (cached) return Promise.resolve(cached);
  const key = JSON.stringify([area, day]);
  const existing = pending.get(key);
  if (existing) return existing;
  const request = (async () => {
    try {
      const token = await getHeroAiAccessToken();
      const { data, error } = await trackRecommendation(recommendationActivityKey('exhibitions', area, day), () => getHeroAiAuthClient().functions.invoke<DailyExhibitions>('daily-recommendation', {
        headers: { Authorization: `Bearer ${token}` },
        body: { mode: 'exhibitions', day, nearbyArea: area },
      }));
      if (error || !data || data.city !== area || data.day !== day || !Array.isArray(data.exhibitions)) return null;
      const today = kstDayKey();
      const entries = Object.entries(readMap()).filter(([, entry]) => entry.day >= today).slice(-15);
      localStorageClient.setJson(cacheKey, { ...Object.fromEntries(entries), [key]: { ...data, fetchedAt: Date.now() } });
      return data;
    } catch {
      return null;
    }
  })().finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function readExhibitionRegion(locale: string) {
  const choice = localStorageClient.getJson<boolean>(assistantLocationChoiceKey);
  if (choice !== true) return choice === false && locale.startsWith('ko') ? '전국' : '';
  const confirmed = localStorageClient.getJson<string>(regionKey);
  const existingArea = localStorageClient.getJson<{ area: string }>(neighborhoodKey + ':' + locale)?.area;
  return confirmed ?? koreanExhibitionRegion(existingArea ?? '') ?? '';
}

export function rememberExhibitionRegion(area: string) {
  const region = koreanExhibitionRegion(area) ?? '';
  localStorageClient.setJson(regionKey, region);
  return region;
}

export function prefetchExhibitions(locale: string, now: Date) {
  const region = readExhibitionRegion(locale);
  if (!region) return;
  const today = kstDayKey(now);
  void loadExhibitions(region, today);
  void loadExhibitions(region, addDaysKey(today, 1));
}
