import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { chartWeek, netflixDailyCount, netflixDayIndex, netflixWeeklyCount, nextNetflixChange } from '../../../supabase/functions/daily-recommendation/netflixChartWeek';

export const chartLabels = {
  'Films (English)': 'assistant.netflixEnglishFilm',
  'Films (Non-English)': 'assistant.netflixOtherFilm',
  'TV (English)': 'assistant.netflixEnglishTV',
  'TV (Non-English)': 'assistant.netflixOtherTV',
} as const;
type Pick = { title: string; rank: number; category: keyof typeof chartLabels; url: string; reason: Record<string, string> };
type List = { week: string; picks: Pick[] };
type Pending = { week: string; status: 'pending' };
const cacheKey = 'pokit:netflix-weekly:v1';
const requests = new Map<string, Promise<List | null>>();
const retryMs = 5 * 60_000;

function validList(list: List, week: string) {
  return list.week === week && Array.isArray(list.picks) && (list.picks.length === 0 || list.picks.length === netflixWeeklyCount) &&
    list.picks.every(p => p.category in chartLabels && /^https:\/\/www\.netflix\.com\/title\/\d+$/.test(p.url)) &&
    new Set(list.picks.map(p => p.url)).size === list.picks.length &&
    new Set(list.picks.map(p => p.title)).size === list.picks.length;
}

function readWeek(week: string) {
  const stored = localStorageClient.getJson<List>(cacheKey);
  return stored && validList(stored, week) ? stored : null;
}

async function loadWeek(week: string) {
  const token = await getHeroAiAccessToken();
  const { data, error } = await getHeroAiAuthClient().functions.invoke<List | Pending>('daily-recommendation', {
    headers: { Authorization: 'Bearer ' + token },
    body: { mode: 'netflix_weekly', weeklyBundle: true },
  });
  if (error || !data || data.week !== week) throw Error('invalid_watchlist');
  if ('status' in data) return null;
  if (!validList(data, week)) throw Error('invalid_watchlist');
  if (chartWeek(new Date()) === week) localStorageClient.setJson(cacheKey, data);
  return data;
}

export function useNetflixWatchlist(enabled: boolean) {
  const [now, setNow] = useState(() => new Date());
  const week = chartWeek(now);
  const [list, setList] = useState(() => readWeek(week));
  const [errorWeek, setErrorWeek] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setNow(new Date()), Math.max(1, nextNetflixChange(now, week) - Date.now()));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setNow(new Date());
        setAttempt(value => value + 1);
      }
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [now, week]);

  useDraftReset([enabled], () => {
    if (!enabled) return;
    setNow(new Date());
  });

  useDraftReset([enabled, week, attempt], () => { if (enabled) { setErrorWeek(undefined); const stored = readWeek(week); if (stored) setList(stored); } });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stored = readWeek(week);
    if (stored) {
      return;
    }
    let task = requests.get(week);
    if (!task) {
      task = loadWeek(week).finally(() => requests.delete(week));
      requests.set(week, task);
    }
    task.then(result => {
      if (!active) return;
      if (result) setList(result);
      else timer = setTimeout(() => setAttempt(value => value + 1), retryMs);
    }, () => { if (active) setErrorWeek(week); });
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, week, attempt]);

  const offset = netflixDayIndex(now, week) * netflixDailyCount;
  const current = list?.week === week ? { ...list, picks: list.picks.slice(offset, offset + netflixDailyCount) } : null;
  const error = errorWeek === week;
  return { list: current, error, updating: enabled && !current && !error, retry: () => setAttempt(value => value + 1) };
}
