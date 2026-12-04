import { koreanExhibitionRegion } from './exhibitionRegion.ts';
import { preparePlans } from './planRefresh.ts';
import { recommendationPhoto } from './recommendationPhotos.ts';
import { isExcludedBookRecommendation } from './bookRecommendationPolicy.ts';
import { findExhibitions } from './exhibitions.ts';
import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';
import { parseLocale, type RecommendationLocale } from './locale.ts';
import { weeklyPicks } from './weekly.ts';
import { isTaiwanAppleBookLink, parseShelf } from './books.ts';
import { generateDailyBatch } from './batch.ts';
import { combineDailyPicks, generateNeighborhoodFood, hasPlacePass, isCurrentFallback } from './fallback.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { resolveTargetDay, eventsInWeek } from './recommend.ts';

declare const EdgeRuntime: { waitUntil(task: Promise<unknown>): void } | undefined;

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ error: 'unauthorized' }, 401);
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const auth = await db.auth.getUser(token);
  if (auth.error || !auth.data.user) {
    return json({ error: 'unauthorized' }, 401);
  }
  const user = auth.data.user.id;
  let locale: RecommendationLocale;
  let day, events, shelf, background = false, area = '', region = '';
  try {
    const input = await req.json();
    locale = parseLocale(input.locale);
    day = resolveTargetDay(input.day, Date.now(), input.utcOffsetMinutes);
    background = input.background === true;
    if (input.mode === 'plan_refresh') {
      try {
        return json({ plans: await preparePlans(input.events, locale, Deno.env.get('OPENAI_API_KEY') ?? '', day, input.nearbyArea) });
      } catch (error) {
        return error instanceof Error && error.message === 'invalid_events'
          ? json({ error: 'invalid_events' }, 400) : json({ error: 'plans_unavailable' }, 503);
      }
    }
    if (input.mode === 'recommendation_photo') {
      const photo = await recommendationPhoto(input, locale, Deno.env.get('GOOGLE_PLACES_API_KEY')).catch(() => null);
      return json({ photo });
    }
    if (input.mode === 'exhibitions') {
      const basis = typeof input.nearbyArea === 'string' ? input.nearbyArea.trim() : '';
      if (!basis || basis.length > 120) return json({ error: 'invalid_area' }, 400);
      try {
        const result = await findExhibitions(basis, day, Deno.env.get('CULTURE_PORTAL_API_KEY'));
        return json({ day, ...result });
      } catch {
        return json({ error: 'exhibitions_unavailable' }, 503);
      }
    }
    if (input.mode === 'neighborhood_food') {
      area = typeof input.nearbyArea === 'string' ? input.nearbyArea.trim() : '';
      if (!area || area.length > 120) return json({ error: 'invalid_area' }, 400);
      const key = Deno.env.get('OPENAI_API_KEY');
      if (!key) return json({ error: 'not_configured' }, 503);
      try {
        const recent = Array.isArray(input.recent) ? input.recent.slice(-48).filter((v: { name?: string; url?: string }) =>
          v && typeof v.name === 'string' && v.name.length <= 300 && typeof v.url === 'string' && v.url.length <= 2048) : [];
        return json({ area, recommendations: await generateNeighborhoodFood(area, locale, recent, key) });
      } catch {
        return json({ error: 'neighborhood_food_unavailable' }, 503);
      }
    }
    events = eventsInWeek(input.events, day);
    if (input.nearbyArea !== undefined) {
      if (typeof input.nearbyArea !== 'string' || input.nearbyArea.length > 120) throw Error('invalid_area');
      area = input.nearbyArea.trim();
      events = events.map(event => ({ ...event, nearbyArea: area }));
    }
    region = koreanExhibitionRegion(typeof input.generalPlaceRegion === 'string' ? input.generalPlaceRegion : area) ?? '';
    shelf = parseShelf(input.finishedShelf);
  } catch {
    return json({ error: 'invalid_events' }, 400);
  }
  const policy = await db.from('recommendation_cache_policy').select('revision').eq('id', 1).single();
  if (policy.error || !Number.isSafeInteger(policy.data?.revision)) return json({ error: 'policy_unavailable' }, 503);
  const revision: number = policy.data!.revision;
  const rows = () => db.from('daily_recommendations');
  function bundle(result: unknown) {
    const picks = Array.isArray(result)
      ? result
      : result
      ? [result]
      : [];
    const visible = picks.filter(pick =>
      pick?.category !== 'general_place_region' && pick?.category !== 'diary' && pick?.category !== 'fallback_v2' &&
      pick?.category !== 'outing_v1' &&
      pick?.category !== 'pair_v1' &&
      pick?.category !== 'record_v1' &&
      !isExcludedBookRecommendation(pick)
    ).map(pick => pick?.url && !isPublicRecommendationUrl(pick.url)
      ? { ...pick, url: null }
      : pick);
    const recommendations = locale === 'zh-TW' ? visible.filter(pick =>
      (pick?.category !== 'next_book' && pick?.category !== 'season_book') ||
      isTaiwanAppleBookLink(pick?.url)
    ) : visible;
    return json({
      day,
      locale,
      cacheRevision: revision,
      fallbackVersion: hasPlacePass(result) ? 5 : 2,
      recommendations,
      generalPlaceRegion: picks.find(pick => pick?.category === 'general_place_region')?.name ?? '',
      recommendation: recommendations[0] ?? null,
    });
  }
  async function cached() {
    const { data, error } = await rows().select('status,result,created_at').eq(
      'user_id',
      user,
    ).eq('day', day).eq('locale', locale).eq('cache_revision', revision).maybeSingle();
    if (error) return json({ error: 'storage_error' }, 503);
    if (!data) return null;
    if (data.status === 'ready') {
      if (!isCurrentFallback(data.result) || !hasPlacePass(data.result)) {
        const removed = await rows().delete().eq('user_id', user).eq('day', day).eq('locale', locale)
          .eq('cache_revision', revision).eq('status', 'ready').eq('created_at', data.created_at);
        if (removed.error) return json({ error: 'storage_error' }, 503);
        return null;
      }
      if (region && !data.result?.some?.((pick: { category: string; name: string }) => pick.category === 'general_place_region' && pick.name === region)) {
        const key = Deno.env.get('OPENAI_API_KEY');
        if (!key) return json({ error: 'not_configured' }, 503);
        try {
          const regional = await weeklyPicks(db, user, locale, day, [], key, undefined, region, revision);
          const previous = Array.isArray(data.result) ? data.result : [data.result];
          return bundle([
            ...previous.filter(pick => !['nearby_place', 'restaurant', 'cafe', 'general_place_region'].includes(pick?.category)),
            ...regional.filter(pick => ['nearby_place', 'restaurant', 'cafe'].includes(pick.category)),
            { category: 'general_place_region', name: region },
          ]);
        } catch { return json({ error: 'regional_places_unavailable' }, 503); }
      }
      return bundle(data.result);
    }
    if (
      data.status === 'pending' &&
      Date.now() - Date.parse(data.created_at) < 300000
    ) return json({ day, status: 'pending' }, 202);
    if (['pending', 'failed'].includes(data.status) && Date.now() - Date.parse(data.created_at) >= 300000) {
      const retry = await rows().delete().eq('user_id', user).eq('locale', locale).eq('day', day)
        .eq('cache_revision', revision).eq('status', data.status).eq('created_at', data.created_at);
      if (!retry.error) return null;
    }
    return json({ day, error: 'daily_attempt_unavailable' }, 503);
  }
  const prior = await cached();
  if (prior) return prior;
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);
  const claimedAt = new Date().toISOString();
  const claim = await rows().insert({ created_at: claimedAt, user_id: user, day, locale, cache_revision: revision, status: 'pending' });
  if (claim.error) {
    if (claim.error.code === '23505') {
      return await cached() ?? json({ error: 'storage_error' }, 503);
    }
    return json({ error: 'storage_error' }, 503);
  }
  async function generateAndSave() {
    try {
      const history = await rows().select('result').eq('locale', locale).eq('user_id', user).eq(
        'status',
        'ready',
      )
        .not('result', 'is', null).lt('day', day).order('day', {
          ascending: false,
        }).limit(14);
      if (history.error) throw Error('storage_error');
      const recent = history.data.flatMap((row) =>
        (Array.isArray(row.result) ? row.result : [row.result]).filter(p => p.category !== 'diary').map((p) => p.name)
          .filter(Boolean)
      );
      const personalShelf = locale === 'ko' ? undefined : shelf;
      const personalTask = events.length || personalShelf
        ? generateDailyBatch(events, day, recent, personalShelf, [], key, locale)
        : Promise.resolve([]);
      const [personal, weekly] = await Promise.all([
        personalTask.catch(() => []),
        weeklyPicks(db, user, locale, day, recent, key,
          typeof EdgeRuntime === 'undefined' ? undefined : task => EdgeRuntime!.waitUntil(task), region, revision),
      ]);
      const fallback = weekly;
      const result = combineDailyPicks(locale === 'ko' ? personal.filter(p => p.category !== 'next_book') : personal, fallback, true);
      result.push({ category: 'fallback_v2', name: '', reason: '', url: null });
      if (region) result.push({ category: 'general_place_region', name: region, reason: '', url: null });
      if (!result.some((pick) =>
        pick.category !== 'outing_v1' &&
        pick.category !== 'pair_v1' &&
        pick.category !== 'record_v1' &&
        pick.category !== 'fallback_v2'
      )) {
        throw Error('empty_recommendation');
      }
      const saved = await rows().update({ status: 'ready', result }).eq('created_at', claimedAt).eq(
        'user_id',
        user,
      ).eq('day', day).eq('locale', locale).eq('cache_revision', revision).select('day').single();
      if (saved.error) throw Error('storage_error');
      return result;
    } catch {
      await rows().update({ status: 'failed' }).eq('created_at', claimedAt).eq('user_id', user).eq(
        'day',
        day,
      ).eq('locale', locale).eq('cache_revision', revision);
      return null;
    }
  }
  if (
    background && typeof EdgeRuntime !== 'undefined' &&
    typeof EdgeRuntime.waitUntil === 'function'
  ) {
    EdgeRuntime.waitUntil(generateAndSave());
    return json({ day, status: 'pending' }, 202);
  }
  const result = await generateAndSave();
  if (result === null) {
    return json({ day, error: 'daily_attempt_unavailable' }, 503);
  }
  return bundle(result);
});
