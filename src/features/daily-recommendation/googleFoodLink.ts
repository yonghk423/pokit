import { googleVenueSearch } from '../../../supabase/functions/daily-recommendation/googleVenueSearch';
import { isTabelogRestaurantUrl } from '../../../supabase/functions/daily-recommendation/japanFoodUrl';
import type { AssistantPick } from './requestDailyRecommendation';

export const taiwanArea = /台北|臺北|台灣|臺灣|타이베이|타이페이|대만|\b(?:Taipei|Taiwan)\b/i;

export const japaneseArea = /日本|東京都|東京|北海道|大阪|京都|福岡|沖縄|横浜|渋谷|新宿|神戸|札幌|名古屋|仙台|広島|[\u3400-\u9fff]+県|도쿄|오사카|교토|후쿠오카|홋카이도|오키나와|요코하마|시부야|신주쿠|삿포로|나고야|히로시마|일본|\b(?:Japan|Tokyo|Osaka|Kyoto|Hokkaido|Okinawa|Yokohama|Shibuya|Shinjuku|Fukuoka|Sapporo|Nagoya|Kobe|Hiroshima)\b/i;

export function googleFoodLink(pick: AssistantPick) {
  if (!['restaurant', 'cafe', 'nearby_place', 'work_place', 'friend_meal', 'anniversary'].includes(pick.category)) return null;
  if (!('nearbyArea' in pick ? pick.nearbyArea?.trim() : '') && !isTabelogRestaurantUrl(pick.url)) return null;
  return pick.name.trim() ? { url: googleVenueSearch(pick.name) } : null;
}
