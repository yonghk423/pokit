import { createClient } from 'npm:@supabase/supabase-js@2';
import { fetchMusicChart, musicMarkets, type MusicChart, type MusicMarket, type MusicPick } from './catalog.ts';
import { isIdolMusic } from './idolArtists.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const json = (data: unknown, status = 200) => Response.json(data, { status, headers });

const refreshAfter = 7 * 86400000;
const staleLimit = 14 * 86400000;
const policyVersion = 3;
const pending = new Map<MusicMarket, Promise<MusicChart>>();
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function refreshChart(market: MusicMarket) {
  const key = Deno.env.get('YOUTUBE_DATA_API_KEY');
  if (!key) throw Error('youtube_key_missing');
  const chart = await fetchMusicChart(key, market);
  const { error } = await db.from('music_recommendation_cache').upsert({
    market, fetched_at: chart.fetchedAt, picks: chart.picks, policy_version: policyVersion,
  });
  if (error) throw Error('music_cache_write_failed');
  return chart;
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
  const market = musicMarkets[locale as keyof typeof musicMarkets];
  const { data: stored, error: cacheError } = await db.from('music_recommendation_cache')
    .select('fetched_at,picks,policy_version').eq('market', market).maybeSingle();
  if (cacheError) return json({ error: 'music_cache_unavailable' }, 503);
  const stale = stored && {
    fetchedAt: new Date(stored.fetched_at).toISOString(),
    picks: (stored.picks as MusicPick[]).filter(pick => !isIdolMusic(pick.title, pick.channel)),
  };
  const age = stale ? Date.now() - Date.parse(stale.fetchedAt) : Infinity;
  if (stale?.picks.length && stored?.policy_version === policyVersion && age < refreshAfter) return json({ ...stale, policyVersion });

  try {
    let task = pending.get(market);
    if (!task) {
      task = refreshChart(market).finally(() => pending.delete(market));
      pending.set(market, task);
    }
    return json({ ...await task, policyVersion });
  } catch (cause) {
    console.warn('music chart refresh failed', market, cause instanceof Error ? cause.message : 'unknown_error');
    if (stale?.picks.length && age < staleLimit) return json({ ...stale, policyVersion });
    return json({ error: 'music_chart_unavailable' }, 503);
  }
});
