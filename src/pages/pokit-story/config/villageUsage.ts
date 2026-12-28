import { localStorageClient as store } from '@shared/lib/storage/localStorageClient';

// Device-local. Only successful, foreground visits in two different app runs
// may earn a single speculative load. A preload never counts as a visit.
const key = 'pokit:village:recent-opens';
const week = 7 * 24 * 60 * 60 * 1000;
let visitedThisRun = false;

function recent(now: number) {
  const times = store.getJson<unknown>(key);
  if (!Array.isArray(times) || times.length > 2) return [];
  return times.filter((t): t is number =>
    Number.isSafeInteger(t) && t > now - week && t <= now);
}

export function recordVillageVisit() {
  if (visitedThisRun) return;
  visitedThisRun = true;
  const now = Date.now();
  store.setItemRaw(key, JSON.stringify([...recent(now).slice(-1), now]));
}

export function canPreloadVillage() {
  if (visitedThisRun) return false;
  const times = recent(Date.now());
  return times.length === 2 && times[0] < times[1];
}

export function takeVillagePreload() {
  if (!canPreloadVillage()) return false;
  // If the user skips Village, do not spend memory on their next launch.
  store.setItemRaw(key, JSON.stringify(recent(Date.now()).slice(-1)));
  return true;
}

export function forgetVillageVisits() {
  store.removeItem(key);
}
