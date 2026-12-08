import type { UsageRecorder } from './openaiUsage.ts';
import { koreanExhibitionRegion } from './exhibitionRegion.ts';
import { chartBooks, type BookChartOptions, type BookChartPosition } from './books.ts';
import { sourcedPlaceUrl } from './fallback.ts';
import { languageInstruction, type RecommendationLocale } from './locale.ts';
import { model, cleanCopy } from './recommend.ts';

const idea = { type: 'object', additionalProperties: false, required: ['name','reason'],
  properties: { name: { type: 'string' }, reason: { type: 'string' } } };
const place = { ...idea, required: ['name','reason','url','area'], properties: {
  ...idea.properties, url: { type: 'string' }, area: { type: 'string' } } };
type Pick = { category: string; name: string; reason: string; url: string | null; author?: string; imageUrl?: string; nearbyArea?: string; bookChartPosition?: BookChartPosition };

export async function generateDailyPlaces(day: string, user: string, locale: RecommendationLocale, recent: string[], key: string, region: string, record?: UsageRecorder, chartOptions?: BookChartOptions) {
  const attractionCount = region === '서울' ? 3 : 1;
  const [books, response] = await Promise.all([
    chartBooks(recent, user + day, 1, locale, chartOptions),
    fetch('https://api.openai.com/v1/responses', {
      method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(85000),
      body: JSON.stringify({ model, store: false, reasoning: { effort: 'low' },
        tools: [{ type: 'web_search' }], include: ['web_search_call.action.sources'],
        instructions: 'Create one diary writing prompt for the supplied date and suggest ' + attractionCount + ' attractions, one restaurant and one cafe. For Seoul use distinct administrative gu for all attractions, and start each area with 서울 followed by the Korean gu name. Use official public venue detail URLs verified by web search. If region is provided, every place must be inside that province or metropolitan city, distributed across different districts where possible. For the area field give the verified address starting with that province or city. Use the attractions array and separate restaurant and cafe fields. For unverified venues leave their fields empty. Avoid recent names. Never invent personal circumstances. ' + languageInstruction(locale),
        input: JSON.stringify({ day, region, country: {ko:'Korea',ja:'Japan','zh-TW':'Taiwan',en:'English-speaking destinations'}[locale], recent }),
        text: { format: { type: 'json_schema', name: 'daily_content', strict: true, schema: {
          type:'object', additionalProperties:false, required:['prompt','attractions','restaurant','cafe'], properties:{prompt:idea,attractions:{type:'array',maxItems:attractionCount,items:place},restaurant:place,cafe:place},
        } } },
      }),
    }),
  ]);
  if (!response.ok) throw Error('daily_provider_error');
  const payload = await response.json();
  await record?.('daily_places', response, payload);
  const message = payload.output?.find((item: {type: string}) => item.type === 'message');
  const content = JSON.parse(message?.content?.find((item: {type: string}) => item.type === 'output_text')?.text ?? '{}');
  const prompt = content.prompt;
  if (payload.status !== 'completed' || !prompt?.name?.trim() || !prompt.reason?.trim()) throw Error('invalid_prompt');
  const places = new Set<string>();
  const picks: Pick[] = [{ category:'daily_prompt', name:cleanCopy(prompt.name), reason:cleanCopy(prompt.reason), url:null }];
  const venues = [
    ...(content.attractions ?? []).map((venue: typeof content.restaurant) => ({ kind: 'place', venue })),
    { kind: 'restaurant', venue: content.restaurant }, { kind: 'cafe', venue: content.cafe },
  ];
  for (const { kind, venue } of venues) {
    const name = cleanCopy(venue?.name ?? '');
    const reason = cleanCopy(venue?.reason ?? '');
    if (!name || !reason || places.has(name) || !venue.area?.trim() ||
        (region && koreanExhibitionRegion(venue.area.trim()) !== region) ||
        !sourcedPlaceUrl(venue.url, payload.output, kind === 'place')) continue;
    places.add(name);
    picks.push({ category: kind === 'place' ? 'nearby_place' : kind, name, reason, url: venue.url, nearbyArea: venue.area });
  }
  const book = books[0];
  if (book) picks.push({
    category: 'season_book',
    name: book.title,
    author: book.author,
    reason: book.description || book.author || book.title,
    url: book.url,
    imageUrl: book.imageUrl,
    bookChartPosition: book.bookChartPosition,
  });
  return picks;
}
