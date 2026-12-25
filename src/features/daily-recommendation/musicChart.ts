import { useDraftReset } from '@shared/lib/hooks/useDraftReset';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import type { AppLocale } from '@shared/lib/i18n';
import type { MusicChart } from '../../../supabase/functions/music-recommendations/catalog';
import { dailyMusicPickCount, genrePolicyVersion, musicChartDay } from '../../../supabase/functions/music-recommendations/chartDay';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';

type PublishedMusicChart = MusicChart & { policyVersion: number };
const pending = new Map<string, Promise<PublishedMusicChart>>();
const cacheKey = (locale: AppLocale) => `pokit:music-recommendations:v2:${locale}`;

function isChart(data: PublishedMusicChart | null): data is PublishedMusicChart {
  return !!data && Number.isInteger(data.policyVersion) && data.policyVersion >= genrePolicyVersion &&
    Number.isFinite(Date.parse(data.fetchedAt)) &&
    Array.isArray(data.picks) && (data.picks.length === 0 || data.picks.length === dailyMusicPickCount) &&
    data.picks.every(pick => /^[\w-]{11}$/.test(pick.id) && typeof pick.title === 'string' &&
      typeof pick.channel === 'string' && pick.thumbnail?.startsWith('https://i.ytimg.com/'));
}

function readChart(locale: AppLocale, day: string) {
  const chart = localStorageClient.getJson<PublishedMusicChart>(cacheKey(locale));
  return isChart(chart) && musicChartDay(locale, new Date(chart.fetchedAt)) === day ? chart : null;
}

export function loadMusicChart(locale: AppLocale, day = musicChartDay(locale, new Date(Date.now()))): Promise<PublishedMusicChart> {
  const cached = readChart(locale, day);
  if (cached) return Promise.resolve(cached);
  const key = `${locale}:${day}`;
  const existing = pending.get(key);
  if (existing) return existing;
  const request = trackRecommendation(recommendationActivityKey('music', locale), async () => {
    const token = await getHeroAiAccessToken();
    const { data, error } = await getHeroAiAuthClient().functions.invoke<PublishedMusicChart>('music-recommendations', {
      headers: { Authorization: `Bearer ${token}` },
      body: { locale, count: dailyMusicPickCount },
    });
    if (error || !isChart(data)) throw Error('music_chart_unavailable');
    if (musicChartDay(locale, new Date(data.fetchedAt)) !== musicChartDay(locale, new Date(Date.now()))) {
      throw Error('music_chart_wrong_day');
    }
    localStorageClient.setJson(cacheKey(locale), data);
    return data;
  }).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function useMusicChart(locale: AppLocale, enabled: boolean) {
  const [checkedAt, setCheckedAt] = useState(() => Date.now());
  const day = musicChartDay(locale, new Date(checkedAt));
  const [result, setResult] = useState(() => ({ locale, chart: readChart(locale, day) }));
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${locale}:${day}`;
  const checkDay = useCallback(() => {
    const now = Date.now();
    setCheckedAt(previous =>
      musicChartDay(locale, new Date(previous)) === musicChartDay(locale, new Date(now)) ? previous : now);
  }, [locale]);
  useDraftReset([enabled, locale], () => { if (enabled) checkDay(); });
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(checkDay, 30_000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') checkDay();
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [checkDay, enabled]);
  useDraftReset([locale, day, key, enabled, attempt], () => { if (enabled) setFailedKey(null); });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void loadMusicChart(locale, day).then(result => {
      if (active) setResult({ locale, chart: result });
    }, () => {
      if (active) setFailedKey(key);
    });
    return () => { active = false; };
  }, [locale, day, key, enabled, attempt]);
  const chart = result.locale === locale && result.chart &&
    musicChartDay(locale, new Date(result.chart.fetchedAt)) === day ? result.chart : readChart(locale, day);
  return { chart, failed: failedKey === key, checkDay, retry: () => {
    checkDay();
    setAttempt(value => value + 1);
  } };
}
