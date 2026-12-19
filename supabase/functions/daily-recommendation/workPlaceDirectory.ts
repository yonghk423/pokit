import type { RecommendationLocale } from './locale.ts';
import { isWorkMapUrl, matchesWorkArea } from './workPlace.ts';

type Place = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
  googleMapsUri?: string;
  businessStatus?: string;
  goodForGroups?: boolean;
  dineIn?: boolean;
  types?: string[];
  primaryTypeDisplayName?: { text?: string };
};

export function wantsWorkCafe(title: string) {
  return /카페|caf[eé]|coffee|喫茶|カフェ|咖啡/i.test(title);
}

// Use directory facts for the venue if web search could not verify an individual map link.
export function findWorkPlace(area: string, cafeOnly: boolean, locale: RecommendationLocale, key: string) {
  return findPlanVenue(area, cafeOnly ? 'study_cafe' : 'workspace', locale, key);
}

const queries = { study_cafe: 'study cafe', workspace: 'laptop friendly cafe with seating or study cafe', meeting_place: 'cafe with seating for a meeting', meal: 'restaurant' };
export async function findPlanVenue(area: string, field: keyof typeof queries, locale: RecommendationLocale, key: string) {
  const kind = queries[field];
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.addressComponents,places.googleMapsUri,places.businessStatus,places.types,places.primaryTypeDisplayName' + (field === 'meeting_place' ? ',places.goodForGroups,places.dineIn' : field === 'workspace' ? ',places.dineIn' : ''),
    },
    body: JSON.stringify({ textQuery: area + ' ' + kind, languageCode: /[가-힣]/.test(area) ? 'ko' : locale, pageSize: 10 }),
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return null;
  const { places = [] } = await response.json() as { places?: Place[] };
  for (const place of places) {
    const address = place.formattedAddress;
    const name = place.displayName?.text;
    const mapUrl = isWorkMapUrl(place.googleMapsUri) ? place.googleMapsUri :
      name && place.id && /^[A-Za-z0-9_-]+$/.test(place.id)
        ? 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: name, query_place_id: place.id })
        : undefined;
    if (!name || !address || !place.primaryTypeDisplayName?.text || !mapUrl ||
      place.businessStatus !== 'OPERATIONAL') continue;
    const addressArea = [address, ...(place.addressComponents ?? []).map(part => part.longText)].join(' ');
    if (!matchesWorkArea(area, addressArea)) continue;
    const types = place.types ?? [];
    const cafe = types.some(type => ['cafe', 'coffee_shop', 'cafeteria'].includes(type));
    const studyCafe = /스터디\s*카페|study\s*caf[eé]|自習カフェ|自習咖啡/i.test(name);
    const dedicated = types.includes('coworking_space') || types.includes('library');
    if (field === 'meal') {
      if (!types.some(type => type === 'restaurant' || type.endsWith('_restaurant'))) continue;
    } else if (field === 'meeting_place') {
      if (!cafe || place.dineIn === false || !(place.dineIn || place.goodForGroups)) continue;
    } else if (field === 'workspace') {
      if (!studyCafe && !dedicated && !(cafe && place.dineIn === true)) continue;
    } else if (!studyCafe && !(dedicated && cafe)) continue;
    return { category: 'work_place' as const, name, reason: place.primaryTypeDisplayName.text + ' · ' + address,
      url: mapUrl, nearbyArea: address, country: place.addressComponents?.find(part => part.types?.includes('country'))?.shortText };
  }
  return null;
}
