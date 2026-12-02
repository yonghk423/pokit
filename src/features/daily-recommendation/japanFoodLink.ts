import { isTabelogRestaurantUrl } from '../../../supabase/functions/daily-recommendation/japanFoodUrl';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import type { AssistantPick } from './requestDailyRecommendation';

const japaneseArea = /日本|東京都|東京|北海道|大阪|京都|福岡|沖縄|横浜|渋谷|新宿|神戸|札幌|名古屋|仙台|広島|[\u3400-\u9fff]+県|도쿄|오사카|교토|후쿠오카|홋카이도|오키나와|요코하마|시부야|신주쿠|삿포로|나고야|히로시마|일본|\b(?:Japan|Tokyo|Osaka|Kyoto|Hokkaido|Okinawa|Yokohama|Shibuya|Shinjuku|Fukuoka|Sapporo|Nagoya|Kobe|Hiroshima)\b/i;

export function japanFoodLink(pick: AssistantPick, locale: string) {
  if (pick.category !== 'restaurant' && pick.category !== 'cafe') return null;
  if (isTabelogRestaurantUrl(pick.url)) {
    return { url: pick.url, label: 'assistant.viewTabelog' } as const;
  }

  const area = pick.nearbyArea?.trim() ?? '';
  const name = pick.name.trim();
  if (!name || (!japaneseArea.test(area) && (area || locale !== 'ja'))) return null;

  if (isPublicRecommendationUrl(pick.url)) {
    const url = new URL(pick.url);
    if (
      ['www.google.com', 'google.com', 'maps.google.com'].includes(url.hostname) &&
      /^\/maps\/place\//i.test(url.pathname)
    ) return { url: pick.url, label: 'assistant.viewGoogleMaps' } as const;
  }

  const query = [area || '日本', name].join(' ');
  return {
    url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query),
    label: 'assistant.viewGoogleMaps',
  } as const;
}
