import { isExcludedBookRecommendation } from '../../../supabase/functions/daily-recommendation/bookRecommendationPolicy';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { type Book, libraryBooksKey } from '@entities/day-plan/lib/libraryBooks';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { cleanAssistantCopy, type AssistantPick } from './requestDailyRecommendation';

const cacheKey = 'pokit:daily-recommendation:cache-v1';
export const assistantLocationChoiceKey = 'pokit:diary-assistant:location-consent';
export const diaryRecommendationPreferenceKey = 'pokit:daily-recommendation:use-diary';

export type CachedDailyRecommendation = {
  day: string;
  recommendations: AssistantPick[];
  area: string;
  savedAt: number;
  placesChecked?: boolean;
  fallbackVersion?: number;
};

export const currentRecommendationCacheVersion = 5;

type CacheMap = Record<string, CachedDailyRecommendation>;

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
): void {
  if (!recommendations.length) return;
  const current = readMap();
  current[locale === 'ko' ? day : day + ':' + locale] = {
    day,
    recommendations,
    area,
    savedAt: Date.now(),
    ...(fallbackVersion >= currentRecommendationCacheVersion ? { fallbackVersion } : {}),
  };
  const keepFrom = addDaysKey(kstDayKey(), -1);
  const pruned: CacheMap = {};
  for (const [entryDay, entry] of Object.entries(current)) {
    if (entryDay >= keepFrom && entry?.recommendations?.length) {
      pruned[entryDay] = entry;
    }
  }
  localStorageClient.setJson(cacheKey, pruned);
}

export function readCachedDailyRecommendation(
  day = kstDayKey(),
): CachedDailyRecommendation | null {
  const locale = getAppLocale();
  const entry = readMap()[locale === 'ko' ? day : day + ':' + locale];
  if (!entry || !Array.isArray(entry.recommendations) || !entry.recommendations.length) {
    return null;
  }
  const books = localStorageClient.getJson<Book[]>(libraryBooksKey) ?? [];
  const allowDiary = localStorageClient.getJson<boolean>(diaryRecommendationPreferenceKey) === true;
  const recommendations = entry.recommendations.filter((pick) => {
    if (isExcludedBookRecommendation(pick)) return false;
    if (pick.category === 'diary') return allowDiary;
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
