import type { RecommendationLocale } from './locale.ts';
import type { PlanItem } from './planCardTypes.ts';

type Article = {
  title: string; extract?: string; pageprops?: { disambiguation?: string; wikibase_item?: string };
  coordinates?: { lat: number; lon: number; globe?: string }[];
};

async function publicJson(url: URL) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'DaylightDiary/1.0 (https://pokitstory.com)' },
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return null;
  return response.json();
}

// Resolve the named feature. A city or an unrelated mountain with the same peak name is insufficient.
export async function hikingDaylight(destination: string, date: string, locale: RecommendationLocale): Promise<PlanItem[]> {
  if (!destination || destination.length > 120 || !/^[\p{L}\p{M}\p{N} .()'’·-]+$/u.test(destination)) return [];
  const lang = /[가-힣]/.test(destination) ? 'ko' : /[ぁ-ヿ]/.test(destination) ? 'ja' :
    locale === 'zh-TW' ? 'zh' : locale;
  const titles = new Set([destination]);
  for (const word of destination.split(/\s+/)) {
    if (/^[가-힣]{2,}(?:산|봉|대)$/.test(word)) titles.add(word);
  }
  const wiki = new URL('https://' + lang + '.wikipedia.org/w/api.php');
  wiki.search = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'coordinates|pageprops|extracts',
    exintro: '1', exlimit: 'max', explaintext: '1', exchars: '3500', redirects: '1', titles: [...titles].join('|') }).toString();
  const pageData = await publicJson(wiki);
  const pages: Article[] = pageData?.query?.pages ?? [];
  const matches = pages.filter(page => {
    if ((!page.coordinates?.length && !page.pageprops?.wikibase_item) || page.pageprops?.disambiguation !== undefined) return false;
    const intro = page.extract ?? '';
    if (!/mountain|summit|peak|volcano|산(?:으로|이다|이[며고]|의|맥)|봉우리|화산|[山岳峰]/i.test(intro)) return false;
    const description = page.title + ' ' + intro;
    return page.title === destination || destination.split(/\s+/).every(word => description.includes(word));
  });
  const page = matches.find(article => article.title === destination) || (matches.length === 1 ? matches[0] : undefined);
  let point = page?.coordinates?.[0];
  const entity = page?.pageprops?.wikibase_item;
  if (!point && entity && /^Q[1-9]\d*$/.test(entity)) {
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.search = new URLSearchParams({ action: 'wbgetclaims', entity, property: 'P625', format: 'json' }).toString();
    const data = await publicJson(url);
    type Claim = { rank: string; mainsnak?: { datavalue?: { value?: { latitude: number; longitude: number; globe: string } } } };
    const claims: Claim[] = (data?.claims?.P625 ?? []).filter((claim: Claim) => claim.rank !== 'deprecated');
    const preferred = claims.filter(claim => claim.rank === 'preferred');
    const chosen = preferred.length ? preferred : claims;
    const value = chosen.length === 1 ? chosen[0].mainsnak?.datavalue?.value : undefined;
    if (value?.globe?.endsWith('/Q2')) point = { lat: value.latitude, lon: value.longitude, globe: 'earth' };
  }
  if (!page || !point || (point.globe && point.globe !== 'earth') || !Number.isFinite(point.lat) ||
      !Number.isFinite(point.lon) || Math.abs(point.lat) > 90 || Math.abs(point.lon) > 180) return [];
  const solar = new URL('https://api.sunrisesunset.io/json');
  solar.search = new URLSearchParams({ lat: String(point.lat), lng: String(point.lon), date, time_format: '24' }).toString();
  const data = await publicJson(solar);
  if (data?.status !== 'OK' || data.results?.date !== date || !data.results.timezone) return [];
  return (['sunrise', 'sunset'] as const).flatMap(field => {
    const localTime = data.results[field];
    if (typeof localTime !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(localTime)) return [];
    return [{ field, name: localTime.slice(0, 5), detail: [page.title, date, data.results.timezone].join(' · '),
      source: { name: 'SunriseSunset.io', url: 'https://sunrisesunset.io/' }, url: solar.href }];
  });
}
