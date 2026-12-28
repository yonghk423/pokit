import { foodSearchArea } from './foodSearchArea';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';
import { readGeneralPlaceRegion } from './placeRegion';
import { isExcludedBookRecommendation } from '../../../supabase/functions/daily-recommendation/bookRecommendationPolicy';
import type { BookChartPosition } from '../../../supabase/functions/daily-recommendation/books';
import { cleanBookDescription } from '../../../supabase/functions/daily-recommendation/bookDescription';
import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import { getLocalDateKey, parseLocalDateKeyToDate } from '@entities/day-plan/lib/localDateKey';
import { recentRecommendationNames, kstDayKey, readCachedDailyRecommendation, saveCachedDailyRecommendation } from './cache';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import {
  type Book,
  libraryBooksKey,
} from '@entities/day-plan/lib/libraryBooks';
import {
  getHeroAiAccessToken,
  getHeroAiAuthClient,
} from '@shared/lib/supabase/heroAiAuth';

import type { MealPreferences } from '../../../supabase/functions/daily-recommendation/preferences';
type CalendarEntry = {
  preferences?: MealPreferences;
  date: string;
  title: string;
  location?: string;
  note?: string;
};
type DailyPick = {
  category: 'birthday' | 'anniversary' | 'friend_meal' | 'work_place' | 'event_prep';
  event: { date: string; title: string };
  name: string;
  reason: string;
  nearbyArea?: string;
  url: string | null;
  searchQuery?: string | null;
};
type NextBook = {
  category: 'next_book';
  source: 'shelf' | 'search';
  finishedId: string;
  completedAt: number;
  name: string;
  author: string;
  reason: string;
  url: string;
  bookId?: string;
  bookChartPosition?: BookChartPosition;
};
export type AssistantPick = (DailyPick | NextBook | {
  category: 'diary';
  date: string;
  name: string;
  reason: string;
  url: null;
} | {
  category: 'daily_prompt' | 'season_idea';
  name: string;
  reason: string;
  url: null;
} | {
  category: 'season_book';
  name: string;
  author: string;
  reason: string;
  url: string;
  bookChartPosition?: BookChartPosition;
} | {
  category: 'nearby_place' | 'restaurant' | 'cafe' | 'performance';
  name: string;
  reason: string;
  url: string;
  nearbyArea: string;
  bookingUrl?: string;
}) & { imageUrl?: string };
type DailyResult =
  | { day: string; locale?: string; cacheRevision?: number; fallbackVersion?: number; generalPlaceRegion?: string; recommendation: AssistantPick | null; recommendations: AssistantPick[] }
  | {
    day: string;
    status: 'pending';
  };
export type DailyRecommendationOptions = {
  day?: string;
  background?: boolean;
};

