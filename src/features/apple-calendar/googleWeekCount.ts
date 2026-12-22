import { localStorageClient } from '@shared/lib/storage/localStorageClient';

// Keep one aggregate for the current connection, never event data or account identifiers.
const key = 'pokit:google-calendar-week-count:v1';
type WeekCount = { monday: number; count: number };

export function readGoogleWeekCount(monday: number) {
  const saved = localStorageClient.getJson<WeekCount>(key);
  if (saved?.monday === monday && Number.isSafeInteger(saved.count) && saved.count >= 0) return saved.count;
}

export function saveGoogleWeekCount(monday: number, count: number) {
  if (readGoogleWeekCount(monday) !== count) {
    localStorageClient.setJson(key, { monday, count });
  }
}

export function clearGoogleWeekCount() {
  localStorageClient.setJson(key, null);
}
