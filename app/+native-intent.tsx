import googleOAuth from '../src/shared/config/googleOAuth.json';
/** GoogleSignIn consumes its OAuth callback; it must not navigate the router away. */
export function redirectSystemPath({ path, initial }: { path: string | null; initial: boolean }): string | null {
  // The system auth session owns this callback. Keep codes out of router state.
  if (path?.split(/[?#]/)[0] === 'pokit://village-auth/callback') return initial ? '/village' : null;
  const clientId = googleOAuth.iosClientId;
  if (path && clientId) {
    const scheme = clientId.split('.').reverse().join('.');
    if (path.startsWith(`${scheme}:/`)) return initial ? '/settings' : null;
  }
  // Resolve legacy widget URLs before navigation: mounting the redirect screen
  // first briefly exposes the stack background and remounts the calendar.
  if (path) {
    try {
      const url = new URL(path, 'pokit://app');
      const route = url.hostname === 'comic-day' ? '/comic-day' : url.pathname;
      if (route === '/comic-day' && url.searchParams.get('calendarWidget') === '1') {
        return '/(tabs)?calendarWidget=1';
      }
    } catch { /* Leave other external URLs to the router. */ }
  }
  return path;
}
