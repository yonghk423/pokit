// Search results can expose staging pages hosted under otherwise trusted domains.
export function isPublicRecommendationUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.username && !url.password &&
      !url.hostname.split('.').some(label =>
        /^(?:stage|staging|test|dev|preview|sandbox|qa)(?:-|$)/i.test(label)
      );
  } catch {
    return false;
  }
}
