export function naverPlaceSearchUrl(name: string): string | null {
  const query = name.trim();
  return query ? 'https://m.search.naver.com/search.naver?query=' + encodeURIComponent(query) : null;
}

export function isNaverPlaceDetail(url: URL): boolean {
  if (url.port) return false;
  if (['place.naver.com', 'm.place.naver.com', 'pcmap.place.naver.com'].includes(url.hostname)) {
    return /^\/(?:place|restaurant|attraction)\/\d+(?:\/|$)/.test(url.pathname);
  }
  return ['map.naver.com', 'm.map.naver.com'].includes(url.hostname) &&
    /^\/(?:p\/)?(?:entry\/)?place\/\d+(?:\/|$)/.test(url.pathname);
}

export function replaceNaverMapSearch(url: string, name: string): string {
  const { hostname, pathname, port } = new URL(url);
  if (!port && ['map.naver.com', 'm.map.naver.com'].includes(hostname) &&
      /^\/(?:(?:p\/)?search(?:\/|$)|search2\/search\.naver$)/.test(pathname)) {
    return naverPlaceSearchUrl(name) ?? url;
  }
  return url;
}
