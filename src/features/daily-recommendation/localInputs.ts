import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';
import { readCanvasEvents } from '@pages/day-plan/model/heroCanvasEvents';
import { linkedEventKey } from '@pages/day-plan/model/linkedEventStars';
import {
  deviceEvents,
  useAppleCalendar,
} from '@features/apple-calendar/appleCalendar';
import {
  COMIC_DIARY_STORAGE_KEY,
  type ComicDiaryLibrary,
} from '@pages/day-plan/lib/heroDiaryStorage';

import { diaryRecommendationPreferenceKey } from './cache';

export function setDiaryRecommendationEnabled(enabled: boolean) {
  localStorageClient.setJson(diaryRecommendationPreferenceKey, enabled);
}
export function diaryRecommendationEnabled() {
  return localStorageClient.getJson<boolean>(diaryRecommendationPreferenceKey) === true;
}
export function localDiaryExcerpts(now: Date) {
  if (!diaryRecommendationEnabled()) return [];
  const library = localStorageClient.getJson<ComicDiaryLibrary>(
    COMIC_DIARY_STORAGE_KEY,
  );
  const since = new Date(now);
  since.setDate(since.getDate() - 6);
  const start = getLocalDateKey(since), end = getLocalDateKey(now);
  return (library?.diaries ?? []).map((d) => ({
    date: d.date ?? getLocalDateKey(new Date(d.createdAt)),
    text: d.scenes.map((s) => s.memo.trim()).filter(Boolean).join('\n').slice(
      0,
      500,
    ),
  })).filter((d) => d.text && d.date >= start && d.date <= end).sort((a, b) =>
    b.date.localeCompare(a.date)
  ).slice(0, 14);
}
export async function localCalendarEntries(now: Date) {
  const cursor = new Date(now);
  cursor.setHours(0, 0, 0, 0);
  const start = new Date(cursor);
  const entries = [];
  for (let i = 0; i < 8; i++, cursor.setDate(cursor.getDate() + 1)) {
    const date = getLocalDateKey(cursor);
    for (const event of readCanvasEvents(date)) {
      entries.push({
        date,
        title: event.title.slice(0, 180),
        important: event.important === true,
      });
    }
  }
  const stars = new Set(
    localStorageClient.getJson<string[]>('pokit:linked-calendar-stars-v1') ??
      [],
  );
  if (stars.size) {
    const linked = await deviceEvents(
      useAppleCalendar.getState().ids,
      start,
      cursor,
    ).catch(() => []);
    for (const event of linked) {
      if (stars.has(linkedEventKey(event))) {
        entries.push({
          date: getLocalDateKey(
            new Date(Math.max(+start, +new Date(event.startDate))),
          ),
          title: event.title.slice(0, 180),
          location: event.location?.slice(0, 300),
          important: true,
        });
      }
    }
  }
  return entries.filter((e) => e.title.trim()).sort((a, b) =>
    Number(b.important) - Number(a.important) || a.date.localeCompare(b.date)
  ).slice(0, 64);
}
