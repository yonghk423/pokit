import { weeklyNetflix } from './netflixWeekly.ts';
import { chartWeek, netflixWeeklyCount } from './netflixChartWeek.ts';
import { recorder, readUsage } from './openaiUsage.ts';
import { koreanExhibitionRegion } from './exhibitionRegion.ts';
import { withVenueSearch } from './venueSearch.ts';
import { preparePlanCards } from './planCards.ts';
import { preparePlans } from './planRefresh.ts';
import { recommendationPhoto } from './recommendationPhotos.ts';
import { isExcludedBookRecommendation } from './bookRecommendationPolicy.ts';
import { findExhibitions } from './exhibitions.ts';
import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';
import { parseLocale, type RecommendationLocale } from './locale.ts';
import { generateDailyPlaces } from './dailyPlaces.ts';
import { isTaiwanAppleBookLink, parseShelf } from './books.ts';
import { loadAppleBookCharts } from './appleBookCharts.ts';
import { generateDailyBatch } from './batch.ts';
import { combineDailyPicks, generateNeighborhoodFood } from './fallback.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { resolveTargetDay, eventsInWeek } from './recommend.ts';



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
  const db = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  if (new URL(req.url).pathname.endsWith('/netflix-refresh')) {
    const secret = req.headers.get('x-netflix-token');
    if (!secret || !/^[0-9a-f]{64}$/.test(secret)) return json({ error: 'unauthorized' }, 401);
    const authorized = await db.rpc('authorize_netflix_weekly', { p_token: secret });
    if (authorized.error) return json({ error: 'storage_error' }, 503);
    if (!authorized.data) return json({ error: 'unauthorized' }, 401);
    const week = chartWeek(new Date());
    const claim = await db.rpc('claim_netflix_weekly', { p_week: week });
    if (claim.error) return json({ error: 'storage_error' }, 503);
    if (!claim.data) return json({ week, status: 'skipped' });
    try {
      const previous = await db.from('netflix_weekly_picks').select('picks')
        .lt('week', week).not('picks', 'is', null).order('week', { ascending: false }).limit(1).maybeSingle();
      if (previous.error) throw Error('storage_error');
      const previousUrls = previous.data?.picks?.map((pick: { url: string }) => pick.url) ?? [];
      const { picks } = await weeklyNetflix(week, Deno.env.get('OPENAI_API_KEY') ?? '', recorder(db, null), previousUrls);
      const saved = await db.from('netflix_weekly_picks').update({ picks }).eq('week', week)
        .eq('claimed_at', claim.data).select('week').single();
      if (saved.error) throw Error('storage_error');
      return json({ week, status: 'ready' });
    } catch (error) {
      console.error('netflix_refresh_failed', error instanceof Error ? error.message : 'unknown');
      return json({ week, status: 'pending' }, 503);
    }
  }
  if (!token) return json({ error: 'unauthorized' }, 401);
  if (new URL(req.url).pathname.endsWith('/openai-usage')) return readUsage(db, req, token);
  const auth = await db.auth.getUser(token);
  if (auth.error || !auth.data.user) {
    return json({ error: 'unauthorized' }, 401);
  }
  const user = auth.data.user.id;
  const record = recorder(db, user);
  let locale: RecommendationLocale;
  let day, events, shelf, recent: string[] = [], area = '', region = '';
  try {
    const input = await req.json();
    locale = parseLocale(input.locale);
    day = resolveTargetDay(input.day, Date.now(), input.utcOffsetMinutes);
    if (Array.isArray(input.recentNames)) recent = input.recentNames.slice(0, 200).filter((name: unknown): name is string => typeof name === 'string' && name.length <= 300);
    if (input.mode === 'netflix_weekly') {
      const week = chartWeek(new Date());
      const result = await db.from('netflix_weekly_picks').select('picks').eq('week', week).maybeSingle();
      if (result.error) return json({ error: 'watchlist_unavailable' }, 503);
      if (result.data?.picks?.length !== netflixWeeklyCount) {
        return input.weeklyBundle === true ? json({ week, status: 'pending' }) : json({ error: 'watchlist_unavailable' }, 503);
      }
      const count = input.weeklyBundle === true ? netflixWeeklyCount : input.dailyRotation === true ? 7 : 3;
      return json({ week, picks: result.data.picks.slice(0, count) });
    }
    if (input.mode === 'plan_refresh' || input.mode === 'plan_cards') {
      try {
        if (input.mode === 'plan_cards') {
          if (typeof input.requestId !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(input.requestId)) {
            return json({ error: 'invalid_request_id' }, 400);
          }
          const claim = await db.rpc('claim_plan_card_request', { p_user: user, p_request: input.requestId });
          if (claim.error) return json({ error: 'storage_error' }, 503);
          if (!claim.data) return json({ error: 'already_requested' }, 409);
        }
        const prepare = input.mode === 'plan_cards' ? preparePlanCards : preparePlans;
        return json({ plans: await prepare(input.events, locale, Deno.env.get('OPENAI_API_KEY') ?? '', day, input.nearbyArea, record, Deno.env.get('GOOGLE_PLACES_API_KEY')) });
      } catch (error) {
        return error instanceof Error && ['invalid_event', 'invalid_events'].includes(error.message)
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
        return json({ area, recommendations: (await generateNeighborhoodFood(area, locale, recent, key, record)).map(withVenueSearch) });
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
      : withVenueSearch(pick));
    const recommendations = locale === 'zh-TW' ? visible.filter(pick =>
      (pick?.category !== 'next_book' && pick?.category !== 'season_book') ||
      isTaiwanAppleBookLink(pick?.url)
    ) : visible;
    return json({
      day,
      locale,
      cacheRevision: 0,
      fallbackVersion: 5,
      recommendations,
      generalPlaceRegion: region,
      recommendation: recommendations[0] ?? null,
    });
  }
  const key = Deno.env.get('OPENAI_API_KEY');
  if (!key) return json({ error: 'not_configured' }, 503);
  const lease = crypto.randomUUID();
  const { data: acquired, error } = await db.rpc('claim_daily_generation', {
    p_user: user, p_day: day, p_locale: locale, p_lease: lease,
  });
  if (error) return json({ error: 'claim_unavailable' }, 503);
  if (!acquired) return json({ error: 'generation_in_progress' }, 409);
  try {
    const chartOptions = {
      yes24ApiKey: Deno.env.get('YES24_API_KEY')?.trim(),
      appleBooks: loadAppleBookCharts(locale),
    };
    const personalShelf = locale === 'ko' ? undefined : shelf;
    const personalTask = events.length || personalShelf
      ? generateDailyBatch(events, day, recent, personalShelf, [], key, locale, record, chartOptions)
      : Promise.resolve([]);
    const [personal, general] = await Promise.all([
      personalTask.catch(() => []),
      generateDailyPlaces(day, user, locale, recent, key, region, record, chartOptions),
    ]);
    return bundle(combineDailyPicks(locale === 'ko' ? personal.filter(p => p.category !== 'next_book') : personal, general, true));
  } catch {
    return json({ error: 'daily_generation_failed' }, 503);
  } finally {
    await db.from('daily_generation_leases').delete().eq('user_id', user).eq('day', day).eq('locale', locale).eq('lease', lease);
  }
});
