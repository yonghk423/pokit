import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';

import { isWorkPlaceCandidate } from './workPlaceIntent.ts';

export const workPlaceInstructions = `
For today's or a future event about doing work or studying with an undecided venue, search for one specific work_place: a laptop-friendly cafe, study cafe, public library or coworking space that fits the activity. For cafe work choose a cafe. A title such as 이태원 작업, 성수 공부 or 홍대 일 specifies the destination: copy the explicit destination (neighborhood, station or landmark) verbatim into titleArea and search there or in its immediate vicinity, even if nearbyArea differs or is empty. Never omit titleArea to substitute a result from nearbyArea. Without an explicit destination use only nearbyArea, if supplied. If neither is known, leave the venue out and return ordinary preparation advice only. Set venueArea to the verified address area; for a station or landmark, include its name only when a source confirms proximity. Link to an individual map place page (Kakao Map, Naver Place or Google Maps). Set evidenceUrl to a web source for one concrete reason the venue suits the activity. Mention facilities only when the source supports them. Search only public area and activity criteria. Never substitute a venue for a specified office, home, class or booked place. Interpret 일 as work by meaning, not a substring of dates or unrelated words. Keep the ordinary cafe, meal, date and celebration rules for those outings. For a work session use work_place rather than a meal pick.`;

type WorkPick = { name: string; reason: string; url: string; evidenceUrl: string; titleArea?: string; venueArea?: string };
type WorkEvent = { title: string; date: string; location?: string; nearbyArea?: string; daysLeft?: number };
export function verifiedWorkPlace(pick: WorkPick, event: WorkEvent, sources: Set<string | undefined>) {
  if (!isWorkPlaceCandidate(event.title) || (event.daysLeft ?? 0) < 0 ||
      !isPublicRecommendationUrl(pick.url) || !isPublicRecommendationUrl(pick.evidenceUrl) ||
      !sources.has(pick.url) || !sources.has(pick.evidenceUrl)) return false;
  const url = new URL(pick.url);
  const detail = (url.hostname === 'place.map.kakao.com' && /^\/\d+\/?$/.test(url.pathname)) ||
    (['place.naver.com', 'm.place.naver.com'].includes(url.hostname) && /^\/(?:place|restaurant)\/\d+(?:\/|$)/.test(url.pathname)) ||
    (url.hostname === 'map.naver.com' && /^\/p\/entry\/place\/\d+/.test(url.pathname)) ||
    (['www.google.com', 'maps.google.com'].includes(url.hostname) && /^\/maps\/place\/[^/]+/.test(url.pathname));
  if (!detail) return false;
  const titleArea = pick.titleArea?.trim();
  if (titleArea && !event.title.includes(titleArea)) return false;
  const target = titleArea || event.location || event.nearbyArea || '';
  const normalize = (area: string) => area.normalize('NFKC').toLowerCase().replace(/특별자치시|특별시|광역시/g, '').trim();
  const parts = normalize(target).split(/[ ,]+/).filter(Boolean);
  const address = normalize(pick.venueArea ?? '');
  return parts.length > 0 && parts.every(part => address.includes(part));
}
