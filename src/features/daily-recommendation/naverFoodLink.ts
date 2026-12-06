import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import { taiwanArea } from './googleFoodLink';
import type { AssistantPick } from './requestDailyRecommendation';

const koreanRegion = /서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|전라|경상|제주|충[북남]|전[북남]|경[북남]|대한민국|한국|(?:^|\s)(?:Seoul|Busan|Daegu|Incheon|Gwangju|Daejeon|Ulsan|Sejong|Gyeonggi|Gangwon|Jeju|Korea)(?=\b)/i;

export function naverFoodLink(pick: AssistantPick, locale: string): string | null {
  if (pick.category !== 'restaurant' && pick.category !== 'cafe') return null;

  if (isPublicRecommendationUrl(pick.url)) {
    const url = new URL(pick.url);
    if (
      (['m.place.naver.com', 'place.naver.com'].includes(url.hostname) &&
        /^\/(?:restaurant|place)\/\d+(?:\/|$)/.test(url.pathname)) ||
      (['map.naver.com', 'm.map.naver.com'].includes(url.hostname) &&
        /^\/(?:p\/)?(?:entry\/)?place\/\d+(?:\/|$)/.test(url.pathname))
    ) return pick.url;
  }

  const area = pick.nearbyArea?.trim() ?? '';
  const localKoreanArea = locale === 'ko' && !taiwanArea.test(area) && /(?:^|\s)[가-힣]+(?:구|동(?:\d+가)?|읍|면|리|군|시)(?:\s|$)/.test(area);
  if (!(koreanRegion.test(area) || localKoreanArea || (!area && locale === 'ko'))) return null;

  const query = [area, pick.name.trim()].filter(Boolean).join(' ');
  return query ? 'https://m.map.naver.com/search2/search.naver?query=' + encodeURIComponent(query) : null;
}
