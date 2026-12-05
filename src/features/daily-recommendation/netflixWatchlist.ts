import { AppState } from 'react-native';
import { useEffect, useState } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { chartWeek } from '../../../supabase/functions/daily-recommendation/netflixChartWeek';
import { recommendationActivityKey, trackRecommendation, useRecommendationActivity } from './recommendationActivity';

export const chartLabels = {
  'Films (English)': 'assistant.netflixEnglishFilm',
  'Films (Non-English)': 'assistant.netflixOtherFilm',
  'TV (English)': 'assistant.netflixEnglishTV',
  'TV (Non-English)': 'assistant.netflixOtherTV',
} as const;
type Pick = { title: string; rank: number; category: keyof typeof chartLabels; url: string; reason: Record<string,string> };
type List = {week: string; picks: Pick[]};
const cacheKey = 'pokit:netflix-weekly:v1';

const previousKey = 'pokit:netflix-weekly:previous-urls';
const pending = new Map<string, Promise<List>>();
const dayMs = 86400000;

function readWeek(week: string) {
  const stored = localStorageClient.getJson<List>(cacheKey);
  if (!stored || stored.week === week) return stored;
  const previous = Date.parse(week) - Date.parse(stored.week) === 7 * dayMs;
  if (previous) {
    localStorageClient.setJson(previousKey, {week, urls: stored.picks.map(pick => pick.url)});
  }
  localStorageClient.removeItem(cacheKey);
  return null;
}

async function loadWeek(week: string): Promise<List> {
  const previous = localStorageClient.getJson<{week:string; urls:string[]}>(previousKey);
  const token = await getHeroAiAccessToken();
  const {data, error} = await getHeroAiAuthClient().functions.invoke<List>('daily-recommendation', {
    headers: {Authorization: 'Bearer ' + token},
    body: {mode: 'netflix_weekly', dailyRotation: true, recentNames: previous?.week === week ? previous.urls : []},
  });
  if (error || data?.week !== week || chartWeek(new Date()) !== week || data.picks?.length !== 7 ||
      !data.picks.every(p => p.category in chartLabels && /^https:\/\/www\.netflix\.com\/title\/\d+$/.test(p.url))) {
    throw Error('invalid_watchlist');
  }
  localStorageClient.setJson(cacheKey, data);
  localStorageClient.removeItem(previousKey);
  return data;
}

export function useNetflixWatchlist(enabled: boolean) {
  const [now, setNow] = useState(() => new Date());
  const week = chartWeek(now);
  const activityKey = recommendationActivityKey('netflix', week);
  const updating = useRecommendationActivity(activityKey);
  const [list, setList] = useState(() => localStorageClient.getJson<List>(cacheKey));
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    const nextWeek = Date.parse(week) + 10 * dayMs;
    const timer = setTimeout(() => setNow(new Date()), Math.max(1, Math.min(+midnight, nextWeek) - Date.now()));
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') setNow(new Date());
    });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [now, week]);
  useEffect(() => {
    let active = true;
    const stored = readWeek(week);
    setList(stored);
    setError(false);
    let task = pending.get(week);
    if (!stored && (enabled || task)) {
      if (!task) {
        task = trackRecommendation(activityKey, () => loadWeek(week)).finally(() => pending.delete(week));
        pending.set(week, task);
      }
      task.then(result => { if (active) setList(result); }, () => { if (active) setError(true); });
    }
    return () => { active = false; };
  }, [enabled, week, activityKey, attempt]);
  const offset = now.getDay();
  const current = list?.week === week && list.picks.length
    ? {...list, picks: Array.from({length: 3}, (_, i) => list.picks[(offset + i) % list.picks.length])}
    : null;
  return {list: current, error, updating, retry: () => setAttempt(value => value + 1)};
}
