import type { RecommendationLocale } from './locale.ts';
import { isMerchantProductLink } from './recommend.ts';

export function photoUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048 || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /\.[a-z]{2,}$/i.test(url.hostname) && !/\.(?:local|internal|localhost|test|invalid)$/i.test(url.hostname)) return url.href;
}

type PlacePhoto = {
  name: string;
  googleMapsUri?: string;
  authorAttributions?: { displayName: string; uri?: string }[];
};
type Place = {
  displayName?: { text: string };
  formattedAddress?: string;
  googleMapsUri?: string;
  photos?: PlacePhoto[];
};
const normalized = (value = '') => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

async function placePhoto(name: string, area: string, locale: RecommendationLocale, key: string) {
  const search = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.googleMapsUri,places.photos',
    },
    body: JSON.stringify({ textQuery: name + ' ' + area, languageCode: locale, pageSize: 5 }),
    signal: AbortSignal.timeout(4500),
  });
  if (!search.ok) return null;
  const data = await search.json() as { places?: Place[] };
  const areaTokens = area.split(/\s+/).map(normalized).filter(part => part.length > 1);
  const matches = data.places?.filter(place => {
    const address = normalized(place.formattedAddress);
    return normalized(place.displayName?.text) === normalized(name) && areaTokens.some(part => address.includes(part)) &&
      address.includes(areaTokens.at(-1) ?? '');
  }) ?? [];
  if (matches.length !== 1) return null;
  const place = matches[0];
  const photo = place.photos?.[0];
  const sourceUrl = photoUrl(photo?.googleMapsUri ?? place.googleMapsUri);
  if (!photo || !sourceUrl || !/^places\/[\w-]+\/photos\/[\w-]+$/.test(photo.name)) return null;

  const media = await fetch('https://places.googleapis.com/v1/' + photo.name + '/media?maxWidthPx=320&skipHttpRedirect=true', {
    headers: { 'X-Goog-Api-Key': key },
    signal: AbortSignal.timeout(4500),
  });
  if (!media.ok) return null;
  const imageUrl = photoUrl((await media.json()).photoUri);
  if (!imageUrl) return null;
  return { imageUrl, sourceUrl, authors: (photo.authorAttributions ?? []).map(author => ({
    name: author.displayName, url: photoUrl(author.uri),
  })) };
}

async function productPhoto(raw: string, locale: RecommendationLocale) {
  if (!isMerchantProductLink(raw, locale)) return null;
  const url = new URL(raw);
  url.hash = '';
  // Exact merchant hosts and product paths only. Never follow a redirect.
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(4500) });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html') || !response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let head = '';
  let bytes = 0;
  try {
    while (bytes < 192_000 && !/<\/head>/i.test(head)) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      head += decoder.decode(value.subarray(0, Math.max(0, value.byteLength - Math.max(0, bytes - 192_000))), { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
  }
  const metadata = head.split(/<\/head>/i)[0].match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metadata) {
    const attributes = Object.fromEntries(Array.from(tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g),
      ([, name, double, single]) => [name.toLowerCase(), double ?? single]));
    if (!['og:image', 'og:image:secure_url'].includes(attributes.property ?? attributes.name) || !attributes.content) continue;
    const content = attributes.content.replace(/&amp;/g, '&');
    if (!URL.canParse(content, url)) continue;
    const imageUrl = photoUrl(new URL(content, url).href);
    if (imageUrl) return { imageUrl };
  }
  return null;
}

async function bookPhoto(raw: string, name: string) {
  const safeLink = photoUrl(raw);
  if (!safeLink) return null;
  const link = new URL(safeLink);
  const yes24 = ['www.yes24.com', 'yes24.com'].includes(link.hostname) && /^\/product\/goods\/(\d+)\/?$/i.exec(link.pathname);
  const apple = link.hostname === 'books.apple.com' && /^\/([a-z]{2})\/book\/(?:[^/]+\/)?id(\d+)\/?$/i.exec(link.pathname);
  if (!yes24 && !apple) return null;
  const url = new URL(yes24 ? 'https://www.pokitstory.com/api/pokitstory-books' : 'https://itunes.apple.com/lookup');
  url.search = new URLSearchParams(yes24
    ? { operation: 'search', query: name }
    : { id: apple![2], country: apple![1].toUpperCase(), entity: 'ebook' }).toString();
  const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) return null;
  const result = await response.json() as {
    items?: { itemId: number; coverUrl?: string }[];
    results?: { trackId: number; artworkUrl100?: string }[];
  };
  const imageUrl = photoUrl(yes24
    ? result.items?.find(book => String(book.itemId) === yes24[1])?.coverUrl
    : result.results?.find(book => String(book.trackId) === apple![2])?.artworkUrl100);
  return imageUrl ? { imageUrl } : null;
}

export async function recommendationPhoto(input: Record<string, unknown>, locale: RecommendationLocale, placesKey?: string) {
  if (input.kind === 'book' && typeof input.url === 'string' && typeof input.name === 'string' && input.name.length <= 180) {
    return bookPhoto(input.url, input.name);
  }
  if (input.kind === 'product' && typeof input.url === 'string' && input.url.length <= 2048) {
    return productPhoto(input.url, locale);
  }
  if (input.kind === 'place' && placesKey && typeof input.name === 'string' && typeof input.area === 'string' &&
      input.name.length <= 180 && input.area.length <= 120 && normalized(input.name) && normalized(input.area).length > 1) {
    return placePhoto(input.name, input.area, locale, placesKey);
  }
  return null;
}
