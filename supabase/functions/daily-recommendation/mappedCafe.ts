import { matchesWorkArea } from './workPlace.ts';
import type { PlanItem } from './planCardTypes.ts';

type MappedField = 'workspace' | 'meeting_place' | 'outing' | 'meal' | 'cafe';

type MappedVenue = PlanItem & { country?: string };
type Place = { properties: { countrycode?: string; name?: string; city?: string; district?: string; street?: string;
  osm_type?: string; osm_id?: number; osm_key?: string; osm_value?: string; extent?: number[] };
  geometry: { coordinates: number[] } };

// Search only the public area. Neither request contains the event title or device coordinates.
async function photonPlace(area: string, field: MappedField): Promise<MappedVenue | undefined> {
  const signal = AbortSignal.timeout(6500);
  async function search(params: Record<string, string>): Promise<Place[]> {
    const response = await fetch('https://photon.komoot.io/api/?' + new URLSearchParams(params),
      { signal, headers: { 'User-Agent': 'Daylight/2.5 (schedule venue search)' } });
    if (!response.ok) return [];
    return (await response.json()).features ?? [];
  }
  const places = await search({ q: area, limit: '5' });
  const station = area.trim().endsWith('역');
  const matching = places.filter(({ properties: p }) =>
    matchesWorkArea(area, [p.city, p.district, p.name].join(' ')));
  const region = station
    ? matching.find(({ properties: p }) => p.osm_key === 'railway' && ['station', 'halt'].includes(p.osm_value ?? ''))
      ?? matching.find(({ properties: p }) => p.osm_key === 'highway' && ['platform', 'bus_stop', 'traffic_signals'].includes(p.osm_value ?? ''))
    : matching.find(({ properties: p }) => p.extent?.length === 4 && ['boundary', 'place'].includes(p.osm_key ?? ''));
  if (!region) return;
  const [x, y] = region.geometry.coordinates;
  const [west, north, east, south] = region.properties.extent ?? [];
  // Stations and station entrances are points, not neighborhood boundaries.
  const bounds = station
    ? [x - 0.008, y - 0.006, x + 0.008, y + 0.006]
    : [Math.max(west, x - 0.012), Math.max(south, y - 0.009), Math.min(east, x + 0.012), Math.min(north, y + 0.009)];
  if (!bounds.every(Number.isFinite) || bounds[0] >= bounds[2] || bounds[1] >= bounds[3]) return;
  const category = field === 'meal' ? 'restaurant' : 'cafe';
  const placesInArea = await search({ q: /[가-힣]/.test(area) ? (field === 'meal' ? '식당' : '카페') : category, osm_tag: 'amenity:' + category,
    lat: String(y), lon: String(x), bbox: bounds.join(','), limit: '10' });
  const osmKinds: Record<string,string> = { N: 'node', W: 'way', R: 'relation' };
  for (const { properties: p, geometry } of placesInArea) {
    const [lon, lat] = geometry.coordinates;
    const kind = osmKinds[p.osm_type ?? ''];
    if (!kind || !Number.isSafeInteger(p.osm_id) || !p.name || p.osm_key !== 'amenity' || p.osm_value !== category ||
        !(lon >= bounds[0] && lon <= bounds[2] && lat >= bounds[1] && lat <= bounds[3])) continue;
    if (!station && region.properties.district && p.district && region.properties.district !== p.district) continue;
    return { field, name: p.name, country: p.countrycode || region.properties.countrycode, detail: [p.city, p.district, p.street].filter(Boolean).join(' · '),
      url: 'https://www.openstreetmap.org/' + kind + '/' + p.osm_id };
  }
}

// Some geocoders return English labels for a local-language query. Request local names
// explicitly and verify the complete target before doing a bounded category lookup.
async function osmPlace(area: string, field: MappedField): Promise<MappedVenue | undefined> {
  const lang = /[가-힣]/.test(area) ? 'ko' : /[ぁ-ヿ]/.test(area) ? 'ja' : /[一-龯]/.test(area) ? 'zh-TW' : 'en';
  async function search(params: Record<string,string>) {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.search = new URLSearchParams({ format:'jsonv2', addressdetails:'1', 'accept-language':lang, ...params }).toString();
    const response = await fetch(url, { headers:{ 'User-Agent':'Daylight/2.5 (calendar venue lookup)' }, signal:AbortSignal.timeout(4500) });
    return response.ok ? await response.json() : [];
  }
  const parts = area.trim().split(/\s+/);
  const locations = await search({ q:lang === 'ko' ? parts.reverse().join(', ') : area, limit:'3' });
  const region = locations.find((r: {display_name:string; boundingbox:string[]}) =>
    r.boundingbox?.length === 4 && matchesWorkArea(area, r.display_name ?? ''));
  if (!region) return;
  const station = area.trim().endsWith('역');
  const [south,north,west,east] = region.boundingbox.map(Number);
  const x = Number(region.lon), y = Number(region.lat);
  const left = station ? x-0.008 : Math.max(west,x-0.012), right = station ? x+0.008 : Math.min(east,x+0.012);
  const top = station ? y+0.006 : Math.min(north,y+0.009), bottom = station ? y-0.006 : Math.max(south,y-0.009);
  if (!(left < right && bottom < top)) return;
  await new Promise(resolve => setTimeout(resolve, 1100));
  const category = field === 'meal' ? 'restaurant' : 'cafe';
  const results = await search({ q:category, bounded:'1', viewbox:[left,top,right,bottom].join(','), limit:'8' });
  for (const r of results) {
    if (r.category !== 'amenity' || r.type !== category || !r.name ||
        (station ? !(Number(r.lon) >= left && Number(r.lon) <= right && Number(r.lat) >= bottom && Number(r.lat) <= top) :
          !matchesWorkArea(area,r.display_name ?? '')) ||
        !['node','way','relation'].includes(r.osm_type) || !Number.isSafeInteger(r.osm_id)) continue;
    return { field, name:r.name, country:r.address?.country_code || region.address?.country_code, detail:r.display_name, url:'https://www.openstreetmap.org/'+r.osm_type+'/'+r.osm_id };
  }
}
const recent = new Map<string,{at:number;item:MappedVenue}>();
export async function mappedCafe(area: string, field: MappedField = 'workspace'): Promise<MappedVenue | undefined> {
  const cacheKey = JSON.stringify([area, field]);
  const cached = recent.get(cacheKey);
  if (cached && Date.now()-cached.at < 86400000) return {...cached.item};
  const item = await photonPlace(area, field).catch(() => undefined) ?? await osmPlace(area, field).catch(() => undefined);
  if (item) {
    if (recent.size >= 256) recent.delete(recent.keys().next().value!);
    recent.set(cacheKey,{at:Date.now(),item:{...item}});
  }
  return item;
}
