import { XMLParser } from 'npm:fast-xml-parser@5';
import { isPublicRecommendationUrl } from './publicRecommendationUrl.ts';

import { koreanExhibitionRegion } from './exhibitionRegion.ts';
import type { Exhibition } from './exhibitionTypes.ts';

const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const dayKey = (value: unknown) => {
  const match = text(value).match(/^(\d{4})[-.]?(\d{2})[-.]?(\d{2})(?:$|[ T])/);
  return match ? match.slice(1).join('-') : '';
};
const distinct = (rows: Exhibition[]) => [...new Map(rows.map(row => [row.title + '\n' + row.venue, row])).values()];

function culturePoster(value: unknown) {
  const raw = text(value);
  // The provider lists its own poster CDN over HTTP, but the same assets are served over HTTPS.
  const secure = raw.replace(/^http:\/\/www\.culture\.go\.kr\/upload\//i, 'https://www.culture.go.kr/upload/');
  return isPublicRecommendationUrl(secure) ? secure : undefined;
}

function exhibition(
  title: unknown, venue: unknown, area: string,
  start: unknown, end: unknown, admission: unknown, url: unknown, image: unknown,
): Exhibition | null {
  const from = dayKey(start), to = dayKey(end);
  if (!text(title) || !text(venue) || !from || !to) return null;
  return { title: text(title), venue: text(venue), area, start: from, end: to, admission: text(admission),
    url: isPublicRecommendationUrl(url) ? url : null, imageUrl: culturePoster(image), source: 'culture' };
}

const xml = new XMLParser({ parseTagValue: false });
async function cultureRequest(operation: string, key: string, fields: Record<string, string>) {
  const url = new URL('https://apis.data.go.kr/B553457/cultureinfo/' + operation);
  for (const [field, value] of Object.entries({ serviceKey: key, ...fields })) url.searchParams.set(field, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw Error('culture_exhibitions_unavailable');
  const result = xml.parse(await response.text()).response;
  const body = result?.body ?? result?.msgBody;
  if (!body || !/^0+$/.test(text((result.header ?? result.comMsgHeader)?.resultCode))) {
    throw Error('culture_exhibitions_unavailable');
  }
  return body;
}

async function cultureExhibitions(key: string, city: string, day: string) {
  const date = day.replaceAll('-', '');
  const pageSize = 100;
  async function readPage(page: number) {
    const body = await cultureRequest('area2', key, {
      PageNo: String(page), numOfrows: String(pageSize), ...(city === '전국' ? {} : { sido: city }), from: date, to: date,
    });
    const entries = body.perforList?.item ?? body.perforList ?? body.items?.item ?? [];
    const rows: Record<string, unknown>[] = Array.isArray(entries) ? entries : [entries];
    return { rows, total: Number(body.totalCount ?? rows.length), size: Number(body.numOfrows) || pageSize };
  }
  const first = await readPage(1);
  const rows = [...first.rows];
  for (let page = 2; page <= Math.ceil(first.total / first.size); page++) {
    rows.push(...(await readPage(page)).rows);
  }
  const candidates = [...new Map(rows.filter(row => text(row.realmName).includes('전시') &&
    /^\d+$/.test(text(row.seq)) && (city === '전국' ? !!koreanExhibitionRegion(text(row.area)) : koreanExhibitionRegion(text(row.area)) === city) &&
    dayKey(row.startDate) <= day && dayKey(row.endDate) >= day).map(row => [text(row.seq), row])).values()];
  if (city === '전국') {
    const counts = new Map<string, number>();
    const ranked = candidates.map(row => {
      const region = text(row.area);
      const rank = counts.get(region) ?? 0;
      counts.set(region, rank + 1);
      return { row, rank };
    });
    candidates.splice(0, candidates.length, ...ranked.sort((a, b) => a.rank - b.rank).slice(0, 12).map(item => item.row));
  }
  const exhibitions: Exhibition[] = [];
  for (let index = 0; index < candidates.length; index += 8) {
    const batch = await Promise.all(candidates.slice(index, index + 8).map(async row => {
      const seq = text(row.seq);
      const detailsUrl = 'https://www.culture.go.kr/portal/cltInfo/oneCltInfo/oneCltInfoView.do?menuNo=200010&pblprfrSn=' + seq;
      const detail = await cultureRequest('detail2', key, { seq })
        .then(body => body.perforInfo?.item ?? body.perforInfo ?? body.items?.item)
        .catch(() => null);
      const district = text(detail?.placeAddr).split(/\s+/).find(part => /[가-힣]+(?:구|군)$/.test(part));
      return exhibition(row.title, row.place, [text(row.area), district].filter(Boolean).join(' '),
        row.startDate, row.endDate, detail?.price, detailsUrl, culturePoster(detail?.imgUrl) ?? row.thumbnail ?? row.imgUrl);
    }));
    exhibitions.push(...batch.filter(item => item !== null));
  }
  return distinct(exhibitions).sort((a, b) => a.end.localeCompare(b.end) || a.title.localeCompare(b.title, 'ko'));
}

export async function findExhibitions(area: string, day: string, cultureKey?: string) {
  const city = area === '전국' ? area : koreanExhibitionRegion(area);
  if (!city) return { city: '', exhibitions: [] };
  if (!cultureKey) throw Error('exhibitions_not_configured');
  return { city, exhibitions: await cultureExhibitions(cultureKey, city, day) };
}
