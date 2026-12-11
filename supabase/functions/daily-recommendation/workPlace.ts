import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';
import { isWorkPlaceCandidate } from './workPlaceIntent.ts';

export const workPlaceInstructions = `
For today's or a future event about doing work or studying with an undecided venue, search for one specific work_place: a laptop-friendly cafe, study cafe, public library or coworking space that fits the activity. For cafe work choose a cafe. A title such as 이태원 작업, 성수 공부 or 홍대 일 specifies the destination: copy the explicit destination (neighborhood, station or landmark) verbatim into titleArea and search there or in its immediate vicinity, even if nearbyArea differs or is empty. Never omit titleArea to substitute a result from nearbyArea. Without an explicit destination use only nearbyArea, if supplied. If neither is known, leave the venue out and return ordinary preparation advice only. Set venueArea to the verified address area; for a station or landmark, include its name only when a source confirms proximity. Prefer an individual map place page. If it cannot be sourced, return a sourced individual venue listing from DiningCode, Polle, Tabelog, Yelp or Coworker. A specific venue listing is required; never link to an advice article or list. Set evidenceUrl to a web source for one concrete reason the venue suits the activity. Mention facilities only when the source supports them. Search only public area and activity criteria. Never substitute a venue for a specified office, home, class or booked place. Interpret 일 as work by meaning, not a substring of dates or unrelated words. Keep the ordinary cafe, meal, date and celebration rules for those outings. For a work session use work_place rather than a meal pick.`;

type WorkPick = { name: string; reason: string; url: string; evidenceUrl: string; titleArea?: string; venueArea?: string };
type WorkEvent = { title: string; date: string; location?: string; nearbyArea?: string; daysLeft?: number };
export function matchesWorkArea(target: string, address: string) {
  const normalize = (area: string) => area.normalize('NFKC').toLowerCase()
    .replace(/특별자치시|특별시|광역시/g, '')
    .replace(/뉴욕시?|new york city|\bnyc\b/g, 'new york')
    .replace(/맨해튼|manhattan/g, 'manhattan')
    .replace(/뉴욕|new york,? ny|\bny new york\b/g, 'new york')
    .replace(/타이베이시?|타이페이|[臺台]北市?/g, 'taipei')
    .replace(/중정구|中正區|zhongzheng district/g, 'zhongzheng')
    .replace(/liming|黎明里/g, 'liming')
    .replace(/도쿄도?|東京都?/g, 'tokyo')
    .replace(/신주쿠구?|新宿区?/g, 'shinjuku')
    .trim();
  const normalizedAddress = normalize(address);
  const parts = normalize(target).split(/[ ,]+/).filter(Boolean);
  if (parts.length > 0 && parts.every(part => normalizedAddress.includes(part))) return true;
  const zip = target.match(/\b\d{5}\b/)?.[0];
  if (zip && normalize(target).includes('new york')) {
    return normalizedAddress.includes('new york') && normalizedAddress.includes(zip);
  }
  return parts.includes('liming') && parts.includes('zhongzheng') && parts.includes('taipei') &&
    ['zhongzheng','taipei'].every(part => normalizedAddress.includes(part));
}

export function isWorkMapUrl(raw: unknown): raw is string {
  if (!isPublicRecommendationUrl(raw)) return false;
  const url = new URL(raw);
  if (url.port) return false;
  return (url.hostname === 'place.map.kakao.com' && /^\/\d+\/?$/.test(url.pathname)) ||
    (url.hostname === 'map.kakao.com' && /^\/link\/map\/(?:[^/]+,)?\d+\/?$/.test(url.pathname)) ||
    (['place.naver.com', 'm.place.naver.com', 'pcmap.place.naver.com'].includes(url.hostname) && /^\/(?:place|restaurant)\/\d+(?:\/|$)/.test(url.pathname)) ||
    (['map.naver.com', 'm.map.naver.com'].includes(url.hostname) && /^\/(?:p\/)?(?:entry\/)?place\/\d+(?:\/|$)/.test(url.pathname)) ||
    (['www.openstreetmap.org', 'openstreetmap.org'].includes(url.hostname) && /^\/(node|way|relation)\/\d+\/?$/.test(url.pathname)) ||
    (url.hostname === 'maps.apple.com' && /^\/place\/?$/.test(url.pathname) && !!url.searchParams.get('place-id')) ||
    (['www.google.com', 'google.com', 'maps.google.com'].includes(url.hostname) &&
      (/^\/maps\/place\/[^/]+/.test(url.pathname) || (/^\/(?:maps\/?)?$/.test(url.pathname) && /^\d+$/.test(url.searchParams.get('cid') ?? ''))));
}

// These detail routes identify a single physical venue and include its location.
export function isWorkVenueUrl(raw: unknown): raw is string {
  if (isWorkMapUrl(raw)) return true;
  if (!isPublicRecommendationUrl(raw)) return false;
  const url = new URL(raw);
  if (url.port) return false;
  const host = url.hostname.replace(/^www\./, '');
  return (host === 'diningcode.com' && url.pathname === '/profile.php' && /^[a-z0-9]+$/i.test(url.searchParams.get('rid') ?? '')) ||
    (host === 'polle.com' && /^\/place\/[a-z0-9]+\/?$/i.test(url.pathname)) ||
    (host === 'tabelog.com' && /^\/(?:en\/|tw\/)?[a-z-]+\/A\d+\/A\d+\/\d+\/?$/.test(url.pathname)) ||
    (host === 'yelp.com' && /^\/biz\/[^/]+\/?$/.test(url.pathname)) ||
    (host === 'coworker.com' && /^\/[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+\/?$/i.test(url.pathname));
}

export function verifiedWorkPlace(pick: WorkPick, event: WorkEvent, sources: Set<string | undefined>) {
  if (!isWorkPlaceCandidate(event.title) || (event.daysLeft ?? 0) < 0 ||
      !isWorkVenueUrl(pick.url) || !isPublicRecommendationUrl(pick.evidenceUrl) ||
      !sources.has(pick.url) || !sources.has(pick.evidenceUrl)) return false;
  const titleArea = pick.titleArea?.trim();
  if (titleArea && !event.title.includes(titleArea)) return false;
  const target = titleArea || event.location || event.nearbyArea || '';
  return matchesWorkArea(target, pick.venueArea ?? '');
}
