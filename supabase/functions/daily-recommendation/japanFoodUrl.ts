import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';

export function isTabelogRestaurantUrl(raw: unknown): raw is string {
  if (!isPublicRecommendationUrl(raw)) return false;
  const url = new URL(raw);
  return (url.hostname === 'tabelog.com' || url.hostname === 'www.tabelog.com') &&
    /^\/(?:en\/|kr\/|tw\/|cn\/)?[a-z0-9-]+\/A\d+\/A\d+\/\d+\/?$/i.test(url.pathname);
}
