import type { RecommendationLocale } from './locale.ts';
import { isWorkMapUrl, matchesWorkArea } from './workPlace.ts';

type Place = {
  displayName?: { text?: string };
  formattedAddress?: string;
  addressComponents?: { longText?: string }[];
  googleMapsUri?: string;
  businessStatus?: string;
  goodForGroups?: boolean;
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

const queries = { study_cafe: 'study cafe', workspace: 'study cafe or coworking space', meeting_place: 'cafe for a group meeting', meal: 'restaurant' };
export async function findPlanVenue(area: string, field: keyof typeof queries, locale: RecommendationLocale, key: string) {
  const kind = queries[field];
  const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json', 'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.addressComponents,places.googleMapsUri,places.businessStatus,places.types,places.primaryTypeDisplayName' + (field === 'meeting_place' ? ',places.goodForGroups' : ''),
    },
    body: JSON.stringify({ textQuery: area + ' ' + kind, languageCode: /[가-힣]/.test(area) ? 'ko' : locale, pageSize: 10 }),
    signal: AbortSignal.timeout(4500),
  });
  if (!response.ok) return null;
  const { places = [] } = await response.json() as { places?: Place[] };
  for (const place of places) {
    const address = place.formattedAddress;
    const name = place.displayName?.text;
    if (!name || !address || !place.primaryTypeDisplayName?.text || !isWorkMapUrl(place.googleMapsUri) ||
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
      if (!cafe || place.goodForGroups !== true) continue;
    } else if (!studyCafe && !(dedicated && (field === 'workspace' || cafe))) continue;
    return { category: 'work_place' as const, name, reason: place.primaryTypeDisplayName.text + ' · ' + address,
      url: place.googleMapsUri, nearbyArea: address };
  }
  return null;
}