export function cleanAssistantCopy(raw: string) {
  return raw
    .replace(/\(\s*\[[^\]]*\]\((?:https?:\/\/[^)\s]+)\)\s*\)/gi, '')
    .replace(/\[[^\]]*\]\((?:https?:\/\/[^)\s]+)\)/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\(\s*\)/g, '')
    .replace(/\s+([.!?。！？])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function withCleanCopy(pick: AssistantPick): AssistantPick {
  if (!('reason' in pick) || typeof pick.reason !== 'string') return pick;
  const reason = cleanAssistantCopy(pick.category === 'season_book' || pick.category === 'next_book'
    ? cleanBookDescription(pick.reason) : pick.reason);
  const name = typeof pick.name === 'string' ? cleanAssistantCopy(pick.name) : pick.name;
  return { ...pick, name, reason } as AssistantPick;
}

export function isFoodPick(pick: AssistantPick) {
  return pick.category === 'restaurant' || pick.category === 'cafe';
}

export async function requestNeighborhoodFood(area: string, recent: { name: string; url: string | null }[] = [], day = kstDayKey()) {
  const locale = getAppLocale();
  const searchArea = foodSearchArea(area);
  const token = await getHeroAiAccessToken();
  const { data, error } = await trackRecommendation(recommendationActivityKey('food', locale), () => getHeroAiAuthClient().functions.invoke<{
    area: string;
    recommendations: AssistantPick[];
  }>('daily-recommendation', {
    headers: { Authorization: `Bearer ${token}` },
    body: { mode: 'neighborhood_food', day, locale, nearbyArea: searchArea, recent },
  }));
  if (error || data?.area !== searchArea || !Array.isArray(data.recommendations)) {
    throw error ?? new Error('neighborhood_food_unavailable');
  }
  return data.recommendations.filter(isFoodPick).map(withCleanCopy);
}

const dailyRequests = new Map<string, Promise<DailyResult>>();

export async function requestDailyRecommendation(
  events?: CalendarEntry[],
  nearbyArea = '',
  options?: DailyRecommendationOptions,
): Promise<DailyResult> {
  const day = options?.day ?? getLocalDateKey();
  const cached = readCachedDailyRecommendation(day);
  if (cached) return { day, recommendations: cached.recommendations, recommendation: cached.recommendations[0] ?? null };
  const key = JSON.stringify([getAppLocale(), day]);
  const pending = dailyRequests.get(key);
  if (pending) return pending;
  const request = fetchDailyRecommendation(events, nearbyArea, { ...options, day }).finally(() => dailyRequests.delete(key));
  dailyRequests.set(key, request);
  return request;
}

async function fetchDailyRecommendation(
  events?: CalendarEntry[],
  nearbyArea = '',
  options?: DailyRecommendationOptions,
): Promise<DailyResult> {
  const locale = getAppLocale();
  const books = localStorageClient.getJson<Book[]>(libraryBooksKey) ?? [];
  const finished =
    books.filter((b) => b.reading?.status === 'done' && b.completedAt).sort((
      a,
      b,
    ) => b.completedAt! - a.completedAt!)[0];
  const handledKey = 'pokit:library:last-recommended-completion' + (locale === 'ko' ? '' : ':' + locale);
  const handled = localStorageClient.getJson<number>(handledKey) ?? 0;
  const finishedShelf = finished?.completedAt && finished.completedAt > handled
    ? {
      finishedId: finished.id,
      completedAt: finished.completedAt,
      // An untouched tutorial book is not a reading preference.
      books: books.filter(b => !b.tutorial || b.review || b.reading).map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author || '',
        status: b.reading?.status ?? 'want',
      })),
    }
    : undefined;
  const now = new Date();
  const targetDay = options?.day ?? getLocalDateKey(now);
  if (!parseLocalDateKeyToDate(targetDay)) throw new Error('invalid_day');
  // Calendar cards own the agenda on app entry. Explicit legacy callers can still supply events.
  const agenda: CalendarEntry[] = events ?? [];
  const generalPlaceRegion = readGeneralPlaceRegion(locale);
  const token = await getHeroAiAccessToken();
  const { data, error } = await trackRecommendation(recommendationActivityKey('daily', locale, targetDay), () => getHeroAiAuthClient().functions.invoke<
    DailyResult
  >('daily-recommendation', {
    headers: { Authorization: `Bearer ${token}` },
    body: {
      day: targetDay,
      utcOffsetMinutes: -now.getTimezoneOffset(),
      locale,
      ...(options?.background ? { background: true } : {}),
      nearbyArea,
      generalPlaceRegion,
      recentNames: recentRecommendationNames(targetDay, locale),
      finishedShelf,
      events: agenda.map((
        { date, title, location, note, preferences },
      ) => ({
        date,
        title,
        location,
        note,
        preferences,
      })),
    },
  }));
  if (error?.context?.status === 409) return { day: targetDay, status: 'pending' };
  if (error || !data) throw error ?? new Error('recommendation_unavailable');
  if ('status' in data) return data;
  if (data.day !== targetDay) throw new Error('recommendation_day_mismatch');
  if ((data.locale ?? 'ko') !== locale) throw new Error('recommendation_locale_mismatch');
  if (generalPlaceRegion !== readGeneralPlaceRegion(locale)) throw new Error('recommendation_region_changed');
  const picks = data.recommendations ??
    (data.recommendation ? [data.recommendation] : []);
  const current = localStorageClient.getJson<Book[]>(libraryBooksKey) ?? [];
  const recommendations = picks.filter((pick) => {
    if (isExcludedBookRecommendation(pick)) return false;
    const category = (pick as { category?: string }).category;
    if (
      category === 'fallback_v2' ||
      category === 'outing_v1' ||
      category === 'pair_v1' ||
      category === 'record_v1'
    ) return false;
    if ('event' in pick) {
      return agenda.some(event => event.date === pick.event.date && event.title === pick.event.title);
    }
    if (pick.category === 'diary') return false;
    if (pick.category !== 'next_book') return true;
    if (
      !current.some((b) =>
        b.id === pick.finishedId && b.completedAt === pick.completedAt &&
        b.reading?.status === 'done'
      ) ||
      (pick.source === 'shelf' &&
        !current.some((b) =>
          b.id === pick.bookId && (b.reading?.status ?? 'want') === 'want'
        ))
    ) return false;
    localStorageClient.setJson(
      handledKey,
      Math.max(
        localStorageClient.getJson<number>(handledKey) ?? 0,
        pick.completedAt,
      ),
    );
    return true;
  }).map(withCleanCopy);
  const stored = saveCachedDailyRecommendation(
    data.day,
    recommendations,
    nearbyArea,
    locale,
    data.fallbackVersion ?? 0,
    data.generalPlaceRegion ?? '',
    data.cacheRevision ?? 0,
  );
  if (!stored) {
    const cached = readCachedDailyRecommendation(data.day, locale);
    if (cached) return { day: data.day, recommendations: cached.recommendations, recommendation: cached.recommendations[0] };
  }
  return {
    day: data.day,
    recommendations,
    recommendation: recommendations[0] ?? null,
  };
}
