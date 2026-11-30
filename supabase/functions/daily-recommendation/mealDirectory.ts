import type { MealPreferences } from './preferences.ts';

export type MenuOffer = {
  eventIndex: number;
  name: string;
  address: string;
  menu: string;
  krw: number;
  url: string;
};
type MapItem = {
  bsshNm: string;
  roadNm: string;
  menuNm: string;
  menuPc: string;
  bsshSn: string;
  indutyNm: string;
};

export async function discoverMenus(
  events: { location?: string; preferences?: MealPreferences }[],
): Promise<MenuOffer[]> {
  // Search the public Seoul dining directory using dish names only, never calendar notes.
  const queries = new Map<string, Promise<MapItem[]>>();
  const offers: MenuOffer[] = [];
  for (const [eventIndex, event] of events.entries()) {
    const p = event.preferences;
    const area = p?.travel?.area ?? event.location ?? '';
    if (
      !p || !/서울/.test(area + ' ' + (event.location ?? '')) ||
      !p.likes?.length || p.travel?.maxWalkMinutes !== undefined
    ) continue;
    const parts = area.replace(/서울(?:특별시|시)?/g, '').trim().split(/\s+/)
      .filter(Boolean);
    if (!parts.length) continue;
    for (const dish of p.likes.slice(0, 2)) {
      if (!/^[가-힣 ]{2,12}$/.test(dish)) continue;
      if (!queries.has(dish)) {
        if (queries.size >= 3) continue;
        const url = new URL(
          'https://www.goodprice.go.kr/bssh/selectMapData.json',
        );
        url.search = new URLSearchParams({
          level: '3',
          swLat: '37.42',
          swLng: '126.76',
          neLat: '37.71',
          neLng: '127.19',
          srchCtpvCd: '11',
          srchKeyword: dish,
        }).toString();
        queries.set(
          dish,
          fetch(url, { signal: AbortSignal.timeout(4000) }).then(async (r) => {
            if (!r.ok) return [];
            const data = await r.json();
            return Array.isArray(data.items) ? data.items : [];
          }).catch(() => []),
        );
      }
      for (const row of await queries.get(dish)!) {
        if (
          !row.roadNm || !parts.every((s) => row.roadNm.includes(s)) ||
          !row.menuNm?.includes(dish) ||
          !/^\d+$/.test(row.bsshSn) || !row.bsshNm || p.excludes?.some((s) =>
            row.menuNm.includes(s)
          )
        ) continue;
        const krw = Number(row.menuPc);
        if (
          !Number.isSafeInteger(krw) || krw <= 0 ||
          (p.budget &&
            krw * (p.budget.basis === 'total' ? p.budget.people : 1) >
              p.budget.krw)
        ) continue;
        const url = 'https://www.goodprice.go.kr/bssh/bsshInfo.do?bsshSn=' +
          row.bsshSn;
        if (
          offers.some((o) =>
            o.eventIndex === eventIndex && o.url === url &&
            o.menu === row.menuNm
          )
        ) continue;
        offers.push({
          eventIndex,
          name: row.bsshNm,
          address: row.roadNm,
          menu: row.menuNm,
          krw,
          url,
        });
        if (offers.length >= 24) return offers;
      }
    }
  }
  return offers;
}
