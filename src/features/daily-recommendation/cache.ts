import { isExcludedBookRecommendation } from '../../../supabase/functions/daily-recommendation/bookRecommendationPolicy';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { type Book, libraryBooksKey } from '@entities/day-plan/lib/libraryBooks';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { cleanAssistantCopy, type AssistantPick } from './requestDailyRecommendation';

const cacheKey = 'pokit:daily-recommendation:cache-v1';
export const assistantLocationChoiceKey = 'pokit:diary-assistant:location-consent';

export type CachedDailyRecommendation = {
  day: string;
  recommendations: AssistantPick[];
  area: string;
  savedAt: number;
  placesChecked?: boolean;
  generalPlaceRegion?: string;
  fallbackVersion?: number;
  cacheRevision?: number;
};

export const currentRecommendationCacheVersion = 5;

type CacheMap = Record<string, CachedDailyRecommendation>;
type CacheListener = (day: string, locale: string) => void;
const listeners = new Set<CacheListener>();

export function subscribeDailyRecommendationCache(listener: CacheListener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function kstDayKey(now = new Date()): string {
  return new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10);
}

export function addDaysKey(day: string, delta: number): string {
  return new Date(Date.parse(day + 'T00:00:00Z') + delta * 86400000).toISOString().slice(0, 10);
}

function readMap(): CacheMap {
  const raw = localStorageClient.getJson<CacheMap>(cacheKey);
  return raw && typeof raw === 'object' ? raw : {};
}

export function saveCachedDailyRecommendation(
  day: string,
  recommendations: AssistantPick[],
  area: string,
  locale = getAppLocale(),
  fallbackVersion = 0,
  generalPlaceRegion = '',
  cacheRevision = 0,
): boolean {
  if (!recommendations.length) return false;
  const current = readMap();
  const key = locale === 'ko' ? day : day + ':' + locale;
  if ((current[key]?.cacheRevision ?? 0) > cacheRevision) return false;
  current[key] = {
    day,
    recommendations,
    area,
    savedAt: Date.now(),
    generalPlaceRegion,
    cacheRevision,
    ...(fallbackVersion >= currentRecommendationCacheVersion ? { fallbackVersion } : {}),
  };
  const keepFrom = addDaysKey(getLocalDateKey(), -1);
  const pruned: CacheMap = {};
  for (const [entryDay, entry] of Object.entries(current)) {
    if (entryDay >= keepFrom && entry?.recommendations?.length) {
      pruned[entryDay] = entry;
    }
  }
  localStorageClient.setJson(cacheKey, pruned);
  for (const listener of listeners) listener(day, locale);
  return true;
}

export function readCachedDailyRecommendation(
  day = getLocalDateKey(),
  locale = getAppLocale(),
): CachedDailyRecommendation | null {
  const entry = readMap()[locale === 'ko' ? day : day + ':' + locale];
  if (!entry || !Array.isArray(entry.recommendations) || !entry.recommendations.length) {
    return null;
  }
  const books = localStorageClient.getJson<Book[]>(libraryBooksKey) ?? [];
  const recommendations = entry.recommendations.filter((pick) => {
    if (isExcludedBookRecommendation(pick)) return false;
    if (pick.category === 'diary') return false;
    if (pick.category !== 'next_book') return true;
    if (
      !books.some((b) =>
        b.id === pick.finishedId && b.completedAt === pick.completedAt &&
        b.reading?.status === 'done'
      )
    ) return false;
    if (
      pick.source === 'shelf' &&
      !books.some((b) =>
        b.id === pick.bookId && (b.reading?.status ?? 'want') === 'want'
      )
    ) return false;
    return true;
  });
  if (!recommendations.length) return null;
  return {
    ...entry,
    recommendations: recommendations.map((pick) => {
      if (!('reason' in pick) || typeof pick.reason !== 'string') return pick;
      return {
        ...pick,
        name: typeof pick.name === 'string' ? cleanAssistantCopy(pick.name) : pick.name,
        reason: cleanAssistantCopy(pick.reason),
      } as AssistantPick;
    }),
  };
}

export function clearCachedDailyRecommendation(): void {
  localStorageClient.removeItem(cacheKey);
}
