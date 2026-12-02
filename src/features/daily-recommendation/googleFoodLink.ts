import { isFoodReservationUrl } from '../../../supabase/functions/daily-recommendation/foodReservationUrl';
import { isPublicRecommendationUrl } from '../../../supabase/functions/daily-recommendation/publicRecommendationUrl';
import type { AssistantPick } from './requestDailyRecommendation';

const taiwanArea = /台北|臺北|台灣|臺灣|타이베이|타이페이|대만|\b(?:Taipei|Taiwan)\b/i;

export function googleFoodLink(pick: AssistantPick, locale: string) {
  if (pick.category !== 'restaurant' && pick.category !== 'cafe') return null;
  const area = pick.nearbyArea?.trim() ?? '';
  if (locale !== 'en' && !taiwanArea.test(area) && (area || locale !== 'zh-TW')) return null;
  const name = pick.name.trim();
  if (!name) return null;
  const bookingUrl = isFoodReservationUrl(pick.bookingUrl) ? pick.bookingUrl
    : isFoodReservationUrl(pick.url) ? pick.url : null;

  if (isPublicRecommendationUrl(pick.url)) {
    const url = new URL(pick.url);
    if (['www.google.com', 'google.com', 'maps.google.com'].includes(url.hostname) &&
      /^\/maps\/place\//i.test(url.pathname)) return { url: pick.url, bookingUrl };
  }

  const query = [area || (locale === 'zh-TW' ? '台灣' : ''), name].filter(Boolean).join(' ');
  return { url: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query), bookingUrl };
}
