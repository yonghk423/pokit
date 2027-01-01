// Shared by Metro and Edge Functions. Derive the product from the requested asset.
export function calendarItem(theme: string) {
  const pack = /^(season-(?:spring|summer|autumn|winter))-/.exec(theme);
  return pack ? 'pack-' + pack[1] : theme;
}

export function downloadItem(endpoint: string, body: Record<string, unknown>) {
  if (endpoint === 'character-pack') return 'protagonist-7';
  if (endpoint === 'calendar-theme') return calendarItem(String(body.themeId));
  return String(endpoint === 'calendar-artwork-download' ? body.styleId : body.id);
}

export function itemProduct(id: string) {
  // App Store Connect does not accept the hyphens in our asset IDs.
  return 'daylight.item.' + id.replace(/-/g, '_');
}
