import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { isNaverPlaceDetail, naverPlaceSearchUrl, replaceNaverMapSearch } from '../../../supabase/functions/daily-recommendation/naverPlaceLink';
import { japaneseArea, taiwanArea } from './googleFoodLink';
import type { AssistantPick } from './requestDailyRecommendation';

const koreanRegion = /서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|전라|경상|제주|충[북남]|전[북남]|경[북남]|대한민국|한국|(?:^|\s)(?:Seoul|Busan|Daegu|Incheon|Gwangju|Daejeon|Ulsan|Sejong|Gyeonggi|Gangwon|Jeju|Korea)(?=\b)/i;

export function naverVenueLink(pick: AssistantPick): string | null {
  const food = pick.category === 'restaurant' || pick.category === 'cafe';
  if (!food && !['nearby_place', 'work_place', 'friend_meal', 'anniversary'].includes(pick.category)) return null;

  if (isPublicRecommendationUrl(pick.url)) {
    if (isNaverPlaceDetail(new URL(pick.url))) return pick.url;
    const search = replaceNaverMapSearch(pick.url, pick.name);
    if (search !== pick.url) return search;
  }


  const area = ('nearbyArea' in pick ? pick.nearbyArea?.trim() : '') ?? '';
  if (japaneseArea.test(area) || taiwanArea.test(area)) return null;
  const localKoreanArea = /(?:^|\s)[가-힣]+(?:구|동(?:\d+가)?|읍|면|리|군|시)(?:\s|$)/.test(area);
  if (!(koreanRegion.test(area) || localKoreanArea)) return null;

  return food ? naverPlaceSearchUrl(pick.name) : pick.url;
}
