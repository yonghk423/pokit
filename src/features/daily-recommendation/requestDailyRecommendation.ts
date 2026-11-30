import { getAppLocale } from '@shared/lib/i18n/model/localeStore';
import {
  diaryRecommendationEnabled,
  localCalendarEntries,
  localDiaryExcerpts,
} from './localInputs';
import { kstDayKey, saveCachedDailyRecommendation } from './cache';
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
  important?: boolean;
};
type DailyPick = {
  category: 'birthday' | 'anniversary' | 'friend_meal' | 'event_prep';
  event: { date: string; title: string };
  name: string;
  reason: string;
  nearbyArea?: string;
  url: string | null;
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
};
export type AssistantPick = DailyPick | NextBook | {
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
} | {
  category: 'nearby_place' | 'restaurant' | 'cafe' | 'performance';
  name: string;
  reason: string;
  url: string;
  nearbyArea: string;
};
type DailyResult =
  | { day: string; locale?: string; recommendation: AssistantPick | null; recommendations: AssistantPick[] }
  | {
    day: string;
    status: 'pending';
  };
export type DailyRecommendationOptions = {
  day?: string;
  background?: boolean;
};

export async function requestDailyRecommendation(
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
      books: books.map((b) => ({
        id: b.id,
        title: b.title,
        author: b.author || '',
        status: b.reading?.status ?? 'want',
      })),
    }
    : undefined;
  const now = new Date();
  const today = kstDayKey(now);
  const targetDay = options?.day ?? today;
  const dayOffset = Math.max(
    0,
    Math.min(
      1,
      Math.round(
        (Date.parse(targetDay + 'T00:00:00Z') -
          Date.parse(today + 'T00:00:00Z')) / 86400000,
      ),
    ),
  );
  const calendarAnchor = dayOffset > 0
    ? new Date(now.getTime() + dayOffset * 86400000)
    : now;
  const agenda: CalendarEntry[] = events ??
    await localCalendarEntries(calendarAnchor);
  const diaries = localDiaryExcerpts(now);
  const token = await getHeroAiAccessToken();
  const { data, error } = await getHeroAiAuthClient().functions.invoke<
    DailyResult
  >('daily-recommendation', {
    headers: { Authorization: `Bearer ${token}` },
    body: {
      day: targetDay,
      locale,
      ...(options?.background ? { background: true } : {}),
      nearbyArea,
      finishedShelf,
      diaries,
      events: agenda.map((
        { date, title, location, note, important, preferences },
      ) => ({
        date,
        title,
        location,
        note,
        important,
        preferences,
      })),
    },
  });
  if (error || !data) throw error ?? new Error('recommendation_unavailable');
  if ('status' in data) return data;
  if ((data.locale ?? 'ko') !== locale) throw new Error('recommendation_locale_mismatch');
  const picks = data.recommendations ??
    (data.recommendation ? [data.recommendation] : []);
  const current = localStorageClient.getJson<Book[]>(libraryBooksKey) ?? [];
  const recommendations = picks.filter((pick) => {
    if ((pick as { category?: string }).category === 'fallback_v2') return false;
    if (pick.category === 'anniversary' || pick.category === 'friend_meal') {
      return agenda.some(event => event.date === pick.event.date && event.title === pick.event.title);
    }
    if (pick.category === 'diary') return diaryRecommendationEnabled();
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
  });
  if (recommendations.length > 0) {
    saveCachedDailyRecommendation(
      data.day,
      recommendations,
      nearbyArea,
      locale,
      (data as { fallbackVersion?: number }).fallbackVersion === 2,
    );
  }
  return {
    day: data.day,
    recommendations,
    recommendation: recommendations[0] ?? null,
  };
}
