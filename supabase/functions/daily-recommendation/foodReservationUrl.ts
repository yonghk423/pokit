import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';

export function isFoodReservationUrl(raw: unknown): raw is string {
  if (!isPublicRecommendationUrl(raw)) return false;
  const url = new URL(raw);
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'inline.app') {
    return /^\/(?:booking|restaurant)\/[\w-]+(?:(?:%3a|:)inline-live-\d+)?(?:\/[\w-]+)?\/?$/i.test(url.pathname);
  }
  return ['opentable.com', 'opentable.ca', 'opentable.co.uk', 'opentable.com.au', 'opentable.ie'].includes(host) &&
    /^\/r\/[\w-]+\/?$/i.test(url.pathname);
}
