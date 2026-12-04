import { koreanExhibitionRegion } from './exhibitionRegion.ts';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { chartBooks } from './books.ts';
import { sourcedPlaceUrl } from './fallback.ts';
import { languageInstruction, type RecommendationLocale } from './locale.ts';
import { model, cleanCopy } from './recommend.ts';

const idea = { type: 'object', additionalProperties: false, required: ['name','reason'],
  properties: { name: { type: 'string' }, reason: { type: 'string' } } };
const place = { ...idea, required: ['name','reason','url','area'], properties: {
  ...idea.properties, url: { type: 'string' }, area: { type: 'string' } } };
type Pick = { category: string; name: string; reason: string; url: string | null; author?: string; imageUrl?: string; nearbyArea?: string };

async function generate(start: string, user: string, locale: RecommendationLocale, recent: string[], key: string, region: string) {
  const [books, response] = await Promise.all([
    chartBooks(recent, user + start, 7, locale),
    fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(85000),
      body: JSON.stringify({ model, store: false, reasoning: { effort: 'low' },
        tools: [{ type: 'web_search' }], include: ['web_search_call.action.sources'],
        instructions: 'Create seven distinct daily diary writing prompts and, for each of the seven dates, one attraction, one restaurant and one cafe. Use official public venue detail URLs verified by web search. If region is provided, every place must be inside that province or metropolitan city, distributed across different districts where possible. For the area field give the verified address starting with that province or city. Use separate place, restaurant and cafe fields. For unverified venues leave their fields empty. Avoid recent names. Never invent personal circumstances. ' + languageInstruction(locale),
        input: JSON.stringify({ start, region, country: {ko:'Korea',ja:'Japan','zh-TW':'Taiwan',en:'English-speaking destinations'}[locale], recent }),
        text: { format: { type: 'json_schema', name: 'weekly_content', strict: true, schema: {
          type:'object', additionalProperties:false, required:['days'], properties:{ days:{ type:'array', minItems:7, maxItems:7, items:{
            type:'object', additionalProperties:false, required:['prompt','place','restaurant','cafe'], properties:{prompt:idea,place,restaurant:place,cafe:place},
          } } },
        } } },
      }),
    }),
  ]);
  if (!response.ok) throw Error('weekly_provider_error');
  const payload = await response.json();
  const message = payload.output?.find((item: {type: string}) => item.type === 'message');
  const days = JSON.parse(message?.content?.find((item: {type: string}) => item.type === 'output_text')?.text ?? '{}').days;
  if (payload.status !== 'completed' || !Array.isArray(days) || days.length !== 7) throw Error('invalid_week');
  const prompts = new Set<string>(), places = new Set<string>();
  return days.map((day, index) => {
    const { prompt } = day;
    if (!prompt?.name?.trim() || !prompt.reason?.trim() || prompts.has(prompt.name.trim())) throw Error('invalid_prompt');
    prompts.add(prompt.name.trim());
    const picks: Pick[] = [{ category:'daily_prompt', name:cleanCopy(prompt.name), reason:cleanCopy(prompt.reason), url:null }];
    for (const kind of ['place', 'restaurant', 'cafe'] as const) {
      const venue = day[kind];
      const name = cleanCopy(venue?.name ?? '');
      const reason = cleanCopy(venue?.reason ?? '');
      if (!name || !reason || places.has(name) || !venue.area?.trim() ||
          (region && koreanExhibitionRegion(venue.area.trim()) !== region) ||
          !sourcedPlaceUrl(venue.url, payload.output, kind === 'place')) continue;
      places.add(name);
      picks.push({ category: kind === 'place' ? 'nearby_place' : kind, name, reason, url: venue.url, nearbyArea: venue.area });
    }
    const book = books.length ? books[index % books.length] : undefined;
    if (book) picks.push({ category:'season_book', name:book.title, author:book.author, reason:book.description || book.author || book.title, url:book.url, imageUrl:book.imageUrl });
    return picks;
  });
}

export async function weeklyPicks(db: SupabaseClient, user: string, locale: RecommendationLocale, day: string, recent: string[], key: string, background?: (task: Promise<unknown>) => void, region = '', revision = 0): Promise<Pick[]> {
  const scope = [locale, region, revision ? 'v' + revision : ''].filter(Boolean).join(':');
  for (let attempt = 0; attempt < 46; attempt++) {
    const {data, error} = await db.rpc('claim_weekly_recommendations', {p_user:user,p_locale:scope,p_day:day}).single();
    if (error || !data) throw Error('weekly_storage_error');
    const batch = data as {start_day:string;lease:string;owned:boolean;days:Pick[][] | null};
    const offset = (Date.parse(day)-Date.parse(batch.start_day))/86400000;
    if (batch.days) {
      if (offset >= 5 && background) {
        const next = new Date(Date.parse(batch.start_day) + 7 * 86400000).toISOString().slice(0, 10);
        const previousNames = batch.days.flat().map(pick => pick.name);
        background(weeklyPicks(db, user, locale, next, [...recent, ...previousNames], key, undefined, region, revision).catch(() => undefined));
      }
      return batch.days[offset];
    }
    if (batch.owned) {
      const days = await generate(batch.start_day,user,locale,recent,key,region);
      const saved = await db.from('weekly_recommendations').update({days}).eq('user_id',user).eq('locale',scope).eq('lease',batch.lease).select('start_day').single();
      if (saved.error) throw Error('weekly_storage_error');
      return days[offset];
    }
    await new Promise(resolve => setTimeout(resolve,2000));
  }
  throw Error('weekly_pending');
}
