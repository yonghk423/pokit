import { createClient } from 'npm:@supabase/supabase-js@2';
import { fetchMusicCandidates, musicMarkets, rotateMusicCandidates, type MusicChart, type MusicMarket, type MusicPick } from './catalog.ts';
import { dailyMusicPickCount, dailyMusicPolicyVersion, genrePolicyVersion, musicChartDay } from './chartDay.ts';
import { isIdolMusic } from './idolArtists.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

const legacyPickCount = 5;
const pending = new Map<string, Promise<MusicChart>>();
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function refreshChart(market: MusicMarket, previous: MusicPick[], previousCount: number, now: Date) {
  const key = Deno.env.get('YOUTUBE_DATA_API_KEY');
  if (!key) throw Error('youtube_key_missing');
  const previousIds = new Set(previous.slice(0, previousCount).map(pick => pick.id));
  const fresh = await fetchMusicCandidates(key, market, previousIds);
  const picks = rotateMusicCandidates(fresh, previous, previousCount);
  const published = picks.slice(0, dailyMusicPickCount);
  if (published.length < dailyMusicPickCount) throw Error('youtube_chart_insufficient_tracks');
  const fetchedAt = now.toISOString();
  const { error } = await db.from('music_recommendation_cache').upsert({
    market, fetched_at: fetchedAt, picks, policy_version: genrePolicyVersion,
  });
  if (error) throw Error('music_cache_write_failed');
  return { fetchedAt, picks: published };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ error: 'unauthorized' }, 401);
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return json({ error: 'unauthorized' }, 401);

  const body = await req.json().catch(() => null);
  const locale = body?.locale;
  if (typeof locale !== 'string' || !Object.hasOwn(musicMarkets, locale)) return json({ error: 'invalid_locale' }, 400);
  const supportedLocale = locale as keyof typeof musicMarkets;
  const market = musicMarkets[supportedLocale];
  const now = new Date();
  const day = musicChartDay(supportedLocale, now);
  const { data: stored, error: cacheError } = await db.from('music_recommendation_cache')
    .select('fetched_at,picks,policy_version').eq('market', market).maybeSingle();
  if (cacheError) return json({ error: 'music_cache_unavailable' }, 503);
  const previous = (stored?.picks as MusicPick[] | undefined) ?? [];
  const requestedCount = body.count === dailyMusicPickCount ? dailyMusicPickCount : legacyPickCount;
  const report = (chart: MusicChart) => json({ ...chart, picks: chart.picks.slice(0, requestedCount), policyVersion: genrePolicyVersion });
  const previousCount = (stored?.policy_version ?? 0) >= dailyMusicPolicyVersion ? dailyMusicPickCount : legacyPickCount;
  const published = previous.slice(0, dailyMusicPickCount);
  if (stored?.policy_version === genrePolicyVersion && published.length === dailyMusicPickCount &&
      musicChartDay(supportedLocale, new Date(stored.fetched_at)) === day &&
      published.every(pick => !isIdolMusic(pick.title, pick.channel))) {
    return report({ fetchedAt: stored.fetched_at, picks: published });
  }

  const key = `${market}:${day}`;
  try {
    let task = pending.get(key);
    if (!task) {
      task = refreshChart(market, previous, previousCount, now).finally(() => pending.delete(key));
      pending.set(key, task);
    }
    return report(await task);
  } catch (cause) {
    console.warn('music chart refresh failed', market, cause instanceof Error ? cause.message : 'unknown_error');
    return json({ error: 'music_chart_unavailable' }, 503);
  }
});
