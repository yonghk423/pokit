import { matchesWorkArea } from './workPlace.ts';
import type { PlanItem } from './planCardTypes.ts';

type Cinema = { latitude: number; longitude: number; provider: string; cinema_code: string; cinema_name: string; address: string; artifact_name: string; slug: string };
type Screening = { provider: string; cinema_code: string; play_date: string; start_dt: string; url: string;
  movie_display_title: string; movie_canonical_title: string; screen_name: string; remain_seat_cnt: number };

export async function lookupCgvScreening(area: string, date: string, time: string, fixedFilm: string, fixedCinema: string): Promise<PlanItem[]> {
  if (!area) return [];
  const base = 'https://data.moviebara.com/';
  const signal = AbortSignal.timeout(6000);
  async function read(path: string) {
    const response = await fetch(base + path, { signal, redirect: 'error' });
    if (!response.ok) throw Error('timetable_unavailable');
    return response.json();
  }
  const { artifacts } = await read('manifest.json');
  function artifact(name: string) {
    const key = artifacts[name]?.key;
    if (typeof key !== 'string' || !/^objects\/[0-9a-f]{64}\.json$/.test(key)) throw Error('invalid_timetable');
    return read(key);
  }
  const { cinemas } = await artifact('cinemas/index.json');
  const compact = (name: string) => name.replace(/\s/g, '').toLowerCase();
  const eligible: Cinema[] = cinemas.filter((c: Cinema) => c.provider === 'CGV' &&
    (!fixedCinema || compact(c.cinema_name).includes(compact(fixedCinema).replace('cgv','').replace(/점$/, ''))));
  let branches = eligible.filter(c => matchesWorkArea(area.replace(/역$/, ''), [c.address, c.cinema_name, c.slug].join(' ')));
  if (!branches.length) {
    // A cinema's street address need not contain the name of a nearby neighborhood.
    const query = new URLSearchParams({q:area, limit:'3'});
    const response = await fetch('https://photon.komoot.io/api/?' + query, {signal});
    if (response.ok) {
      const { features } = await response.json();
      const region = features?.find((f: {properties: Record<string,string>}) => {
        const p = f.properties;
        return p.countrycode?.toUpperCase() === 'KR' && matchesWorkArea(area,[p.city,p.district,p.name].join(' '));
      });
      if (region) {
        const [lon,lat] = region.geometry.coordinates;
        const distance = (c: Cinema) => Math.hypot((c.longitude-lon)*Math.cos(lat*Math.PI/180),c.latitude-lat)*111;
        branches = eligible.filter(c => distance(c) <= 5).sort((a,b) => distance(a)-distance(b));
      }
    }
  }
  const now = Date.now();
  for (const branch of branches.slice(0, 4)) {
    const { screenings } = await artifact(branch.artifact_name);
    const show = (screenings as Screening[]).filter(s => {
      if (s.provider !== 'CGV' || s.cinema_code !== branch.cinema_code || s.play_date !== date ||
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start_dt) || s.start_dt < time ||
          Date.parse(date + 'T' + s.start_dt + ':00+09:00') <= now || s.remain_seat_cnt === 0 ||
          !s.movie_display_title || !s.url?.startsWith('https://cgv.co.kr/cnm/movieBook/')) return false;
      const url = new URL(s.url);
      return url.searchParams.get('siteNo') === branch.cinema_code && url.searchParams.get('scnYmd') === date.replaceAll('-', '') &&
        (!fixedFilm || [s.movie_display_title, s.movie_canonical_title].some(t => t && compact(t) === compact(fixedFilm)));
    }).sort((a,b) => a.start_dt.localeCompare(b.start_dt))[0];
    if (show) return [
      { field: 'film', name: show.movie_display_title, detail: '', url: show.url },
      { field: 'screening', name: branch.cinema_name, detail: [date, show.start_dt, show.screen_name].filter(Boolean).join(' · '),
        url: show.url, source: { name: 'Moviebara', url: 'https://moviebara.com/cinema/' + encodeURIComponent(branch.slug) + '?date=' + date } },
    ];
  }
  return [];
}
