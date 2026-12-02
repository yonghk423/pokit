import { recommendationPhoto } from './recommendationPhotos.ts';
import { isExcludedBookRecommendation } from './bookRecommendationPolicy.ts';
import { findExhibitions } from './exhibitions.ts';
import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';
import { parseLocale, type RecommendationLocale } from './locale.ts';
import { isTaiwanAppleBookLink, parseShelf } from './books.ts';
import { generateDailyBatch, recentDiary } from './batch.ts';
import { combineDailyPicks, generateFallbackPicks, hasPlacePass, isCurrentFallback } from './fallback.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { resolveTargetDay, upcoming } from './recommend.ts';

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
  let day, events, shelf, diaries, background = false, area = '';
  try {
    const input = await req.json();
    locale = parseLocale(input.locale);
    day = resolveTargetDay(input.day);
    background = input.background === true;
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
        const picks = await generateFallbackPicks(day, area, [], key, user + day, locale);
        return json({ area, recommendations: picks.filter(pick => pick.category === 'restaurant' || pick.category === 'cafe') });
      } catch {
        return json({ error: 'neighborhood_food_unavailable' }, 503);
      }
    }
    events = upcoming(input.events, day);
    if (input.nearbyArea !== undefined) {
      if (typeof input.nearbyArea !== 'string' || input.nearbyArea.length > 120) throw Error('invalid_area');
      area = input.nearbyArea.trim();
      events = events.map(event => ({ ...event, nearbyArea: area }));
    }
    diaries = recentDiary(input.diaries, day);
    shelf = parseShelf(input.finishedShelf);
  } catch {
    return json({ error: 'invalid_events' }, 400);
  }
  const rows = () => db.from('daily_recommendations');
  function bundle(result: unknown) {
    const picks = Array.isArray(result)
      ? result
      : result
      ? [result]
      : [];
    const visible = picks.filter(pick =>
      pick?.category !== 'fallback_v2' &&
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
      fallbackVersion: hasPlacePass(result) ? 5 : 2,
      recommendations,
      recommendation: recommendations[0] ?? null,
    });
  }
  async function cached() {
    const { data, error } = await rows().select('status,result,created_at').eq(
      'user_id',
      user,
    ).eq('day', day).eq('locale', locale).maybeSingle();
    if (error) return json({ error: 'storage_error' }, 503);
    if (!data) return null;
    if (data.status === 'ready') {
      if (!isCurrentFallback(data.result) || !hasPlacePass(data.result)) {
        await rows().delete().eq('user_id', user).eq('day', day).eq('locale', locale);
        return null;
      }
      return bundle(data.result);
    }
    if (
      data.status === 'pending' &&
      Date.now() - Date.parse(data.created_at) < 90000
    ) return json({ day, status: 'pending' }, 202);
    return json({ day, error: 'daily_attempt_unavailable' }, 503);
  }
  const prior = await cached();
  if (prior) return prior;
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);
  const claim = await rows().insert({ user_id: user, day, locale, status: 'pending' });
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
        (Array.isArray(row.result) ? row.result : [row.result]).map((p) => p.name)
          .filter(Boolean)
      );
      const personalTask = events.length || shelf || diaries.length
        ? generateDailyBatch(events, day, recent, shelf, diaries, key, locale)
        : Promise.resolve([]);
      const [personalResult, fallbackResult] = await Promise.allSettled([
        personalTask,
        generateFallbackPicks(day, area, recent, key, user + day, locale),
      ]);
      if (personalResult.status === 'rejected' && fallbackResult.status === 'rejected') {
        throw personalResult.reason;
      }
      const personal = personalResult.status === 'fulfilled' ? personalResult.value : [];
      const fallback = fallbackResult.status === 'fulfilled' ? fallbackResult.value : [];
      const result = combineDailyPicks(personal, fallback, fallbackResult.status === 'fulfilled');
      if (!result.some((pick) =>
        pick.category !== 'outing_v1' &&
        pick.category !== 'pair_v1' &&
        pick.category !== 'record_v1' &&
        pick.category !== 'fallback_v2'
      )) {
        throw Error('empty_recommendation');
      }
      const saved = await rows().update({ status: 'ready', result }).eq(
        'user_id',
        user,
      ).eq('day', day).eq('locale', locale);
      if (saved.error) throw Error('storage_error');
      return result;
    } catch {
      await rows().update({ status: 'failed' }).eq('user_id', user).eq(
        'day',
        day,
      ).eq('locale', locale);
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
