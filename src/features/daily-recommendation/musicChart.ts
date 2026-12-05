import { useEffect, useState } from 'react';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { getHeroAiAccessToken, getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import type { AppLocale } from '@shared/lib/i18n';
import type { MusicChart } from '../../../supabase/functions/music-recommendations/catalog';
import { recommendationActivityKey, trackRecommendation } from './recommendationActivity';

const day = 86400000;
const refreshAfter = 7 * day;
const staleLimit = 14 * day;
const minimumPolicyVersion = 3;
type PublishedMusicChart = MusicChart & { policyVersion: number };
const pending = new Map<AppLocale, Promise<PublishedMusicChart>>();
const cacheKey = (locale: AppLocale) => `pokit:music-recommendations:v2:${locale}`;

function isChart(data: PublishedMusicChart | null): data is PublishedMusicChart {
  return !!data && Number.isInteger(data.policyVersion) && data.policyVersion >= minimumPolicyVersion &&
    Number.isFinite(Date.parse(data.fetchedAt)) &&
    Array.isArray(data.picks) && data.picks.length > 0 && data.picks.length <= 5 &&
    data.picks.every(pick => /^[\w-]{11}$/.test(pick.id) && typeof pick.title === 'string' &&
      typeof pick.channel === 'string' && pick.thumbnail?.startsWith('https://i.ytimg.com/'));
}

function readChart(locale: AppLocale) {
  const chart = localStorageClient.getJson<PublishedMusicChart>(cacheKey(locale));
  return isChart(chart) && Date.now() - Date.parse(chart.fetchedAt) < staleLimit ? chart : null;
}

export function loadMusicChart(locale: AppLocale): Promise<PublishedMusicChart> {
  const cached = readChart(locale);
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < refreshAfter) return Promise.resolve(cached);
  const existing = pending.get(locale);
  if (existing) return existing;
  const request = trackRecommendation(recommendationActivityKey('music', locale), async () => {
    const token = await getHeroAiAccessToken();
    const { data, error } = await getHeroAiAuthClient().functions.invoke<PublishedMusicChart>('music-recommendations', {
      headers: { Authorization: `Bearer ${token}` },
      body: { locale },
    });
    if (error || !isChart(data)) throw Error('music_chart_unavailable');
    localStorageClient.setJson(cacheKey(locale), data);
    return data;
  }).finally(() => pending.delete(locale));
  pending.set(locale, request);
  return request;
}

export function useMusicChart(locale: AppLocale, enabled: boolean) {
  const [result, setResult] = useState(() => ({ locale, chart: readChart(locale) }));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setFailed(false);
    void loadMusicChart(locale).then(result => {
      if (active) setResult({ locale, chart: result });
    }, () => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [locale, enabled, attempt]);
  return { chart: result.locale === locale ? result.chart : readChart(locale), failed, retry: () => setAttempt(value => value + 1) };
}
