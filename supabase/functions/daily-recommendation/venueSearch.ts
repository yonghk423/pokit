import { planVenueFields, type PlanItem } from './planCardTypes.ts';
import { googleVenueSearch } from './googleVenueSearch.ts';
import { naverPlaceSearchUrl } from './naverPlaceLink.ts';
import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';

const venueCategories = new Set(['restaurant', 'cafe', 'nearby_place', 'work_place', 'friend_meal', 'anniversary']);
const koreanDirectory = /(?:^|\.)(?:diningcode\.com|polle\.com|siksinhot\.com|catchtable\.(?:co\.kr|net)|map\.kakao\.com|(?:map|place)\.naver\.com)$/i;
const foreignDirectory = /(?:^|\.)(?:tabelog\.com|yelp\.com|inline\.app|opentable\.(?:com|ca|co\.uk|com\.au|ie))$/i;
const koreanArea = /대한민국|한국|서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|전라|경상|제주|충[북남]|전[북남]|경[북남]|(?:^|[\s,])(?:Seoul|Busan|Daegu|Incheon|Gwangju|Daejeon|Ulsan|Sejong|Gyeonggi|Gangwon|Jeju|Korea)\b/i;
// Localized foreign addresses may also end in 시, 구 or 역.
const foreignArea = /台北|臺北|台灣|臺灣|타이베이|타이페이|대만|日本|東京|北海道|大阪|京都|福岡|沖縄|横浜|渋谷|新宿|神戸|札幌|名古屋|仙台|広島|[一-龯]+県|(?:도쿄|오사카|교토|후쿠오카|홋카이도|오키나와|요코하마|시부야|신주쿠|삿포로|나고야|히로시마|일본|미국|뉴욕|중국|베이징|상하이|홍콩|싱가포르|런던|파리)(?:시|구|도|역)?(?=$|[\s,·])|\b(?:Taipei|Taiwan|Japan|Tokyo|Osaka|Kyoto|Hokkaido|Okinawa|Yokohama|Shibuya|Shinjuku|Fukuoka|Sapporo|Nagoya|Kobe|Hiroshima|New York)\b/i;
const koreanDistrict = /(?:^|[\s,])[가-힣]+(?:구|동(?:\d+가)?|읍|면|리|군|시|역)(?=[\s,]|$)/u;

function inKorea(country: string, area: string, url?: URL) {
  const code = country.trim().toUpperCase();
  if (['KR', 'KOR', '대한민국', '한국', 'SOUTH KOREA', 'KOREA', 'REPUBLIC OF KOREA'].includes(code)) return true;
  if (/^[A-Z]{2,3}$/.test(code) && code !== 'ZZ') return false;
  // Reopening a card must keep the destination already resolved by the server.
  if (url?.hostname === 'm.search.naver.com' && url.pathname === '/search.naver') return true;
  if (url?.hostname === 'www.google.com' && url.pathname === '/search') return false;
  if (foreignArea.test(area)) return false;
  if (koreanArea.test(area)) return true;
  if (foreignDirectory.test(url?.hostname ?? '')) return false;
  return koreanDirectory.test(url?.hostname ?? '') || url?.hostname.endsWith('.kr') || koreanDistrict.test(area);
}

// Validate the listing upstream. Only the public venue name goes into the search query.
export function venueSearchUrl(name: string, original: string | null, area = '', country = '') {
  if (!name.trim() || (original !== null && !isPublicRecommendationUrl(original))) return null;
  return inKorea(country, area, original ? new URL(original) : undefined) ? naverPlaceSearchUrl(name) : googleVenueSearch(name);
}

type VenuePick = { category: string; name: string; url: string | null; nearbyArea?: string; country?: string };
export function venuePickUrl(pick: VenuePick) {
  if (!venueCategories.has(pick.category) || !pick.url) return null;
  return venueSearchUrl(pick.name, pick.url, pick.nearbyArea, pick.country);
}

export function withVenueSearch<T extends VenuePick>(pick: T): T {
  const url = venuePickUrl(pick);
  return url && url !== pick.url ? { ...pick, url } : pick;
}

// Previously saved calendar recommendations have no category or destination code.
export function savedRecommendationUrl(saved: { name: string; url: string; linkLabel: string; description?: string }) {
  if (!isPublicRecommendationUrl(saved.url)) return saved.url;
  const { hostname, pathname } = new URL(saved.url);
  const listing = koreanDirectory.test(hostname) || foreignDirectory.test(hostname) ||
    hostname === 'www.openstreetmap.org' || (hostname.endsWith('.google.com') && pathname.startsWith('/maps'));
  if (['assistant.viewVenueSource', 'assistant.viewRestaurant'].includes(saved.linkLabel) ||
      (saved.linkLabel === 'assistant.details' && listing)) {
    return venueSearchUrl(saved.name, saved.url, saved.description) ?? saved.url;
  }
  return saved.url;
}

export function isDiningCode(url: unknown) {
  return isPublicRecommendationUrl(url) && /(?:^|\.)diningcode\.com$/i.test(new URL(url).hostname);
}

export function isVenueDirectory(url: unknown) {
  if (!isPublicRecommendationUrl(url)) return false;
  const host = new URL(url).hostname;
  return koreanDirectory.test(host) || foreignDirectory.test(host);
}

// A listing can be cited for hours, access or seating as well as the venue.
// Match its branch before falling back to the one main venue of this activity.
// Never use the time, a private event title, or a nearby dinner as the query.
export function resolvePlanLinks(items: PlanItem[], area = ''): PlanItem[] {
  const venues = items.filter(i => planVenueFields.has(i.field) && !i.missing && i.name.trim() && isPublicRecommendationUrl(i.url));
  const primary = venues.filter(i => i.field !== 'meal');
  return items.map(item => {
    if (!item.url || !isPublicRecommendationUrl(item.url)) return item;
    if (planVenueFields.has(item.field) && item.name.trim()) {
      return { ...item, url: venueSearchUrl(item.name, item.url, area || item.detail) };
    }
    const directory = isVenueDirectory(item.url);
    if (!isDiningCode(item.url) && !['hours', 'access', 'constraint', 'pickup_time'].includes(item.field)) return item;
    if (!directory && item.field !== 'hours') return item;
    const match = venues.find(v => v.source?.url === item.url || v.url === item.url) ??
      (item.field !== 'saved_link' && primary.length === 1 ? primary[0] : undefined);
    if (!match && !isDiningCode(item.url)) return item;
    const url = match ? venueSearchUrl(match.name, match.url, area || match.detail) : null;
    return { ...item, url };
  });
}
